"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  PencilLine,
  RefreshCw,
} from "lucide-react";
import { DEFAULT_CATEGORIES, SUPPORTED_CURRENCIES } from "@/lib/constants";
import { convertAmount, formatMoney } from "@/lib/decimal";
import type { TransactionType } from "@/lib/transactions";

export interface TransactionDraft {
  type: TransactionType;
  originalAmount: string;
  originalCurrency: string;
  transactionDate: string;
  category: string;
  description: string;
}

export interface FxPreviewInfo {
  requestedDate: string;
  effectiveDate: string;
  baseCurrency: string;
  targetCurrency: string;
  rate: string;
  source: "identity" | "cache" | "frankfurter";
  isClampedFuture: boolean;
  isFallbackBusinessDay: boolean;
}

interface TransactionPreviewCardProps {
  draft: TransactionDraft;
  initialFx: FxPreviewInfo;
  defaultCurrency: string;
  onConfirm: (finalDraft: TransactionDraft) => Promise<void>;
  onCancel: () => void;
  title?: string;
  confirmLabel?: string;
  cancelLabel?: string;
}

export function TransactionPreviewCard({
  draft: initialDraft,
  initialFx,
  defaultCurrency,
  onConfirm,
  onCancel,
  title = "Transaction Preview",
  confirmLabel = "Confirm & Save",
  cancelLabel = "Back to Form",
}: TransactionPreviewCardProps) {
  const [draft, setDraft] = useState<TransactionDraft>(initialDraft);
  const [fx, setFx] = useState<FxPreviewInfo>(initialFx);
  const [fxLoading, setFxLoading] = useState(false);
  const [fxError, setFxError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Sync if parent supplies a new draft/fx.
  useEffect(() => {
    setDraft(initialDraft);
    setFx(initialFx);
    setFxError(null);
    setSaveError(null);
  }, [initialDraft, initialFx]);

  // Re-fetch historical FX rate whenever currency or date changes inside preview.
  useEffect(() => {
    if (
      draft.originalCurrency === fx.baseCurrency &&
      draft.transactionDate === fx.requestedDate &&
      defaultCurrency === fx.targetCurrency
    ) {
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.transactionDate)) {
      return;
    }

    let cancelled = false;
    setFxLoading(true);
    setFxError(null);

    const params = new URLSearchParams({
      from: draft.originalCurrency,
      to: defaultCurrency,
      date: draft.transactionDate,
    });

    fetch(`/api/fx?${params.toString()}`, { cache: "no-store" })
      .then(async (res) => {
        const data = (await res.json()) as FxPreviewInfo & { error?: string };
        if (cancelled) return;
        if (!res.ok) {
          setFxError(data.error ?? "Failed to refresh historical FX rate.");
          return;
        }
        setFx(data);
      })
      .catch(() => {
        if (!cancelled) {
          setFxError("Network error while refreshing historical FX rate.");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setFxLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    draft.originalCurrency,
    draft.transactionDate,
    defaultCurrency,
    fx.baseCurrency,
    fx.requestedDate,
    fx.targetCurrency,
  ]);

  let convertedAmount: string | null = null;
  let amountValid = false;
  try {
    const trimmed = draft.originalAmount.trim();
    if (/^\d+(\.\d{1,6})?$/.test(trimmed) && Number(trimmed) > 0) {
      convertedAmount = convertAmount(trimmed, fx.rate);
      amountValid = true;
    }
  } catch {
    amountValid = false;
  }

  const handleConfirm = async () => {
    setSaveError(null);
    if (!amountValid) {
      setSaveError("Please enter a valid positive amount.");
      return;
    }
    if (!draft.category.trim()) {
      setSaveError("Category is required.");
      return;
    }
    if (!draft.description.trim()) {
      setSaveError("Description is required.");
      return;
    }
    if (fxError) {
      setSaveError("Resolve the historical FX error before saving.");
      return;
    }

    setIsSaving(true);
    try {
      await onConfirm({
        ...draft,
        originalAmount: draft.originalAmount.trim(),
        category: draft.category.trim(),
        description: draft.description.trim(),
      });
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Failed to save transaction."
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="rounded-2xl border-2 border-teal-600/30 bg-teal-50/40 p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-teal-200/70 pb-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-700 text-white">
            <PencilLine className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
            <p className="text-xs text-slate-600">
              Review or edit any field below. Changes recalculate live before saving.
            </p>
          </div>
        </div>
        <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-teal-800 ring-1 ring-teal-200">
          Not Saved Yet
        </span>
      </div>

      {/* Converted Summary Banner */}
      <div className="mt-4 rounded-xl border border-teal-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                draft.type === "INCOME"
                  ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                  : "bg-rose-50 text-rose-700 ring-1 ring-rose-200"
              }`}
            >
              {draft.type}
            </span>
            <span className="font-semibold tabular-nums text-slate-800">
              {amountValid
                ? formatMoney(draft.originalAmount, draft.originalCurrency)
                : `${draft.originalCurrency} —`}
            </span>
            <ArrowRight className="h-4 w-4 text-slate-400" />
            <span className="text-base font-bold tabular-nums text-teal-800">
              {fxLoading
                ? "Calculating..."
                : convertedAmount
                  ? formatMoney(convertedAmount, defaultCurrency)
                  : "—"}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
            {fxLoading && (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-600">
                <Loader2 className="h-3 w-3 animate-spin" />
                Refreshing FX
              </span>
            )}
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-700">
              <RefreshCw className="h-3 w-3" />
              1 {draft.originalCurrency} = {fx.rate} {defaultCurrency}
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-600">
              {fx.source}
            </span>
            {fx.isFallbackBusinessDay && (
              <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-800 ring-1 ring-amber-200">
                Fallback date: {fx.effectiveDate}
              </span>
            )}
            {fx.isClampedFuture && (
              <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-sky-800 ring-1 ring-sky-200">
                Future clamped
              </span>
            )}
          </div>
        </div>
        <p className="mt-1.5 text-[11px] text-slate-500">
          Transaction date: {draft.transactionDate} &bull; Effective FX rate date:{" "}
          {fx.effectiveDate}
        </p>
      </div>

      {/* Inline Editable Fields */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label className="block text-xs font-medium text-slate-700">Type</label>
          <select
            value={draft.type}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                type: e.target.value === "INCOME" ? "INCOME" : "EXPENSE",
              }))
            }
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          >
            <option value="EXPENSE">EXPENSE</option>
            <option value="INCOME">INCOME</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700">
            Original Currency
          </label>
          <select
            value={draft.originalCurrency}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                originalCurrency: e.target.value,
              }))
            }
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          >
            {SUPPORTED_CURRENCIES.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700">
            Original Amount
          </label>
          <input
            type="text"
            inputMode="decimal"
            value={draft.originalAmount}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, originalAmount: e.target.value }))
            }
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700">
            Transaction Date
          </label>
          <input
            type="date"
            value={draft.transactionDate}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, transactionDate: e.target.value }))
            }
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700">
            Category
          </label>
          <input
            type="text"
            list="fintrack-category-options-preview"
            value={draft.category}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, category: e.target.value }))
            }
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
          <datalist id="fintrack-category-options-preview">
            {DEFAULT_CATEGORIES.map((cat) => (
              <option key={cat} value={cat} />
            ))}
          </datalist>
        </div>

        <div className="sm:col-span-2 lg:col-span-1">
          <label className="block text-xs font-medium text-slate-700">
            Description
          </label>
          <input
            type="text"
            value={draft.description}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, description: e.target.value }))
            }
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
        </div>
      </div>

      {(fxError || saveError) && (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{fxError || saveError}</span>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={isSaving}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={() => void handleConfirm()}
          disabled={isSaving || fxLoading}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-teal-800 disabled:opacity-60"
        >
          {isSaving ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5" />
          )}
          {confirmLabel}
        </button>
      </div>
    </div>
  );
}
