"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  KeyRound,
  Loader2,
  Mic,
  MicOff,
  Sparkles,
} from "lucide-react";
import { BYOK_HEADER_NAME } from "@/lib/byok";
import { useAppContext } from "@/components/AppContext";
import {
  TransactionPreviewCard,
  type FxPreviewInfo,
  type TransactionDraft,
} from "@/components/TransactionPreviewCard";

interface AiQuickAddProps {
  defaultCurrency: string;
  onSaved: (description: string) => Promise<void> | void;
}

type SpeechLocaleCode = "EN" | "ZH" | "MS";

const SPEECH_LOCALES: { code: SpeechLocaleCode; lang: string; label: string }[] = [
  { code: "EN", lang: "en-US", label: "EN" },
  { code: "ZH", lang: "zh-CN", label: "ZH" },
  { code: "MS", lang: "ms-MY", label: "MS" },
];

const EXAMPLE_PROMPTS = [
  { label: "EN", text: "Lunch with team yesterday 45.50 SGD" },
  { label: "ZH", text: "5天前买咖啡花了 18.90 MYR" },
  { label: "MS", text: "Semalam isi minyak RM 60" },
];

interface SpeechRecognitionResultItem {
  transcript: string;
}

interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: {
    isFinal: boolean;
    [index: number]: SpeechRecognitionResultItem;
  };
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function getTodayLocalIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function AiQuickAdd({ defaultCurrency, onSaved }: AiQuickAddProps) {
  const { byokKey, aiStatus, openByokModal } = useAppContext();

  const [input, setInput] = useState("");
  const [speechLocale, setSpeechLocale] = useState<SpeechLocaleCode>("EN");
  const [speechSupported, setSpeechSupported] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);

  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [isMissingKeyError, setIsMissingKeyError] = useState(false);

  const [previewDraft, setPreviewDraft] = useState<TransactionDraft | null>(null);
  const [previewFx, setPreviewFx] = useState<FxPreviewInfo | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const baseTextRef = useRef("");

  // Detect browser Web Speech API support after mount to avoid hydration mismatches.
  useEffect(() => {
    setSpeechSupported(getSpeechRecognitionConstructor() !== null);
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore cleanup errors.
      }
    };
  }, []);

  const stopListening = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore stop errors if already stopped.
    }
    recognitionRef.current = null;
    setIsListening(false);
  };

  const toggleVoiceInput = () => {
    setSpeechError(null);
    setParseError(null);

    if (isListening) {
      stopListening();
      return;
    }

    const SpeechCtor = getSpeechRecognitionConstructor();
    if (!SpeechCtor) {
      setSpeechSupported(false);
      return;
    }

    try {
      const recognition = new SpeechCtor();
      const selected =
        SPEECH_LOCALES.find((item) => item.code === speechLocale) ??
        SPEECH_LOCALES[0];

      recognition.lang = selected.lang;
      recognition.continuous = false;
      recognition.interimResults = true;

      baseTextRef.current = input.trim();

      recognition.onresult = (event) => {
        let transcript = "";
        for (let i = 0; i < event.results.length; i += 1) {
          const result = event.results[i];
          if (result?.[0]?.transcript) {
            transcript += result[0].transcript;
          }
        }
        const combined = baseTextRef.current
          ? `${baseTextRef.current} ${transcript.trim()}`
          : transcript.trim();
        setInput(combined);
      };

      recognition.onerror = (event) => {
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          setSpeechError(
            "Microphone access was denied. Please allow microphone permission in your browser settings."
          );
        } else if (event.error !== "aborted" && event.error !== "no-speech") {
          setSpeechError(`Voice input error: ${event.error}`);
        }
        setIsListening(false);
        recognitionRef.current = null;
      };

      recognition.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      setIsListening(true);
      recognition.start();
    } catch {
      setSpeechError("Could not start voice recognition in this browser.");
      setIsListening(false);
      recognitionRef.current = null;
    }
  };

  const handleParse = async (e: React.FormEvent) => {
    e.preventDefault();
    setParseError(null);
    setSpeechError(null);
    setIsMissingKeyError(false);

    if (isListening) {
      stopListening();
    }

    const trimmed = input.trim();
    if (!trimmed) {
      setParseError("Please type or dictate a transaction first.");
      return;
    }

    setIsParsing(true);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (byokKey.trim()) {
        headers[BYOK_HEADER_NAME] = byokKey.trim();
      }

      const res = await fetch("/api/ai/parse-transaction", {
        method: "POST",
        headers,
        body: JSON.stringify({
          input: trimmed,
          referenceDate: getTodayLocalIso(),
        }),
      });

      const data = (await res.json()) as {
        draft?: TransactionDraft;
        fx?: FxPreviewInfo;
        error?: string;
        code?: string;
      };

      if (!res.ok || !data.draft || !data.fx) {
        if (data.code === "MISSING_API_KEY") {
          setIsMissingKeyError(true);
        }
        setParseError(
          data.error ?? "Failed to parse transaction. Please try again."
        );
        return;
      }

      // Mandatory Preview-Edit-Confirm: open preview instead of saving directly.
      setPreviewDraft(data.draft);
      setPreviewFx(data.fx);
    } catch {
      setParseError("Network error while contacting AI parsing endpoint.");
    } finally {
      setIsParsing(false);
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
    setInput("");
    await onSaved(finalDraft.description);
  };

  if (previewDraft && previewFx) {
    return (
      <TransactionPreviewCard
        draft={previewDraft}
        initialFx={previewFx}
        defaultCurrency={defaultCurrency}
        title="AI Transaction Preview"
        confirmLabel="Confirm & Save"
        cancelLabel="Back to AI Entry"
        onConfirm={handleConfirmSave}
        onCancel={() => {
          setPreviewDraft(null);
          setPreviewFx(null);
        }}
      />
    );
  }

  const showNoKeyBanner = aiStatus === "none" || isMissingKeyError;

  return (
    <section className="rounded-2xl border border-teal-200/80 bg-gradient-to-br from-teal-50/60 via-white to-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              AI Multilingual Quick-Add
            </h2>
            <p className="text-xs text-slate-500">
              Type or speak in English, Chinese, Malay, or mixed language.
              Pressing Enter opens a live preview—never saves automatically.
            </p>
          </div>
        </div>

        {/* Speech Locale Switcher (only shown if Web Speech API is supported) */}
        {speechSupported && (
          <div
            className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-semibold"
            role="group"
            aria-label="Voice recognition language"
          >
            {SPEECH_LOCALES.map((loc) => (
              <button
                key={loc.code}
                type="button"
                onClick={() => {
                  if (isListening) stopListening();
                  setSpeechLocale(loc.code);
                }}
                className={`rounded-md px-2.5 py-1 transition-colors ${
                  speechLocale === loc.code
                    ? "bg-teal-700 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
                title={`Set voice recognition locale to ${loc.lang}`}
              >
                {loc.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Graceful Degradation Notice when no Gemini API key is configured */}
      {showNoKeyBanner && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900">
          <div className="flex items-start gap-2">
            <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <span>
              <strong>No Gemini API key configured.</strong> Add your BYOK key
              in Settings to enable AI parsing, or use the{" "}
              <strong>Manual Transaction Form</strong> below (works 100% offline
              without a key).
            </span>
          </div>
          <button
            type="button"
            onClick={openByokModal}
            className="shrink-0 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100"
          >
            Configure API Key
          </button>
        </div>
      )}

      {/* Input Form */}
      <form onSubmit={(e) => void handleParse(e)} className="mt-4 space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <input
              type="text"
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                if (parseError) setParseError(null);
              }}
              placeholder='e.g. "5天前买咖啡花了 18.90 MYR" or "Lunch yesterday 25 SGD"'
              disabled={isParsing}
              className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-3.5 pr-12 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:opacity-60"
            />
            {speechSupported && (
              <button
                type="button"
                onClick={toggleVoiceInput}
                disabled={isParsing}
                title={
                  isListening
                    ? `Stop recording (${speechLocale})`
                    : `Start voice input (${speechLocale})`
                }
                aria-label={isListening ? "Stop voice input" : "Start voice input"}
                className={`absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg transition-colors ${
                  isListening
                    ? "animate-pulse bg-rose-600 text-white hover:bg-rose-700"
                    : "text-slate-500 hover:bg-teal-50 hover:text-teal-700"
                }`}
              >
                {isListening ? (
                  <MicOff className="h-4 w-4" />
                ) : (
                  <Mic className="h-4 w-4" />
                )}
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={isParsing}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-teal-800 disabled:opacity-60"
          >
            {isParsing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Parsing...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Preview with AI
              </>
            )}
          </button>
        </div>

        {isListening && (
          <p className="flex items-center gap-1.5 text-xs font-medium text-rose-700">
            <span className="h-2 w-2 animate-ping rounded-full bg-rose-600" />
            Listening ({speechLocale})... Click the mic icon again to stop.
          </p>
        )}

        {/* Quick Example Chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-slate-500">Try:</span>
          {EXAMPLE_PROMPTS.map((example) => (
            <button
              key={example.label}
              type="button"
              onClick={() => {
                setInput(example.text);
                setParseError(null);
              }}
              className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] text-slate-600 transition-colors hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800"
            >
              <span className="mr-1 font-semibold text-teal-700">
                {example.label}
              </span>
              {example.text}
            </button>
          ))}
        </div>

        {(speechError || parseError) && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{speechError || parseError}</span>
          </div>
        )}
      </form>
    </section>
  );
}
