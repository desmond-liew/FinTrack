import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { SUPPORTED_CURRENCIES } from "@/lib/constants";
import { getDefaultCurrency, recalculateAllTransactions } from "@/lib/fx";
import { isServerEnvKeyConfigured } from "@/lib/byok";

const updateSettingsSchema = z.object({
  defaultCurrency: z.enum(SUPPORTED_CURRENCIES),
});

export async function GET() {
  try {
    const [defaultCurrency, transactionCount, cachedRatesCount] =
      await Promise.all([
        getDefaultCurrency(),
        prisma.transaction.count(),
        prisma.fxRateCache.count(),
      ]);

    return NextResponse.json({
      defaultCurrency,
      serverKeyConfigured: isServerEnvKeyConfigured(),
      transactionCount,
      cachedRatesCount,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load settings";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = updateSettingsSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid currency selection",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const nextCurrency = parsed.data.defaultCurrency;
    const currentCurrency = await getDefaultCurrency();

    if (nextCurrency === currentCurrency) {
      return NextResponse.json({
        defaultCurrency: currentCurrency,
        recalculatedCount: 0,
        unchanged: true,
      });
    }

    // Recalculate all existing transactions FIRST so settings and amounts stay in sync.
    const { recalculatedCount } = await recalculateAllTransactions(nextCurrency);

    await prisma.appSetting.upsert({
      where: { key: "defaultCurrency" },
      update: { value: nextCurrency },
      create: { key: "defaultCurrency", value: nextCurrency },
    });

    return NextResponse.json({
      defaultCurrency: nextCurrency,
      recalculatedCount,
      unchanged: false,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update default currency";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
