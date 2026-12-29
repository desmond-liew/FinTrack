import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { z } from "zod";
import { requireAuth } from "@/lib/auth-server";
import { resolveServerGeminiKey } from "@/lib/byok";
import { DEFAULT_CATEGORIES, SUPPORTED_CURRENCIES } from "@/lib/constants";
import { getDefaultCurrency, getHistoricalFxRate, getTodayUtcDate } from "@/lib/fx";
import { createTransactionSchema, DATE_REGEX } from "@/lib/transactions";

const parseRequestSchema = z.object({
  input: z
    .string()
    .trim()
    .min(1, "Please enter or dictate a transaction description.")
    .max(500, "Input must be 500 characters or fewer."),
  referenceDate: z
    .string()
    .trim()
    .regex(DATE_REGEX, "referenceDate must be in YYYY-MM-DD format.")
    .optional(),
});

const GEMINI_MODEL = "gemini-2.5-flash";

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
          "Shared Demo accounts cannot use the server Gemini API key. Please add your own BYOK key in Settings or use the Manual Transaction Form.",
        code: "DEMO_SERVER_KEY_BLOCKED",
      },
      { status: 403 }
    );
  }

  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "No Gemini API key configured. Please add your key in Settings (BYOK) or use the Manual Transaction Form below.",
        code: "MISSING_API_KEY",
      },
      { status: 400 }
    );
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

  const parsedRequest = parseRequestSchema.safeParse(body);
  if (!parsedRequest.success) {
    return NextResponse.json(
      {
        error:
          parsedRequest.error.issues[0]?.message ?? "Invalid input payload.",
      },
      { status: 400 }
    );
  }

  const { input, referenceDate } = parsedRequest.data;
  const effectiveReferenceDate = referenceDate ?? getTodayUtcDate();
  const defaultCurrency = await getDefaultCurrency(userId);

  const systemInstruction = [
    "You are a precise multilingual personal finance parser for FinTrack.",
    "Understand input in ANY language (English, Chinese, Malay, mixed languages/rojak, Japanese, etc.).",
    `Today's reference date is ${effectiveReferenceDate} (YYYY-MM-DD). Resolve relative date expressions (e.g., "today", "yesterday", "5 days ago", "last Friday", "昨天", "5天前", "前天", "semalam", "3 hari lepas") relative to ${effectiveReferenceDate}. If no date is mentioned, use ${effectiveReferenceDate}.`,
    `If no currency is explicitly mentioned, default originalCurrency to "${defaultCurrency}".`,
    `originalCurrency must be one of: ${SUPPORTED_CURRENCIES.join(", ")}.`,
    `Convert and normalize category into clear standard English (preferring one of: ${DEFAULT_CATEGORIES.join(", ")}).`,
    "Convert and normalize description into a concise, clean English phrase (do not include the amount or date unless essential).",
    "type must be either EXPENSE (spending, buying, paying, dining, bills, etc.) or INCOME (salary, refund, bonus, freelance payout, received money, etc.).",
    "originalAmount must be a positive numeric string without currency symbols or thousands separators (e.g., \"45.50\").",
  ].join("\n");

  try {
    const ai = new GoogleGenAI({ apiKey });

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: `Parse this transaction entry: ${input}`,
      config: {
        systemInstruction,
        temperature: 0.1,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            type: {
              type: Type.STRING,
              enum: ["EXPENSE", "INCOME"],
              description: "Whether the transaction is an EXPENSE or INCOME.",
            },
            originalAmount: {
              type: Type.STRING,
              description:
                "Positive numeric amount as a plain decimal string (e.g., '25.50').",
            },
            originalCurrency: {
              type: Type.STRING,
              enum: [...SUPPORTED_CURRENCIES],
              description: "ISO 4217 3-letter currency code.",
            },
            transactionDate: {
              type: Type.STRING,
              description: "Resolved transaction date in YYYY-MM-DD format.",
            },
            category: {
              type: Type.STRING,
              description: "Normalized English category name.",
            },
            description: {
              type: Type.STRING,
              description: "Concise, clean English description.",
            },
          },
          required: [
            "type",
            "originalAmount",
            "originalCurrency",
            "transactionDate",
            "category",
            "description",
          ],
        },
      },
    });

    const rawText = response.text?.trim();
    if (!rawText) {
      return NextResponse.json(
        { error: "Gemini returned an empty response. Please try again." },
        { status: 502 }
      );
    }

    let rawJson: unknown;
    try {
      rawJson = JSON.parse(rawText);
    } catch {
      return NextResponse.json(
        { error: "Could not parse AI response as structured JSON." },
        { status: 502 }
      );
    }

    // Normalize minor formatting quirks before strict Zod validation.
    if (rawJson && typeof rawJson === "object") {
      const candidate = rawJson as Record<string, unknown>;
      if (typeof candidate.originalAmount === "string") {
        candidate.originalAmount = candidate.originalAmount
          .replace(/,/g, "")
          .trim();
      }
      if (typeof candidate.originalCurrency === "string") {
        candidate.originalCurrency = candidate.originalCurrency
          .trim()
          .toUpperCase();
      }
      if (typeof candidate.type === "string") {
        candidate.type = candidate.type.trim().toUpperCase();
      }
    }

    const validatedDraft = createTransactionSchema.safeParse(rawJson);
    if (!validatedDraft.success) {
      return NextResponse.json(
        {
          error: `AI output validation failed: ${
            validatedDraft.error.issues[0]?.message ?? "invalid fields"
          }`,
        },
        { status: 422 }
      );
    }

    const draft = validatedDraft.data;

    // Resolve exact historical FX rate for the parsed date (never saves to DB).
    const fx = await getHistoricalFxRate(
      draft.transactionDate,
      draft.originalCurrency,
      defaultCurrency
    );

    return NextResponse.json({
      draft,
      fx,
      defaultCurrency,
      keySource,
      model: GEMINI_MODEL,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to parse transaction with AI.";
    const isAuthError =
      /api[_ ]?key|unauthorized|permission|401|403|invalid argument/i.test(
        message
      );

    return NextResponse.json(
      {
        error: isAuthError
          ? "Gemini API key was rejected or is invalid. Please check your key in Settings (BYOK) or use the Manual Transaction Form below."
          : `AI parsing error: ${message}`,
        code: isAuthError ? "INVALID_API_KEY" : "AI_PARSE_ERROR",
      },
      { status: isAuthError ? 401 : 502 }
    );
  }
}
