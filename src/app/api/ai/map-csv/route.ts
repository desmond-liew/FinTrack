import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { z } from "zod";
import { requireAuth } from "@/lib/auth-server";
import { resolveServerGeminiKey } from "@/lib/byok";
import { SUPPORTED_CURRENCIES } from "@/lib/constants";
import { getDefaultCurrency } from "@/lib/fx";

const GEMINI_MODEL = "gemini-2.5-flash";

const mapCsvRequestSchema = z.object({
  headers: z
    .array(z.string().min(1))
    .min(1, "CSV headers are required.")
    .max(100, "Too many CSV columns."),
  sampleRows: z
    .array(z.record(z.string(), z.string().optional()))
    .max(5, "For privacy, only up to 5 sample rows may be sent to AI.")
    .default([]),
});

function matchHeader(value: unknown, headersSet: Set<string>): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  return headersSet.has(trimmed) ? trimmed : "";
}

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const { session, response } = await requireAuth();
  if (response) return response;
  const userId = session.user.id;

  const { apiKey, source: keySource } = resolveServerGeminiKey(request.headers);

  if (session.user.isDemo && keySource === "env") {
    return NextResponse.json(
      {
        error:
          "Shared Demo accounts cannot use the server Gemini API key. Please add your own BYOK key in Settings or use manual CSV column mapping.",
        code: "DEMO_SERVER_KEY_BLOCKED",
      },
      { status: 403 }
    );
  }

  // Seamless graceful degradation: return 200 with available=false when no key is configured.
  if (!apiKey) {
    return NextResponse.json({
      available: false,
      reason: "MISSING_API_KEY",
      message:
        "No Gemini API key configured. Switching smoothly to manual column mapping.",
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = mapCsvRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid CSV mapping payload." },
      { status: 400 }
    );
  }

  const { headers } = parsed.data;
  // Strictly enforce privacy policy: never send more than 5 sample rows to the LLM.
  const sampleRows = parsed.data.sampleRows.slice(0, 5);
  const headersSet = new Set(headers);
  const currentDefaultCurrency = await getDefaultCurrency(userId);

  const systemInstruction = [
    "You are an expert bank statement CSV schema detector for FinTrack.",
    "Given ONLY the CSV column headers and up to 5 sample rows from ANY bank in ANY country or language, map the columns accurately.",
    "Rules:",
    "- Every mapped column name MUST match one of the provided headers verbatim, or be an empty string \"\" if absent.",
    "- If transactions use a single amount column (positive/negative or paired with a Type column), set amountMode to \"single\" and populate `amount` (leave `debit` and `credit` empty).",
    "- If transactions split spending and deposits into separate Debit/Withdrawal and Credit/Deposit columns, set amountMode to \"split\" and populate `debit` and `credit` (leave `amount` empty).",
    `- If no currency column is present, infer the most likely ISO 4217 defaultCurrency from symbols/headers/country clues (must be one of: ${SUPPORTED_CURRENCIES.join(", ")}), otherwise default to "${currentDefaultCurrency}".`,
    "- Set dateOrder to \"MDY\" if sample dates clearly show month-first (e.g. 04/25/2026), otherwise \"DMY\".",
    "- Provide a concise 1-sentence reasoning summary.",
  ].join("\n");

  const promptPayload = JSON.stringify({ headers, sampleRows }, null, 2);

  try {
    const ai = new GoogleGenAI({ apiKey });

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: `Analyze these CSV headers and first ${sampleRows.length} sample rows and return the recommended column mapping:\n${promptPayload}`,
      config: {
        systemInstruction,
        temperature: 0.1,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            date: {
              type: Type.STRING,
              description: "Exact header name for transaction date, or empty string.",
            },
            description: {
              type: Type.STRING,
              description: "Exact header name for merchant/payee/memo description, or empty string.",
            },
            amountMode: {
              type: Type.STRING,
              enum: ["single", "split"],
              description: "Whether amount is in one column ('single') or Debit/Credit columns ('split').",
            },
            amount: {
              type: Type.STRING,
              description: "Exact header name for single amount column, or empty string.",
            },
            debit: {
              type: Type.STRING,
              description: "Exact header name for debit/expense/withdrawal column, or empty string.",
            },
            credit: {
              type: Type.STRING,
              description: "Exact header name for credit/income/deposit column, or empty string.",
            },
            type: {
              type: Type.STRING,
              description: "Exact header name for transaction type (DR/CR, Expense/Income), or empty string.",
            },
            currency: {
              type: Type.STRING,
              description: "Exact header name for currency code, or empty string.",
            },
            category: {
              type: Type.STRING,
              description: "Exact header name for category, or empty string.",
            },
            defaultCurrency: {
              type: Type.STRING,
              enum: [...SUPPORTED_CURRENCIES],
              description: "Fallback ISO 4217 currency code if no currency column exists.",
            },
            dateOrder: {
              type: Type.STRING,
              enum: ["DMY", "MDY"],
              description: "Date order for ambiguous slash dates.",
            },
            reasoning: {
              type: Type.STRING,
              description: "Short summary explaining the detected column mapping.",
            },
          },
          required: [
            "date",
            "description",
            "amountMode",
            "amount",
            "debit",
            "credit",
            "type",
            "currency",
            "category",
            "defaultCurrency",
            "dateOrder",
            "reasoning",
          ],
        },
      },
    });

    const rawText = response.text?.trim();
    if (!rawText) {
      return NextResponse.json({
        available: false,
        reason: "EMPTY_RESPONSE",
        message: "AI returned an empty response. You can map columns manually below.",
      });
    }

    const raw = JSON.parse(rawText) as Record<string, unknown>;
    const amountMode = raw.amountMode === "split" ? "split" : "single";
    const suggestedCurrency =
      typeof raw.defaultCurrency === "string" &&
      (SUPPORTED_CURRENCIES as readonly string[]).includes(raw.defaultCurrency.toUpperCase())
        ? raw.defaultCurrency.toUpperCase()
        : currentDefaultCurrency;

    const mapping = {
      date: matchHeader(raw.date, headersSet),
      description: matchHeader(raw.description, headersSet),
      amountMode,
      amount: amountMode === "single" ? matchHeader(raw.amount, headersSet) : "",
      debit: amountMode === "split" ? matchHeader(raw.debit, headersSet) : "",
      credit: amountMode === "split" ? matchHeader(raw.credit, headersSet) : "",
      type: matchHeader(raw.type, headersSet),
      currency: matchHeader(raw.currency, headersSet),
      category: matchHeader(raw.category, headersSet),
      defaultCurrency: suggestedCurrency,
      dateOrder: raw.dateOrder === "MDY" ? "MDY" : "DMY",
    };

    return NextResponse.json({
      available: true,
      mapping,
      reasoning:
        typeof raw.reasoning === "string"
          ? raw.reasoning.trim()
          : "Columns detected from CSV headers and first 5 sample rows.",
      keySource,
      model: GEMINI_MODEL,
      rowsSent: sampleRows.length,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "AI column mapping failed.";
    const isAuthError = /api[_ ]?key|unauthorized|permission|401|403/i.test(message);

    return NextResponse.json({
      available: false,
      reason: isAuthError ? "INVALID_API_KEY" : "AI_ERROR",
      message: isAuthError
        ? "Gemini API key was rejected. Switching to manual column mapping."
        : "Could not auto-map columns right now. You can map them manually below.",
    });
  }
}
