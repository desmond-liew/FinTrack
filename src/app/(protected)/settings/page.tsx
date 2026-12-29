"use client";

import { useState } from "react";
import {
  Globe2,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { SUPPORTED_CURRENCIES } from "@/lib/constants";
import { convertAmount, formatMoney } from "@/lib/decimal";
import { useAppContext } from "@/components/AppContext";
import { DemoDataControls } from "@/components/DemoDataControls";

interface FxTestResult {
  requestedDate: string;
  effectiveDate: string;
  baseCurrency: string;
  targetCurrency: string;
  rate: string;
  source: "identity" | "cache" | "frankfurter";
  isClampedFuture: boolean;
  isFallbackBusinessDay: boolean;
}

export default function SettingsPage() {
  const {
    defaultCurrency,
    isUpdatingCurrency,
    changeDefaultCurrency,
    transactionCount,
    cachedRatesCount,
    aiStatus,
    openByokModal,
    refreshSettings,
  } = useAppContext();

  const [fxFrom, setFxFrom] = useState("USD");
  const [fxTo, setFxTo] = useState("MYR");
  const [fxDate, setFxDate] = useState("2025-01-12"); // Sunday to showcase fallback
  const [fxAmount, setFxAmount] = useState("100.00");
  const [fxLoading, setFxLoading] = useState(false);
  const [fxError, setFxError] = useState<string | null>(null);
  const [fxResult, setFxResult] = useState<FxTestResult | null>(null);

  const handleLookupFx = async (e: React.FormEvent) => {
    e.preventDefault();
    setFxLoading(true);
    setFxError(null);
    setFxResult(null);
    try {
      const params = new URLSearchParams({
        from: fxFrom,
        to: fxTo,
        date: fxDate,
      });
      const res = await fetch(`/api/fx?${params.toString()}`, {
        cache: "no-store",
      });
      const data = (await res.json()) as FxTestResult & { error?: string };
      if (!res.ok) {
        setFxError(data.error ?? "Failed to fetch historical FX rate.");
        return;
      }
      setFxResult(data);
      void refreshSettings();
    } catch {
      setFxError("Network error while querying /api/fx.");
    } finally {
      setFxLoading(false);
    }
  };

  let convertedPreview: string | null = null;
  if (fxResult && fxAmount.trim()) {
    try {
      convertedPreview = formatMoney(
        convertAmount(fxAmount, fxResult.rate),
        fxResult.targetCurrency
      );
    } catch {
      convertedPreview = null;
    }
  }

  return (
    <div className="space-y-6">
      {/* Global Default Currency Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <Globe2 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold text-slate-900">
                Global Default Currency
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Changing this setting automatically recalculates{" "}
                <code className="rounded bg-slate-100 px-1 py-0.5 text-xs text-slate-700">
                  defaultCurrencyAmount
                </code>{" "}
                for all existing transactions using each record&apos;s exact
                transaction-date historical FX rate.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isUpdatingCurrency && (
              <Loader2 className="h-4 w-4 animate-spin text-teal-700" />
            )}
            <select
              value={defaultCurrency}
              disabled={isUpdatingCurrency}
              onChange={(e) => void changeDefaultCurrency(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:opacity-60"
            >
              {SUPPORTED_CURRENCIES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:max-w-sm">
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Transactions
            </p>
            <p className="mt-0.5 text-lg font-semibold tabular-nums text-slate-900">
              {transactionCount}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Cached FX Rates
            </p>
            <p className="mt-0.5 text-lg font-semibold tabular-nums text-slate-900">
              {cachedRatesCount}
            </p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <p className="text-xs text-slate-500">
            Need realistic multi-currency records to test FX recalculation?
          </p>
          <DemoDataControls compact />
        </div>
      </section>

      {/* BYOK Gemini API Key Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                BYOK Gemini API Key
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Power multilingual voice/text parsing and AI bank CSV column
                auto-mapping with your own key. Non-AI features always work
                without a key.
              </p>
              <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700">
                <ShieldCheck className="h-3.5 w-3.5 text-teal-700" />
                {aiStatus === "byok"
                  ? "Using Browser localStorage Key"
                  : aiStatus === "env"
                    ? "Using Server .env Fallback"
                    : "Graceful Degradation Mode (No Key)"}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={openByokModal}
            className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white shadow-sm transition-colors hover:bg-teal-800"
          >
            Configure Key
          </button>
        </div>
      </section>

      {/* Live Historical FX Engine Tester */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
            <RefreshCw className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Historical FX Rate Engine Tester
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Verify Frankfurter API lookup, PostgreSQL caching, weekend/holiday
              fallback, future-date clamping, and exact{" "}
              <code className="rounded bg-slate-100 px-1 py-0.5 text-xs text-slate-700">
                decimal.js
              </code>{" "}
              conversion.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleLookupFx}
          className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5"
        >
          <div>
            <label className="block text-xs font-medium text-slate-600">
              Amount
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={fxAmount}
              onChange={(e) => setFxAmount(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">
              From
            </label>
            <select
              value={fxFrom}
              onChange={(e) => setFxFrom(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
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
              To
            </label>
            <select
              value={fxTo}
              onChange={(e) => setFxTo(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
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
              Date (YYYY-MM-DD)
            </label>
            <input
              type="date"
              value={fxDate}
              onChange={(e) => setFxDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={fxLoading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
            >
              {fxLoading && <Loader2 className="h-4 w-4 animate-spin" />}
              Lookup Rate
            </button>
          </div>
        </form>

        {fxError && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
            {fxError}
          </div>
        )}

        {fxResult && (
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-slate-900">
                1 {fxResult.baseCurrency} ={" "}
                <span className="tabular-nums text-teal-700">
                  {fxResult.rate}
                </span>{" "}
                {fxResult.targetCurrency}
              </p>
              <div className="flex flex-wrap gap-1.5 text-[11px] font-medium">
                <span className="rounded-full bg-white px-2.5 py-0.5 text-slate-700 ring-1 ring-slate-200">
                  Source: {fxResult.source}
                </span>
                {fxResult.isFallbackBusinessDay && (
                  <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-800 ring-1 ring-amber-200">
                    Fallback business day: {fxResult.effectiveDate}
                  </span>
                )}
                {fxResult.isClampedFuture && (
                  <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-sky-800 ring-1 ring-sky-200">
                    Future date clamped
                  </span>
                )}
              </div>
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              Requested: {fxResult.requestedDate} &bull; Effective rate date:{" "}
              {fxResult.effectiveDate}
              {convertedPreview ? (
                <>
                  {" "}
                  &bull; Converted:{" "}
                  <span className="font-semibold text-slate-800 tabular-nums">
                    {convertedPreview}
                  </span>
                </>
              ) : null}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
