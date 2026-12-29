import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PrismaClient } from "@prisma/client";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import Decimal from "decimal.js";

const DEFAULT_CURRENCY = "MYR";

interface DemoTxSeed {
  type: "INCOME" | "EXPENSE";
  originalAmount: string;
  originalCurrency: string;
  transactionDate: string;
  category: string;
  description: string;
}

// Keep aligned with src/lib/demo-data.ts so Reset Demo Data matches the initial seed.
// Kept self-contained so `node prisma/scripts/seed-demo-user.ts` runs natively without tsx.
const DEMO_TRANSACTIONS: DemoTxSeed[] = [
  {
    type: "INCOME",
    originalAmount: "11500.00",
    originalCurrency: "MYR",
    transactionDate: "2025-01-28",
    category: "Salary",
    description: "Monthly software engineering salary",
  },
  {
    type: "INCOME",
    originalAmount: "1450.00",
    originalCurrency: "USD",
    transactionDate: "2025-02-14",
    category: "Freelance",
    description: "Frontend consulting sprint (US client)",
  },
  {
    type: "INCOME",
    originalAmount: "12000.00",
    originalCurrency: "MYR",
    transactionDate: "2025-02-28",
    category: "Salary",
    description: "Monthly software engineering salary",
  },
  {
    type: "INCOME",
    originalAmount: "650.00",
    originalCurrency: "SGD",
    transactionDate: "2025-03-10",
    category: "Investment",
    description: "Quarterly ETF dividend payout",
  },
  {
    type: "EXPENSE",
    originalAmount: "2200.00",
    originalCurrency: "MYR",
    transactionDate: "2025-01-05",
    category: "Housing & Utilities",
    description: "Apartment rent & electricity bill",
  },
  {
    type: "EXPENSE",
    originalAmount: "189.40",
    originalCurrency: "MYR",
    transactionDate: "2025-01-12",
    category: "Groceries",
    description: "Weekly supermarket groceries",
  },
  {
    type: "EXPENSE",
    originalAmount: "20.00",
    originalCurrency: "USD",
    transactionDate: "2025-01-18",
    category: "Subscriptions",
    description: "Cloud AI & developer tools subscription",
  },
  {
    type: "EXPENSE",
    originalAmount: "14800.00",
    originalCurrency: "JPY",
    transactionDate: "2025-02-02",
    category: "Food & Dining",
    description: "Ramen & izakaya dinner in Tokyo",
  },
  {
    type: "EXPENSE",
    originalAmount: "36500.00",
    originalCurrency: "JPY",
    transactionDate: "2025-02-04",
    category: "Travel",
    description: "Shinkansen round-trip rail tickets",
  },
  {
    type: "EXPENSE",
    originalAmount: "128.50",
    originalCurrency: "SGD",
    transactionDate: "2025-02-21",
    category: "Shopping",
    description: "Changi Airport duty-free gift",
  },
  {
    type: "EXPENSE",
    originalAmount: "46.80",
    originalCurrency: "EUR",
    transactionDate: "2025-03-03",
    category: "Education",
    description: "Technical architecture e-book bundle",
  },
  {
    type: "EXPENSE",
    originalAmount: "95.00",
    originalCurrency: "MYR",
    transactionDate: "2025-03-08",
    category: "Transport",
    description: "Highway tolls & fuel refill",
  },
  {
    type: "EXPENSE",
    originalAmount: "240.00",
    originalCurrency: "MYR",
    transactionDate: "2025-03-16",
    category: "Healthcare",
    description: "Dental checkup & pharmacy",
  },
  {
    type: "EXPENSE",
    originalAmount: "88.00",
    originalCurrency: "SGD",
    transactionDate: "2025-03-22",
    category: "Entertainment",
    description: "Weekend concert & cinema tickets",
  },
];

function roundMoney(value: string): string {
  return new Decimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
}

function convertAmount(amount: string, rate: string): string {
  return new Decimal(amount)
    .times(new Decimal(rate))
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
    .toFixed(2);
}

