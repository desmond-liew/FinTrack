# FinTrack — Implementation Roadmap (`TODO.md`)

Each milestone is designed to be independently runnable, verifiable, committed, and pushed to `origin main`.

---

## Milestone 1: Project Scaffolding, Database Schema & Responsive Shell
- [x] Bootstrap Next.js (App Router) + TypeScript + Tailwind CSS in the repository root.
- [x] Install core dependencies (`prisma`, `@prisma/client`, `decimal.js`, `recharts`, `papaparse`, `lucide-react`, `@google/genai` or `@google/generative-ai`, `zod`).
- [x] Configure Prisma with SQLite and create the schema (`AppSetting`, `Transaction`, `FxRateCache`).
- [x] Run initial Prisma migration and generate Prisma client.
- [x] Build the mobile-first responsive shell: left sidebar on desktop (`>= 768px`), bottom navigation bar on mobile (`< 768px`), zero horizontal overflow.
- [x] Add placeholder routes (`Dashboard`, `Transactions`, `Import CSV`, `Reports`, `Settings`).
- [x] **Verify:** `npm run build` passes and layout responds cleanly at desktop and mobile viewports.

## Milestone 2: Historical FX Engine, Decimal Utilities & Global Settings
- [x] Implement `decimal.js` financial math helper library (rounding, FX conversion, safe parsing/formatting).
- [x] Implement the Historical FX Engine (`YYYY-MM-DD` lookup via Frankfurter API, identity rule, future-date clamping, weekend/holiday fallback, SQLite caching in `FxRateCache`).
- [x] Build `/api/fx` and `/api/settings` endpoints (default Global Default Currency: `MYR`).
- [x] Implement atomic backend recalculation of all transactions when the Global Default Currency changes.
- [x] Build the top-right Global Default Currency selector and BYOK Gemini API Key Manager modal (`localStorage` → `x-gemini-api-key` header, `.env` fallback status indicator).
- [x] **Verify:** Unit/API checks confirm cached FX lookups, weekend fallback, future-date clamping, and accurate `decimal.js` recalculation.

## Milestone 3: Manual Transaction CRUD & One-Click Sample Demo Data
- [x] Build `/api/transactions` (`GET`, `POST`) and `/api/transactions/[id]` (`GET`, `PATCH`, `DELETE`) with server-side FX resolution and Zod validation.
- [x] Build the Manual Transaction Entry form (`EXPENSE` / `INCOME`, currency, amount, date, category, description) with live preview.
- [x] Build the Transaction History view (clean table on desktop, stacked cards on mobile) with inline Edit and Delete controls.
- [x] Build `/api/demo/seed` and the one-click **"Load Sample Demo Data"** button featuring realistic multi-currency records across multiple months.
- [x] **Verify:** Create, edit, delete transactions and load demo data without any Gemini API key; confirm switching Global Default Currency recalculates all rows accurately.

## Milestone 4: Multilingual AI Smart Entry (Voice + Text) & Preview-Edit-Confirm Loop
- [x] Build `/api/ai/parse-transaction` using Gemini (BYOK header with `.env` fallback) to parse any-language input into structured English-normalized fields and fetch the exact `transactionDate` historical FX rate.
- [x] Build the AI Quick-Add bar with keyboard input and Browser Web Speech API microphone dictation (`EN` / `ZH` / `MS` locale toggle + graceful fallback when unsupported).
- [x] Build the mandatory interactive **Transaction Preview** modal/card: never save on Enter; display all parsed fields, exact historical FX rate (plus effective rate date if fallback occurred), and converted default-currency amount.
- [x] Support live editing of any preview field with automatic FX recalculation before clicking **"Confirm & Save"**.
- [x] **Verify:** Test EN/ZH/MS inputs, confirm Enter opens preview (does not write to DB), verify edits recalculate live, and verify graceful degradation when no API key is set.

## Milestone 5: Universal Bank CSV Importer (AI Auto-Mapping & Manual Fallback)
- [x] Integrate PapaParse file upload and column inspection UI.
- [x] Build `/api/ai/map-csv` sending *only* CSV headers and the first 5 sample rows to Gemini to suggest column mappings (`Date`, `Description`, `Amount / Debit / Credit`, `Type`, `Currency`).
- [x] Build full manual column-mapping dropdowns so importing works 100% without a Gemini API key.
- [x] Implement duplicate detection warnings, editable import preview table, and `/api/import/csv` batch import with historical FX conversion.
- [x] **Verify:** Import multi-format sample CSVs using both AI auto-mapping and manual mapping; confirm duplicate warnings and exact FX conversion.

## Milestone 6: Multi-Period Reports, Analytics Graphs & Ephemeral Currency Switcher
- [x] Build `/api/reports` with period filtering (`Monthly`, `Quarterly`, `Yearly`, `Custom Date Range`) and optional read-only `?currency=` override using exact `transactionDate` historical FX rates.
- [x] Build the Reports page with adaptive chart granularity (Recharts category breakdown + income/expense trend charts) and `decimal.js` KPI cards (`Total Income`, `Total Expense`, `Net Balance`).
- [x] Add the **Ephemeral Report Currency Switcher** backed strictly by React local state (`useState`) that never mutates the Global Default Currency and resets upon navigating away.
- [x] **Verify:** Switch periods and report currency (e.g., `MYR → JPY`), verify charts and KPIs update accurately, and confirm navigating away resets to the Global Default Currency.

## Milestone 7: Print-Ready A4 Statements, PWA Configuration & Final Polish
- [x] Implement `@media print` CSS forcing a clean A4 desktop-width financial statement layout (hiding navigation/buttons while preserving period header, reporting currency, KPIs, charts, and itemized FX ledger table).
- [x] Add one-click **"Print / Export PDF"** button on the Reports page.
- [x] Configure PWA `manifest.json` (`src/app/manifest.ts`), theme/viewport metadata, and crisp SVG app icons (`public/icon.svg`, `public/icon-maskable.svg`).
- [x] Perform end-to-end QA across desktop, mobile (checking zero horizontal overflow), no-key graceful degradation, and print preview.
- [x] Update `README.md` with final setup instructions, feature demo guide, and Vercel + Cloud Postgres deployment guide.
- [x] **Verify:** `npm run build` succeeds cleanly with zero TypeScript/lint errors; PWA manifest validates; A4 print preview renders cleanly from both desktop and mobile viewports.
