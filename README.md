# FinTrack
**Live Demo:** https://fintrack-lake-six.vercel.app/
> **Status:** **Production Live (Multi-User)** — All 7 core single-user milestones plus multi-user milestones (Neon PostgreSQL migrations, Better Auth, strict `userId` isolation, one-click Demo sandbox account, and BYOK sign-out cleanup) are deployed on `main` and verified on Neon `production`.

**FinTrack** is a high-precision, responsive **multi-currency personal finance tracking and reporting system** built as a Web App + Mobile PWA with **BYOK (Bring Your Own Key)** Gemini AI support.

Designed for both desktop and mobile workflows, FinTrack combines deterministic financial accounting (exact historical FX rates and arbitrary-precision decimal arithmetic) with pragmatic AI automation—while all core non-AI features remain fully functional without an API key.

---

## Key Engineering Highlights

- **Multi-User Auth & Strict Per-User Isolation**
  Built with Better Auth email/password sessions, route middleware, and API auth guards. Every transaction and setting is scoped strictly by `userId`. Shared Demo accounts run in an isolated sandbox and are blocked from calling server-side AI keys, while client-side BYOK keys in `localStorage` are cleared automatically on sign-out.
- **Multilingual Voice & Natural Language Entry**
  Type or dictate transactions in **any language** (with a quick `EN / ZH / MS` speech-locale toggle via the Web Speech API and graceful fallback when unsupported). Gemini parses the input, normalizes the category and description into clean English, and prepares a structured draft.
- **Mandatory Preview-Edit-Confirm Loop**
  Submitting natural-language input never writes blindly to the database. FinTrack resolves the exact `transactionDate` historical FX rate and presents an interactive preview showing parsed fields, the applied rate (plus effective rate date if weekend/holiday fallback occurred), and the converted Global Default Currency amount. Editing any field recalculates the preview live before the user clicks **Confirm & Save**.
- **Historical FX Engine & Dynamic Global Recalculation**
  Every transaction stores its immutable source-of-truth values (`originalAmount`, `originalCurrency`, `transactionDate`) alongside cached converted values (`defaultCurrencyAmount`, `appliedFxRate`, `fxRateDate`). Changing the Global Default Currency (e.g., `MYR → SGD`) triggers an atomic backend recalculation across the user's historical records using each transaction's exact transaction-date exchange rate. Rates are cached in PostgreSQL (Neon) with automatic weekend/holiday fallback to the nearest prior business day and future-date clamping.
- **Global Default vs. Ephemeral Report Currency Isolation**
  The Reports & Statements view defaults to the persisted Global Default Currency and offers an **ephemeral currency switcher** backed purely by React local state (`useState`). Users can inspect multi-period reports (`Monthly`, `Quarterly`, `Yearly`, `Custom`) in another currency (e.g., `JPY`) with dynamic historical per-transaction FX conversion without mutating global settings. Navigating away resets the report view to the Global Default Currency.
- **Universal Bank CSV Importer with AI Column Mapping**
  Upload CSV statements from any bank via PapaParse. When a Gemini API key is configured, only the headers and first 5 sample rows are sent to auto-detect column mappings (`Date`, `Description`, `Amount / Debit / Credit`, `Type`, `Currency`). Full manual column mapping, duplicate detection warnings, editable previews, and batch historical FX conversion are built in.
- **Graceful Degradation & One-Click Demo Mode**
  All core non-AI features—manual entry, historical FX conversion, multi-period charts, temporary currency overrides, manual CSV mapping, and PDF printing—work completely without a Gemini API key. A one-click **Try Demo Account** button lets visitors immediately explore a sandboxed account pre-seeded with realistic multi-currency reports (with **Reset Demo Data** to restore it anytime).
- **Arbitrary-Precision Arithmetic (`decimal.js`)**
  All monetary calculations, FX conversions, and report aggregations use `decimal.js` (never raw JavaScript floating-point math) to prevent rounding drift.
- **Responsive Mobile-First UI, PWA & A4 Print-Ready Statements**
  Desktop uses a persistent left sidebar; mobile screens (`< 768px`) switch to a bottom navigation bar and stacked cards with zero horizontal overflow. Dedicated `@media print` stylesheets force a clean A4 desktop-width financial statement (with header, period, reporting currency, KPIs, Recharts graphs, and itemized FX tables) regardless of the device triggering **Print / Save PDF**. Installable via Web App Manifest (`manifest.webmanifest`) and crisp vector icons.

---

## Tech Stack

- **Framework:** Next.js 15 (App Router) + TypeScript
- **Styling:** Tailwind CSS v4 (Mobile-First + `@media print` A4 stylesheet)
- **Database & ORM:** PostgreSQL (Neon) + Prisma ORM
- **Authentication:** Better Auth (email/password sessions + per-user `userId` isolation)
- **Precision Math:** `decimal.js`
- **Data Visualization:** Recharts
- **CSV Parsing:** PapaParse
- **Voice Input:** Browser Web Speech API (`EN / ZH / MS` toggle)
- **FX Rates:** Frankfurter Historical FX API (cached in Neon PostgreSQL)
- **AI Parsing:** Google Gemini API (`@google/genai`, BYOK via `localStorage` → `x-gemini-api-key` header, with `.env` fallback disabled for Demo accounts)
- **PWA:** Next.js `manifest.ts` + scalable SVG icons

---

## Local Setup & Quick Start

