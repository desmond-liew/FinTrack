import { ArrowLeftRight } from "lucide-react";

export default function TransactionsPage() {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
          <ArrowLeftRight className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Transactions</h1>
          <p className="text-sm text-slate-500">
            Manual CRUD &bull; Multilingual AI Voice/Text Entry &bull; Preview-Edit-Confirm Flow
          </p>
        </div>
      </div>
      <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
        <p className="text-sm font-medium text-slate-700">
          Planned for Milestones 3 &amp; 4
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Database schema is ready. Full transaction entry, historical FX previews,
          and sample demo data loading will be implemented next.
        </p>
      </div>
    </div>
  );
}
