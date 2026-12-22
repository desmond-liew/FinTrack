import Decimal from "decimal.js";
import { DEFAULT_CATEGORIES, SUPPORTED_CURRENCIES } from "@/lib/constants";
import { toDecimal } from "@/lib/decimal";
import type { TransactionType } from "@/lib/transactions";

export type AmountMappingMode = "single" | "split";

export interface CsvColumnMapping {
  date: string;
  description: string;
  amountMode: AmountMappingMode;
  amount: string;
  debit: string;
  credit: string;
  type: string;
  currency: string;
  category: string;
  defaultCurrency: string;
  /** Date order hint when parsing ambiguous slash dates like 03/04/2026. */
  dateOrder: "DMY" | "MDY";
}

export interface NormalizedCsvRow {
  rowIndex: number;
  type: TransactionType;
  originalAmount: string;
  originalCurrency: string;
  transactionDate: string;
  category: string;
  description: string;
  warnings: string[];
  error?: string;
  rawDate?: string;
  rawAmount?: string;
}

export interface DuplicateMatchInfo {
  existingId: string;
  existingDate: string;
  existingAmount: string;
  existingCurrency: string;
  existingDescription: string;
  reason: string;
  similarity: number;
}

export interface CsvPreviewRow extends NormalizedCsvRow {
  appliedFxRate: string;
  fxRateDate: string;
  defaultCurrencyAmount: string;
  fxSource: "identity" | "cache" | "frankfurter" | "none";
  isFallbackBusinessDay: boolean;
  isClampedFuture: boolean;
  duplicate: DuplicateMatchInfo | null;
}

const SUPPORTED_CURRENCY_SET = new Set<string>(SUPPORTED_CURRENCIES);
const DEFAULT_CATEGORY_SET = new Set<string>(DEFAULT_CATEGORIES);

const MONTH_MAP: Record<string, string> = {
  jan: "01",
  january: "01",
  feb: "02",
  february: "02",
  mar: "03",
  march: "03",
  apr: "04",
  april: "04",
  may: "05",
  jun: "06",
  june: "06",
  jul: "07",
  july: "07",
  aug: "08",
  august: "08",
  sep: "09",
  sept: "09",
  september: "09",
  oct: "10",
  october: "10",
  nov: "11",
  november: "11",
  dec: "12",
  december: "12",
};

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1999 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

function formatYmd(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * Parses common bank statement date formats into canonical YYYY-MM-DD.
 */
export function parseBankDate(
  raw: string | undefined | null,
  dateOrder: "DMY" | "MDY" = "DMY"
): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // 1. ISO / YYYY-MM-DD or YYYY/MM/DD (optionally with time component)
  const isoMatch = trimmed.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    return isValidCalendarDate(y, m, d) ? formatYmd(y, m, d) : null;
  }

  // 2. DD/MM/YYYY, MM/DD/YYYY, DD-MM-YYYY, DD.MM.YYYY (2- or 4-digit year)
  const slashMatch = trimmed.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})(?:[T\s].*)?$/);
  if (slashMatch) {
    const a = Number(slashMatch[1]);
    const b = Number(slashMatch[2]);
    let y = Number(slashMatch[3]);
    if (y < 100) {
      y += y >= 70 ? 1900 : 2000;
    }

    let day: number;
    let month: number;
    if (a > 12 && b <= 12) {
      day = a;
      month = b;
    } else if (b > 12 && a <= 12) {
      month = a;
      day = b;
    } else if (dateOrder === "MDY") {
      month = a;
      day = b;
    } else {
      day = a;
      month = b;
    }

    return isValidCalendarDate(y, month, day) ? formatYmd(y, month, day) : null;
  }

  // 3. DD Mon YYYY or DD-Mon-YYYY (e.g., "14 Mar 2026" or "14-Mar-26")
  const dMonY = trimmed.match(/^(\d{1,2})[\s-]+([A-Za-z]+)[\s,-]+(\d{2,4})$/);
  if (dMonY) {
    const d = Number(dMonY[1]);
    const mStr = MONTH_MAP[dMonY[2].toLowerCase()];
    let y = Number(dMonY[3]);
    if (y < 100) {
      y += y >= 70 ? 1900 : 2000;
    }
    if (mStr) {
      const m = Number(mStr);
      return isValidCalendarDate(y, m, d) ? formatYmd(y, m, d) : null;
    }
  }

  // 4. Mon DD, YYYY (e.g., "Mar 14, 2026")
  const monDY = trimmed.match(/^([A-Za-z]+)[\s-]+(\d{1,2})[\s,-]+(\d{2,4})$/);
  if (monDY) {
    const mStr = MONTH_MAP[monDY[1].toLowerCase()];
    const d = Number(monDY[2]);
    let y = Number(monDY[3]);
    if (y < 100) {
      y += y >= 70 ? 1900 : 2000;
    }
    if (mStr) {
      const m = Number(mStr);
      return isValidCalendarDate(y, m, d) ? formatYmd(y, m, d) : null;
    }
  }

  return null;
}

