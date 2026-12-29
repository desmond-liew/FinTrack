"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertCircle,
  BarChart3,
  Calendar,
  Eye,
  Loader2,
  Printer,
  RotateCcw,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { SUPPORTED_CURRENCIES } from "@/lib/constants";
import { formatMoney } from "@/lib/decimal";
import type { ReportPeriod, ReportResponse } from "@/lib/reports";
import { useAppContext } from "@/components/AppContext";

const CATEGORY_COLORS = [
  "#0f766e", // teal-700
  "#0284c7", // sky-600
  "#d97706", // amber-600
  "#e11d48", // rose-600
  "#7c3aed", // violet-600
  "#059669", // emerald-600
  "#ea580c", // orange-600
  "#475569", // slate-600
];

const PERIOD_TABS: { id: ReportPeriod; label: string }[] = [
  { id: "monthly", label: "Monthly" },
  { id: "quarterly", label: "Quarterly" },
  { id: "yearly", label: "Yearly" },
  { id: "custom", label: "Custom" },
];

function getCurrentMonthUtc(): string {
  return new Date().toISOString().slice(0, 7);
}

function getCurrentYearUtc(): string {
  return new Date().toISOString().slice(0, 4);
}

function getCurrentQuarterUtc(): string {
  const month = new Date().getUTCMonth() + 1;
  return String(Math.floor((month - 1) / 3) + 1);
}

function getMonthBounds(ym: string): { start: string; end: string } {
  const [y, m] = ym.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    start: `${ym}-01`,
    end: `${ym}-${String(lastDay).padStart(2, "0")}`,
  };
}

