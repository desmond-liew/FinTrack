# FinTrack

**FinTrack** is a high-precision, responsive **multi-currency personal finance tracking and reporting system** built as a Web App + Mobile PWA with **BYOK (Bring Your Own Key)** Gemini AI support.

Designed for both desktop and mobile workflows, FinTrack combines deterministic financial accounting (exact historical FX rates and arbitrary-precision decimal arithmetic) with pragmatic AI automation—while remaining 100% functional without an API key.

---

## Key Engineering Highlights

- **Multilingual Voice & Natural Language Entry**
  Type or dictate transactions in **any language** (with a quick `EN / ZH / MS` speech-locale toggle via the Web Speech API and graceful fallback when unsupported). Gemini parses the input, normalizes the category and description into clean English, and prepares a structured draft.
- **Mandatory Preview-Edit-Confirm Loop**
  Submitting natural-language input never writes blindly to the database. FinTrack resolves the exact `transactionDate` historical FX rate and presents an interactive preview showing parsed fields, the applied rate, and the converted Global Default Currency amount. Editing any field recalculates the preview live before the user clicks **Confirm & Save**.
- **Historical FX Engine & Dynamic Global Recalculation**
  Every transaction stores its immutable source-of-truth values (`originalAmount`, `originalCurrency`, `transactionDate`) alongside cached converted values (`defaultCurrencyAmount`, `appliedFxRate`). Changing the Global Default Currency (e.g., `MYR → SGD`) triggers a backend recalculation across all historical records using each transaction's exact transaction-date exchange rate. Rates are cached locally in SQLite with automatic weekend/holiday fallback to the nearest prior business day.
- **Global Default vs. Ephemeral Report Currency Isolation**
  The Analytics & Reports view defaults to the persisted Global Default Currency and offers an **ephemeral currency switcher** backed purely by React local state (`useState`). Users can inspect reports in another currency (e.g., `JPY`) with historical per-transaction FX conversion without mutating global settings. Navigating away resets the report view to the Global Default Currency.
- **Universal Bank CSV Importer with AI Column Mapping**
  Upload CSV statements from any bank. When a Gemini API key is configured, only the headers and first 5 sample rows are sent to auto-detect column mappings (`Date`, `Description`, `Amount / Debit / Credit`, `Type`, `Currency`). Full manual column mapping, duplicate detection warnings, editable previews, and batch historical FX conversion are built in.
- **Graceful Degradation & One-Click Demo Mode**
  All core non-AI features—manual entry, historical FX conversion, multi-period charts, temporary currency overrides, manual CSV mapping, and PDF printing—work completely without a Gemini API key. A one-click **Load Sample Demo Data** button lets reviewers immediately explore realistic multi-currency reports.
- **Arbitrary-Precision Arithmetic (`decimal.js`)**
  All monetary calculations, FX conversions, and report aggregations use `decimal.js` (never raw JavaScript floating-point math) to prevent rounding drift.
- **Responsive Mobile-First UI & A4 Print-Ready Statements**
  Desktop uses a persistent left sidebar; mobile screens (`< 768px`) switch to a bottom navigation bar and stacked cards with zero horizontal overflow. Dedicated `@media print` stylesheets render a clean A4 desktop-width financial statement (with KPIs, charts, and itemized FX tables) regardless of the device triggering print/PDF export.

---

## Tech Stack

- **Framework:** Next.js (App Router) + TypeScript
- **Styling:** Tailwind CSS (Mobile-First + Print CSS)
- **Database & ORM:** SQLite + Prisma
- **Precision Math:** `decimal.js`
- **Data Visualization:** Recharts
- **CSV Parsing:** PapaParse
- **Voice Input:** Browser Web Speech API (`EN / ZH / MS` toggle)
- **FX Rates:** Frankfurter Historical FX API (cached in SQLite)
- **AI Parsing:** Google Gemini API (BYOK via `localStorage` → request header, with `.env` fallback)
- **PWA:** Web App Manifest (`manifest.json`) & app icons

---

## Getting Started (Planned)

> **Status:** Repository initialized — architecture specification and milestone roadmap completed. Implementation begins at Milestone 1 in [`TODO.md`](./TODO.md).

1. Clone the repository:
   ```bash
   git clone https://github.com/desmond-liew/FinTrack.git
   cd FinTrack
   ```
2. Copy the environment template (optional — BYOK is also supported directly in the UI):
   ```bash
   cp .env.example .env.local
   ```
3. Follow the milestones in [`TODO.md`](./TODO.md) and architecture details in [`SPEC.md`](./SPEC.md).

---

## Security & Privacy

- API keys are never hardcoded or committed. Users can supply their own Gemini API key in the browser (`localStorage`), forwarded per request via HTTP header, with an optional server-side `.env` fallback.
- Local SQLite databases (`*.db`, `*.sqlite`), environment files (`.env*`), and personal CSV exports (`data/`) are excluded via `.gitignore`.
- During AI CSV auto-mapping, only headers and the first 5 sample rows are transmitted to Gemini—never the entire statement.

---

## License

MIT
