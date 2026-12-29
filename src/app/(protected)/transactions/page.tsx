"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Loader2,
  Pencil,
  Search,
  Trash2,
} from "lucide-react";
import { computeNetBalance, formatMoney, sumAmounts } from "@/lib/decimal";
import type { SerializedTransaction } from "@/lib/transactions";
import { useAppContext } from "@/components/AppContext";
import { AiQuickAdd } from "@/components/AiQuickAdd";
import { ManualTransactionForm } from "@/components/ManualTransactionForm";
import { EditTransactionModal } from "@/components/EditTransactionModal";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { DemoDataControls } from "@/components/DemoDataControls";

type TypeFilter = "ALL" | "EXPENSE" | "INCOME";

export default function TransactionsPage() {
  const {
    defaultCurrency,
    currencyVersion,
    dataVersion,
    refreshSettings,
    showNotice,
  } = useAppContext();

  const [transactions, setTransactions] = useState<SerializedTransaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [typeFilter, setTypeFilter] = useState<TypeFilter>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const [editingTx, setEditingTx] = useState<SerializedTransaction | null>(null);
  const [deletingTx, setDeletingTx] = useState<SerializedTransaction | null>(
    null
  );
  const [isDeleting, setIsDeleting] = useState(false);

  // Debounce search input to reduce redundant queries while typing.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, 200);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const loadTransactions = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const params = new URLSearchParams();
      if (typeFilter !== "ALL") params.set("type", typeFilter);
      if (debouncedSearch) params.set("search", debouncedSearch);

      const queryString = params.toString();
      const url = queryString
        ? `/api/transactions?${queryString}`
        : "/api/transactions";

      const res = await fetch(url, { cache: "no-store" });
      const data = (await res.json()) as {
        transactions?: SerializedTransaction[];
        error?: string;
      };
      if (!res.ok) {
        setFetchError(data.error ?? "Failed to load transactions.");
        return;
      }
      setTransactions(data.transactions ?? []);
    } catch {
      setFetchError("Network error while loading transactions.");
    } finally {
      setIsLoading(false);
    }
  }, [typeFilter, debouncedSearch]);

  useEffect(() => {
    void loadTransactions();
  }, [loadTransactions, currencyVersion, dataVersion]);

  const summary = useMemo(() => {
    const incomeValues = transactions
      .filter((tx) => tx.type === "INCOME")
      .map((tx) => tx.defaultCurrencyAmount);
    const expenseValues = transactions
      .filter((tx) => tx.type === "EXPENSE")
      .map((tx) => tx.defaultCurrencyAmount);

    const totalIncome = sumAmounts(incomeValues);
    const totalExpense = sumAmounts(expenseValues);
    const netBalance = computeNetBalance(totalIncome, totalExpense);

    return { totalIncome, totalExpense, netBalance };
  }, [transactions]);

  const handleSaved = async (description: string) => {
    showNotice("success", `Saved transaction: "${description}".`);
    await Promise.all([loadTransactions(), refreshSettings()]);
  };

  const handleUpdated = async () => {
    showNotice("success", "Transaction updated and FX recalculated.");
    await Promise.all([loadTransactions(), refreshSettings()]);
  };

  const handleConfirmDelete = async () => {
    if (!deletingTx) return;
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/transactions/${deletingTx.id}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        showNotice("error", data.error ?? "Failed to delete transaction.");
        return;
      }
      showNotice("success", `Deleted transaction: "${deletingTx.description}".`);
      setDeletingTx(null);
      await Promise.all([loadTransactions(), refreshSettings()]);
    } catch {
      showNotice("error", "Network error while deleting transaction.");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header & Demo Data Toolbar */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
            <ArrowLeftRight className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-slate-900">
              Transactions
            </h1>
            <p className="text-xs text-slate-500">
              AI voice/text &amp; manual entry with Preview-Edit-Confirm &bull; Historical FX in{" "}
              <span className="font-semibold text-slate-700">
                {defaultCurrency}
              </span>
            </p>
          </div>
        </div>

        <DemoDataControls onChanged={loadTransactions} compact />
      </div>

      {/* AI Multilingual Quick-Add (Voice + Text -> Preview -> Edit -> Confirm) */}
      <AiQuickAdd defaultCurrency={defaultCurrency} onSaved={handleSaved} />

      {/* Manual Entry Form (Preview -> Edit -> Confirm) */}
      <ManualTransactionForm
        defaultCurrency={defaultCurrency}
        onSaved={handleSaved}
      />

      {/* Filtered Summary KPIs */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Total Income
          </p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-emerald-700">
            {formatMoney(summary.totalIncome, defaultCurrency)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Total Expense
          </p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-rose-700">
            {formatMoney(summary.totalExpense, defaultCurrency)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Net Balance
          </p>
          <p
            className={`mt-1 text-xl font-semibold tabular-nums ${
              summary.netBalance.startsWith("-")
                ? "text-rose-700"
                : "text-slate-900"
            }`}
          >
            {formatMoney(summary.netBalance, defaultCurrency)}
          </p>
        </div>
      </section>

      {/* Filters + Ledger Container */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-medium">
            {(["ALL", "EXPENSE", "INCOME"] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setTypeFilter(option)}
                className={`rounded-md px-3 py-1.5 transition-colors ${
                  typeFilter === option
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {option === "ALL"
                  ? "All"
                  : option === "EXPENSE"
                    ? "Expense"
                    : "Income"}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search description, category, currency..."
              className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-xs focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>
        </div>

        {fetchError && (
          <div className="m-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
            {fetchError}
          </div>
        )}

        {isLoading ? (
          <div className="flex items-center justify-center gap-2 p-10 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-teal-700" />
            Loading transactions...
          </div>
        ) : transactions.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 p-10 text-center">
            <p className="text-sm font-medium text-slate-700">
              No transactions found
            </p>
            <p className="max-w-md text-xs text-slate-500">
              {debouncedSearch || typeFilter !== "ALL"
                ? "Try clearing your search or type filter to view more records."
                : "Add your first transaction above, or click Load Sample Demo Data to explore multi-currency historical FX records immediately."}
            </p>
            {!debouncedSearch && typeFilter === "ALL" && (
              <div className="mt-1">
                <DemoDataControls onChanged={loadTransactions} />
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Desktop Table (>= 768px) */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Description</th>
                    <th className="px-4 py-3 text-right">Original</th>
                    <th className="px-4 py-3 text-right">FX Rate</th>
                    <th className="px-4 py-3 text-right">
                      Converted ({defaultCurrency})
                    </th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {transactions.map((tx) => {
                    const isFallback = tx.fxRateDate !== tx.transactionDate;
                    return (
                      <tr
                        key={tx.id}
                        className="transition-colors hover:bg-slate-50/70"
                      >
                        <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-slate-600">
                          {tx.transactionDate}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              tx.type === "INCOME"
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-rose-50 text-rose-700"
                            }`}
                          >
                            {tx.type}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-slate-700">
                          {tx.category}
                        </td>
                        <td className="max-w-[240px] truncate px-4 py-3 text-xs text-slate-600">
                          {tx.description}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right text-xs font-medium tabular-nums text-slate-800">
                          {formatMoney(tx.originalAmount, tx.originalCurrency)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right text-[11px] tabular-nums text-slate-500">
                          <div>{tx.appliedFxRate}</div>
                          {isFallback && (
                            <div className="text-[10px] text-amber-700">
                              rate {tx.fxRateDate}
                            </div>
                          )}
                        </td>
                        <td
                          className={`whitespace-nowrap px-4 py-3 text-right text-xs font-semibold tabular-nums ${
                            tx.type === "INCOME"
                              ? "text-emerald-700"
                              : "text-slate-900"
                          }`}
                        >
                          {tx.type === "INCOME" ? "+" : "-"}
                          {formatMoney(tx.defaultCurrencyAmount)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setEditingTx(tx)}
                              className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-teal-50 hover:text-teal-700"
                              title="Edit transaction"
                              aria-label={`Edit ${tx.description}`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingTx(tx)}
                              className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-700"
                              title="Delete transaction"
                              aria-label={`Delete ${tx.description}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Cards (< 768px) — zero horizontal overflow */}
            <div className="divide-y divide-slate-100 md:hidden">
              {transactions.map((tx) => {
                const isFallback = tx.fxRateDate !== tx.transactionDate;
                return (
                  <div key={tx.id} className="space-y-2 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {tx.description}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                          <span className="tabular-nums">
                            {tx.transactionDate}
                          </span>
                          <span>&bull;</span>
                          <span className="font-medium text-slate-700">
                            {tx.category}
                          </span>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <p
                          className={`text-sm font-semibold tabular-nums ${
                            tx.type === "INCOME"
                              ? "text-emerald-700"
                              : "text-slate-900"
                          }`}
                        >
                          {tx.type === "INCOME" ? "+" : "-"}
                          {formatMoney(
                            tx.defaultCurrencyAmount,
                            defaultCurrency
                          )}
                        </p>
                        <p className="text-[11px] tabular-nums text-slate-500">
                          {formatMoney(tx.originalAmount, tx.originalCurrency)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-slate-500">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            tx.type === "INCOME"
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-rose-50 text-rose-700"
                          }`}
                        >
                          {tx.type}
                        </span>
                        <span className="tabular-nums">
                          FX {tx.appliedFxRate}
                        </span>
                        {isFallback && (
                          <span className="text-amber-700">
                            ({tx.fxRateDate})
                          </span>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setEditingTx(tx)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-teal-50 hover:text-teal-700"
                        >
                          <Pencil className="h-3 w-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingTx(tx)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-rose-50 hover:text-rose-700"
                        >
                          <Trash2 className="h-3 w-3" />
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* Edit Modal */}
      <EditTransactionModal
        transaction={editingTx}
        defaultCurrency={defaultCurrency}
        onClose={() => setEditingTx(null)}
        onUpdated={handleUpdated}
      />

      {/* Delete Confirmation Modal */}
      <ConfirmDialog
        open={Boolean(deletingTx)}
        title="Delete Transaction"
        description={
          deletingTx
            ? `Are you sure you want to delete "${deletingTx.description}" (${formatMoney(
                deletingTx.originalAmount,
                deletingTx.originalCurrency
              )} on ${deletingTx.transactionDate})? This action cannot be undone.`
            : ""
        }
        confirmLabel="Delete"
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingTx(null)}
      />
    </div>
  );
}
