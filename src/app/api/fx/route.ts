import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import { getHistoricalFxRate } from "@/lib/fx";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { response } = await requireAuth();
  if (response) return response;

  try {
    const { searchParams } = new URL(request.url);
    const from = searchParams.get("from");
    const to = searchParams.get("to");
    const date = searchParams.get("date");

    if (!from || !to || !date) {
      return NextResponse.json(
        { error: "Missing required query parameters: from, to, date (YYYY-MM-DD)" },
        { status: 400 }
      );
    }

    const result = await getHistoricalFxRate(date, from, to);
    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch historical FX rate";
    const status =
      message.includes("Invalid date") || message.includes("Invalid currency")
        ? 400
        : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