/**
 * Parses a bank CSV amount string into a Decimal without JS float arithmetic.
 * Handles currency symbols, thousands separators, parentheses negatives, and DR/CR suffixes.
 */
export function parseBankAmount(raw: string | undefined | null): {
  amount: Decimal | null;
  isNegative: boolean;
  detectedCurrency: string | null;
} {
  if (!raw) return { amount: null, isNegative: false, detectedCurrency: null };
  let cleaned = raw.trim();
  if (!cleaned || cleaned === "-" || cleaned === "—") {
    return { amount: null, isNegative: false, detectedCurrency: null };
  }

  let detectedCurrency: string | null = null;
  const currencyPrefix = cleaned.match(/\b(MYR|SGD|USD|EUR|GBP|JPY|AUD|CNY|HKD|THB|IDR)\b/i);
  if (currencyPrefix) {
    detectedCurrency = currencyPrefix[1].toUpperCase();
  } else if (cleaned.includes("RM")) {
    detectedCurrency = "MYR";
  } else if (cleaned.includes("S$")) {
    detectedCurrency = "SGD";
  } else if (cleaned.includes("€")) {
    detectedCurrency = "EUR";
  } else if (cleaned.includes("£")) {
    detectedCurrency = "GBP";
  } else if (cleaned.includes("¥")) {
    detectedCurrency = "JPY";
  }

  let isNegative = false;
  if (/^\(.*\)$/.test(cleaned)) {
    isNegative = true;
    cleaned = cleaned.slice(1, -1).trim();
  }
  if (/\bDR\b$/i.test(cleaned)) {
    isNegative = true;
    cleaned = cleaned.replace(/\bDR\b$/i, "").trim();
  }
  if (/\bCR\b$/i.test(cleaned)) {
    cleaned = cleaned.replace(/\bCR\b$/i, "").trim();
  }
  if (cleaned.endsWith("-")) {
    isNegative = true;
    cleaned = cleaned.slice(0, -1).trim();
  }
  if (cleaned.startsWith("-")) {
    isNegative = true;
    cleaned = cleaned.slice(1).trim();
  }
  if (cleaned.startsWith("+")) {
    cleaned = cleaned.slice(1).trim();
  }

  // Strip currency codes/symbols and spaces.
  cleaned = cleaned.replace(/[A-Za-z$€£¥฿Rp,\s]/g, "").trim();
  if (!cleaned || !/^\d+(\.\d+)?$/.test(cleaned)) {
    return { amount: null, isNegative, detectedCurrency };
  }

  try {
    const dec = toDecimal(cleaned);
    if (dec.isZero()) {
      return { amount: new Decimal(0), isNegative, detectedCurrency };
    }
    return { amount: dec.abs(), isNegative, detectedCurrency };
  } catch {
    return { amount: null, isNegative, detectedCurrency };
  }
}

