# FinTrack Production Migration Runbook (Single-User -> Multi-User)

> **CRITICAL WARNING:** Do **NOT** run `prisma migrate deploy` across migrations `1` and `2` in a single unpaused command against a non-empty production database.
> If `Transaction` contains legacy rows without a `userId`, migration `2_require_transaction_user_id` will **fail** (or violate data ownership invariants) unless `backfill-admin-owner.ts` is executed **between** migration `1` and migration `2`.

## Required Production Rollout Sequence (`0 -> 1 -> backfill -> 2`)

Ensure `DATABASE_URL` (pooled), `DIRECT_URL` (non-pooled), `ADMIN_EMAIL`, and `ADMIN_PASSWORD` point to the target database (test on a Neon branch first).

### Step 0: Verify & Mark Baseline Applied (One-Time Only)
Before applying any new migrations on an existing production database that was originally initialized with `prisma db push` (no `_prisma_migrations` table):

1. Run read-only SQL checks to confirm `AppSetting`, `Transaction`, and `FxRateCache` match `0_init_baseline/migration.sql` and `_prisma_migrations` does not exist.
2. Mark the baseline as already applied (no tables are modified or dropped):
   ```bash
   npx prisma migrate resolve --applied 0_init_baseline
   ```

### Step 1: Apply Expand Migration (`1_add_auth_and_multiuser`)
Applies Better Auth tables (`user`, `session`, `account`, `verification`), `UserSetting`, and adds a **nullable** `Transaction.userId` column with FK + index.

Apply **only** migration `1` (do not jump to `2` yet). If running in a directory that already contains migration `2`, temporarily apply migration `1`'s SQL explicitly and mark it applied, OR execute step-by-step from the commit/tag containing only `0` and `1`:

```bash
# Preferred (from the SQL file directly via psql / Neon SQL Editor), then mark applied:
psql "$DIRECT_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/1_add_auth_and_multiuser/migration.sql
npx prisma migrate resolve --applied 1_add_auth_and_multiuser
```

### Step 2: Run Idempotent Admin Backfill Script
Assigns all legacy `Transaction` rows (`WHERE "userId" IS NULL`) and the legacy `AppSetting` (`defaultCurrency`) to the designated admin account. Never assigns legacy data to a random first-registered user.

Uses `better-auth/crypto` official `hashPassword()` and parameterized native SQL (`$executeRaw` / `$queryRaw`) so it stays compatible with the final `NOT NULL` schema.

```bash
node prisma/scripts/backfill-admin-owner.ts
```

Verify zero orphaned rows remain before proceeding:
```sql
SELECT COUNT(*)::int AS null_user_count FROM "Transaction" WHERE "userId" IS NULL;
-- Must return: 0
```

### Step 3: Apply Contract Migration (`2_require_transaction_user_id`)
Enforces `NOT NULL` on `Transaction.userId`.

```bash
npx prisma migrate deploy
```

### Step 4: Final Verification
```bash
npx prisma validate
npx prisma generate
npx prisma migrate status
```

Confirm:
- All migrations (`0_init_baseline`, `1_add_auth_and_multiuser`, `2_require_transaction_user_id`) report as applied.
- `Transaction` row count matches the pre-migration count.
- Every `Transaction` belongs to a valid `user.id`.
- `user` and `account` (`providerId = 'credential'`) exist for `ADMIN_EMAIL`.
- `UserSetting` exists for the admin user with the expected `defaultCurrency`.

### Step 5: Seed the Public Demo Account (After Step 4)
After the schema migration is verified, run the idempotent Demo user seed script to create/sync the shared sandbox account (`role: "USER"`, `isDemo: true`, `UserSetting(defaultCurrency: "MYR")`, and curated multi-currency sample transactions):

```bash
node prisma/scripts/seed-demo-user.ts
```

- Uses `better-auth/crypto` `hashPassword()` and `verifyPassword()` so re-running after rotating `DEMO_USER_PASSWORD` updates the credential hash safely.
- Never hardcode demo credentials in source code or `NEXT_PUBLIC_*` variables.

## Vercel Environment Separation (Preview vs. Production)

| Variable | Preview | Production |
| --- | --- | --- |
| `DATABASE_URL` | Neon **`dev`** branch (pooled) | Neon **`production`** branch (pooled) |
| `DIRECT_URL` | Neon **`dev`** branch (direct) | Neon **`production`** branch (direct) |
| `BETTER_AUTH_SECRET` | Preview secret (≥ 32 chars) | Production secret (≥ 32 chars) |
| `BETTER_AUTH_URL` | Preview URL (or omit to rely on `VERCEL_URL`) | Production domain URL (e.g. `https://fintrack-lake-six.vercel.app`) |
| `DEMO_USER_EMAIL` | Demo account email (seeded in `dev`) | Demo account email (seeded in `production`) |
| `DEMO_USER_PASSWORD` | Demo password (matching `dev` seed) | Demo password (matching `production` seed) |
| `GEMINI_API_KEY` | Optional (blocked for Demo accounts) | Optional (blocked for Demo accounts) |

> **IMPORTANT:** Vercel **Preview** deployments MUST point to the Neon **`dev`** branch—never to `production`—so preview tests cannot mutate live user data.

## Vercel Build Command
`package.json` configures `"build": "prisma generate && next build"` so Prisma Client is always regenerated from the current `prisma/schema.prisma` regardless of cache state or npm install script policies.
