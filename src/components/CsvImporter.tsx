"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Papa from "papaparse";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Info,
  Loader2,
  RotateCcw,
  Sparkles,
  Upload,
  XCircle,
} from "lucide-react";
import { useAppContext } from "@/components/AppContext";
import { BYOK_HEADER_NAME } from "@/lib/byok";
import { DEFAULT_CATEGORIES, SUPPORTED_CURRENCIES } from "@/lib/constants";
import {
  normalizeCsvRows,
  SAMPLE_BANK_CSV_CONTENT,
  SAMPLE_BANK_CSV_FILENAME,
  suggestHeuristicMapping,
  type CsvColumnMapping,
  type CsvPreviewRow,
} from "@/lib/csv-import";
import { formatMoney } from "@/lib/decimal";

type ImporterStep = "upload" | "map" | "preview" | "done";

interface AiMapBanner {
  type: "ai" | "manual" | "info";
  title: string;
  detail: string;
}

interface EditablePreviewItem extends CsvPreviewRow {
  selected: boolean;
}

export function CsvImporter() {
  const { defaultCurrency, byokKey, aiStatus, refreshSettings, showNotice } =
    useAppContext();

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<ImporterStep>("upload");
  const [isDragging, setIsDragging] = useState(false);

  const [fileName, setFileName] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Record<string, string>[]>([]);

  const [mapping, setMapping] = useState<CsvColumnMapping>(() => ({
    date: "",
    description: "",
    amountMode: "single",
    amount: "",
    debit: "",
    credit: "",
    type: "",
    currency: "",
    category: "",
    defaultCurrency,
    dateOrder: "DMY",
  }));

  const [isAutoMapping, setIsAutoMapping] = useState(false);
  const [aiBanner, setAiBanner] = useState<AiMapBanner | null>(null);

  const [isGeneratingPreview, setIsGeneratingPreview] = useState(false);
  const [previewRows, setPreviewRows] = useState<EditablePreviewItem[]>([]);
  const [previewCurrency, setPreviewCurrency] = useState(defaultCurrency);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const [isCommitting, setIsCommitting] = useState(false);
  const [commitResult, setCommitResult] = useState<{
    importedCount: number;
    skippedCount: number;
    defaultCurrency: string;
  } | null>(null);

  const sampleRows = useMemo(() => rawRows.slice(0, 5), [rawRows]);

  const runAiAutoMap = useCallback(
    async (
      csvHeaders: string[],
      csvSampleRows: Record<string, string>[],
      fallbackMapping: CsvColumnMapping
    ) => {
      setIsAutoMapping(true);
      try {
        const reqHeaders: Record<string, string> = {
          "Content-Type": "application/json",
        };
        if (byokKey.trim()) {
          reqHeaders[BYOK_HEADER_NAME] = byokKey.trim();
        }

        const res = await fetch("/api/ai/map-csv", {
          method: "POST",
          headers: reqHeaders,
          body: JSON.stringify({
            headers: csvHeaders,
            sampleRows: csvSampleRows.slice(0, 5),
          }),
        });

        const data = (await res.json()) as {
          available?: boolean;
          mapping?: CsvColumnMapping;
          reasoning?: string;
          keySource?: string;
          rowsSent?: number;
          reason?: string;
          message?: string;
        };

        if (res.ok && data.available && data.mapping) {
          setMapping({
            ...data.mapping,
            defaultCurrency: data.mapping.defaultCurrency || defaultCurrency,
          });
          setAiBanner({
            type: "ai",
            title: `AI auto-mapped columns (${data.keySource === "byok" ? "BYOK" : "Server key"})`,
            detail: `${data.reasoning ?? "Recommended mapping applied."} Only headers and the first ${data.rowsSent ?? csvSampleRows.length} sample row(s) were sent.`,
          });
          return;
        }

        setMapping(fallbackMapping);
        setAiBanner({
          type: "manual",
          title:
            data.reason === "MISSING_API_KEY"
              ? "Manual column mapping mode (no Gemini API key)"
              : "Switched to manual column mapping",
          detail:
            data.message ??
            "Select your column mappings below. Heuristic suggestions have been pre-filled where detected.",
        });
      } catch {
        setMapping(fallbackMapping);
        setAiBanner({
          type: "manual",
          title: "Manual column mapping mode",
          detail:
            "Could not reach the AI mapping service. Adjust the dropdowns below to map your columns.",
        });
      } finally {
        setIsAutoMapping(false);
      }
    },
    [byokKey, defaultCurrency]
  );

  const handleParsedCsv = useCallback(
    (file: File) => {
      setPreviewError(null);
      setCommitResult(null);

      Papa.parse<Record<string, string>>(file, {
        header: true,
        skipEmptyLines: "greedy",
        transformHeader: (header) => header.trim(),
        complete: (results) => {
          const parsedHeaders = (results.meta.fields ?? [])
            .map((h) => h.trim())
            .filter(Boolean);

          const parsedRows = (results.data ?? []).filter((row) =>
            Object.values(row).some((val) => String(val ?? "").trim() !== "")
          );

          if (parsedHeaders.length === 0 || parsedRows.length === 0) {
            showNotice(
              "error",
              "The uploaded CSV appears empty or has no recognizable header row."
            );
            return;
          }

          setFileName(file.name);
          setHeaders(parsedHeaders);
          setRawRows(parsedRows);

          const heuristic = suggestHeuristicMapping(parsedHeaders, defaultCurrency);
          setMapping(heuristic);
          setStep("map");

          void runAiAutoMap(parsedHeaders, parsedRows.slice(0, 5), heuristic);
        },
        error: (err) => {
          showNotice("error", `Failed to parse CSV: ${err.message}`);
        },
      });
    },
    [defaultCurrency, runAiAutoMap, showNotice]
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleParsedCsv(file);
    }
    e.target.value = "";
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv") && file.type !== "text/csv") {
      showNotice("error", "Please upload a .csv bank statement file.");
      return;
    }
    handleParsedCsv(file);
  };

  const handleDownloadSample = () => {
    const blob = new Blob([SAMPLE_BANK_CSV_CONTENT], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", SAMPLE_BANK_CSV_FILENAME);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showNotice("success", `Downloaded ${SAMPLE_BANK_CSV_FILENAME}`);
  };

  const canProceedToPreview = useMemo(() => {
    if (!mapping.date || !mapping.description) return false;
    if (mapping.amountMode === "split") {
      return Boolean(mapping.debit || mapping.credit);
    }
    return Boolean(mapping.amount);
  }, [mapping]);

  const handleGeneratePreview = async () => {
    if (!canProceedToPreview) {
      showNotice(
        "error",
        "Please map Date, Description, and Amount (or Debit/Credit) columns."
      );
      return;
    }

    setIsGeneratingPreview(true);
    setPreviewError(null);

    const normalized = normalizeCsvRows(rawRows, mapping);

    try {
      const res = await fetch("/api/import/csv", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "preview",
          rows: normalized,
        }),
      });

      const data = (await res.json()) as {
        defaultCurrency?: string;
        rows?: CsvPreviewRow[];
        error?: string;
      };

      if (!res.ok || !data.rows) {
        setPreviewError(
          data.error ?? "Failed to compute historical FX preview."
        );
        return;
      }

      setPreviewCurrency(data.defaultCurrency ?? defaultCurrency);
      // Valid non-duplicate rows are checked by default; probable duplicates start unchecked for safety.
      setPreviewRows(
        data.rows.map((row) => ({
          ...row,
          selected: !row.error && !row.duplicate,
        }))
      );
      setStep("preview");
    } catch {
      setPreviewError("Network error while fetching historical FX preview.");
    } finally {
      setIsGeneratingPreview(false);
    }
  };

  const previewStats = useMemo(() => {
    const total = previewRows.length;
    const valid = previewRows.filter((r) => !r.error).length;
    const invalid = previewRows.filter((r) => Boolean(r.error)).length;
    const duplicates = previewRows.filter(
      (r) => !r.error && Boolean(r.duplicate)
    ).length;
    const selected = previewRows.filter((r) => !r.error && r.selected).length;
    return { total, valid, invalid, duplicates, selected };
  }, [previewRows]);

  const toggleRowSelected = (rowIndex: number) => {
    setPreviewRows((prev) =>
      prev.map((row) =>
        row.rowIndex === rowIndex && !row.error
          ? { ...row, selected: !row.selected }
          : row
      )
    );
  };

  const updateRowField = (
    rowIndex: number,
    field: "description" | "category",
    value: string
  ) => {
    setPreviewRows((prev) =>
      prev.map((row) =>
        row.rowIndex === rowIndex ? { ...row, [field]: value } : row
      )
    );
  };

  const skipAllDuplicates = () => {
    setPreviewRows((prev) =>
      prev.map((row) =>
        row.duplicate ? { ...row, selected: false } : row
      )
    );
  };

  const selectAllValid = () => {
    setPreviewRows((prev) =>
      prev.map((row) => (!row.error ? { ...row, selected: true } : row))
    );
  };

  const clearSelection = () => {
    setPreviewRows((prev) => prev.map((row) => ({ ...row, selected: false })));
  };

  const handleCommitImport = async () => {
    const selectedRows = previewRows.filter((r) => !r.error && r.selected);
    if (selectedRows.length === 0) {
      showNotice("error", "Please select at least one valid row to import.");
      return;
    }

    setIsCommitting(true);
    setPreviewError(null);

    try {
      const payload = {
        mode: "commit" as const,
        skippedCount: previewRows.length - selectedRows.length,
        rows: selectedRows.map((row) => ({
          type: row.type,
          originalAmount: row.originalAmount,
          originalCurrency: row.originalCurrency,
          transactionDate: row.transactionDate,
          category: row.category.trim() || "Other",
          description: row.description.trim() || "(No description)",
        })),
      };

      const res = await fetch("/api/import/csv", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as {
        importedCount?: number;
        skippedCount?: number;
        defaultCurrency?: string;
        error?: string;
      };

      if (!res.ok) {
        setPreviewError(data.error ?? "Batch import failed.");
        return;
      }

      setCommitResult({
        importedCount: data.importedCount ?? selectedRows.length,
        skippedCount: data.skippedCount ?? payload.skippedCount,
        defaultCurrency: data.defaultCurrency ?? previewCurrency,
      });
      await refreshSettings();
      setStep("done");
      showNotice(
        "success",
        `Imported ${data.importedCount ?? selectedRows.length} transaction(s) with historical FX rates.`
      );
    } catch {
      setPreviewError("Network error while committing CSV import.");
    } finally {
      setIsCommitting(false);
    }
  };

  const resetImporter = () => {
    setStep("upload");
    setFileName("");
    setHeaders([]);
    setRawRows([]);
    setAiBanner(null);
    setPreviewRows([]);
    setPreviewError(null);
    setCommitResult(null);
  };

  const steps: Array<{ id: ImporterStep; label: string }> = [
    { id: "upload", label: "1. Upload CSV" },
    { id: "map", label: "2. Map Columns" },
    { id: "preview", label: "3. Preview & Import" },
  ];

  const activeStepIndex =
    step === "done" ? 3 : steps.findIndex((s) => s.id === step);

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-slate-900">
                Universal Bank CSV Importer
              </h1>
              <p className="text-sm text-slate-500">
                Compatible with any bank format &bull; AI auto-mapping or manual
                fallback &bull; Historical FX conversion
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDownloadSample}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-4 py-2 text-sm font-medium text-teal-800 transition hover:bg-teal-100"
          >
            <Download className="h-4 w-4" />
            Download Sample Bank CSV
          </button>
        </div>

        {/* Step Indicator */}
        <div className="mt-5 grid grid-cols-3 gap-2">
          {steps.map((s, idx) => {
            const isCompleted = activeStepIndex > idx;
            const isCurrent = activeStepIndex === idx;
            return (
              <div
                key={s.id}
                className={`rounded-xl border px-3 py-2 text-center text-xs font-medium transition sm:text-sm ${
                  isCurrent
                    ? "border-teal-600 bg-teal-50 text-teal-800"
                    : isCompleted
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-slate-200 bg-slate-50 text-slate-500"
                }`}
              >
                {s.label}
              </div>
            );
          })}
        </div>
      </div>

      {/* STEP 1: UPLOAD */}
      {step === "upload" && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`cursor-pointer rounded-2xl border-2 border-dashed p-8 text-center transition sm:p-12 ${
              isDragging
                ? "border-teal-500 bg-teal-50/70"
                : "border-slate-300 bg-slate-50/80 hover:border-teal-400 hover:bg-teal-50/30"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={handleFileChange}
            />
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-teal-700 shadow-sm ring-1 ring-slate-200">
              <Upload className="h-6 w-6" />
            </div>
            <p className="mt-4 text-base font-semibold text-slate-900">
              Drop your bank statement CSV here, or click to browse
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Parsed locally in your browser via PapaParse. Supports single
              Amount or split Debit / Credit columns.
            </p>
          </div>

          <div className="mt-5 flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5 text-sm text-slate-600">
              <Sparkles
                className={`mt-0.5 h-4 w-4 shrink-0 ${
                  aiStatus === "none" ? "text-slate-400" : "text-teal-600"
                }`}
              />
              <div>
                <p className="font-medium text-slate-800">
                  {aiStatus === "none"
                    ? "Manual column mapping ready (no API key required)"
                    : `AI column auto-mapping enabled (${
                        aiStatus === "byok" ? "BYOK" : "Server key"
                      })`}
                </p>
                <p className="text-xs text-slate-500">
                  {aiStatus === "none"
                    ? "Add a Gemini API key in Settings anytime to enable automatic column detection."
                    : "Privacy-first: only CSV headers and the first 5 sample rows are ever sent to Gemini."}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleDownloadSample}
              className="shrink-0 text-xs font-semibold text-teal-700 underline-offset-2 hover:underline"
            >
              Need a test file? Download sample CSV
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: MAP COLUMNS */}
      {step === "map" && (
        <div className="space-y-5">
          {/* File meta & AI banner */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900">
                  {fileName}
                </p>
                <p className="text-xs text-slate-500">
                  {rawRows.length} data row(s) detected &bull; {headers.length}{" "}
                  column(s)
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isAutoMapping}
                  onClick={() =>
                    void runAiAutoMap(
                      headers,
                      sampleRows,
                      suggestHeuristicMapping(headers, defaultCurrency)
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                >
                  {isAutoMapping ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5 text-teal-600" />
                  )}
                  Re-run AI Auto-Map
                </button>
                <button
                  type="button"
                  onClick={resetImporter}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Change File
                </button>
              </div>
            </div>

            {isAutoMapping && (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800">
                <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                Inspecting CSV headers and first 5 sample rows with Gemini...
              </div>
            )}

            {!isAutoMapping && aiBanner && (
              <div
                className={`mt-4 flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm ${
                  aiBanner.type === "ai"
                    ? "border-teal-200 bg-teal-50 text-teal-900"
                    : "border-slate-200 bg-slate-50 text-slate-700"
                }`}
              >
                {aiBanner.type === "ai" ? (
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                ) : (
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                )}
                <div>
                  <p className="font-medium">{aiBanner.title}</p>
                  <p className="mt-0.5 text-xs opacity-80">{aiBanner.detail}</p>
                </div>
              </div>
            )}
          </div>

          {/* Mapping Dropdowns */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-base font-semibold text-slate-900">
              Column Mapping
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Confirm which CSV column maps to each FinTrack transaction field.
            </p>

            {/* Amount Mode Toggle */}
            <div className="mt-4 inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1">
              <button
                type="button"
                onClick={() =>
                  setMapping((m) => ({
                    ...m,
                    amountMode: "single",
                    debit: "",
                    credit: "",
                  }))
                }
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  mapping.amountMode === "single"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Single Amount Column
              </button>
              <button
                type="button"
                onClick={() =>
                  setMapping((m) => ({
                    ...m,
                    amountMode: "split",
                    amount: "",
                  }))
                }
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  mapping.amountMode === "split"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Split Debit / Credit Columns
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {/* Date */}
              <MappingSelect
                label="Date Column"
                required
                value={mapping.date}
                headers={headers}
                onChange={(val) => setMapping((m) => ({ ...m, date: val }))}
              />

              {/* Description */}
              <MappingSelect
                label="Description Column"
                required
                value={mapping.description}
                headers={headers}
                onChange={(val) =>
                  setMapping((m) => ({ ...m, description: val }))
                }
              />

              {/* Amount or Debit/Credit */}
              {mapping.amountMode === "single" ? (
                <MappingSelect
                  label="Amount Column"
                  required
                  value={mapping.amount}
                  headers={headers}
                  onChange={(val) => setMapping((m) => ({ ...m, amount: val }))}
                />
              ) : (
                <>
                  <MappingSelect
                    label="Debit (Expense) Column"
                    value={mapping.debit}
                    headers={headers}
                    onChange={(val) =>
                      setMapping((m) => ({ ...m, debit: val }))
                    }
                  />
                  <MappingSelect
                    label="Credit (Income) Column"
                    value={mapping.credit}
                    headers={headers}
                    onChange={(val) =>
                      setMapping((m) => ({ ...m, credit: val }))
                    }
                  />
                </>
              )}

              {/* Type */}
              <MappingSelect
                label="Type Column (optional)"
                value={mapping.type}
                headers={headers}
                emptyLabel="Infer from sign / Debit & Credit"
                onChange={(val) => setMapping((m) => ({ ...m, type: val }))}
              />

              {/* Currency */}
              <MappingSelect
                label="Currency Column (optional)"
                value={mapping.currency}
                headers={headers}
                emptyLabel={`Use fallback (${mapping.defaultCurrency})`}
                onChange={(val) => setMapping((m) => ({ ...m, currency: val }))}
              />

              {/* Default Fallback Currency */}
              <label className="block">
                <span className="text-xs font-medium text-slate-700">
                  Fallback Currency
                </span>
                <select
                  value={mapping.defaultCurrency}
                  onChange={(e) =>
                    setMapping((m) => ({
                      ...m,
                      defaultCurrency: e.target.value,
                    }))
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                >
                  {SUPPORTED_CURRENCIES.map((ccy) => (
                    <option key={ccy} value={ccy}>
                      {ccy}
                    </option>
                  ))}
                </select>
              </label>

              {/* Category */}
              <MappingSelect
                label="Category Column (optional)"
                value={mapping.category}
                headers={headers}
                emptyLabel='Default to "Other"'
                onChange={(val) => setMapping((m) => ({ ...m, category: val }))}
              />

              {/* Date Order */}
              <label className="block">
                <span className="text-xs font-medium text-slate-700">
                  Ambiguous Date Format
                </span>
                <select
                  value={mapping.dateOrder}
                  onChange={(e) =>
                    setMapping((m) => ({
                      ...m,
                      dateOrder: e.target.value === "MDY" ? "MDY" : "DMY",
                    }))
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                >
                  <option value="DMY">DD/MM/YYYY (Malaysia / UK / EU)</option>
                  <option value="MDY">MM/DD/YYYY (US)</option>
                </select>
              </label>
            </div>

            {previewError && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{previewError}</span>
              </div>
            )}

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={resetImporter}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
              <button
                type="button"
                disabled={!canProceedToPreview || isGeneratingPreview}
                onClick={() => void handleGeneratePreview()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isGeneratingPreview ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ArrowRight className="h-4 w-4" />
                )}
                Preview with Historical FX
              </button>
            </div>
          </div>

          {/* First 5 Sample Rows Reference */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="text-sm font-semibold text-slate-900">
              Uploaded Sample Rows (first {sampleRows.length} of {rawRows.length})
            </h3>
            <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50">
                  <tr>
                    {headers.map((h) => (
                      <th
                        key={h}
                        className="whitespace-nowrap px-3 py-2 font-semibold text-slate-700"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {sampleRows.map((row, idx) => (
                    <tr key={idx}>
                      {headers.map((h) => (
                        <td
                          key={h}
                          className="max-w-[200px] truncate whitespace-nowrap px-3 py-2 text-slate-600"
                        >
                          {row[h] ?? ""}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: PREVIEW, DUPLICATE WARNINGS & BATCH IMPORT */}
      {step === "preview" && (
        <div className="space-y-5">
          {/* Summary Stats */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard label="Total Rows" value={previewStats.total} />
            <StatCard
              label="Selected to Import"
              value={previewStats.selected}
              tone="teal"
            />
            <StatCard
              label="Potential Duplicates"
              value={previewStats.duplicates}
              tone={previewStats.duplicates > 0 ? "amber" : "slate"}
            />
            <StatCard
              label="Invalid Rows"
              value={previewStats.invalid}
              tone={previewStats.invalid > 0 ? "red" : "slate"}
            />
          </div>

          {previewStats.duplicates > 0 && (
            <div className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                <div>
                  <p className="font-semibold">
                    {previewStats.duplicates} potential duplicate transaction(s)
                    detected
                  </p>
                  <p className="mt-0.5 text-xs text-amber-800">
                    Matched existing database records with the same date, exact
                    amount, and similar description. Duplicates are unchecked by
                    default—review and tick any you still want to import.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={skipAllDuplicates}
                className="shrink-0 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 transition hover:bg-amber-100"
              >
                Skip All Duplicates
              </button>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Preview &amp; Historical FX Conversion ({previewCurrency})
                </h2>
                <p className="text-xs text-slate-500">
                  Each row uses its exact transaction date historical FX rate
                  (cached locally in SQLite).
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={selectAllValid}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Select All Valid
                </button>
                <button
                  type="button"
                  onClick={clearSelection}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Clear All
                </button>
              </div>
            </div>

            {previewError && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{previewError}</span>
              </div>
            )}

            {/* Desktop Table */}
            <div className="mt-4 hidden overflow-x-auto rounded-xl border border-slate-200 md:block">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50 text-slate-700">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">Import</th>
                    <th className="px-3 py-2.5 font-semibold">Date</th>
                    <th className="px-3 py-2.5 font-semibold">Type</th>
                    <th className="px-3 py-2.5 font-semibold">Description</th>
                    <th className="px-3 py-2.5 font-semibold">Category</th>
                    <th className="px-3 py-2.5 text-right font-semibold">
                      Original
                    </th>
                    <th className="px-3 py-2.5 text-right font-semibold">
                      FX Rate
                    </th>
                    <th className="px-3 py-2.5 text-right font-semibold">
                      {previewCurrency}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {previewRows.map((row) => (
                    <tr
                      key={row.rowIndex}
                      className={
                        row.error
                          ? "bg-red-50/50"
                          : row.duplicate
                            ? "bg-amber-50/60"
                            : row.selected
                              ? "bg-white"
                              : "bg-slate-50/60 opacity-70"
                      }
                    >
                      <td className="px-3 py-2.5 align-top">
                        <input
                          type="checkbox"
                          checked={row.selected}
                          disabled={Boolean(row.error)}
                          onChange={() => toggleRowSelected(row.rowIndex)}
                          className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                        />
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 align-top font-mono text-slate-700">
                        {row.transactionDate}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 align-top">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            row.type === "INCOME"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-rose-100 text-rose-800"
                          }`}
                        >
                          {row.type}
                        </span>
                      </td>
                      <td className="min-w-[210px] px-3 py-2.5 align-top">
                        <input
                          type="text"
                          value={row.description}
                          disabled={Boolean(row.error)}
                          onChange={(e) =>
                            updateRowField(
                              row.rowIndex,
                              "description",
                              e.target.value
                            )
                          }
                          className="w-full rounded-lg border border-transparent bg-transparent px-1.5 py-0.5 text-xs text-slate-900 hover:border-slate-300 focus:border-teal-500 focus:bg-white focus:outline-none"
                        />
                        {row.error && (
                          <p className="mt-1 text-[11px] font-medium text-red-700">
                            {row.error}
                          </p>
                        )}
                        {row.duplicate && (
                          <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-amber-800">
                            <AlertTriangle className="h-3 w-3 shrink-0" />
                            <span>
                              {row.duplicate.reason} &mdash; matches &ldquo;
                              {row.duplicate.existingDescription}&rdquo;
                            </span>
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2.5 align-top">
                        <select
                          value={
                            DEFAULT_CATEGORIES.includes(
                              row.category as (typeof DEFAULT_CATEGORIES)[number]
                            )
                              ? row.category
                              : "Other"
                          }
                          disabled={Boolean(row.error)}
                          onChange={(e) =>
                            updateRowField(
                              row.rowIndex,
                              "category",
                              e.target.value
                            )
                          }
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 focus:border-teal-500 focus:outline-none"
                        >
                          {DEFAULT_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right align-top font-mono text-slate-800">
                        {formatMoney(row.originalAmount, row.originalCurrency)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right align-top font-mono text-slate-600">
                        {row.error ? (
                          "—"
                        ) : (
                          <div>
                            <div>{row.appliedFxRate}</div>
                            {(row.isFallbackBusinessDay ||
                              row.isClampedFuture) && (
                              <div className="text-[10px] text-amber-700">
                                Rate date: {row.fxRateDate}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right align-top font-mono font-semibold text-slate-900">
                        {row.error
                          ? "—"
                          : formatMoney(row.defaultCurrencyAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Cards */}
            <div className="mt-4 space-y-3 md:hidden">
              {previewRows.map((row) => (
                <div
                  key={row.rowIndex}
                  className={`rounded-xl border p-3.5 ${
                    row.error
                      ? "border-red-200 bg-red-50/50"
                      : row.duplicate
                        ? "border-amber-300 bg-amber-50/60"
                        : row.selected
                          ? "border-slate-200 bg-white"
                          : "border-slate-200 bg-slate-50 opacity-75"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={row.selected}
                        disabled={Boolean(row.error)}
                        onChange={() => toggleRowSelected(row.rowIndex)}
                        className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                      />
                      <span className="font-mono">{row.transactionDate}</span>
                    </label>
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        row.type === "INCOME"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-rose-100 text-rose-800"
                      }`}
                    >
                      {row.type}
                    </span>
                  </div>

                  <p className="mt-2 text-sm font-medium text-slate-900">
                    {row.description}
                  </p>

                  {row.error && (
                    <p className="mt-1 text-xs font-medium text-red-700">
                      {row.error}
                    </p>
                  )}

                  {row.duplicate && (
                    <p className="mt-1.5 flex items-start gap-1.5 rounded-lg bg-amber-100/70 px-2.5 py-1.5 text-xs text-amber-900">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>
                        {row.duplicate.reason} (matches &ldquo;
                        {row.duplicate.existingDescription}&rdquo;)
                      </span>
                    </p>
                  )}

                  {!row.error && (
                    <div className="mt-2.5 flex items-end justify-between border-t border-slate-100 pt-2 text-xs">
                      <div>
                        <p className="text-slate-500">
                          {formatMoney(row.originalAmount, row.originalCurrency)}
                        </p>
                        <p className="font-mono text-[11px] text-slate-400">
                          FX {row.appliedFxRate}
                          {row.isFallbackBusinessDay
                            ? ` (${row.fxRateDate})`
                            : ""}
                        </p>
                      </div>
                      <p className="font-mono text-sm font-semibold text-slate-900">
                        {formatMoney(row.defaultCurrencyAmount, previewCurrency)}
                      </p>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={() => setStep("map")}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to Mapping
              </button>

              <button
                type="button"
                disabled={previewStats.selected === 0 || isCommitting}
                onClick={() => void handleCommitImport()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isCommitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                Confirm &amp; Import {previewStats.selected} Transaction
                {previewStats.selected === 1 ? "" : "s"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 4: DONE */}
      {step === "done" && commitResult && (
        <div className="rounded-2xl border border-emerald-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h2 className="mt-4 text-xl font-semibold text-slate-900">
            Import Complete
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
            Successfully saved{" "}
            <span className="font-semibold text-slate-900">
              {commitResult.importedCount} transaction(s)
            </span>{" "}
            to SQLite using each row&apos;s exact transaction date historical FX
            rate ({commitResult.defaultCurrency}).
            {commitResult.skippedCount > 0 &&
              ` ${commitResult.skippedCount} row(s) were skipped.`}
          </p>
          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <Link
              href="/transactions"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-700"
            >
              View Transactions
              <ArrowRight className="h-4 w-4" />
            </Link>
            <button
              type="button"
              onClick={resetImporter}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              <RotateCcw className="h-4 w-4" />
              Import Another CSV
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function MappingSelect({
  label,
  value,
  headers,
  onChange,
  required,
  emptyLabel = "— Select column —",
}: {
  label: string;
  value: string;
  headers: string[];
  onChange: (value: string) => void;
  required?: boolean;
  emptyLabel?: string;
}) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-slate-700">
        {label}
        {required && <span className="ml-0.5 text-rose-600">*</span>}
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
      >
        <option value="">{emptyLabel}</option>
        {headers.map((header) => (
          <option key={header} value={header}>
            {header}
          </option>
        ))}
      </select>
    </label>
  );
}

function StatCard({
  label,
  value,
  tone = "slate",
}: {
  label: string;
  value: number;
  tone?: "slate" | "teal" | "amber" | "red";
}) {
  const toneClasses: Record<string, string> = {
    slate: "border-slate-200 bg-white text-slate-900",
    teal: "border-teal-200 bg-teal-50 text-teal-900",
    amber: "border-amber-200 bg-amber-50 text-amber-900",
    red: "border-red-200 bg-red-50 text-red-900",
  };
  return (
    <div className={`rounded-2xl border p-4 shadow-sm ${toneClasses[tone]}`}>
      <p className="text-xs font-medium opacity-75">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums">{value}</p>
    </div>
  );
}
