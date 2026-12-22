"use client";

import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, Loader2, X } from "lucide-react";
import { DEFAULT_CATEGORIES, SUPPORTED_CURRENCIES } from "@/lib/constants";
import { convertAmount, formatMoney } from "@/lib/decimal";
import type { SerializedTransaction, TransactionType } from "@/lib/transactions";
import type { FxPreviewInfo } from "@/components/TransactionPreviewCard";

interface EditTransactionModalProps {
  transaction: SerializedTransaction | null;
  defaultCurrency: string;
  onClose: () => void;
  onUpdated: () => Promise<void> | void;
}

export function EditTransactionModal({
  transaction,
  defaultCurrency,
  onClose,
  onUpdated,
}: EditTransactionModalProps) {
  const [type, setType] = useState<TransactionType>("EXPENSE");
  const [originalCurrency, setOriginalCurrency] = useState("MYR");
  const [originalAmount, setOriginalAmount] = useState("");
  const [transactionDate, setTransactionDate] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");

  const [fxRate, setFxRate] = useState("1.000000");
  const [effectiveDate, setEffectiveDate] = useState("");
  const [fxLoading, setFxLoading] = useState(false);
  const [fxSource, setFxSource] = useState<string>("stored");
  const [isFallback, setIsFallback] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!transaction) return;
    setType(transaction.type);
    setOriginalCurrency(transaction.originalCurrency);
    setOriginalAmount(transaction.originalAmount);
    setTransactionDate(transaction.transactionDate);
    setCategory(transaction.category);
    setDescription(transaction.description);
    setFxRate(transaction.appliedFxRate);
    setEffectiveDate(transaction.fxRateDate);
    setFxSource("stored");
    setIsFallback(transaction.fxRateDate !== transaction.transactionDate);
    setError(null);
  }, [transaction]);

  // Re-fetch historical FX rate when date or currency changes during edit.
  useEffect(() => {
    if (!transaction) return;
    if (
      originalCurrency === transaction.originalCurrency &&
      transactionDate === transaction.transactionDate
    ) {
      setFxRate(transaction.appliedFxRate);
      setEffectiveDate(transaction.fxRateDate);
      setFxSource("stored");
      setIsFallback(transaction.fxRateDate !== transaction.transactionDate);
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(transactionDate)) return;

    let cancelled = false;
    setFxLoading(true);
    setError(null);

    const params = new URLSearchParams({
      from: originalCurrency,
      to: defaultCurrency,
      date: transactionDate,
    });

    fetch(`/api/fx?${params.toString()}`, { cache: "no-store" })
      .then(async (res) => {
        const data = (await res.json()) as FxPreviewInfo & { error?: string };
        if (cancelled) return;
        if (!res.ok) {
          setError(data.error ?? "Failed to fetch historical FX rate.");
          return;
        }
        setFxRate(data.rate);
        setEffectiveDate(data.effectiveDate);
        setFxSource(data.source);
        setIsFallback(data.isFallbackBusinessDay);
      })
      .catch(() => {
        if (!cancelled) {
          setError("Network error while looking up historical FX rate.");
        }
      })
      .finally(() => {
        if (!cancelled) setFxLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [transaction, originalCurrency, transactionDate, defaultCurrency]);

  if (!transaction) return null;

  let convertedPreview: string | null = null;
  let amountValid = false;
  try {
    const trimmed = originalAmount.trim();
    if (/^\d+(\.\d{1,6})?$/.test(trimmed) && Number(trimmed) > 0) {
      convertedPreview = convertAmount(trimmed, fxRate);
      amountValid = true;
    }
  } catch {
    amountValid = false;
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!amountValid) {
      setError("Amount must be a positive number.");
      return;
    }
    if (!category.trim() || !description.trim()) {
      setError("Category and description are required.");
      return;
    }

    setIsSaving(true);
    try {
      const res = await fetch(`/api/transactions/${transaction.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          originalAmount: originalAmount.trim(),
          originalCurrency,
          transactionDate,
          category: category.trim(),
          description: description.trim(),
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to update transaction.");
        return;
      }
      await onUpdated();
      onClose();
    } catch {
      setError("Network error while saving changes.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-tx-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="edit-tx-title" className="text-base font-semibold text-slate-900">
              Edit Transaction
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Updating date or currency automatically recalculates using that
              day&apos;s historical FX rate.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Live Conversion Banner */}
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold tabular-nums text-slate-800">
              {amountValid
                ? formatMoney(originalAmount, originalCurrency)
                : `${originalCurrency} —`}
            </span>
            <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
            <span className="font-bold tabular-nums text-teal-800">
              {fxLoading
                ? "Recalculating..."
                : convertedPreview
                  ? formatMoney(convertedPreview, defaultCurrency)
                  : "—"}
            </span>
            <span className="ml-auto rounded-full bg-white px-2 py-0.5 text-[11px] text-slate-600 ring-1 ring-slate-200">
              {fxSource}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            Rate: 1 {originalCurrency} = {fxRate} {defaultCurrency} &bull; Effective
            date: {effectiveDate}
            {isFallback ? " (weekend/holiday fallback)" : ""}
          </p>
        </div>

        <form onSubmit={handleSave} className="mt-4 space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-600">
                Type
              </label>
              <select
                value={type}
                onChange={(e) =>
                  setType(e.target.value === "INCOME" ? "INCOME" : "EXPENSE")
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              >
                <option value="EXPENSE">EXPENSE</option>
                <option value="INCOME">INCOME</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">
                Transaction Date
              </label>
              <input
                type="date"
                value={transactionDate}
                onChange={(e) => setTransactionDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">
                Original Currency
              </label>
              <select
                value={originalCurrency}
                onChange={(e) => setOriginalCurrency(e.target.value)}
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
              <label className="block text-xs font-medium text-slate-600">
                Original Amount
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={originalAmount}
                onChange={(e) => setOriginalAmount(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600">
              Category
            </label>
            <input
              type="text"
              list="fintrack-edit-categories"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
            <datalist id="fintrack-edit-categories">
              {DEFAULT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600">
              Description
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving || fxLoading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
            >
              {isSaving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )}
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
