import Link from "next/link";
import {
  ArrowLeftRight,
  BarChart3,
  Globe2,
  ShieldCheck,
  Sparkles,
  Upload,
} from "lucide-react";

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
  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800">
              <Sparkles className="h-3.5 w-3.5" />
              FinTrack Foundation Ready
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
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
            <Globe2 className="h-5 w-5 shrink-0 text-teal-700" />
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Default Base
              </p>
              <p className="font-semibold text-slate-900">MYR (Planned)</p>
            </div>
          </div>
        </div>
      </section>

      {/* Summary KPI Placeholders */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          { label: "Total Income", value: "0.00", note: "Awaiting transactions" },
          { label: "Total Expense", value: "0.00", note: "Awaiting transactions" },
          { label: "Net Balance", value: "0.00", note: "Exact decimal math" },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              {kpi.label}
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-900">
              {kpi.value}
            </p>
            <p className="mt-1 text-xs text-slate-400">{kpi.note}</p>
          </div>
        ))}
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
