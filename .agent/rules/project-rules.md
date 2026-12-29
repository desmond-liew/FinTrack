# FinTrack Project Rules

These rules govern all design, implementation, documentation, and version-control decisions in this repository.

## 1. Workflow & Code Quality
- Always propose an implementation plan before modifying files; keep changes small, cohesive, and modular.
- Write **all** project files, code comments, documentation, UI copy, and Git commit messages in clear, standard **English**.
- After completing and verifying each milestone in `TODO.md`, run `git add`, `git commit` (with a clear English message), and `git push -u origin main`.
- If the same error fails to resolve after **2 attempts**, stop and report the blocker to the user rather than looping.

## 2. Strict Currency & Historical FX Architecture
1. **Single Source of Truth:** Every transaction must store:
   - `type` (`EXPENSE` | `INCOME`)
   - `originalAmount`
   - `originalCurrency`
   - `transactionDate`
   - `category`
   - `description`
   - `defaultCurrencyAmount`
   - `appliedFxRate`
2. **Multilingual Voice & Text Entry + Mandatory Preview-Edit-Confirm Flow:**
   - Support typing or speaking (via the browser Web Speech API with a quick speech-locale toggle: `EN` / `ZH` / `MS`, and graceful fallback if unsupported) in **any language**.
   - Pressing Enter/Submit must **never** save directly to the database.
   - Instead, Gemini parses the multilingual input (normalizing `category` and clean `description` into English), fetches the historical FX rate for `transactionDate`, and renders an interactive **Transaction Preview** displaying all parsed fields, the exact historical FX rate, and the converted Global Default Currency amount.
   - Users can edit any field in this preview (which automatically recalculates and updates the preview) and must explicitly click **"Confirm & Save"** to persist the record.
3. **Global Default Currency & Recalculation:**
   - Users select and persist a Global Default Currency (e.g., `MYR`) via a top-right header selector.
   - When the user changes the Global Default Currency (e.g., from `MYR` to `SGD`), the backend must automatically recalculate `defaultCurrencyAmount` and `appliedFxRate` for all existing transactions using each transaction's exact `transactionDate` historical FX rate.
4. **Weekend / Holiday FX Fallback:**
   - When querying historical rates (e.g., via Frankfurter API), gracefully accept the nearest prior business day's rate if the transaction occurred on a weekend or holiday.
   - Clamp future dates to the latest available business-day rate.
   - Cache all fetched FX rates in PostgreSQL (Neon) to minimize external requests and ensure determinism.
5. **Temporary Report Currency Override:**
   - The Financial Report & Graph page initially defaults to the Global Default Currency.
   - Users may temporarily switch the report currency (e.g., to `JPY`) via React local state (`useState`)—**never** mutating the persisted Global Default Currency.
   - All charts and report tables dynamically recalculate each transaction using its exact `transactionDate` historical FX rate.
   - Navigating away from the report page resets the temporary currency override.
6. **Financial Precision:**
   - Never use native JavaScript floating-point math (`+`, `-`, `*`, `/` on `number`) for monetary calculations or FX conversions.
   - Always use `decimal.js` (and Prisma `Decimal` / string-serialized decimals where appropriate).

## 3. Graceful Degradation & Demo Mode
- All core non-AI features (manual entry, historical FX conversion, multi-period charts, temporary currency override, CSV manual column mapping, PDF printing) must work **100%** without a Gemini API key.
- Provide a one-click **"Load Sample Demo Data"** button so visitors and recruiters can immediately test multi-currency workflows and reports.

## 4. Responsive UI & Print-Ready Reporting
- **Strict Mobile-First Responsive UI (Tailwind CSS):**
  - Desktop screens (`>= 768px`) use a left navigation sidebar.
  - Mobile screens (`< 768px`) switch to a bottom navigation bar and stacked cards with **zero horizontal overflow**.
- **Print-Ready Reporting:**
  - Include `@media print` CSS rules forcing a clean A4 desktop-width statement layout (hiding navigation bars, sidebars, and interactive buttons while preserving charts and itemized FX tables) regardless of whether printing is triggered from desktop or mobile.

## 5. Security & BYOK Policy
- Never hardcode any API keys or secrets in source code.
- Support BYOK (`localStorage` → request header such as `x-gemini-api-key`) with server-side `.env` fallback (`process.env.GEMINI_API_KEY`).
- For AI CSV column mapping, send only CSV headers and the first 5 sample rows—never upload entire bank statements to the LLM.
