import { Settings } from "lucide-react";

export default function SettingsPage() {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
          <Settings className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Settings</h1>
          <p className="text-sm text-slate-500">
            Global Default Currency &bull; BYOK Gemini API Key &bull; Sample Demo Data
          </p>
        </div>
      </div>
      <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
        <p className="text-sm font-medium text-slate-700">
          Planned for Milestone 2
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Configure your persisted Global Default Currency (with automatic
          historical recalculation) and manage your browser-stored Gemini API key.
        </p>
      </div>
    </div>
  );
}
