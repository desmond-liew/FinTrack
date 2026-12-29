import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { convertAmount, roundMoney } from "@/lib/decimal";
import { getDefaultCurrency, getHistoricalFxRate } from "@/lib/fx";
import {
  serializeTransaction,
  updateTransactionSchema,
} from "@/lib/transactions";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, context: RouteContext) {
  const { session, response } = await requireAuth();
  if (response) return response;
  const userId = session.user.id;

  try {
    const { id } = await context.params;
    const row = await prisma.transaction.findFirst({
      where: { id, userId },
    });

    if (!row) {
      return NextResponse.json(
        { error: "Transaction not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({ transaction: serializeTransaction(row) });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load transaction";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { session, response } = await requireAuth();
  if (response) return response;
  const userId = session.user.id;

  try {
    const { id } = await context.params;
    const existing = await prisma.transaction.findFirst({
      where: { id, userId },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Transaction not found." },
        { status: 404 }
      );
    }

    const body = await request.json();
    const parsed = updateTransactionSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid transaction update.",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const nextType = parsed.data.type ?? existing.type;
    const nextOriginalAmount = parsed.data.originalAmount
      ? roundMoney(parsed.data.originalAmount).toFixed(2)
      : existing.originalAmount.toString();
    const nextOriginalCurrency =
      parsed.data.originalCurrency ?? existing.originalCurrency;
    const nextTransactionDate =
      parsed.data.transactionDate ?? existing.transactionDate;
    const nextCategory = parsed.data.category ?? existing.category;
    const nextDescription = parsed.data.description ?? existing.description;

    const fxChanged =
      nextOriginalCurrency !== existing.originalCurrency ||
      nextTransactionDate !== existing.transactionDate ||
      nextOriginalAmount !== existing.originalAmount.toString();

    let defaultCurrencyAmount = existing.defaultCurrencyAmount.toString();
    let appliedFxRate = existing.appliedFxRate.toString();
    let fxRateDate = existing.fxRateDate;

    if (fxChanged) {
      const defaultCurrency = await getDefaultCurrency(userId);
      const fx = await getHistoricalFxRate(
        nextTransactionDate,
        nextOriginalCurrency,
        defaultCurrency
      );
      defaultCurrencyAmount = convertAmount(nextOriginalAmount, fx.rate);
      appliedFxRate = fx.rate;
      fxRateDate = fx.effectiveDate;
    }

    const updateResult = await prisma.transaction.updateMany({
      where: { id, userId },
      data: {
        type: nextType,
        originalAmount: nextOriginalAmount,
        originalCurrency: nextOriginalCurrency,
        transactionDate: nextTransactionDate,
        category: nextCategory,
        description: nextDescription,
        defaultCurrencyAmount,
        appliedFxRate,
        fxRateDate,
      },
    });

    if (updateResult.count === 0) {
      return NextResponse.json(
        { error: "Transaction not found." },
        { status: 404 }
      );
    }

    const updated = await prisma.transaction.findFirst({
      where: { id, userId },
    });

    if (!updated) {
      return NextResponse.json(
        { error: "Transaction not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      transaction: serializeTransaction(updated),
      recalculated: fxChanged,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update transaction";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const { session, response } = await requireAuth();
  if (response) return response;
  const userId = session.user.id;

  try {
    const { id } = await context.params;
    const deleteResult = await prisma.transaction.deleteMany({
      where: { id, userId },
    });

    if (deleteResult.count === 0) {
      return NextResponse.json(
        { error: "Transaction not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to delete transaction";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
