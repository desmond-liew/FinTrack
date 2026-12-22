import { BarChart3 } from "lucide-react";

export default function ReportsPage() {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
          <BarChart3 className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-lg font-semibold text-slate-900">
            Financial Reports
          </h1>
          <p className="text-sm text-slate-500">
            Multi-Period Analytics &bull; Ephemeral Report Currency &bull; A4 Print-Ready Statement
          </p>
        </div>
      </div>
      <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
        <p className="text-sm font-medium text-slate-700">
          Planned for Milestones 6 &amp; 7
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Interactive Recharts visualizations, temporary local-state currency
          switching, and desktop-width A4 PDF printing will live here.
        </p>
      </div>
    </div>
  );
}
