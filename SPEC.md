# FinTrack — Technical Specification

## 1. Overview
**FinTrack** is a responsive multi-currency personal finance tracking and reporting Web App + Mobile PWA featuring BYOK (Bring Your Own Key) Gemini AI parsing, deterministic historical FX conversion, arbitrary-precision decimal arithmetic, universal bank CSV importing, and A4 print-ready financial statements.

## 2. Technology Stack

| Layer | Technology | Purpose |
| --- | --- | --- |
| Framework | Next.js (App Router) + TypeScript | Full-stack web application & API routes |
| Styling | Tailwind CSS | Mobile-first responsive UI + `@media print` A4 stylesheet |
| Database & ORM | Neon PostgreSQL + Prisma | Cloud persistence for settings, transactions, auth sessions, and FX rate cache |
| Precision Math | `decimal.js` | Exact monetary arithmetic & FX conversions (no JS floats) |
| Charts | Recharts | Trend charts, category breakdowns, KPI visualizations |
| CSV Parsing | PapaParse | Client/server CSV ingestion & validation |
| Voice Input | Browser Web Speech API | Dictation with `EN / ZH / MS` locale toggle & graceful fallback |
| Historical FX | Frankfurter Historical FX API | Date-accurate (`YYYY-MM-DD`) exchange rates with caching |
| AI Engine | Google Gemini API | Multilingual transaction parsing & CSV column auto-mapping |
| PWA | Web App Manifest & Icons | Installable mobile & desktop web app experience |

## 3. Data Model (Prisma + Neon PostgreSQL)

> **Multi-user Upgrade (Planned):** Phase 1 introduces Better Auth tables (`User`, `Session`, `Account`, `Verification`), per-user `UserSetting`, and `Transaction.userId` (with `FxRateCache` remaining globally shared). Legacy `AppSetting` is retained temporarily during the transition.

### `AppSetting`
Persists global configuration such as the user's Global Default Currency.
- `key` (`String`, PK) — e.g., `"defaultCurrency"`
- `value` (`String`) — e.g., `"MYR"`
- `updatedAt` (`DateTime`)

### `Transaction`
Single source of truth for every income and expense record.
- `id` (`String`, PK, CUID/UUID)
- `type` (`"EXPENSE" | "INCOME"`)
- `originalAmount` (`Decimal` / exact string)
- `originalCurrency` (`String`, ISO 4217 e.g., `"USD"`, `"MYR"`, `"SGD"`, `"JPY"`)
- `transactionDate` (`String`, `YYYY-MM-DD`)
- `category` (`String`, normalized English label e.g., `"Food & Dining"`, `"Salary"`)
- `description` (`String`, clean English description)
- `defaultCurrencyAmount` (`Decimal` / exact string)
- `appliedFxRate` (`Decimal` / exact string — rate from `originalCurrency` to Global Default Currency on `transactionDate`)
- `fxRateDate` (`String`, `YYYY-MM-DD` — actual business date returned by FX source)
- `createdAt` (`DateTime`)
- `updatedAt` (`DateTime`)

### `FxRateCache`
Caches historical FX rates locally to avoid redundant API calls and preserve determinism.
- `id` (`String`, PK)
- `requestedDate` (`String`, `YYYY-MM-DD`)
- `baseCurrency` (`String`, ISO 4217)
- `targetCurrency` (`String`, ISO 4217)
- `rate` (`Decimal` / exact string)
- `effectiveDate` (`String`, `YYYY-MM-DD` — actual business date after weekend/holiday fallback)
- `fetchedAt` (`DateTime`)
- Unique constraint on `(requestedDate, baseCurrency, targetCurrency)`

## 4. Core Modules

### (a) Global Header Controls: Default Currency, BYOK Key Manager & Demo Seeder
- **Global Default Currency Selector (Top-Right):** Persisted in `AppSetting` (default: `MYR`). Changing it invokes a backend recalculation endpoint that iterates through all existing `Transaction` records, resolves each record's exact `transactionDate` historical FX rate to the new currency, and updates `defaultCurrencyAmount`, `appliedFxRate`, and `fxRateDate` atomically.
- **BYOK Gemini API Key Manager:** Stored exclusively in browser `localStorage` and forwarded per AI request via an HTTP header (`x-gemini-api-key`). Server-side routes fall back to `process.env.GEMINI_API_KEY` if the header is omitted. Includes a status badge indicating whether AI features are active or in graceful-degradation mode.
- **One-Click Sample Demo Data Seeder:** Inserts a curated multi-currency dataset spanning multiple months, categories, and currencies (`MYR`, `SGD`, `USD`, `JPY`, `EUR`, etc.) with exact historical FX rates so visitors and recruiters can evaluate the app immediately.

### (b) Multilingual Smart Transaction Entry, Preview-Edit-Confirm Flow & Full CRUD
- **Dual Input Modes:**
  1. **Manual Form:** `EXPENSE` / `INCOME`, amount, currency, `transactionDate`, category, description.
  2. **AI Multilingual Quick-Add:** Accepts natural-language text or microphone voice dictation via the Browser Web Speech API with a quick locale toggle (`EN` / `ZH` / `MS`) and graceful fallback message when the browser lacks speech recognition support.
