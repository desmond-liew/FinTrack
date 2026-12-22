import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { convertAmount, roundMoney } from "@/lib/decimal";
import { getDefaultCurrency, getHistoricalFxRate } from "@/lib/fx";
import {
  createTransactionSchema,
  serializeTransaction,
} from "@/lib/transactions";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const typeParam = searchParams.get("type")?.trim().toUpperCase();
    const searchParam = searchParams.get("search")?.trim();
    const currencyParam = searchParams.get("currency")?.trim().toUpperCase();
    const categoryParam = searchParams.get("category")?.trim();

    const where: {
      type?: string;
      originalCurrency?: string;
      category?: string;
      OR?: Array<{
        description?: { contains: string };
        category?: { contains: string };
        originalCurrency?: { contains: string };
      }>;
    } = {};

    if (typeParam === "EXPENSE" || typeParam === "INCOME") {
      where.type = typeParam;
    }

    if (currencyParam && /^[A-Z]{3}$/.test(currencyParam)) {
      where.originalCurrency = currencyParam;
    }

    if (categoryParam && categoryParam !== "ALL") {
      where.category = categoryParam;
    }

    if (searchParam) {
      where.OR = [
        { description: { contains: searchParam } },
        { category: { contains: searchParam } },
        { originalCurrency: { contains: searchParam } },
      ];
    }

    const [defaultCurrency, rows] = await Promise.all([
      getDefaultCurrency(),
      prisma.transaction.findMany({
        where,
        orderBy: [{ transactionDate: "desc" }, { createdAt: "desc" }],
      }),
    ]);

    return NextResponse.json({
      defaultCurrency,
      transactions: rows.map(serializeTransaction),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load transactions";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = createTransactionSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid transaction data.",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const {
      type,
      originalAmount,
      originalCurrency,
      transactionDate,
      category,
      description,
    } = parsed.data;

    const normalizedAmount = roundMoney(originalAmount).toFixed(2);
    const defaultCurrency = await getDefaultCurrency();
    const fx = await getHistoricalFxRate(
      transactionDate,
      originalCurrency,
      defaultCurrency
    );
    const defaultCurrencyAmount = convertAmount(normalizedAmount, fx.rate);

    const created = await prisma.transaction.create({
      data: {
        type,
        originalAmount: normalizedAmount,
        originalCurrency,
        transactionDate,
        category,
        description,
        defaultCurrencyAmount,
        appliedFxRate: fx.rate,
        fxRateDate: fx.effectiveDate,
      },
    });

    return NextResponse.json(
      {
        transaction: serializeTransaction(created),
        defaultCurrency,
        fxSource: fx.source,
      },
      { status: 201 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to create transaction";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
