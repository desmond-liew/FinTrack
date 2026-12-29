import { prisma } from "@/lib/prisma";
import { convertAmount, roundFxRate } from "@/lib/decimal";
import { DEFAULT_CURRENCY } from "@/lib/constants";

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const FRANKFURTER_BASE_URL = "https://api.frankfurter.app";

export interface FxLookupResult {
  requestedDate: string;
  effectiveDate: string;
  baseCurrency: string;
  targetCurrency: string;
  rate: string;
  source: "identity" | "cache" | "frankfurter";
  isClampedFuture: boolean;
  isFallbackBusinessDay: boolean;
}

/**
 * Returns today's date in YYYY-MM-DD (UTC) for deterministic future-date clamping.
 */
export function getTodayUtcDate(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Validates YYYY-MM-DD format and clamps future dates to today's UTC date.
 */
export function normalizeFxDate(dateStr: string): {
  queryDate: string;
  isClampedFuture: boolean;
} {
  const trimmed = dateStr.trim();
  if (!DATE_REGEX.test(trimmed)) {
    throw new Error(`Invalid date format "${dateStr}". Expected YYYY-MM-DD.`);
  }
  const today = getTodayUtcDate();
  if (trimmed > today) {
    return { queryDate: today, isClampedFuture: true };
  }
  return { queryDate: trimmed, isClampedFuture: false };
}

function normalizeCurrency(code: string): string {
  const normalized = code.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(normalized)) {
    throw new Error(`Invalid currency code "${code}". Expected ISO 4217 3-letter code.`);
  }
  return normalized;
}

/**
 * Resolves the historical FX rate for a given date and currency pair.
 * - Returns rate "1.000000" for identical currencies.
 * - Clamps future dates to the latest available rate.
 * - Uses PostgreSQL FxRateCache before querying Frankfurter API.
 * - Gracefully accepts nearest prior business day on weekends/holidays.
 */