// Minimal .env loader so the script works standalone without dotenv.
function loadDotEnv(): void {
  try {
    const envPath = resolve(process.cwd(), ".env");
    const content = readFileSync(envPath, "utf8");
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      let value = line.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!process.env[key]) {
        process.env[key] = value;
      }
    }
  } catch {
    // Allow running when environment variables are already injected (e.g. CI/CD).
  }
}

loadDotEnv();

const demoEmail = process.env.DEMO_USER_EMAIL?.trim().toLowerCase();
const demoPassword = process.env.DEMO_USER_PASSWORD;
const demoName = process.env.DEMO_USER_NAME?.trim() || "Demo User";
const dbUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;

if (!dbUrl) {
  console.error("ERROR: DATABASE_URL or DIRECT_URL must be configured.");
  process.exit(1);
}

if (!demoEmail || !demoPassword) {
  console.error(
    "ERROR: DEMO_USER_EMAIL and DEMO_USER_PASSWORD must be configured before running seed-demo-user."
  );
  process.exit(1);
}

const resolvedDemoEmail: string = demoEmail;
const resolvedDemoPassword: string = demoPassword;

const prisma = new PrismaClient({
  datasources: { db: { url: dbUrl } },
});

interface FxResult {
  rate: string;
  effectiveDate: string;
}

async function getHistoricalFxRateStandalone(
  requestedDate: string,
  baseCurrency: string,
  targetCurrency: string
): Promise<FxResult> {
  const base = baseCurrency.toUpperCase();
  const target = targetCurrency.toUpperCase();

  if (base === target) {
    return { rate: "1", effectiveDate: requestedDate };
  }

  const cached = await prisma.fxRateCache.findUnique({
    where: {
      requestedDate_baseCurrency_targetCurrency: {
        requestedDate,
        baseCurrency: base,
        targetCurrency: target,
      },
    },
  });

  if (cached) {
    return {
      rate: cached.rate.toString(),
      effectiveDate: cached.effectiveDate,
    };
  }

  const url = `https://api.frankfurter.app/${requestedDate}?from=${encodeURIComponent(
    base
  )}&to=${encodeURIComponent(target)}`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(
      `Frankfurter FX API failed (${res.status}) for ${base}->${target} on ${requestedDate}`
    );
  }

  const data = (await res.json()) as {
    date?: string;
    rates?: Record<string, number>;
  };
  const numericRate = data.rates?.[target];
  if (typeof numericRate !== "number" || !Number.isFinite(numericRate)) {
    throw new Error(`Missing FX rate for ${base}->${target} on ${requestedDate}`);
  }

  const rate = String(numericRate);
  const effectiveDate = data.date || requestedDate;

  await prisma.fxRateCache.upsert({
    where: {
      requestedDate_baseCurrency_targetCurrency: {
        requestedDate,
        baseCurrency: base,
        targetCurrency: target,
      },
    },
    update: {
      rate,
      effectiveDate,
      fetchedAt: new Date(),
    },
    create: {
      requestedDate,
      baseCurrency: base,
      targetCurrency: target,
      rate,
      effectiveDate,
    },
  });

  return { rate, effectiveDate };
}