1. **Clone the repository:**
   ```bash
   git clone [https://github.com/desmond-liew/FinTrack.git](https://github.com/desmond-liew/FinTrack.git)
   cd FinTrack
   ```
2. **Install dependencies:**
   ```bash
   npm install
   ```
3. **Configure environment variables:**
   ```bash
   cp .env.example .env
   ```
   - `DATABASE_URL` — your Neon PostgreSQL pooled connection string (`-pooler` endpoint).
   - `DIRECT_URL` — your Neon PostgreSQL direct (non-pooled) connection string required by Prisma Migrate.
   - `BETTER_AUTH_SECRET` & `BETTER_AUTH_URL` — required for Better Auth sessions (set `BETTER_AUTH_URL=http://localhost:3000` locally).
   - `DEMO_USER_EMAIL` & `DEMO_USER_PASSWORD` — required to seed and enable the one-click Demo sandbox account (`ADMIN_EMAIL` / `ADMIN_PASSWORD` are only needed if running `backfill-admin-owner.ts` on a legacy single-user database).
   - `GEMINI_API_KEY` — *(optional)* server-side fallback key; you can also supply a key anytime in the UI via **Add AI Key** (stored only in browser `localStorage`).
4. **Generate Prisma client, apply migrations, and (optionally) seed the Demo account:**
   ```bash
   npx prisma generate
   npx prisma migrate dev
   node prisma/scripts/seed-demo-user.ts
   ```
5. **Run the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Feature Walkthrough & Demo Guide

1. **One-Click Demo Account or Sign Up (No API Key Required)**
   From `/login`, click **Try Demo Account** to enter a sandboxed account pre-seeded with realistic multi-currency transactions across multiple months (`MYR`, `SGD`, `USD`, `JPY`, `EUR`, etc.) and exact historical FX rates (use **Reset Demo Data** anytime to restore it), or create your own isolated account via **Sign Up**.
2. **Global Default Currency Recalculation**
   Use the currency selector in the top-right header (e.g., switch `MYR → SGD`). Every transaction belonging to your account is atomically recalculated using its exact `transactionDate` historical FX rate.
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

## Deploying to Vercel + Neon PostgreSQL

FinTrack uses **Neon PostgreSQL** with Prisma ORM for persistent cloud storage and supports Neon database branching for safe preview deployments and migrations.

1. **Ensure Prisma datasource uses pooled and direct URLs:**
   In `prisma/schema.prisma`, configure both `url` (pooled) and `directUrl` (non-pooled for migrations):
   ```prisma
   datasource db {
     provider  = "postgresql"
     url       = env("DATABASE_URL")
     directUrl = env("DIRECT_URL")
   }
   ```
2. **Provision a Neon PostgreSQL database** and copy both the pooled connection string (`DATABASE_URL`) and the direct connection string (`DIRECT_URL`).
3. **Set environment variables in Vercel Project Settings (separating Preview vs. Production):**
   - **Preview:** MUST point `DATABASE_URL` and `DIRECT_URL` to your Neon **`dev`** branch (never `production`), with its own `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `DEMO_USER_EMAIL`, and `DEMO_USER_PASSWORD`.
   - **Production:** Point `DATABASE_URL` and `DIRECT_URL` to your Neon **`production`** branch, with separate Production values for `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` (your production `https://` domain, no trailing slash), `DEMO_USER_EMAIL`, and `DEMO_USER_PASSWORD` for authentication and the server-side `POST /api/demo/login` sandbox (see `.env.example`; never expose demo passwords via `NEXT_PUBLIC_*`).
   - `GEMINI_API_KEY` — *(optional)* server-side fallback key; blocked for shared Demo accounts so visitors bring their own key via the UI or use manual mode.
4. **Run migrations safely:**
   - **Fresh empty database:** run `npx prisma migrate deploy`.
   - **Upgrading an existing non-empty single-user database:** follow [`prisma/migrations/MIGRATION_RUNBOOK.md`](prisma/migrations/MIGRATION_RUNBOOK.md) strictly (`0 -> 1 -> backfill-admin-owner.ts -> 2`); do **not** skip `backfill-admin-owner.ts` between migration `1` and migration `2`.

   After schema verification completes, seed the shared Demo account (using credentials matching the target environment):
   ```bash
   node prisma/scripts/seed-demo-user.ts
   ```
   *(Vercel builds run `prisma generate && next build` automatically from `package.json`, ensuring a fresh Prisma Client even with warm build caches.)*
5. **Deploy:**
   Push to `main` (or run `vercel --prod`). Vercel will build and serve FinTrack along with `/manifest.webmanifest`.

---

## Security & Privacy

- API keys are never hardcoded or committed. Users can supply their own Gemini API key in the browser (`localStorage`), forwarded per request via `x-gemini-api-key`, with an optional server-side `.env` fallback (disabled for Demo accounts).
- All protected routes and API endpoints verify sessions via Better Auth and enforce strict per-user `userId` scoping.
- Demo credentials stay strictly server-side (`DEMO_USER_EMAIL` / `DEMO_USER_PASSWORD`, never `NEXT_PUBLIC_*`), Demo accounts cannot consume the server-side `GEMINI_API_KEY`, and browser-stored BYOK keys are cleared on sign-out.
- Environment files (`.env*`), local database files (`*.db`, `*.sqlite`), and personal CSV exports (`data/`) are excluded via `.gitignore`.
- During AI CSV auto-mapping, only headers and the first 5 sample rows are transmitted to Gemini—never the entire statement.

---

## License

MIT
