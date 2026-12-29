import { NextRequest, NextResponse } from "next/server";
import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";

export const runtime = "nodejs";

const handler = toNextJsHandler(auth);

const DEMO_BLOCKED_AUTH_PATHS = new Set([
  "/api/auth/change-password",
  "/api/auth/change-email",
  "/api/auth/delete-user",
  "/api/auth/update-user",
]);

function normalizePathname(pathname: string): string {
  const collapsed = pathname.replace(/\/+/g, "/");
  return collapsed.length > 1 ? collapsed.replace(/\/+$/, "") : collapsed;
}

export const GET = handler.GET;

export async function POST(request: NextRequest) {
  const normalizedPath = normalizePathname(request.nextUrl.pathname);

  if (DEMO_BLOCKED_AUTH_PATHS.has(normalizedPath)) {
    const session = await auth.api.getSession({ headers: request.headers });
    if (session?.user?.isDemo) {
      return NextResponse.json(
        {
          error:
            "This account modification is disabled for the shared Demo account.",
          code: "DEMO_ACTION_DISABLED",
        },
        { status: 403 }
      );
    }
  }

  return handler.POST(request);
}
