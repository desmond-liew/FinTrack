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

---

## Public Multi-user Upgrade (Neon PostgreSQL + Better Auth)

> **Phase 1 Scope:** Email/password auth with database-backed sessions, strict per-user data isolation, one-click Demo account, and BYOK sign-out cleanup.
> **Deferred to Phase 2:** Email verification, password reset (Resend/SMTP), and login rate limiting (Redis/Upstash).

### Multi-User Milestone 1: Docs Sync, PostgreSQL Migration Baseline & Multi-User Schema
- [x] Sync outdated SQLite references in `README.md`, `SPEC.md`, `TODO.md`, and `.agent/rules/project-rules.md` to Neon PostgreSQL + Prisma.
- [x] Expand `.env.example` with `DATABASE_URL`, `DIRECT_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `DEMO_USER_EMAIL`, and `DEMO_USER_PASSWORD` placeholders.
- [x] Add `directUrl = env("DIRECT_URL")` to `prisma/schema.prisma`.
- [x] Run read-only inspection SQL on the Neon test branch (`dev`) to verify `_prisma_migrations`, existing tables, indexes, and row counts.
- [x] Align PostgreSQL baseline migration (replace legacy SQLite migration history) and resolve baseline on the Neon test branch.
- [x] Apply Expand migration: add `User`, `Session`, `Account`, `Verification`, `UserSetting`, and nullable `Transaction.userId` (keeping `FxRateCache` global).
- [x] Run idempotent admin backfill script (`better-auth` password hashing via `ADMIN_EMAIL` / `ADMIN_PASSWORD`) to assign legacy transactions and `defaultCurrency` to the designated admin account.
- [x] Apply Contract migration: alter `Transaction.userId` to `NOT NULL` after verifying zero null rows.
- [x] **Verify:** `prisma validate`, `prisma generate`, and `prisma migrate status` pass on the Neon test branch with zero data loss.

### Multi-User Milestone 2: Better Auth Core Loop
- [x] Install and configure `better-auth` with `prismaAdapter(prisma, { provider: "postgresql" })`, email/password auth, and database-backed sessions.
- [x] Add `/api/auth/[...all]` route handler, server-side `requireAuth()` helper, and auth client utility.
- [x] Build responsive Sign In / Sign Up pages and navigation session controls (with Sign Out).
- [x] Add route protection redirecting unauthenticated visitors to Sign In while keeping public assets and auth routes accessible.
- [x] **Verify:** Sign up, sign in, session persistence across reloads, and sign out work end-to-end on Neon `dev` branch.

### Multi-User Milestone 3: API Auth Guards, `userId` Data Isolation & `UserSetting` Migration
- [x] Refactor `src/lib/fx.ts` so `getDefaultCurrency(userId)` and `recalculateAllTransactions(currency, userId)` operate strictly on `UserSetting` and caller-owned transactions.
- [x] Require authentication and enforce `userId` scoping across all 9 API routes (`transactions`, `transactions/[id]`, `settings`, `demo/seed`, `import/csv`, `reports`, `ai/parse-transaction`, `ai/map-csv`, `fx`).
- [x] Update `AppContext.tsx` and client views to handle auth state, per-user settings, and `401` redirects cleanly.
- [x] **Verify:** Cross-user access checks return `401`/`404`, global recalculation affects only the active user, and `FxRateCache` remains shared.

### Multi-User Milestone 4: One-Click Demo Account, BYOK Sign-Out Cleanup & Build Fix
- [x] Add idempotent `prisma/scripts/seed-demo-user.ts` (uses `better-auth/crypto` `hashPassword()` / `verifyPassword()`, sets `role: "USER"`, `isDemo: true`, `UserSetting(defaultCurrency: "MYR")`, and seeds multi-currency sample transactions).
- [x] Implement `POST /api/demo/login` using server-side `DEMO_USER_EMAIL` / `DEMO_USER_PASSWORD` with exact Origin/CSRF validation and `Set-Cookie` forwarding (never exposed to client).
- [x] Add **Try Demo Account** on `/login`, **Demo Mode** banner + **Reset Demo Data** in `AppShell`, sensitive auth route blocking (`403` for `isDemo`), and server `GEMINI_API_KEY` quota blocking (`403` when `isDemo && keySource === "env"`).
- [x] Add `clearClientSessionState()` / `resetClientSessionState()` to clear `localStorage["fintrack_gemini_api_key"]` and in-memory state on sign-out (in `finally`) and before switching to Demo.
- [x] Fix Vercel build by updating `package.json` `"build"` to `"prisma generate && next build"`.
- [x] Sync `MIGRATION_RUNBOOK.md`, `README.md`, `.env.example`, and `settings/page.tsx` docs/copy (Preview → Neon `dev` branch, strict `0 -> 1 -> backfill -> 2` rollout sequence).
- [x] **Verify:** Idempotent double-run of `seed-demo-user.ts`, `tsc --noEmit`, `npm run build`, and end-to-end Demo/isolation/cleanup checks on Neon `dev`.
