"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeftRight,
  BarChart3,
  Globe2,
  ShieldCheck,
  Sparkles,
  Upload,
} from "lucide-react";
import { computeNetBalance, formatMoney, sumAmounts } from "@/lib/decimal";
import type { SerializedTransaction } from "@/lib/transactions";
import { useAppContext } from "@/components/AppContext";
import { DemoDataControls } from "@/components/DemoDataControls";

const CARDS = [
  {
    title: "Transactions & AI Entry",
    description:
      "Manual forms and multilingual voice/text quick-add with a mandatory Preview-Edit-Confirm loop.",
    href: "/transactions",
    milestone: "Milestones 3 & 4",
    icon: ArrowLeftRight,
  },
  {
    title: "Universal Bank CSV Import",
    description:
      "Auto-map any bank CSV (headers + 5 rows to Gemini) with manual fallback and duplicate detection.",
    href: "/import",
    milestone: "Milestone 5",
    icon: Upload,
  },
  {
    title: "Reports & Ephemeral FX",
    description:
      "Multi-period KPIs, trend charts, temporary report currency override, and A4 print-ready PDFs.",
    href: "/reports",
    milestone: "Milestones 6 & 7",
    icon: BarChart3,
  },
  {
    title: "Currency & BYOK Settings",
    description:
      "Manage Global Default Currency recalculation, Gemini API key (localStorage), and Demo Data.",
    href: "/settings",
    milestone: "Milestone 2",
    icon: ShieldCheck,
  },
];

export default function DashboardPage() {
  const { defaultCurrency, currencyVersion, dataVersion, transactionCount } =
    useAppContext();
  const [totalIncome, setTotalIncome] = useState("0.00");
  const [totalExpense, setTotalExpense] = useState("0.00");
  const [netBalance, setNetBalance] = useState("0.00");
  const [loadedCount, setLoadedCount] = useState(0);

  const loadSummary = useCallback(async () => {
    try {
      const res = await fetch("/api/transactions", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        transactions?: SerializedTransaction[];
      };
      const rows = data.transactions ?? [];
      const income = sumAmounts(
        rows
          .filter((tx) => tx.type === "INCOME")
          .map((tx) => tx.defaultCurrencyAmount)
      );
      const expense = sumAmounts(
        rows
          .filter((tx) => tx.type === "EXPENSE")
          .map((tx) => tx.defaultCurrencyAmount)
      );
      setTotalIncome(income);
      setTotalExpense(expense);
      setNetBalance(computeNetBalance(income, expense));
      setLoadedCount(rows.length);
    } catch {
      // Keep zeroed KPIs cleanly if network fails.
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary, currencyVersion, dataVersion, transactionCount]);

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800">
              <Sparkles className="h-3.5 w-3.5" />
              FinTrack Ledger Ready
            </span>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Multi-Currency Financial Precision
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Track income and expenses across currencies with exact
              transaction-date historical FX rates, arbitrary-precision{" "}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-800">
                decimal.js
              </code>{" "}
              arithmetic, and optional BYOK Gemini AI automation.
            </p>
            <div className="mt-4">
              <DemoDataControls onChanged={loadSummary} compact />
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
            <Globe2 className="h-5 w-5 shrink-0 text-teal-700" />
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Default Base
              </p>
              <p className="font-semibold text-slate-900">{defaultCurrency}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Summary KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Total Income
          </p>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-emerald-700">
            {formatMoney(totalIncome, defaultCurrency)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {loadedCount > 0
              ? `Across ${loadedCount} record(s)`
              : "No transactions yet"}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Total Expense
          </p>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-rose-700">
            {formatMoney(totalExpense, defaultCurrency)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Historical FX per transaction date
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Net Balance
          </p>
          <p
            className={`mt-2 text-2xl font-semibold tabular-nums ${
              netBalance.startsWith("-") ? "text-rose-700" : "text-slate-900"
            }`}
          >
            {formatMoney(netBalance, defaultCurrency)}
          </p>
          <p className="mt-1 text-xs text-slate-400">Exact decimal.js math</p>
        </div>
      </section>

      {/* Module Navigation Grid */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.href}
              href={card.href}
              className="group rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-colors hover:border-teal-300"
            >
              <div className="flex items-start gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 transition-colors group-hover:bg-teal-50 group-hover:text-teal-700">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-slate-900">
                      {card.title}
                    </h2>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                      {card.milestone}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm text-slate-600">
                    {card.description}
                  </p>
                </div>
              </div>
            </Link>
          );
        })}
      </section>
    </div>
  );
}
