"use client";

import { useState } from "react";
import { Database, Loader2, Trash2 } from "lucide-react";
import { useAppContext } from "@/components/AppContext";
import { ConfirmDialog } from "@/components/ConfirmDialog";

interface DemoDataControlsProps {
  onChanged?: () => Promise<void> | void;
  compact?: boolean;
}

export function DemoDataControls({
  onChanged,
  compact = false,
}: DemoDataControlsProps) {
  const { refreshSettings, showNotice } = useAppContext();
  const [isLoadingSeed, setIsLoadingSeed] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [clearDialogOpen, setClearDialogOpen] = useState(false);

  const handleLoadDemo = async () => {
    setIsLoadingSeed(true);
    try {
      const res = await fetch("/api/demo/seed", { method: "POST" });
      const data = (await res.json()) as {
        insertedCount?: number;
        skippedCount?: number;
        defaultCurrency?: string;
        message?: string;
        error?: string;
      };

      if (!res.ok) {
        showNotice("error", data.error ?? "Failed to load sample demo data.");
        return;
      }

      const inserted = data.insertedCount ?? 0;
      const skipped = data.skippedCount ?? 0;
      if (inserted === 0) {
        showNotice(
          "success",
          data.message ?? "Sample demo data is already loaded."
        );
      } else {
        showNotice(
          "success",
          `Loaded ${inserted} sample transaction(s) in ${data.defaultCurrency ?? "base currency"}${
            skipped > 0 ? ` (${skipped} already present)` : ""
          }.`
        );
      }

      await refreshSettings();
      await onChanged?.();
    } catch {
      showNotice("error", "Network error while loading sample demo data.");
    } finally {
      setIsLoadingSeed(false);
    }
  };

  const handleClearDemo = async () => {
    setIsClearing(true);
    try {
      const res = await fetch("/api/demo/seed?scope=demo", {
        method: "DELETE",
      });
      const data = (await res.json()) as {
        deletedCount?: number;
        error?: string;
      };

      if (!res.ok) {
        showNotice("error", data.error ?? "Failed to clear sample demo data.");
        return;
      }

      const deleted = data.deletedCount ?? 0;
      showNotice(
        "success",
        deleted > 0
          ? `Removed ${deleted} sample demo transaction(s).`
          : "No sample demo transactions were found to remove."
      );
      setClearDialogOpen(false);
      await refreshSettings();
      await onChanged?.();
    } catch {
      showNotice("error", "Network error while clearing sample demo data.");
    } finally {
      setIsClearing(false);
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void handleLoadDemo()}
          disabled={isLoadingSeed || isClearing}
          className={`inline-flex items-center gap-1.5 rounded-lg bg-teal-700 font-semibold text-white shadow-sm transition-colors hover:bg-teal-800 disabled:opacity-60 ${
            compact ? "px-3 py-1.5 text-xs" : "px-4 py-2 text-xs"
          }`}
        >
          {isLoadingSeed ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Database className="h-3.5 w-3.5" />
          )}
          Load Sample Demo Data
        </button>

        <button
          type="button"
          onClick={() => setClearDialogOpen(true)}
          disabled={isLoadingSeed || isClearing}
          className={`inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white font-medium text-slate-700 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-60 ${
            compact ? "px-3 py-1.5 text-xs" : "px-4 py-2 text-xs"
          }`}
        >
          <Trash2 className="h-3.5 w-3.5" />
          Clear Demo Data
        </button>
      </div>

      <ConfirmDialog
        open={clearDialogOpen}
        title="Clear Sample Demo Data"
        description="This safely removes only the built-in sample demo transactions (MYR, USD, JPY, SGD, EUR) and keeps any personal transactions you created manually."
        confirmLabel="Remove Demo Records"
        isLoading={isClearing}
        onConfirm={handleClearDemo}
        onCancel={() => setClearDialogOpen(false)}
      />
    </>
  );
}
