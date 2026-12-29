import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { convertAmount } from "@/lib/decimal";
import {
  findDuplicateMatch,
  type CsvPreviewRow,
  type ExistingTransactionComparable,
} from "@/lib/csv-import";
import {
  getDefaultCurrency,
  getHistoricalFxRate,
  type FxLookupResult,
} from "@/lib/fx";
import {
  createTransactionSchema,
  DATE_REGEX,
  serializeTransaction,
  TRANSACTION_TYPES,
} from "@/lib/transactions";

const previewRowInputSchema = z.object({
  rowIndex: z.number().int().positive(),
  type: z.enum(TRANSACTION_TYPES),
  originalAmount: z.string(),
  originalCurrency: z.string(),
  transactionDate: z.string(),
  category: z.string(),
  description: z.string(),
  warnings: z.array(z.string()).default([]),
  error: z.string().optional(),
  rawDate: z.string().optional(),
  rawAmount: z.string().optional(),
});

const importRequestSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("preview"),
    rows: z
      .array(previewRowInputSchema)
      .min(1, "No CSV rows provided.")
      .max(1000, "Maximum 1,000 rows per batch import."),
  }),
  z.object({
    mode: z.literal("commit"),
    rows: z
      .array(createTransactionSchema)
      .min(1, "Please select at least one valid transaction to import.")
      .max(1000, "Maximum 1,000 rows per batch import."),
    skippedCount: z.number().int().min(0).optional(),
  }),
]);

async function resolveFxBatch(
  rows: Array<{ transactionDate: string; originalCurrency: string }>,
  defaultCurrency: string
): Promise<{
  fxMap: Map<string, FxLookupResult>;
  fxErrors: Map<string, string>;
}> {
  const uniquePairs = new Map<string, { date: string; currency: string }>();
  for (const row of rows) {
    if (!DATE_REGEX.test(row.transactionDate)) continue;
    const ccy = row.originalCurrency.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(ccy)) continue;
    const key = `${row.transactionDate}|${ccy}`;
    if (!uniquePairs.has(key)) {
      uniquePairs.set(key, { date: row.transactionDate, currency: ccy });
    }
  }

  const fxMap = new Map<string, FxLookupResult>();
  const fxErrors = new Map<string, string>();

  for (const [key, pair] of uniquePairs.entries()) {
    try {
      const fx = await getHistoricalFxRate(
        pair.date,
        pair.currency,
        defaultCurrency
      );
      fxMap.set(key, fx);
    } catch (err) {
      fxErrors.set(
        key,
        err instanceof Error ? err.message : "Historical FX lookup failed."
      );
    }
  }

  return { fxMap, fxErrors };
}

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const { session, response } = await requireAuth();
  if (response) return response;
  const userId = session.user.id;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = importRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Invalid CSV import payload.",
      },
      { status: 400 }
    );
  }

  const defaultCurrency = await getDefaultCurrency(userId);

  if (parsed.data.mode === "preview") {
    const inputRows = parsed.data.rows;
    const validDates = inputRows
      .filter((r) => !r.error && DATE_REGEX.test(r.transactionDate))
      .map((r) => r.transactionDate);

    let existingRecords: ExistingTransactionComparable[] = [];
    if (validDates.length > 0) {
      const sortedDates = [...validDates].sort();
      const minDate = sortedDates[0];
      const maxDate = sortedDates[sortedDates.length - 1];

      const dbRows = await prisma.transaction.findMany({
        where: {
          userId,
          transactionDate: {
            gte: minDate,
            lte: maxDate,
          },
        },
        select: {
          id: true,
          transactionDate: true,
          originalAmount: true,
          originalCurrency: true,
          description: true,
        },
      });

      existingRecords = dbRows.map((row) => ({
        id: row.id,
        transactionDate: row.transactionDate,
        originalAmount: row.originalAmount.toString(),
        originalCurrency: row.originalCurrency,
        description: row.description,
      }));
    }

    const { fxMap, fxErrors } = await resolveFxBatch(
      inputRows.filter((r) => !r.error),
      defaultCurrency
    );

    const previewRows: CsvPreviewRow[] = inputRows.map((row) => {
      if (row.error) {
        return {
          ...row,
          appliedFxRate: "0.000000",
          fxRateDate: "",
          defaultCurrencyAmount: "0.00",
          fxSource: "none",
          isFallbackBusinessDay: false,
          isClampedFuture: false,
          duplicate: null,
        };
      }

      const ccy = row.originalCurrency.trim().toUpperCase();
      const key = `${row.transactionDate}|${ccy}`;
      const fx = fxMap.get(key);
      const fxError = fxErrors.get(key);

      if (!fx) {
        return {
          ...row,
          error: fxError ?? `FX rate unavailable for ${ccy} on ${row.transactionDate}`,
          appliedFxRate: "0.000000",
          fxRateDate: "",
          defaultCurrencyAmount: "0.00",
          fxSource: "none",
          isFallbackBusinessDay: false,
          isClampedFuture: false,
          duplicate: null,
        };
      }

      const converted = convertAmount(row.originalAmount, fx.rate);
      const duplicate = findDuplicateMatch(
        {
          transactionDate: row.transactionDate,
          originalAmount: row.originalAmount,
          originalCurrency: ccy,
          description: row.description,
        },
        existingRecords
      );

      return {
        ...row,
        originalCurrency: ccy,
        appliedFxRate: fx.rate,
        fxRateDate: fx.effectiveDate,
        defaultCurrencyAmount: converted,
        fxSource: fx.source,
        isFallbackBusinessDay: fx.isFallbackBusinessDay,
        isClampedFuture: fx.isClampedFuture,
        duplicate,
      };
    });

    const summary = {
      totalRows: previewRows.length,
      validCount: previewRows.filter((r) => !r.error).length,
      invalidCount: previewRows.filter((r) => Boolean(r.error)).length,
      duplicateCount: previewRows.filter((r) => !r.error && Boolean(r.duplicate)).length,
    };

    return NextResponse.json({
      defaultCurrency,
      summary,
      rows: previewRows,
    });
  }

  // COMMIT MODE: resolve historical FX rates and persist all rows atomically.
  const rowsToInsert = parsed.data.rows;
  const { fxMap, fxErrors } = await resolveFxBatch(rowsToInsert, defaultCurrency);

  if (fxErrors.size > 0) {
    const firstError = fxErrors.values().next().value;
    return NextResponse.json(
      {
        error: `Could not resolve historical FX rates for import: ${firstError}`,
      },
      { status: 502 }
    );
  }

  const created = await prisma.$transaction(
    rowsToInsert.map((row) => {
      const ccy = row.originalCurrency.toUpperCase();
      const fx = fxMap.get(`${row.transactionDate}|${ccy}`)!;
      const defaultCurrencyAmount = convertAmount(row.originalAmount, fx.rate);
      return prisma.transaction.create({
        data: {
          userId,
          type: row.type,
          originalAmount: row.originalAmount,
          originalCurrency: ccy,
          transactionDate: row.transactionDate,
          category: row.category,
          description: row.description,
          defaultCurrencyAmount,
          appliedFxRate: fx.rate,
          fxRateDate: fx.effectiveDate,
        },
      });
    })
  );

  return NextResponse.json(
    {
      importedCount: created.length,
      skippedCount: parsed.data.skippedCount ?? 0,
      defaultCurrency,
      transactions: created.map(serializeTransaction),
    },
    { status: 201 }
  );
}
