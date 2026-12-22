# FinTrack
**Live Demo:** https://fintrack-lake-six.vercel.app/
> **Status:** **Completed** — All 7 implementation milestones are finished and verified (`next build` passes with zero errors).

**FinTrack** is a high-precision, responsive **multi-currency personal finance tracking and reporting system** built as a Web App + Mobile PWA with **BYOK (Bring Your Own Key)** Gemini AI support.

Designed for both desktop and mobile workflows, FinTrack combines deterministic financial accounting (exact historical FX rates and arbitrary-precision decimal arithmetic) with pragmatic AI automation—while remaining **100% functional without an API key**.

---

## Key Engineering Highlights

- **Multilingual Voice & Natural Language Entry**
  Type or dictate transactions in **any language** (with a quick `EN / ZH / MS` speech-locale toggle via the Web Speech API and graceful fallback when unsupported). Gemini parses the input, normalizes the category and description into clean English, and prepares a structured draft.
- **Mandatory Preview-Edit-Confirm Loop**
  Submitting natural-language input never writes blindly to the database. FinTrack resolves the exact `transactionDate` historical FX rate and presents an interactive preview showing parsed fields, the applied rate (plus effective rate date if weekend/holiday fallback occurred), and the converted Global Default Currency amount. Editing any field recalculates the preview live before the user clicks **Confirm & Save**.
- **Historical FX Engine & Dynamic Global Recalculation**
  Every transaction stores its immutable source-of-truth values (`originalAmount`, `originalCurrency`, `transactionDate`) alongside cached converted values (`defaultCurrencyAmount`, `appliedFxRate`, `fxRateDate`). Changing the Global Default Currency (e.g., `MYR → SGD`) triggers an atomic backend recalculation across all historical records using each transaction's exact transaction-date exchange rate. Rates are cached locally in SQLite with automatic weekend/holiday fallback to the nearest prior business day and future-date clamping.
- **Global Default vs. Ephemeral Report Currency Isolation**
  The Reports & Statements view defaults to the persisted Global Default Currency and offers an **ephemeral currency switcher** backed purely by React local state (`useState`). Users can inspect multi-period reports (`Monthly`, `Quarterly`, `Yearly`, `Custom`) in another currency (e.g., `JPY`) with dynamic historical per-transaction FX conversion without mutating global settings. Navigating away resets the report view to the Global Default Currency.
- **Universal Bank CSV Importer with AI Column Mapping**
  Upload CSV statements from any bank via PapaParse. When a Gemini API key is configured, only the headers and first 5 sample rows are sent to auto-detect column mappings (`Date`, `Description`, `Amount / Debit / Credit`, `Type`, `Currency`). Full manual column mapping, duplicate detection warnings, editable previews, and batch historical FX conversion are built in.
- **Graceful Degradation & One-Click Demo Mode**
  All core non-AI features—manual entry, historical FX conversion, multi-period charts, temporary currency overrides, manual CSV mapping, and PDF printing—work completely without a Gemini API key. A one-click **Load Sample Demo Data** button lets reviewers immediately explore realistic multi-currency reports.
- **Arbitrary-Precision Arithmetic (`decimal.js`)**
  All monetary calculations, FX conversions, and report aggregations use `decimal.js` (never raw JavaScript floating-point math) to prevent rounding drift.
- **Responsive Mobile-First UI, PWA & A4 Print-Ready Statements**
  Desktop uses a persistent left sidebar; mobile screens (`< 768px`) switch to a bottom navigation bar and stacked cards with zero horizontal overflow. Dedicated `@media print` stylesheets force a clean A4 desktop-width financial statement (with header, period, reporting currency, KPIs, Recharts graphs, and itemized FX tables) regardless of the device triggering **Print / Save PDF**. Installable via Web App Manifest (`manifest.webmanifest`) and crisp vector icons.

---

## Tech Stack

- **Framework:** Next.js 15 (App Router) + TypeScript
- **Styling:** Tailwind CSS v4 (Mobile-First + `@media print` A4 stylesheet)
- **Database & ORM:** PostgreSQL (Neon) + Prisma ORM (easily switchable to Postgres for cloud deployment)
- **Precision Math:** `decimal.js`
- **Data Visualization:** Recharts
- **CSV Parsing:** PapaParse
- **Voice Input:** Browser Web Speech API (`EN / ZH / MS` toggle)
- **FX Rates:** Frankfurter Historical FX API (cached locally in SQLite)
- **AI Parsing:** Google Gemini API (`@google/genai`, BYOK via `localStorage` → `x-gemini-api-key` header, with `.env` fallback)
- **PWA:** Next.js `manifest.ts` + scalable SVG icons