export function normalizeCurrencyCode(
  raw: string | undefined | null,
  fallbackCurrency: string
): { currency: string; warned: boolean } {
  const candidate = raw?.trim().toUpperCase() ?? "";
  if (candidate && SUPPORTED_CURRENCY_SET.has(candidate)) {
    return { currency: candidate, warned: false };
  }
  const safeFallback = SUPPORTED_CURRENCY_SET.has(fallbackCurrency.toUpperCase())
    ? fallbackCurrency.toUpperCase()
    : "MYR";
  if (candidate) {
    // Handle common bank aliases like "RM" -> "MYR".
    if (candidate === "RM") return { currency: "MYR", warned: false };
    if (candidate === "S$") return { currency: "SGD", warned: false };
    if (candidate === "US$") return { currency: "USD", warned: false };
    return { currency: safeFallback, warned: true };
  }
  return { currency: safeFallback, warned: false };
}

function inferTypeFromText(rawType: string | undefined | null): TransactionType | null {
  if (!rawType) return null;
  const upper = rawType.trim().toUpperCase();
  if (!upper) return null;
  if (
    /^(INCOME|CREDIT|CR|DEPOSIT|IN|INFLOW|RECEIPT|SALARY|REFUND|RECEIVED|\+)$/.test(
      upper
    ) ||
    upper.includes("CREDIT") ||
    upper.includes("INCOME") ||
    upper.includes("DEPOSIT")
  ) {
    return "INCOME";
  }
  if (
    /^(EXPENSE|DEBIT|DR|WITHDRAWAL|OUT|OUTFLOW|PAYMENT|SPEND|CHARGE|PURCHASE|-)$/.test(
      upper
    ) ||
    upper.includes("DEBIT") ||
    upper.includes("EXPENSE") ||
    upper.includes("WITHDRAW")
  ) {
    return "EXPENSE";
  }
  return null;
}

function normalizeCategory(raw: string | undefined | null): string {
  const trimmed = raw?.trim();
  if (!trimmed) return "Other";
  for (const cat of DEFAULT_CATEGORIES) {
    if (cat.toLowerCase() === trimmed.toLowerCase()) {
      return cat;
    }
  }
  if (DEFAULT_CATEGORY_SET.has(trimmed)) return trimmed;
  return trimmed.slice(0, 60);
}

/**
 * Converts parsed PapaParse row objects into normalized candidate transactions
 * using the chosen column mapping. Never uses JS float math for amounts.
 */
