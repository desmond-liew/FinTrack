import Decimal from "decimal.js";
import { toDecimal, roundMoney, convertAmount, sumAmounts, computeNetBalance } from "@/lib/decimal";

export type ReportPeriod = "monthly" | "quarterly" | "yearly" | "custom";
export type ReportGranularity = "daily" | "weekly" | "monthly";

export interface ReportDateRange {
  period: ReportPeriod;
  startDate: string;
  endDate: string;
  periodLabel: string;
  granularity: ReportGranularity;
}

export interface ReportTransactionItem {
  id: string;
  type: "EXPENSE" | "INCOME";
  transactionDate: string;
  category: string;
  description: string;
  originalAmount: string;
  originalCurrency: string;
  appliedFxRate: string;
  fxRateDate: string;
  convertedAmount: string;
  isFallbackBusinessDay: boolean;
  isClampedFuture: boolean;
}

export interface TrendBucket {
  key: string;
  label: string;
  income: string;
  expense: string;
  net: string;
  incomeNum: number;
  expenseNum: number;
  netNum: number;
}

export interface CategorySlice {
  category: string;
  amount: string;
  amountNum: number;
  percentage: string;
  count: number;
}

export interface ReportResponse {
  defaultCurrency: string;
  reportCurrency: string;
  isEphemeralCurrency: boolean;
  period: ReportPeriod;
  periodLabel: string;
  startDate: string;
  endDate: string;
  granularity: ReportGranularity;
  generatedAt: string;
  kpis: {
    totalIncome: string;
    totalExpense: string;
    netBalance: string;
    transactionCount: number;
    incomeCount: number;
    expenseCount: number;
    savingsRate: string | null;
  };
  trendSeries: TrendBucket[];
  expenseByCategory: CategorySlice[];
  incomeByCategory: CategorySlice[];
  transactions: ReportTransactionItem[];
  availableMonths: string[];
  availableYears: string[];
}

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function daysInMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

function parseUtcDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function formatUtcDate(date: Date): string {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

function addUtcDays(date: Date, days: number): Date {
  const next = new Date(date.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function diffDaysInclusive(startDate: string, endDate: string): number {
  const start = parseUtcDate(startDate);
  const end = parseUtcDate(endDate);
  return Math.floor((end.getTime() - start.getTime()) / 86_400_000) + 1;
}

/**
 * Resolves startDate, endDate, human-readable label, and adaptive chart granularity.
 */
export function resolveReportRange(params: {
  period: string | null;
  month: string | null;
  year: string | null;
  quarter: string | null;
  startDate: string | null;
  endDate: string | null;
}): ReportDateRange {
  const now = new Date();
  const currentYear = now.getUTCFullYear();
  const currentMonth = now.getUTCMonth() + 1;

  const rawPeriod = (params.period ?? "monthly").toLowerCase();
  const period: ReportPeriod =
    rawPeriod === "quarterly" || rawPeriod === "yearly" || rawPeriod === "custom"
      ? rawPeriod
      : "monthly";

  if (period === "monthly") {
    const monthParam = params.month?.trim() ?? "";
    const match = /^(\d{4})-(\d{2})$/.exec(monthParam);
    const y = match ? Number(match[1]) : currentYear;
    const m = match ? Math.min(12, Math.max(1, Number(match[2]))) : currentMonth;
    const lastDay = daysInMonth(y, m);
    return {
      period: "monthly",
      startDate: `${y}-${pad2(m)}-01`,
      endDate: `${y}-${pad2(m)}-${pad2(lastDay)}`,
      periodLabel: `${MONTH_NAMES[m - 1]} ${y}`,
      granularity: "daily",
    };
  }

  if (period === "quarterly") {
    const y = /^\d{4}$/.test(params.year?.trim() ?? "")
      ? Number(params.year!.trim())
      : currentYear;
    const defaultQuarter = Math.floor((currentMonth - 1) / 3) + 1;
    const qRaw = Number(params.quarter ?? defaultQuarter);
    const q = qRaw >= 1 && qRaw <= 4 ? qRaw : defaultQuarter;
    const startM = (q - 1) * 3 + 1;
    const endM = startM + 2;
    const lastDay = daysInMonth(y, endM);
    return {
      period: "quarterly",
      startDate: `${y}-${pad2(startM)}-01`,
      endDate: `${y}-${pad2(endM)}-${pad2(lastDay)}`,
      periodLabel: `Q${q} ${y} (${MONTH_NAMES[startM - 1]}–${MONTH_NAMES[endM - 1]})`,
      granularity: "weekly",
    };
  }

  if (period === "yearly") {
    const y = /^\d{4}$/.test(params.year?.trim() ?? "")
      ? Number(params.year!.trim())
      : currentYear;
    return {
      period: "yearly",
      startDate: `${y}-01-01`,
      endDate: `${y}-12-31`,
      periodLabel: `Year ${y}`,
      granularity: "monthly",
    };
  }

  // Custom date range
  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  const defaultStart = `${currentYear}-${pad2(currentMonth)}-01`;
  const defaultEnd = `${currentYear}-${pad2(currentMonth)}-${pad2(daysInMonth(currentYear, currentMonth))}`;

  let startDate = dateRegex.test(params.startDate?.trim() ?? "")
    ? params.startDate!.trim()
    : defaultStart;
  let endDate = dateRegex.test(params.endDate?.trim() ?? "")
    ? params.endDate!.trim()
    : defaultEnd;

  if (startDate > endDate) {
    const tmp = startDate;
    startDate = endDate;
    endDate = tmp;
  }

  const totalDays = diffDaysInclusive(startDate, endDate);
  const granularity: ReportGranularity =
    totalDays <= 45 ? "daily" : totalDays <= 140 ? "weekly" : "monthly";

  return {
    period: "custom",
    startDate,
    endDate,
    periodLabel: `${startDate} to ${endDate}`,
    granularity,
  };
}

/**
 * Generates ordered, contiguous trend buckets across [startDate, endDate].
 */
function createBuckets(range: ReportDateRange): { key: string; label: string; start: string; end: string }[] {
  const buckets: { key: string; label: string; start: string; end: string }[] = [];

  if (range.granularity === "daily") {
    let cursor = parseUtcDate(range.startDate);
    const end = parseUtcDate(range.endDate);
    while (cursor <= end) {
      const iso = formatUtcDate(cursor);
      const day = cursor.getUTCDate();
      const mon = MONTH_NAMES[cursor.getUTCMonth()];
      buckets.push({
        key: iso,
        label: range.period === "monthly" ? String(day) : `${day} ${mon}`,
        start: iso,
        end: iso,
      });
      cursor = addUtcDays(cursor, 1);
    }
    return buckets;
  }

  if (range.granularity === "weekly") {
    let cursor = parseUtcDate(range.startDate);
    const end = parseUtcDate(range.endDate);
    let idx = 1;
    while (cursor <= end) {
      const bucketEnd = addUtcDays(cursor, 6);
      const actualEnd = bucketEnd > end ? end : bucketEnd;
      const startIso = formatUtcDate(cursor);
      const endIso = formatUtcDate(actualEnd);
      const label = `${cursor.getUTCDate()} ${MONTH_NAMES[cursor.getUTCMonth()]}`;
      buckets.push({
        key: `w-${idx}-${startIso}`,
        label,
        start: startIso,
        end: endIso,
      });
      cursor = addUtcDays(actualEnd, 1);
      idx += 1;
    }
    return buckets;
  }

  // Monthly granularity
  const [startY, startM] = range.startDate.split("-").map(Number);
  const [endY, endM] = range.endDate.split("-").map(Number);
  let y = startY;
  let m = startM;
  while (y < endY || (y === endY && m <= endM)) {
    const key = `${y}-${pad2(m)}`;
    const lastDay = daysInMonth(y, m);
    buckets.push({
      key,
      label: startY === endY ? MONTH_NAMES[m - 1] : `${MONTH_NAMES[m - 1]} ${String(y).slice(2)}`,
      start: `${key}-01`,
      end: `${key}-${pad2(lastDay)}`,
    });
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return buckets;
}

/**
 * Aggregates transactions into contiguous trend buckets using decimal.js.
 */
export function buildTrendSeries(
  range: ReportDateRange,
  items: ReportTransactionItem[]
): TrendBucket[] {
  const buckets = createBuckets(range);
  const accumulators = buckets.map((b) => ({
    ...b,
    income: new Decimal(0),
    expense: new Decimal(0),
  }));

  for (const tx of items) {
    const target = accumulators.find(
      (b) => tx.transactionDate >= b.start && tx.transactionDate <= b.end
    );
    if (!target) continue;
    const amt = toDecimal(tx.convertedAmount);
    if (tx.type === "INCOME") {
      target.income = target.income.plus(amt);
    } else {
      target.expense = target.expense.plus(amt);
    }
  }

  return accumulators.map((b) => {
    const incomeStr = roundMoney(b.income).toFixed(2);
    const expenseStr = roundMoney(b.expense).toFixed(2);
    const netStr = computeNetBalance(incomeStr, expenseStr);
    return {
      key: b.key,
      label: b.label,
      income: incomeStr,
      expense: expenseStr,
      net: netStr,
      incomeNum: Number(incomeStr),
      expenseNum: Number(expenseStr),
      netNum: Number(netStr),
    };
  });
}

/**
 * Groups items by category for a given transaction type using decimal.js.
 */
export function buildCategoryBreakdown(
  items: ReportTransactionItem[],
  type: "EXPENSE" | "INCOME"
): CategorySlice[] {
  const filtered = items.filter((tx) => tx.type === type);
  if (filtered.length === 0) return [];

  const totals = new Map<string, { amount: Decimal; count: number }>();
  let grandTotal = new Decimal(0);

  for (const tx of filtered) {
    const amt = toDecimal(tx.convertedAmount);
    grandTotal = grandTotal.plus(amt);
    const current = totals.get(tx.category) ?? { amount: new Decimal(0), count: 0 };
    totals.set(tx.category, {
      amount: current.amount.plus(amt),
      count: current.count + 1,
    });
  }

  return Array.from(totals.entries())
    .map(([category, info]) => {
      const amountStr = roundMoney(info.amount).toFixed(2);
      const pct = grandTotal.isZero()
        ? "0.0"
        : info.amount.div(grandTotal).times(100).toDecimalPlaces(1, Decimal.ROUND_HALF_UP).toFixed(1);
      return {
        category,
        amount: amountStr,
        amountNum: Number(amountStr),
        percentage: pct,
        count: info.count,
      };
    })
    .sort((a, b) => toDecimal(b.amount).comparedTo(toDecimal(a.amount)));
}

/**
 * Computes report KPIs strictly with decimal.js.
 */
export function buildReportKpis(items: ReportTransactionItem[]) {
  const incomeItems = items.filter((tx) => tx.type === "INCOME");
  const expenseItems = items.filter((tx) => tx.type === "EXPENSE");

  const totalIncome = sumAmounts(incomeItems.map((tx) => tx.convertedAmount));
  const totalExpense = sumAmounts(expenseItems.map((tx) => tx.convertedAmount));
  const netBalance = computeNetBalance(totalIncome, totalExpense);

  const incomeDec = toDecimal(totalIncome);
  const savingsRate = incomeDec.isZero()
    ? null
    : toDecimal(netBalance)
        .div(incomeDec)
        .times(100)
        .toDecimalPlaces(1, Decimal.ROUND_HALF_UP)
        .toFixed(1);

  return {
    totalIncome,
    totalExpense,
    netBalance,
    transactionCount: items.length,
    incomeCount: incomeItems.length,
    expenseCount: expenseItems.length,
    savingsRate,
  };
}

export { convertAmount };