export async function getHistoricalFxRate(
  dateStr: string,
  baseCurrencyInput: string,
  targetCurrencyInput: string
): Promise<FxLookupResult> {
  const requestedDate = dateStr.trim();
  const { queryDate, isClampedFuture } = normalizeFxDate(requestedDate);
  const baseCurrency = normalizeCurrency(baseCurrencyInput);
  const targetCurrency = normalizeCurrency(targetCurrencyInput);

  if (baseCurrency === targetCurrency) {
    return {
      requestedDate,
      effectiveDate: queryDate,
      baseCurrency,
      targetCurrency,
      rate: "1.000000",
      source: "identity",
      isClampedFuture,
      isFallbackBusinessDay: false,
    };
  }

  // 1. Check shared PostgreSQL cache first.
  const cached = await prisma.fxRateCache.findUnique({
    where: {
      requestedDate_baseCurrency_targetCurrency: {
        requestedDate: queryDate,
        baseCurrency,
        targetCurrency,
      },
    },
  });

  if (cached) {
    const rate = roundFxRate(cached.rate.toString()).toFixed(6);
    return {
      requestedDate,
      effectiveDate: cached.effectiveDate,
      baseCurrency,
      targetCurrency,
      rate,
      source: "cache",
      isClampedFuture,
      isFallbackBusinessDay: cached.effectiveDate !== queryDate,
    };
  }

  // 2. Fetch from Frankfurter Historical FX API.
  // Frankfurter automatically returns the nearest prior business day for weekends/holidays.
  const endpoint = isClampedFuture
    ? `${FRANKFURTER_BASE_URL}/latest?from=${encodeURIComponent(baseCurrency)}&to=${encodeURIComponent(targetCurrency)}`
    : `${FRANKFURTER_BASE_URL}/${queryDate}?from=${encodeURIComponent(baseCurrency)}&to=${encodeURIComponent(targetCurrency)}`;

  const response = await fetch(endpoint, {
    method: "GET",
    headers: { Accept: "application/json" },
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(
      `FX provider error (${response.status}) for ${baseCurrency}→${targetCurrency} on ${queryDate}`
    );
  }

  const payload = (await response.json()) as {
    date?: string;
    rates?: Record<string, number>;
  };

  const rawRate = payload.rates?.[targetCurrency];
  if (rawRate === undefined || rawRate === null || !payload.date) {
    throw new Error(
      `Historical FX rate unavailable for ${baseCurrency}→${targetCurrency} on ${queryDate}`
    );
  }

  const rate = roundFxRate(rawRate).toFixed(6);
  const effectiveDate = payload.date;

  // 3. Persist in shared PostgreSQL cache (upsert to guard against concurrent writes).
  await prisma.fxRateCache.upsert({
    where: {
      requestedDate_baseCurrency_targetCurrency: {
        requestedDate: queryDate,
        baseCurrency,
        targetCurrency,
      },
    },
    update: {
      rate,
      effectiveDate,
      fetchedAt: new Date(),
    },
    create: {
      requestedDate: queryDate,
      baseCurrency,
      targetCurrency,
      rate,
      effectiveDate,
    },
  });

  return {
    requestedDate,
    effectiveDate,
    baseCurrency,
    targetCurrency,
    rate,
    source: "frankfurter",
    isClampedFuture,
    isFallbackBusinessDay: effectiveDate !== queryDate,
  };
}

/**
 * Reads a user's persisted default currency (falls back to DEFAULT_CURRENCY).
 */
export async function getDefaultCurrency(userId: string): Promise<string> {
  const setting = await prisma.userSetting.findUnique({
    where: { userId },
    select: { defaultCurrency: true },
  });
  return setting?.defaultCurrency || DEFAULT_CURRENCY;
}

/**
 * Recalculates defaultCurrencyAmount, appliedFxRate, and fxRateDate for all
 * transactions owned by the given user using each transaction's exact
 * transactionDate FX rate. When persistSetting is true, updates UserSetting
 * in the exact same database transaction so amounts and currency stay atomic.
 */
export async function recalculateAllTransactions(
  newDefaultCurrencyInput: string,
  userId: string,
  options?: { persistSetting?: boolean }
): Promise<{ recalculatedCount: number }> {
  const newDefaultCurrency = normalizeCurrency(newDefaultCurrencyInput);

  const transactions = await prisma.transaction.findMany({
    where: { userId },
    select: {
      id: true,
      originalAmount: true,
      originalCurrency: true,
      transactionDate: true,
    },
  });

  // Deduplicate FX lookups across transactions sharing (date, currency).
  const rateCache = new Map<string, FxLookupResult>();
  const uniquePairs = new Map<string, { date: string; currency: string }>();

  for (const tx of transactions) {
    const key = `${tx.transactionDate}|${tx.originalCurrency}`;
    if (!uniquePairs.has(key)) {
      uniquePairs.set(key, {
        date: tx.transactionDate,
        currency: tx.originalCurrency,
      });
    }
  }

  for (const [key, pair] of uniquePairs.entries()) {
    const fx = await getHistoricalFxRate(
      pair.date,
      pair.currency,
      newDefaultCurrency
    );
    rateCache.set(key, fx);
  }

  const ops = transactions.map((tx) => {
    const key = `${tx.transactionDate}|${tx.originalCurrency}`;
    const fx = rateCache.get(key)!;
    const converted = convertAmount(tx.originalAmount.toString(), fx.rate);
    return prisma.transaction.updateMany({
      where: { id: tx.id, userId },
      data: {
        defaultCurrencyAmount: converted,
        appliedFxRate: fx.rate,
        fxRateDate: fx.effectiveDate,
      },
    });
  });

  if (options?.persistSetting) {
    await prisma.$transaction([
      ...ops,
      prisma.userSetting.upsert({
        where: { userId },
        update: { defaultCurrency: newDefaultCurrency },
        create: { userId, defaultCurrency: newDefaultCurrency },
      }),
    ]);
  } else if (ops.length > 0) {
    await prisma.$transaction(ops);
  }

  return { recalculatedCount: transactions.length };
}