export function normalizeCsvRows(
  rows: Record<string, string>[],
  mapping: CsvColumnMapping
): NormalizedCsvRow[] {
  return rows.map((row, index) => {
    const warnings: string[] = [];
    const rawDate = mapping.date ? row[mapping.date] ?? "" : "";
    const rawDescription = mapping.description ? row[mapping.description] ?? "" : "";
    const rawType = mapping.type ? row[mapping.type] ?? "" : "";
    const rawCurrency = mapping.currency ? row[mapping.currency] ?? "" : "";
    const rawCategory = mapping.category ? row[mapping.category] ?? "" : "";

    const parsedDate = parseBankDate(rawDate, mapping.dateOrder);
    const description = rawDescription.trim().replace(/\s+/g, " ").slice(0, 200);
    const category = normalizeCategory(rawCategory);

    let type: TransactionType = "EXPENSE";
    let amountDec: Decimal | null = null;
    let rawAmount = "";
    let inlineCurrency: string | null = null;

    const explicitType = inferTypeFromText(rawType);

    if (mapping.amountMode === "split") {
      const rawDebit = mapping.debit ? row[mapping.debit] ?? "" : "";
      const rawCredit = mapping.credit ? row[mapping.credit] ?? "" : "";
      rawAmount = rawDebit || rawCredit;

      const debitParsed = parseBankAmount(rawDebit);
      const creditParsed = parseBankAmount(rawCredit);
      inlineCurrency = debitParsed.detectedCurrency ?? creditParsed.detectedCurrency;

      if (debitParsed.amount && debitParsed.amount.gt(0)) {
        amountDec = debitParsed.amount;
        type = explicitType ?? "EXPENSE";
      } else if (creditParsed.amount && creditParsed.amount.gt(0)) {
        amountDec = creditParsed.amount;
        type = explicitType ?? "INCOME";
      }
    } else {
      rawAmount = mapping.amount ? row[mapping.amount] ?? "" : "";
      const parsed = parseBankAmount(rawAmount);
      inlineCurrency = parsed.detectedCurrency;
      if (parsed.amount && parsed.amount.gt(0)) {
        amountDec = parsed.amount;
      }
      if (explicitType) {
        type = explicitType;
      } else if (parsed.isNegative) {
        type = "EXPENSE";
      } else {
        type = "INCOME";
        if (mapping.type === "") {
          warnings.push("Positive amount inferred as INCOME");
        }
      }
    }

    const currencyRes = normalizeCurrencyCode(
      rawCurrency || inlineCurrency,
      mapping.defaultCurrency
    );
    if (currencyRes.warned) {
      warnings.push(`Unsupported currency "${rawCurrency}", using ${currencyRes.currency}`);
    }

    let error: string | undefined;
    if (!parsedDate) {
      error = `Invalid date "${rawDate || "(empty)"}"`;
    } else if (!amountDec || amountDec.lte(0)) {
      error = `Invalid or zero amount "${rawAmount || "(empty)"}"`;
    } else if (!description) {
      error = "Description is empty";
    }

    return {
      rowIndex: index + 1,
      type,
      originalAmount: amountDec ? amountDec.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2) : "0.00",
      originalCurrency: currencyRes.currency,
      transactionDate: parsedDate ?? rawDate.trim(),
      category,
      description: description || "(No description)",
      warnings,
      error,
      rawDate: rawDate.trim(),
      rawAmount: rawAmount.trim(),
    };
  });
}

/**
 * Normalizes a description for fuzzy duplicate matching across bank imports.
 */