async function main(): Promise<void> {
  // 1. Idempotently create or update the designated Demo user (role: USER, isDemo: true).
  let demoUser = await prisma.user.findUnique({
    where: { email: resolvedDemoEmail },
  });

  if (!demoUser) {
    demoUser = await prisma.user.create({
      data: {
        name: demoName,
        email: resolvedDemoEmail,
        emailVerified: true,
        role: "USER",
        isDemo: true,
      },
    });
    console.log("Created demo user:", demoUser.id);
  } else {
    if (
      demoUser.role !== "USER" ||
      !demoUser.isDemo ||
      !demoUser.emailVerified ||
      demoUser.name !== demoName
    ) {
      demoUser = await prisma.user.update({
        where: { id: demoUser.id },
        data: {
          name: demoName,
          emailVerified: true,
          role: "USER",
          isDemo: true,
        },
      });
      console.log("Updated demo user flags:", demoUser.id);
    } else {
      console.log("Found existing demo user:", demoUser.id);
    }
  }

  // 2. Ensure Better Auth credential account exists and matches current DEMO_USER_PASSWORD.
  const existingAccount = await prisma.account.findFirst({
    where: {
      userId: demoUser.id,
      providerId: "credential",
    },
  });

  if (!existingAccount) {
    const passwordHash = await hashPassword(resolvedDemoPassword);
    await prisma.account.create({
      data: {
        accountId: demoUser.id,
        providerId: "credential",
        userId: demoUser.id,
        password: passwordHash,
      },
    });
    console.log("Created Better Auth credential account for demo user.");
  } else {
    let matches = false;
    if (existingAccount.password) {
      try {
        matches = await verifyPassword({
          hash: existingAccount.password,
          password: resolvedDemoPassword,
        });
      } catch {
        matches = false;
      }
    }

    if (!matches) {
      const passwordHash = await hashPassword(resolvedDemoPassword);
      await prisma.account.update({
        where: { id: existingAccount.id },
        data: { password: passwordHash },
      });
      console.log("Updated demo credential password hash to match current env.");
    } else {
      console.log("Demo credential password hash already matches (unchanged).");
    }
  }

  // 3. Ensure UserSetting with defaultCurrency: MYR.
  const setting = await prisma.userSetting.upsert({
    where: { userId: demoUser.id },
    update: {},
    create: {
      userId: demoUser.id,
      defaultCurrency: DEFAULT_CURRENCY,
    },
  });
  console.log(
    "Ensured demo UserSetting with defaultCurrency:",
    setting.defaultCurrency
  );

  // 4. Idempotently seed multi-currency sample transactions for the demo user.
  const existing = await prisma.transaction.findMany({
    where: { userId: demoUser.id },
    select: {
      transactionDate: true,
      originalAmount: true,
      originalCurrency: true,
      description: true,
    },
  });

  const existingKeys = new Set(
    existing.map(
      (tx) =>
        `${tx.transactionDate}|${tx.originalCurrency}|${roundMoney(tx.originalAmount.toString())}|${tx.description.toLowerCase()}`
    )
  );

  const toInsert = DEMO_TRANSACTIONS.filter((item) => {
    const key = `${item.transactionDate}|${item.originalCurrency}|${roundMoney(item.originalAmount)}|${item.description.toLowerCase()}`;
    return !existingKeys.has(key);
  });

  if (toInsert.length === 0) {
    console.log(
      `Demo transactions already seeded (${DEMO_TRANSACTIONS.length} present, 0 inserted).`
    );
    return;
  }

  const fxMap = new Map<string, FxResult>();
  for (const item of toInsert) {
    const pairKey = `${item.transactionDate}|${item.originalCurrency}`;
    if (!fxMap.has(pairKey)) {
      const fx = await getHistoricalFxRateStandalone(
        item.transactionDate,
        item.originalCurrency,
        setting.defaultCurrency
      );
      fxMap.set(pairKey, fx);
    }
  }

  const createOps = toInsert.map((item) => {
    const pairKey = `${item.transactionDate}|${item.originalCurrency}`;
    const fx = fxMap.get(pairKey)!;
    const normalizedAmount = roundMoney(item.originalAmount);
    const defaultCurrencyAmount = convertAmount(normalizedAmount, fx.rate);

    return prisma.transaction.create({
      data: {
        userId: demoUser.id,
        type: item.type,
        originalAmount: normalizedAmount,
        originalCurrency: item.originalCurrency,
        transactionDate: item.transactionDate,
        category: item.category,
        description: item.description,
        defaultCurrencyAmount,
        appliedFxRate: fx.rate,
        fxRateDate: fx.effectiveDate,
      },
    });
  });

  await prisma.$transaction(createOps);
  console.log(
    `Inserted ${toInsert.length} demo transaction(s) (${DEMO_TRANSACTIONS.length - toInsert.length} skipped).`
  );
}

main()
  .catch((err) => {
    console.error("Demo seed failed:", err instanceof Error ? err.message : err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
