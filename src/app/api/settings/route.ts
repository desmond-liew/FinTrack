import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { SUPPORTED_CURRENCIES } from "@/lib/constants";
import { getDefaultCurrency, recalculateAllTransactions } from "@/lib/fx";
import { isServerEnvKeyConfigured } from "@/lib/byok";

export const dynamic = "force-dynamic";

const updateSettingsSchema = z.object({
  defaultCurrency: z.enum(SUPPORTED_CURRENCIES),
});

export async function GET() {
  const { session, response } = await requireAuth();
  if (response) return response;
  const userId = session.user.id;

  try {
    const [defaultCurrency, transactionCount, cachedRatesCount] =
      await Promise.all([
        getDefaultCurrency(userId),
        prisma.transaction.count({ where: { userId } }),
        prisma.fxRateCache.count(),
      ]);

    return NextResponse.json({
      defaultCurrency,
      isDemo: Boolean(session.user.isDemo),
      serverKeyConfigured: session.user.isDemo
        ? false
        : isServerEnvKeyConfigured(),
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
  const { session, response } = await requireAuth();
  if (response) return response;
  const userId = session.user.id;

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
    const currentCurrency = await getDefaultCurrency(userId);

    if (nextCurrency === currentCurrency) {
      return NextResponse.json({
        defaultCurrency: currentCurrency,
        recalculatedCount: 0,
        unchanged: true,
      });
    }

    // Atomically recalculate caller's transactions and persist UserSetting together.
    const { recalculatedCount } = await recalculateAllTransactions(
      nextCurrency,
      userId,
      { persistSetting: true }
    );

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
