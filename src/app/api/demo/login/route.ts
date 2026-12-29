import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function normalizeOrigin(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    return new URL(raw).origin.toLowerCase();
  } catch {
    return null;
  }
}

function getAllowedOrigins(request: NextRequest): Set<string> {
  const allowed = new Set<string>();

  const requestOrigin = normalizeOrigin(request.nextUrl.origin);
  if (requestOrigin) allowed.add(requestOrigin);

  const forwardedHost =
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    request.headers.get("host")?.split(",")[0]?.trim();
  const forwardedProto =
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
    request.nextUrl.protocol.replace(":", "") ||
    "https";

  if (forwardedHost) {
    const hostOrigin = normalizeOrigin(`${forwardedProto}://${forwardedHost}`);
    if (hostOrigin) allowed.add(hostOrigin);
  }

  const envAuthOrigin = normalizeOrigin(process.env.BETTER_AUTH_URL);
  if (envAuthOrigin) allowed.add(envAuthOrigin);

  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (vercelUrl) {
    const vercelOrigin = normalizeOrigin(
      vercelUrl.startsWith("http://") || vercelUrl.startsWith("https://")
        ? vercelUrl
        : `https://${vercelUrl}`
    );
    if (vercelOrigin) allowed.add(vercelOrigin);
  }

  return allowed;
}

function isAllowedDemoLoginRequest(request: NextRequest): boolean {
  const secFetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
  if (secFetchSite === "cross-site") {
    return false;
  }

  const originHeader = request.headers.get("origin");
  if (!originHeader) {
    // Allow non-browser same-origin / server-side test clients without Origin
    // unless Sec-Fetch-Site explicitly indicates cross-site.
    return true;
  }

  const normalizedOrigin = normalizeOrigin(originHeader);
  if (!normalizedOrigin) {
    return false;
  }

  return getAllowedOrigins(request).has(normalizedOrigin);
}

export async function POST(request: NextRequest) {
  if (!isAllowedDemoLoginRequest(request)) {
    return NextResponse.json(
      { error: "Forbidden: cross-origin demo login request rejected." },
      { status: 403 }
    );
  }

  const demoEmail = process.env.DEMO_USER_EMAIL?.trim().toLowerCase();
  const demoPassword = process.env.DEMO_USER_PASSWORD;

  if (!demoEmail || !demoPassword) {
    return NextResponse.json(
      { error: "Demo account is not configured on the server." },
      { status: 503 }
    );
  }

  try {
    const authResponse = await auth.api.signInEmail({
      body: {
        email: demoEmail,
        password: demoPassword,
      },
      headers: request.headers,
      asResponse: true,
    });

    if (!authResponse.ok) {
      return NextResponse.json(
        { error: "Demo account sign-in failed. Please try again later." },
        { status: 503 }
      );
    }

    const payload = (await authResponse.json()) as {
      user?: { id?: string; name?: string; isDemo?: boolean };
    };

    const response = NextResponse.json({
      ok: true,
      user: {
        id: payload.user?.id ?? null,
        name: payload.user?.name ?? "Demo User",
        isDemo: Boolean(payload.user?.isDemo),
      },
    });

    const getSetCookie = (
      authResponse.headers as Headers & { getSetCookie?: () => string[] }
    ).getSetCookie;
    const cookies =
      typeof getSetCookie === "function"
        ? getSetCookie.call(authResponse.headers)
        : [];

    if (cookies.length > 0) {
      for (const cookie of cookies) {
        response.headers.append("set-cookie", cookie);
      }
    } else {
      const singleCookie = authResponse.headers.get("set-cookie");
      if (singleCookie) {
        response.headers.append("set-cookie", singleCookie);
      }
    }

    return response;
  } catch {
    return NextResponse.json(
      { error: "Unable to start demo session. Please try again later." },
      { status: 500 }
    );
  }
}
