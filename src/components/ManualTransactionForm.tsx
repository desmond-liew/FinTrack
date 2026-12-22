"use client";

import { useState } from "react";
import { Eye, Loader2, PlusCircle } from "lucide-react";
import { DEFAULT_CATEGORIES, SUPPORTED_CURRENCIES } from "@/lib/constants";
import type { TransactionType } from "@/lib/transactions";
import {
  TransactionPreviewCard,
  type FxPreviewInfo,
  type TransactionDraft,
} from "@/components/TransactionPreviewCard";

interface ManualTransactionFormProps {
  defaultCurrency: string;
  onSaved: (description: string) => Promise<void> | void;
}

function getTodayLocalIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function ManualTransactionForm({
  defaultCurrency,
  onSaved,
}: ManualTransactionFormProps) {
  const [type, setType] = useState<TransactionType>("EXPENSE");
  const [originalCurrency, setOriginalCurrency] = useState<string>(defaultCurrency);
  const [originalAmount, setOriginalAmount] = useState("");
  const [transactionDate, setTransactionDate] = useState(getTodayLocalIso);
  const [category, setCategory] = useState<string>("Food & Dining");
  const [description, setDescription] = useState("");

  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [previewDraft, setPreviewDraft] = useState<TransactionDraft | null>(null);
  const [previewFx, setPreviewFx] = useState<FxPreviewInfo | null>(null);

  const handleRequestPreview = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedAmount = originalAmount.trim();
    if (!/^\d+(\.\d{1,6})?$/.test(trimmedAmount) || Number(trimmedAmount) <= 0) {
      setFormError("Please enter a valid positive amount (up to 6 decimal places).");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(transactionDate)) {
      setFormError("Please choose a valid transaction date.");
      return;
    }
    if (!category.trim()) {
      setFormError("Please select or enter a category.");
      return;
    }
    if (!description.trim()) {
      setFormError("Please enter a brief description.");
      return;
    }

    setIsLoadingPreview(true);
    try {
      const params = new URLSearchParams({
        from: originalCurrency,
        to: defaultCurrency,
        date: transactionDate,
      });
      const res = await fetch(`/api/fx?${params.toString()}`, {
        cache: "no-store",
      });
      const data = (await res.json()) as FxPreviewInfo & { error?: string };
      if (!res.ok) {
        setFormError(data.error ?? "Could not fetch historical FX rate.");
        return;
      }

      setPreviewDraft({
        type,
        originalAmount: trimmedAmount,
        originalCurrency,
        transactionDate,
        category: category.trim(),
        description: description.trim(),
      });
      setPreviewFx(data);
    } catch {
      setFormError("Network error while fetching historical FX rate.");
    } finally {
      setIsLoadingPreview(false);
    }
  };

  const handleConfirmSave = async (finalDraft: TransactionDraft) => {
    const res = await fetch("/api/transactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(finalDraft),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      throw new Error(data.error ?? "Failed to save transaction.");
    }

    setPreviewDraft(null);
    setPreviewFx(null);
    setOriginalAmount("");
    setDescription("");
    await onSaved(finalDraft.description);
  };

  if (previewDraft && previewFx) {
    return (
      <TransactionPreviewCard
        draft={previewDraft}
        initialFx={previewFx}
        defaultCurrency={defaultCurrency}
        onConfirm={handleConfirmSave}
        onCancel={() => {
          setPreviewDraft(null);
          setPreviewFx(null);
        }}
      />
    );
  }

  return (
    <form
      onSubmit={handleRequestPreview}
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
            <PlusCircle className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Manual Transaction Entry
            </h2>
            <p className="text-xs text-slate-500">
              Submitting opens a live historical FX preview before saving to SQLite.
            </p>
          </div>
        </div>

        {/* Expense / Income Toggle */}
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setType("EXPENSE");
              if (["Salary", "Freelance", "Investment"].includes(category)) {
                setCategory("Food & Dining");
              }
            }}
            className={`rounded-md px-3 py-1.5 transition-colors ${
              type === "EXPENSE"
                ? "bg-rose-600 text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Expense
          </button>
          <button
            type="button"
            onClick={() => {
              setType("INCOME");
              if (
                ["Food & Dining", "Groceries", "Transport", "Shopping"].includes(
                  category
                )
              ) {
                setCategory("Salary");
              }
            }}
            className={`rounded-md px-3 py-1.5 transition-colors ${
              type === "INCOME"
                ? "bg-emerald-600 text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Income
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <label
            htmlFor="tx-currency"
            className="block text-xs font-medium text-slate-600"
          >
            Currency
          </label>
          <select
            id="tx-currency"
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
          <label
            htmlFor="tx-amount"
            className="block text-xs font-medium text-slate-600"
          >
            Amount
          </label>
          <input
            id="tx-amount"
            type="text"
            inputMode="decimal"
            placeholder="0.00"
            value={originalAmount}
            onChange={(e) => setOriginalAmount(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
        </div>

        <div>
          <label
            htmlFor="tx-date"
            className="block text-xs font-medium text-slate-600"
          >
            Transaction Date
          </label>
          <input
            id="tx-date"
            type="date"
            value={transactionDate}
            onChange={(e) => setTransactionDate(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
        </div>

        <div>
          <label
            htmlFor="tx-category"
            className="block text-xs font-medium text-slate-600"
          >
            Category
          </label>
          <input
            id="tx-category"
            type="text"
            list="fintrack-category-options"
            placeholder="Select or type..."
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
          <datalist id="fintrack-category-options">
            {DEFAULT_CATEGORIES.map((cat) => (
              <option key={cat} value={cat} />
            ))}
          </datalist>
        </div>

        <div className="sm:col-span-2 lg:col-span-1">
          <label
            htmlFor="tx-description"
            className="block text-xs font-medium text-slate-600"
          >
            Description
          </label>
          <input
            id="tx-description"
            type="text"
            placeholder="e.g. Tokyo ramen dinner"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
        </div>
      </div>

      {formError && (
        <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
          {formError}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] text-slate-500">
          Converted to Global Default Currency:{" "}
          <span className="font-semibold text-slate-700">{defaultCurrency}</span>
        </p>
        <button
          type="submit"
          disabled={isLoadingPreview}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
        >
          {isLoadingPreview ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Eye className="h-3.5 w-3.5" />
          )}
          Preview Transaction
        </button>
      </div>
    </form>
  );
}