export function normalizeDescriptionForComparison(desc: string): string {
  return desc
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Computes Dice/Jaccard-hybrid similarity between two normalized descriptions (0..1).
 */
export function computeDescriptionSimilarity(a: string, b: string): number {
  const normA = normalizeDescriptionForComparison(a);
  const normB = normalizeDescriptionForComparison(b);

  if (!normA || !normB) return 0;
  if (normA === normB) return 1;
  if (normA.includes(normB) || normB.includes(normA)) {
    const minLen = Math.min(normA.length, normB.length);
    const maxLen = Math.max(normA.length, normB.length);
    return Math.max(0.75, minLen / maxLen);
  }

  const tokensA = new Set(normA.split(" ").filter((t) => t.length > 1));
  const tokensB = new Set(normB.split(" ").filter((t) => t.length > 1));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;

  let overlap = 0;
  for (const token of tokensA) {
    if (tokensB.has(token)) overlap += 1;
  }

  const union = new Set([...tokensA, ...tokensB]).size;
  return union === 0 ? 0 : overlap / union;
}

export interface ExistingTransactionComparable {
  id: string;
  transactionDate: string;
  originalAmount: string;
  originalCurrency: string;
  description: string;
}

/**
 * Detects whether a candidate CSV row matches an existing database record:
 * Same transactionDate + exact same originalAmount (via Decimal.js) + similar description.
 */
export function findDuplicateMatch(
  candidate: {
    transactionDate: string;
    originalAmount: string;
    originalCurrency: string;
    description: string;
  },
  existingRecords: ExistingTransactionComparable[]
): DuplicateMatchInfo | null {
  let candidateDec: Decimal;
  try {
    candidateDec = toDecimal(candidate.originalAmount);
  } catch {
    return null;
  }

  let bestMatch: DuplicateMatchInfo | null = null;

  for (const existing of existingRecords) {
    if (existing.transactionDate !== candidate.transactionDate) continue;

    let existingDec: Decimal;
    try {
      existingDec = toDecimal(existing.originalAmount);
    } catch {
      continue;
    }

    if (!existingDec.equals(candidateDec)) continue;

    const sameCurrency =
      existing.originalCurrency.toUpperCase() ===
      candidate.originalCurrency.toUpperCase();
    const similarity = computeDescriptionSimilarity(
      candidate.description,
      existing.description
    );

    if (similarity >= 0.5 && sameCurrency) {
      const match: DuplicateMatchInfo = {
        existingId: existing.id,
        existingDate: existing.transactionDate,
        existingAmount: existing.originalAmount,
        existingCurrency: existing.originalCurrency,
        existingDescription: existing.description,
        similarity: Math.round(similarity * 100) / 100,
        reason:
          similarity >= 0.99
            ? "Exact match (same date, amount, and description)"
            : `Likely duplicate (same date & amount, ${Math.round(similarity * 100)}% similar description)`,
      };
      if (!bestMatch || match.similarity > bestMatch.similarity) {
        bestMatch = match;
      }
    }
  }

  return bestMatch;
}

/**
 * Heuristic fallback mapping when no AI key is configured.
 * Users can still adjust every dropdown manually.
 */
export function suggestHeuristicMapping(
  headers: string[],
  defaultCurrency: string
): CsvColumnMapping {
  const pick = (patterns: RegExp[]) =>
    headers.find((h) => patterns.some((p) => p.test(h.trim()))) ?? "";

  const date = pick([/^date$/i, /txn.*date/i, /transaction.*date/i, /posted/i, /value.*date/i, /日期/]);
  const description = pick([
    /^description$/i,
    /merchant/i,
    /payee/i,
    /details/i,
    /narrative/i,
    /memo/i,
    /particulars/i,
    /备注/,
  ]);
  const debit = pick([/^debit$/i, /withdrawal/i, /money\s*out/i, /expense/i, /outflow/i, /支出/]);
  const credit = pick([/^credit$/i, /deposit/i, /money\s*in/i, /inflow/i, /收入/]);
  const amount = pick([/^amount$/i, /txn.*amount/i, /value/i, /total/i, /金额/]);
  const type = pick([/^type$/i, /dr\/cr/i, /txn.*type/i, /direction/i, /类型/]);
  const currency = pick([/^currency$/i, /^ccy$/i, /curr/i, /币种/]);
  const category = pick([/^category$/i, /cat/i, /分类/]);

  const amountMode: AmountMappingMode = !amount && (debit || credit) ? "split" : "single";

  return {
    date,
    description,
    amountMode,
    amount: amountMode === "single" ? amount : "",
    debit: amountMode === "split" ? debit : "",
    credit: amountMode === "split" ? credit : "",
    type,
    currency,
    category,
    defaultCurrency,
    dateOrder: "DMY",
  };
}

/**
 * Sample multi-currency bank statement CSV for one-click reviewer testing.
 */
export const SAMPLE_BANK_CSV_FILENAME = "fintrack-sample-bank-statement.csv";

export const SAMPLE_BANK_CSV_CONTENT = [
  "Transaction Date,Merchant Description,Debit,Credit,Currency,Category",
  "2026-04-01,Monthly Consulting Retainer,,4200.00,MYR,Freelance",
  "2026-04-03,Starbucks Reserve KLCC,28.50,,MYR,Food & Dining",
  "2026-04-05,FairPrice Finest Singapore,64.20,,SGD,Groceries",
  "2026-04-08,GitHub Pro Subscription,4.00,,USD,Subscriptions",
  "2026-04-11,Shinkansen Ticket Tokyo to Kyoto,14170.00,,JPY,Travel",
  "2026-04-14,Grab Ride to Airport,65.00,,MYR,Transport",
  "2026-04-16,Apple App Store Refund,,12.90,USD,Entertainment",
  "2026-04-19,Whole Foods Market,82.45,,USD,Groceries",
].join("\n");
