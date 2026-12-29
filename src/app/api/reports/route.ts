import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { SUPPORTED_CURRENCIES } from "@/lib/constants";
import { getDefaultCurrency, getHistoricalFxRate, getTodayUtcDate, type FxLookupResult } from "@/lib/fx";
import {
  buildCategoryBreakdown,
  buildReportKpis,
  buildTrendSeries,
  convertAmount,
  resolveReportRange,
  type ReportResponse,
  type ReportTransactionItem,
} from "@/lib/reports";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { session, response } = await requireAuth();
  if (response) return response;
  const userId = session.user.id;

  try {
    const { searchParams } = new URL(request.url);
    const defaultCurrency = await getDefaultCurrency(userId);

    // Ephemeral read-only currency override: NEVER mutates UserSetting or Transaction records.
    const requestedCurrencyRaw = searchParams.get("currency")?.trim().toUpperCase();
    let reportCurrency = defaultCurrency;
    if (requestedCurrencyRaw) {
      if (
        !(SUPPORTED_CURRENCIES as readonly string[]).includes(requestedCurrencyRaw)
      ) {
        return NextResponse.json(
          { error: `Unsupported report currency "${requestedCurrencyRaw}".` },
          { status: 400 }
        );
      }
      reportCurrency = requestedCurrencyRaw;
    }

    const isEphemeralCurrency = reportCurrency !== defaultCurrency;

    const range = resolveReportRange({
      period: searchParams.get("period"),
      month: searchParams.get("month"),
      year: searchParams.get("year"),
      quarter: searchParams.get("quarter"),
      startDate: searchParams.get("startDate"),
      endDate: searchParams.get("endDate"),
    });

    // Query caller-owned transactions inside the requested date range and collect available months/years.
    const [transactions, allDates] = await Promise.all([
      prisma.transaction.findMany({
        where: {
          userId,
          transactionDate: {
            gte: range.startDate,
            lte: range.endDate,
          },
        },
        orderBy: [{ transactionDate: "asc" }, { createdAt: "asc" }],
      }),
      prisma.transaction.findMany({
        where: { userId },
        select: { transactionDate: true },
        orderBy: { transactionDate: "desc" },
      }),
    ]);

    const monthSet = new Set<string>();
    const yearSet = new Set<string>();
    const today = getTodayUtcDate();
    monthSet.add(today.slice(0, 7));
    yearSet.add(today.slice(0, 4));
    for (const row of allDates) {
      monthSet.add(row.transactionDate.slice(0, 7));
      yearSet.add(row.transactionDate.slice(0, 4));
    }

    const availableMonths = Array.from(monthSet).sort((a, b) => b.localeCompare(a));
    const availableYears = Array.from(yearSet).sort((a, b) => b.localeCompare(a));

    let items: ReportTransactionItem[];

    if (!isEphemeralCurrency) {
      // Matches Global Default Currency: use stored deterministic values directly.
      items = transactions.map((tx) => ({
        id: tx.id,
        type: tx.type === "INCOME" ? "INCOME" : "EXPENSE",
        transactionDate: tx.transactionDate,
        category: tx.category,
        description: tx.description,
        originalAmount: tx.originalAmount.toString(),
        originalCurrency: tx.originalCurrency,
        appliedFxRate: tx.appliedFxRate.toString(),
        fxRateDate: tx.fxRateDate,
        convertedAmount: tx.defaultCurrencyAmount.toString(),
        isFallbackBusinessDay: tx.fxRateDate !== tx.transactionDate,
        isClampedFuture: tx.transactionDate > today,
      }));
    } else {
      // Ephemeral currency override: dynamically resolve historical FX rate per transactionDate.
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
          reportCurrency
        );
        rateCache.set(key, fx);
      }

      items = transactions.map((tx) => {
        const key = `${tx.transactionDate}|${tx.originalCurrency}`;
        const fx = rateCache.get(key)!;
        const converted = convertAmount(tx.originalAmount.toString(), fx.rate);
        return {
          id: tx.id,
          type: tx.type === "INCOME" ? "INCOME" : "EXPENSE",
          transactionDate: tx.transactionDate,
          category: tx.category,
          description: tx.description,
          originalAmount: tx.originalAmount.toString(),
          originalCurrency: tx.originalCurrency,
          appliedFxRate: fx.rate,
          fxRateDate: fx.effectiveDate,
          convertedAmount: converted,
          isFallbackBusinessDay: fx.isFallbackBusinessDay,
          isClampedFuture: fx.isClampedFuture,
        };
      });
    }

    const payload: ReportResponse = {
      defaultCurrency,
      reportCurrency,
      isEphemeralCurrency,
      period: range.period,
      periodLabel: range.periodLabel,
      startDate: range.startDate,
      endDate: range.endDate,
      granularity: range.granularity,
      generatedAt: new Date().toISOString(),
      kpis: buildReportKpis(items),
      trendSeries: buildTrendSeries(range, items),
      expenseByCategory: buildCategoryBreakdown(items, "EXPENSE"),
      incomeByCategory: buildCategoryBreakdown(items, "INCOME"),
      transactions: items,
      availableMonths,
      availableYears,
    };

    return NextResponse.json(payload);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to generate financial report.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
