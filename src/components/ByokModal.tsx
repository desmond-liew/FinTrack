"use client";

import { useEffect, useState } from "react";
import { Eye, EyeOff, KeyRound, ShieldCheck, Trash2, X } from "lucide-react";
import { useAppContext } from "@/components/AppContext";

export function ByokModal() {
  const {
    isByokModalOpen,
    closeByokModal,
    byokKey,
    isDemo,
    serverKeyConfigured,
    aiStatus,
    saveByokKey,
    clearByokKey,
  } = useAppContext();

  const [draft, setDraft] = useState(byokKey);
  const [showKey, setShowKey] = useState(false);

  useEffect(() => {
    if (isByokModalOpen) {
      setDraft(byokKey);
      setShowKey(false);
    }
  }, [isByokModalOpen, byokKey]);

  if (!isByokModalOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    saveByokKey(draft);
    closeByokModal();
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="byok-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="byok-modal-title"
                className="text-base font-semibold text-slate-900"
              >
                Gemini API Key (BYOK)
              </h2>
              <p className="text-xs text-slate-500">
                Bring Your Own Key &bull; Stored locally in your browser
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeByokModal}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Active Status Banner */}
        <div
          className={`mt-4 flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
            aiStatus === "byok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : aiStatus === "env"
                ? "border-sky-200 bg-sky-50 text-sky-800"
                : "border-amber-200 bg-amber-50 text-amber-800"
          }`}
        >
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>
            {aiStatus === "byok"
              ? "Active: Using your browser-stored Gemini API key."
              : aiStatus === "env"
                ? "Active: Falling back to server .env GEMINI_API_KEY."
                : isDemo
                  ? "Demo Mode: Add your own BYOK key to use AI features. Core non-AI features work 100%."
                  : "AI Off (Graceful Mode): All core non-AI features work 100%."}
          </span>
        </div>

        <form onSubmit={handleSave} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="gemini-api-key-input"
              className="block text-xs font-medium text-slate-700"
            >
              Google Gemini API Key
            </label>
            <div className="relative mt-1.5">
              <input
                id="gemini-api-key-input"
                type={showKey ? "text" : "password"}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="AIzaSy..."
                autoComplete="off"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-700"
                aria-label={showKey ? "Hide API key" : "Show API key"}
              >
                {showKey ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
              Your key is saved only in{" "}
              <code className="rounded bg-slate-100 px-1 py-0.5 text-slate-700">
                localStorage
              </code>{" "}
              and forwarded per AI request via the{" "}
              <code className="rounded bg-slate-100 px-1 py-0.5 text-slate-700">
                x-gemini-api-key
              </code>{" "}
              header. FinTrack never persists it to SQLite.
            </p>
            {serverKeyConfigured && !byokKey && (
              <p className="mt-1 text-[11px] text-sky-700">
                A server-side fallback key is detected and will be used when this
                field is empty.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {byokKey ? (
              <button
                type="button"
                onClick={() => {
                  clearByokKey();
                  setDraft("");
                  closeByokModal();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-2 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear Key
              </button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={closeByokModal}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white shadow-sm transition-colors hover:bg-teal-800"
              >
                Save Key
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