---

## Local Setup & Quick Start

1. **Clone the repository:**
   ```bash
   git clone https://github.com/desmond-liew/FinTrack.git
   cd FinTrack
   ```
2. **Install dependencies:**
   ```bash
   npm install
   ```
3. **Configure environment variables (optional):**
   ```bash
   cp .env.example .env.local
   ```
   - `DATABASE_URL` defaults to SQLite (`file:./dev.db`).
   - `GEMINI_API_KEY` is optional—you can supply a key anytime in the UI via **Add AI Key** (stored only in browser `localStorage`).
4. **Generate Prisma client & apply migrations:**
   ```bash
   npx prisma generate
   npx prisma migrate dev
   ```
5. **Run the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Feature Walkthrough & Demo Guide

1. **Load Sample Multi-Currency Data (No API Key Required)**
   On the **Dashboard** (or **Settings**), click **Load Sample Demo Data** to populate realistic multi-currency transactions across multiple months (`MYR`, `SGD`, `USD`, `JPY`, `EUR`, etc.) with exact historical FX rates.
2. **Global Default Currency Recalculation**
   Use the currency selector in the top-right header (e.g., switch `MYR → SGD`). Every transaction in the database is atomically recalculated using its exact `transactionDate` historical FX rate.
3. **Manual & AI Multilingual Entry**
   Visit **Transactions** to add records manually or use **AI Quick-Add** (keyboard or Web Speech API dictation in `EN / ZH / MS`). Pressing Enter/Submit opens an interactive **Transaction Preview**—edit any field to recalculate live, then click **Confirm & Save**.
4. **Universal Bank CSV Import**
   Visit **Import CSV** to upload any bank statement CSV. Use **AI Auto-Map** (sends only headers + first 5 rows) or manual dropdowns, review duplicate warnings, and batch import with server-side historical FX conversion.
5. **Multi-Period Reports & Ephemeral Currency Switcher**
   Visit **Reports** to switch between **Monthly**, **Quarterly**, **Yearly**, and **Custom Date Range** views (chart granularity adapts automatically). Use **Report Currency (Temporary)** (e.g., switch to `JPY`) to preview historical conversions purely in local React state—global settings remain untouched, and navigating away resets the view automatically.
6. **Print / Save A4 PDF Statement**
   On **Reports**, click **Print / Save PDF**. The `@media print` stylesheet hides navigation and controls, producing a clean A4 desktop-width statement with header, reporting period, currency notice, KPIs, Recharts charts, and an itemized FX ledger table.
7. **Install as a Mobile PWA**
   Open the app in Chrome (Android) or Safari (iOS) and select **Add to Home Screen** to install FinTrack with standalone display mode and vector app icons.

---

## Deploying to Vercel + Cloud Postgres

SQLite is ideal for local development, but Vercel serverless functions require a persistent cloud database such as **Vercel Postgres / Neon / Supabase Postgres**.

1. **Switch Prisma provider to PostgreSQL:**
   In `prisma/schema.prisma`, change the datasource provider:
   ```prisma
   datasource db {
     provider = "postgresql"
     url      = env("DATABASE_URL")
   }
   ```
2. **Provision a Cloud Postgres database** (e.g., Neon, Supabase, or Vercel Postgres) and copy its connection string.
3. **Set environment variables in Vercel Project Settings:**
   - `DATABASE_URL` — your Postgres connection string (use a pooled URL for serverless runtimes if available)
   - `GEMINI_API_KEY` — *(optional)* server-side fallback key; users can still bring their own key via the UI
4. **Update build command (recommended):**
   Set the Vercel build command to:
   ```bash
   npx prisma generate && npx prisma db push && next build
   ```
   *(Or run `npx prisma migrate deploy` against the production database after generating PostgreSQL migrations.)*
5. **Deploy:**
   Push to `main` (or run `vercel --prod`). Vercel will build and serve FinTrack along with `/manifest.webmanifest`.

---

## Security & Privacy

- API keys are never hardcoded or committed. Users can supply their own Gemini API key in the browser (`localStorage`), forwarded per request via `x-gemini-api-key`, with an optional server-side `.env` fallback.
- Local SQLite databases (`*.db`, `*.sqlite`), environment files (`.env*`), and personal CSV exports (`data/`) are excluded via `.gitignore`.
- During AI CSV auto-mapping, only headers and the first 5 sample rows are transmitted to Gemini—never the entire statement.

---

## License

MIT
