import { Upload } from "lucide-react";

export default function ImportCsvPage() {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
          <Upload className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Import CSV</h1>
          <p className="text-sm text-slate-500">
            Universal Bank CSV Importer &bull; AI Column Auto-Mapping &bull; Manual Fallback
          </p>
        </div>
      </div>
      <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
        <p className="text-sm font-medium text-slate-700">
          Planned for Milestone 5
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Upload statements in any format, map columns manually or via Gemini
          (headers + first 5 rows only), flag duplicates, and batch-import with
          historical FX conversion.
        </p>
      </div>
    </div>
  );
}