export function ReportsDashboard() {
  const { defaultCurrency, currencyVersion, dataVersion } = useAppContext();

  // Period filter state
  const [period, setPeriod] = useState<ReportPeriod>("monthly");
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonthUtc);
  const [selectedYear, setSelectedYear] = useState<string>(getCurrentYearUtc);
  const [selectedQuarter, setSelectedQuarter] = useState<string>(getCurrentQuarterUtc);
  const [customStart, setCustomStart] = useState<string>(
    () => getMonthBounds(getCurrentMonthUtc()).start
  );
  const [customEnd, setCustomEnd] = useState<string>(
    () => getMonthBounds(getCurrentMonthUtc()).end
  );

  // Ephemeral Report Currency Override — strictly React local state (useState).
  // Null means "follow Global Default Currency". Never mutates backend settings.
  // Leaving the Reports page unmounts this component and resets it automatically.
  const [ephemeralCurrency, setEphemeralCurrency] = useState<string | null>(null);
  const activeCurrency = ephemeralCurrency ?? defaultCurrency;
  const isOverridden = ephemeralCurrency !== null && ephemeralCurrency !== defaultCurrency;

  const [report, setReport] = useState<ReportResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const autoSnappedRef = useRef(false);

  const fetchReport = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ period });
      if (period === "monthly") {
        params.set("month", selectedMonth);
      } else if (period === "quarterly") {
        params.set("year", selectedYear);
        params.set("quarter", selectedQuarter);
      } else if (period === "yearly") {
        params.set("year", selectedYear);
      } else {
        params.set("startDate", customStart);
        params.set("endDate", customEnd);
      }

      if (ephemeralCurrency) {
        params.set("currency", ephemeralCurrency);
      }

      const res = await fetch(`/api/reports?${params.toString()}`, {
        cache: "no-store",
      });
      const data = (await res.json()) as ReportResponse & { error?: string };

      if (!res.ok) {
        setError(data.error ?? "Failed to load financial report.");
        return;
      }

      // On very first mount, if the current month is empty but historical data exists,
      // automatically jump to the latest month with transactions for a richer initial view.
      if (
        !autoSnappedRef.current &&
        period === "monthly" &&
        data.kpis.transactionCount === 0 &&
        data.availableMonths.length > 0
      ) {
        const latestWithData = data.availableMonths.find((m) => m !== selectedMonth);
        if (latestWithData) {
          autoSnappedRef.current = true;
          setSelectedMonth(latestWithData);
          return;
        }
      }
      autoSnappedRef.current = true;
      setReport(data);
    } catch {
      setError("Network error while fetching report data.");
    } finally {
      setIsLoading(false);
    }
  }, [
    period,
    selectedMonth,
    selectedYear,
    selectedQuarter,
    customStart,
    customEnd,
    ephemeralCurrency,
  ]);

  useEffect(() => {
    void fetchReport();
  }, [fetchReport, currencyVersion, dataVersion]);

  const handleCurrencyChange = (next: string) => {
    if (next === defaultCurrency) {
      setEphemeralCurrency(null);
    } else {
      setEphemeralCurrency(next);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const yearOptions = useMemo(() => {
    const set = new Set<string>(report?.availableYears ?? [getCurrentYearUtc()]);
    set.add(selectedYear);
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [report?.availableYears, selectedYear]);

  const formattedGeneratedAt = useMemo(() => {
    if (!report?.generatedAt) return "";
    return new Date(report.generatedAt).toLocaleString("en-US", {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  }, [report?.generatedAt]);

  const granularityLabel =
    report?.granularity === "daily"
      ? "Daily granularity"
      : report?.granularity === "weekly"
        ? "Weekly granularity"
        : "Monthly granularity";

  const reportingCurrency = report?.reportCurrency ?? activeCurrency;

  return (
    <div className="print-statement space-y-6">
      {/* Formal Print-Only A4 Statement Header */}
      <div className="print-only border-b-2 border-slate-900 pb-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-teal-700">
              FinTrack &bull; Multi-Currency Personal Finance
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
              Financial Statement
            </h1>
            <p className="mt-1 text-sm text-slate-700">
              Period:{" "}
              <span className="font-semibold">
                {report?.periodLabel ?? selectedMonth}
              </span>{" "}
              ({report?.startDate ?? ""} &ndash; {report?.endDate ?? ""})
            </p>
          </div>
          <div className="text-right text-xs text-slate-600">
            <p>
              Statement Currency:{" "}
              <span className="font-bold text-slate-900">{reportingCurrency}</span>
            </p>
            {report?.isEphemeralCurrency && (
              <p className="mt-0.5 font-medium text-amber-800">
                Temporary override (Global base: {report.defaultCurrency})
              </p>
            )}
            <p className="mt-1">Generated: {formattedGeneratedAt}</p>
            <p className="mt-0.5">FX Source: Exact transaction-date rates</p>
          </div>
        </div>
      </div>

      {/* Interactive Controls Header (Hidden in Print) */}
      <section className="no-print rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-slate-900">
                Financial Reports &amp; Statements
              </h1>
              <p className="text-xs text-slate-500">
                Multi-period analytics &bull; Historical FX conversion &bull; A4 Print / PDF ready
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handlePrint}
            disabled={isLoading || !report}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
          >
            <Printer className="h-4 w-4" />
            Print / Save PDF
          </button>
        </div>

        {/* Period Tabs + Filters + Ephemeral Currency Switcher */}
        <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-100 pt-5 lg:grid-cols-[1fr_auto] lg:items-end">
          <div className="space-y-3">
            {/* Period Tabs */}
            <div className="flex flex-wrap items-center gap-1.5">
              {PERIOD_TABS.map((tab) => {
                const active = period === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPeriod(tab.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? "bg-teal-700 text-white shadow-sm"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
              {report && (
                <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
                  <Calendar className="h-3 w-3" />
                  {granularityLabel}
                </span>
              )}
            </div>

            {/* Dynamic Period Pickers */}
            <div className="flex flex-wrap items-center gap-2.5">
              {period === "monthly" && (
                <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
                  Month
                  <input
                    type="month"
                    value={selectedMonth}
                    onChange={(e) => {
                      if (e.target.value) setSelectedMonth(e.target.value);
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                  />
                </label>
              )}

              {period === "quarterly" && (
                <>
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
                    Year
                    <select
                      value={selectedYear}
                      onChange={(e) => setSelectedYear(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                    >
                      {yearOptions.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
                    Quarter
                    <select
                      value={selectedQuarter}
                      onChange={(e) => setSelectedQuarter(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                    >
                      <option value="1">Q1 (Jan–Mar)</option>
                      <option value="2">Q2 (Apr–Jun)</option>
                      <option value="3">Q3 (Jul–Sep)</option>
                      <option value="4">Q4 (Oct–Dec)</option>
                    </select>
                  </label>
                </>
              )}

              {period === "yearly" && (
                <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
                  Year
                  <select
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {period === "custom" && (
                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                    From
                    <input
                      type="date"
                      value={customStart}
                      onChange={(e) => {
                        if (e.target.value) setCustomStart(e.target.value);
                      }}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                    />
                  </label>
                  <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                    To
                    <input
                      type="date"
                      value={customEnd}
                      onChange={(e) => {
                        if (e.target.value) setCustomEnd(e.target.value);
                      }}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                    />
                  </label>
                </div>
              )}
            </div>
          </div>

          {/* Ephemeral Currency Switcher */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="ephemeral-currency-select"
                className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600"
              >
                <Eye className="h-3.5 w-3.5 text-teal-700" />
                Report Currency (Temporary)
              </label>
              {isOverridden && (
                <button
                  type="button"
                  onClick={() => setEphemeralCurrency(null)}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold text-teal-700 hover:bg-teal-100"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset to {defaultCurrency}
                </button>
              )}
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-2">
              <select
                id="ephemeral-currency-select"
                value={activeCurrency}
                onChange={(e) => handleCurrencyChange(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              >
                {SUPPORTED_CURRENCIES.map((code) => (
                  <option key={code} value={code}>
                    {code}
                    {code === defaultCurrency ? " (Global Default)" : ""}
                  </option>
                ))}
              </select>

              {isOverridden ? (
                <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800">
                  Temporary {ephemeralCurrency} view &bull; Global {defaultCurrency} unchanged
                </span>
              ) : (
                <span className="text-[11px] text-slate-500">
                  Uses local state; resets when leaving this page.
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Error Banner */}
      {error && (
        <div className="no-print flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">Unable to generate report</p>
            <p className="mt-0.5">{error}</p>
          </div>
        </div>
      )}

      {/* Loading State */}
      {isLoading && (
        <div className="flex items-center justify-center gap-2.5 rounded-2xl border border-slate-200 bg-white py-16 text-sm text-slate-600 shadow-sm">
          <Loader2 className="h-5 w-5 animate-spin text-teal-700" />
          <span>
            Calculating {period} report in{" "}
            <strong className="text-slate-900">{activeCurrency}</strong> using
            historical FX rates...
          </span>
        </div>
      )}

      {/* Report Content */}
      {!isLoading && report && (
        <>
          {/* Period & Ephemeral Notice Strip (Screen) */}
          <div className="no-print flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-500">
            <span>
              Showing <strong className="text-slate-800">{report.periodLabel}</strong>{" "}
              ({report.startDate} to {report.endDate})
            </span>
            <span>
              Denominated in{" "}
              <strong className="text-slate-800">{report.reportCurrency}</strong>
              {report.isEphemeralCurrency ? " (temporary preview)" : " (global default)"}
            </span>
          </div>

          {/* KPI Summary Cards */}
          <section className="print-avoid-break grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Total Income
                </p>
                <TrendingUp className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-2 text-xl font-bold tabular-nums text-emerald-700 sm:text-2xl">
                {formatMoney(report.kpis.totalIncome, report.reportCurrency)}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {report.kpis.incomeCount} income transaction(s)
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Total Expense
                </p>
                <TrendingDown className="h-4 w-4 text-rose-600" />
              </div>
              <p className="mt-2 text-xl font-bold tabular-nums text-rose-700 sm:text-2xl">
                {formatMoney(report.kpis.totalExpense, report.reportCurrency)}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {report.kpis.expenseCount} expense transaction(s)
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Net Balance
                </p>
                <Wallet className="h-4 w-4 text-teal-700" />
              </div>
              <p
                className={`mt-2 text-xl font-bold tabular-nums sm:text-2xl ${
                  report.kpis.netBalance.startsWith("-")
                    ? "text-rose-700"
                    : "text-slate-900"
                }`}
              >
                {formatMoney(report.kpis.netBalance, report.reportCurrency)}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {report.kpis.savingsRate !== null
                  ? `Savings rate: ${report.kpis.savingsRate}%`
                  : "Exact decimal.js calculation"}
              </p>
            </div>
          </section>

          {/* Empty State for Selected Period */}
          {report.kpis.transactionCount === 0 ? (
            <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <p className="text-sm font-semibold text-slate-700">
                No transactions found for {report.periodLabel}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Try switching to a different period, or add transactions / load sample demo data.
              </p>
              <div className="no-print mt-4 flex flex-wrap items-center justify-center gap-2">
                {report.availableMonths.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPeriod("monthly");
                      setSelectedMonth(report.availableMonths[0]);
                    }}
                    className="rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                  >
                    Jump to {report.availableMonths[0]}
                  </button>
                )}
                <Link
                  href="/transactions"
                  className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Go to Transactions
                </Link>
              </div>
            </section>
          ) : (
            <>
              {/* Charts Grid */}
              <section className="print-charts-grid grid grid-cols-1 gap-5 lg:grid-cols-3">
                {/* Income vs Expense Trend Chart */}
                <div className="print-avoid-break rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">
                        Income vs Expense Trend
                      </h2>
                      <p className="text-xs text-slate-500">
                        {report.periodLabel} &bull; {granularityLabel} ({report.reportCurrency})
                      </p>
                    </div>
                  </div>
                  <div className="h-64 w-full min-w-0 sm:h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={report.trendSeries}
                        margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 11, fill: "#64748b" }}
                          axisLine={{ stroke: "#cbd5e1" }}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fontSize: 11, fill: "#64748b" }}
                          axisLine={false}
                          tickLine={false}
                          width={56}
                        />
                        <Tooltip
                          formatter={(value: number, name: string) => [
                            formatMoney(value, report.reportCurrency),
                            name,
                          ]}
                          contentStyle={{
                            borderRadius: "0.75rem",
                            borderColor: "#e2e8f0",
                            fontSize: "12px",
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: "12px" }} />
                        <Bar
                          dataKey="incomeNum"
                          name="Income"
                          fill="#059669"
                          radius={[4, 4, 0, 0]}
                          isAnimationActive={false}
                        />
                        <Bar
                          dataKey="expenseNum"
                          name="Expense"
                          fill="#e11d48"
                          radius={[4, 4, 0, 0]}
                          isAnimationActive={false}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Expense Category Breakdown Donut */}
                <div className="print-avoid-break rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Expense Breakdown
                  </h2>
                  <p className="text-xs text-slate-500">
                    Share of spending by category
                  </p>

                  {report.expenseByCategory.length === 0 ? (
                    <div className="flex h-48 items-center justify-center text-xs text-slate-400">
                      No expenses in this period.
                    </div>
                  ) : (
                    <>
                      <div className="mt-2 h-48 w-full min-w-0">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={report.expenseByCategory}
                              dataKey="amountNum"
                              nameKey="category"
                              cx="50%"
                              cy="50%"
                              innerRadius={46}
                              outerRadius={74}
                              paddingAngle={2}
                              isAnimationActive={false}
                            >
                              {report.expenseByCategory.map((entry, idx) => (
                                <Cell
                                  key={entry.category}
                                  fill={CATEGORY_COLORS[idx % CATEGORY_COLORS.length]}
                                />
                              ))}
                            </Pie>
                            <Tooltip
                              formatter={(value: number, name: string) => [
                                formatMoney(value, report.reportCurrency),
                                name,
                              ]}
                              contentStyle={{
                                borderRadius: "0.75rem",
                                borderColor: "#e2e8f0",
                                fontSize: "12px",
                              }}
                            />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>

                      <ul className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                        {report.expenseByCategory.map((slice, idx) => (
                          <li
                            key={slice.category}
                            className="flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full"
                                style={{
                                  backgroundColor:
                                    CATEGORY_COLORS[idx % CATEGORY_COLORS.length],
                                }}
                              />
                              <span className="truncate font-medium text-slate-700">
                                {slice.category}
                              </span>
                            </div>
                            <div className="shrink-0 text-right tabular-nums">
                              <span className="font-semibold text-slate-900">
                                {formatMoney(slice.amount, report.reportCurrency)}
                              </span>
                              <span className="ml-1.5 text-slate-400">
                                {slice.percentage}%
                              </span>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
              </section>

              {/* Itemized FX Ledger Table */}
              <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      Itemized FX Ledger
                    </h2>
                    <p className="text-xs text-slate-500">
                      {report.kpis.transactionCount} transaction(s) converted at exact transaction-date historical FX rates
                    </p>
                  </div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
                    {report.reportCurrency}
                  </span>
                </div>

                {/* Mobile Stacked Cards (Hidden on Desktop & Print) */}
                <div className="divide-y divide-slate-100 md:hidden print:hidden">
                  {report.transactions.map((tx) => (
                    <div key={tx.id} className="space-y-1.5 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900">
                            {tx.description}
                          </p>
                          <p className="text-xs text-slate-500">
                            {tx.transactionDate} &bull; {tx.category}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 text-sm font-semibold tabular-nums ${
                            tx.type === "INCOME"
                              ? "text-emerald-700"
                              : "text-rose-700"
                          }`}
                        >
                          {tx.type === "INCOME" ? "+" : "-"}
                          {formatMoney(tx.convertedAmount, report.reportCurrency)}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span>
                          Original:{" "}
                          <strong className="text-slate-700 tabular-nums">
                            {formatMoney(tx.originalAmount, tx.originalCurrency)}
                          </strong>
                        </span>
                        <span className="tabular-nums">
                          FX: {tx.appliedFxRate}
                          {tx.isFallbackBusinessDay ? ` (${tx.fxRateDate})` : ""}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop & A4 Print Table */}
                <div className="hidden overflow-x-auto md:block print:block">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="px-4 py-3">Date</th>
                        <th className="px-3 py-3">Type</th>
                        <th className="px-3 py-3">Category</th>
                        <th className="px-3 py-3">Description</th>
                        <th className="px-3 py-3 text-right">Original Amount</th>
                        <th className="px-3 py-3 text-right">Historical FX Rate</th>
                        <th className="px-4 py-3 text-right">
                          Converted ({report.reportCurrency})
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {report.transactions.map((tx) => (
                        <tr key={tx.id} className="print-avoid-break hover:bg-slate-50/70">
                          <td className="whitespace-nowrap px-4 py-2.5 tabular-nums text-slate-700">
                            {tx.transactionDate}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                                tx.type === "INCOME"
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-rose-50 text-rose-700"
                              }`}
                            >
                              {tx.type}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 font-medium text-slate-700">
                            {tx.category}
                          </td>
                          <td className="max-w-xs truncate px-3 py-2.5 text-slate-900">
                            {tx.description}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-slate-700">
                            {formatMoney(tx.originalAmount, tx.originalCurrency)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-slate-600">
                            <div>{tx.appliedFxRate}</div>
                            {tx.isFallbackBusinessDay && (
                              <div className="text-[10px] text-amber-700">
                                Rate date: {tx.fxRateDate}
                              </div>
                            )}
                          </td>
                          <td
                            className={`whitespace-nowrap px-4 py-2.5 text-right font-semibold tabular-nums ${
                              tx.type === "INCOME"
                                ? "text-emerald-700"
                                : "text-rose-700"
                            }`}
                          >
                            {tx.type === "INCOME" ? "+" : "-"}
                            {formatMoney(tx.convertedAmount, report.reportCurrency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-slate-900">
                        <td colSpan={6} className="px-4 py-3 text-right uppercase tracking-wider text-[11px] text-slate-600">
                          Net Balance ({report.periodLabel})
                        </td>
                        <td
                          className={`whitespace-nowrap px-4 py-3 text-right tabular-nums ${
                            report.kpis.netBalance.startsWith("-")
                              ? "text-rose-700"
                              : "text-emerald-700"
                          }`}
                        >
                          {formatMoney(report.kpis.netBalance, report.reportCurrency)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </section>
            </>
          )}

          {/* Print-Only Statement Footer */}
          <footer className="print-only border-t border-slate-300 pt-3 text-[10px] text-slate-500">
            <div className="flex items-center justify-between">
              <span>FinTrack &bull; Deterministic Historical FX Accounting (decimal.js)</span>
              <span>
                Reporting Currency: {report.reportCurrency}
                {report.isEphemeralCurrency
                  ? ` (Temporary; Global Base: ${report.defaultCurrency})`
                  : ""}
              </span>
            </div>
          </footer>
        </>
      )}
    </div>
  );
}