- **Mandatory Preview-Edit-Confirm Loop:**
  - Submitting natural-language input **never** saves directly to PostgreSQL.
  - The API parses multilingual input using Gemini, normalizes `category` and `description` into English, retrieves the `transactionDate` historical FX rate, and returns a structured draft.
  - An interactive **Transaction Preview** displays every field, the exact `appliedFxRate` (and `effectiveDate` if weekend/holiday fallback occurred), and the converted Global Default Currency amount.
  - Editing any field (`originalAmount`, `originalCurrency`, `transactionDate`, etc.) live-recalculates the preview using `decimal.js` and refreshed FX rates when needed.
  - Records are persisted only when the user explicitly clicks **"Confirm & Save"**.
- **Transaction History & CRUD:** Searchable, filterable list (stacked cards on mobile, clean table on desktop) with inline Edit and Delete actions.

### (c) Universal Bank CSV Importer
- Upload any bank statement CSV via PapaParse.
- **AI Auto-Mapping (when key available):** Sends *only* the CSV column headers and the first 5 sample rows to Gemini to detect mappings for `Date`, `Description`, `Amount` (or split `Debit` / `Credit`), `Type`, and `Currency`.
- **Manual Fallback:** Full interactive column-mapping dropdowns available regardless of API key presence.
- **Review & Batch Import:**
  - Preview parsed rows with editable mappings/values.
  - Flag potential duplicates (matching `transactionDate`, `originalAmount`, `originalCurrency`, and normalized `description`).
  - Batch-import confirmed rows with server-side historical FX conversion and caching.

### (d) Historical FX Engine & Local Cache
- Looks up rates by `YYYY-MM-DD`, `baseCurrency`, and `targetCurrency`.
- **Identity Rule:** If `baseCurrency === targetCurrency`, returns rate `1` immediately.
- **Future Date Clamping:** Any `transactionDate` in the future is clamped to the latest available business-day rate.
- **Weekend/Holiday Fallback:** Queries Frankfurter API (`/YYYY-MM-DD?from=BASE&to=TARGET`), accepting the nearest prior business day's rate returned in the response's `date` field.
- **PostgreSQL Cache:** Checks `FxRateCache` first before making external HTTP requests; stores both `requestedDate` and `effectiveDate`.
- **Precision:** Uses `decimal.js` for all conversions and rounding (`2` decimal places for fiat display; higher precision for stored rates).

### (e) Multi-Period Financial Report & Analytics Graph with Ephemeral Currency Switcher
- **Period Filters:**
  - Monthly
  - Quarterly
  - Yearly
  - Custom Date Range (`Start Date` → `End Date`)
  - Automatically adapts chart X-axis granularity (daily/weekly/monthly).
- **Visualizations & KPIs:**
  - KPI Cards: Total Income, Total Expense, Net Balance (computed with `decimal.js`).
  - Category Breakdown chart & Income vs. Expense trend chart (Recharts).
- **Ephemeral Currency Switcher:**
  - Defaults to the Global Default Currency on page load.
  - Uses local React state (`useState`) to temporarily re-denomination the entire report (e.g., to `JPY`).
  - Dynamically recalculates each transaction using its exact `transactionDate` historical FX rate via a dedicated read-only report endpoint.
  - Never mutates the persisted Global Default Currency; navigating away resets the view.

### (f) Print-Ready Financial Statement
- One-click **Print / Export PDF** button invoking `window.print()`.
- Dedicated `@media print` CSS forces a crisp A4 desktop-width layout:
  - Hides sidebars, bottom nav bars, filter controls, and action buttons.
  - Displays report header (reporting period, reporting currency, generated date).
  - Preserves KPI summary cards, Recharts graphs, and itemized FX ledger table (`Date`, `Type`, `Category`, `Description`, `Original Amount`, `Historical Rate`, `Effective Rate Date`, `Converted Amount`).

### (g) Progressive Web App (PWA)
- Configure `manifest.json`, viewport/theme metadata, and crisp app icons in the final milestone so FinTrack can be installed on mobile and desktop devices.

## 5. Responsive Layout & UX Strategy
- **Desktop (`>= 768px`):** Fixed left sidebar navigation (`Dashboard`, `Transactions`, `Import CSV`, `Reports`, `Settings`) + top bar with Global Default Currency selector, BYOK status/button, and Demo Data action.
- **Mobile (`< 768px`):** Sticky compact top header + fixed bottom navigation bar + stacked transaction/KPI cards ensuring **zero horizontal overflow**.

## 6. Key API Routes (Planned)
- `GET / PATCH /api/settings` — Read/update Global Default Currency (triggers historical FX recalculation on change).
- `GET /api/fx` — Lookup historical FX rate with PostgreSQL caching and fallback rules.
- `GET / POST /api/transactions` — List and create transactions (`POST` validates and computes FX server-side).
- `GET / PATCH / DELETE /api/transactions/[id]` — Read, update, or delete a single transaction.
- `POST /api/ai/parse-transaction` — Parse multilingual voice/text input via Gemini + resolve historical FX preview (BYOK header with `.env` fallback).
- `POST /api/ai/map-csv` — Auto-detect bank CSV column mappings using headers + first 5 rows only.
- `POST /api/import/csv` — Batch-import validated CSV transactions with duplicate detection flags and FX conversion.
- `GET /api/reports` — Aggregate multi-period KPIs, chart series, and itemized ledger with optional ephemeral `?currency=` override.
- `POST /api/demo/seed` — Load curated multi-currency sample demo data.
