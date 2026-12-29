import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { convertAmount, roundMoney } from "@/lib/decimal";
import {
  getDefaultCurrency,
  getHistoricalFxRate,
  type FxLookupResult,
} from "@/lib/fx";
import { DEMO_TRANSACTIONS } from "@/lib/demo-data";

export const dynamic = "force-dynamic";

export async function POST() {
  const { session, response } = await requireAuth();
  if (response) return response;
  const userId = session.user.id;

  try {
    const defaultCurrency = await getDefaultCurrency(userId);

    // Check caller's existing records to avoid duplicating demo entries on repeated clicks.
    const existing = await prisma.transaction.findMany({
      where: { userId },
      select: {
        transactionDate: true,
        originalAmount: true,
        originalCurrency: true,
        description: true,
      },
    });

    const existingKeys = new Set(
      existing.map(
        (tx) =>
          `${tx.transactionDate}|${tx.originalCurrency}|${roundMoney(tx.originalAmount.toString()).toFixed(2)}|${tx.description.toLowerCase()}`
      )
    );

    const toInsert = DEMO_TRANSACTIONS.filter((item) => {
      const key = `${item.transactionDate}|${item.originalCurrency}|${roundMoney(item.originalAmount).toFixed(2)}|${item.description.toLowerCase()}`;
      return !existingKeys.has(key);
    });

    if (toInsert.length === 0) {
      return NextResponse.json({
        insertedCount: 0,
        skippedCount: DEMO_TRANSACTIONS.length,
        defaultCurrency,
        message: "Sample demo data is already loaded.",
      });
    }

    // Deduplicate historical FX lookups by (date, currency).
    const fxMap = new Map<string, FxLookupResult>();
    for (const item of toInsert) {
      const pairKey = `${item.transactionDate}|${item.originalCurrency}`;
      if (!fxMap.has(pairKey)) {
        const fx = await getHistoricalFxRate(
          item.transactionDate,
          item.originalCurrency,
          defaultCurrency
        );
        fxMap.set(pairKey, fx);
      }
    }

    const createOps = toInsert.map((item) => {
      const pairKey = `${item.transactionDate}|${item.originalCurrency}`;
      const fx = fxMap.get(pairKey)!;
      const normalizedAmount = roundMoney(item.originalAmount).toFixed(2);
      const defaultCurrencyAmount = convertAmount(normalizedAmount, fx.rate);

      return prisma.transaction.create({
        data: {
          userId,
          type: item.type,
          originalAmount: normalizedAmount,
          originalCurrency: item.originalCurrency,
          transactionDate: item.transactionDate,
          category: item.category,
          description: item.description,
          defaultCurrencyAmount,
          appliedFxRate: fx.rate,
          fxRateDate: fx.effectiveDate,
        },
      });
    });

    await prisma.$transaction(createOps);

    return NextResponse.json(
      {
        insertedCount: toInsert.length,
        skippedCount: DEMO_TRANSACTIONS.length - toInsert.length,
        defaultCurrency,
      },
      { status: 201 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load demo data";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

export async function DELETE(request: NextRequest) {
  const { session, response } = await requireAuth();
  if (response) return response;
  const userId = session.user.id;

  try {
    const scope = request.nextUrl.searchParams.get("scope") ?? "demo";

    if (scope === "all") {
      const canClearAll =
        Boolean(session.user.isDemo) || session.user.role === "ADMIN";
      if (!canClearAll) {
        return NextResponse.json(
          { error: "Forbidden: clearing all transactions requires a demo or admin account." },
          { status: 403 }
        );
      }

      const result = await prisma.transaction.deleteMany({
        where: { userId },
      });
      return NextResponse.json({
        deletedCount: result.count,
        scope: "all",
      });
    }

    // Default safe mode: only delete caller-owned records matching the curated demo dataset.
    const demoDescriptions = DEMO_TRANSACTIONS.map((item) => item.description);
    const demoKeys = new Set(
      DEMO_TRANSACTIONS.map(
        (item) =>
          `${item.transactionDate}|${item.originalCurrency}|${roundMoney(item.originalAmount).toFixed(2)}|${item.description.toLowerCase()}`
      )
    );

    const candidates = await prisma.transaction.findMany({
      where: { userId, description: { in: demoDescriptions } },
      select: {
        id: true,
        transactionDate: true,
        originalAmount: true,
        originalCurrency: true,
        description: true,
      },
    });

    const idsToDelete = candidates
      .filter((tx) => {
        const key = `${tx.transactionDate}|${tx.originalCurrency}|${roundMoney(tx.originalAmount.toString()).toFixed(2)}|${tx.description.toLowerCase()}`;
        return demoKeys.has(key);
      })
      .map((tx) => tx.id);

    if (idsToDelete.length === 0) {
      return NextResponse.json({
        deletedCount: 0,
        scope: "demo",
      });
    }

    const result = await prisma.transaction.deleteMany({
      where: { userId, id: { in: idsToDelete } },
    });

    return NextResponse.json({
      deletedCount: result.count,
      scope: "demo",
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to clear demo data";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
