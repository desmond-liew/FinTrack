import { NextRequest, NextResponse } from "next/server";

const SESSION_COOKIE_NAMES = [
  "__Secure-better-auth.session_token",
  "better-auth.session_token",
];

const PUBLIC_PATHS = new Set([
  "/login",
  "/signup",
  "/manifest.webmanifest",
  "/icon.svg",
  "/icon-maskable.svg",
  "/favicon.ico",
  "/robots.txt",
]);

function isPublicAsset(pathname: string): boolean {
  if (PUBLIC_PATHS.has(pathname)) return true;
  if (pathname.startsWith("/_next/")) return true;
  if (pathname.startsWith("/api/")) return true;
  return /\.(svg|png|jpg|jpeg|webp|ico|css|js|map|json|webmanifest)$/i.test(
    pathname
  );
}

export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (isPublicAsset(pathname)) {
    return NextResponse.next();
  }

  // Edge-safe cookie presence check only (avoids pulling jose/prisma into Edge Runtime).
  // Authoritative DB session validation runs in Node.js Runtime Server Components and API route handlers.
  const hasSessionCookie = SESSION_COOKIE_NAMES.some(
    (name) => Boolean(request.cookies.get(name)?.value)
  );
  if (!hasSessionCookie) {
    const loginUrl = new URL("/login", request.url);
    const callbackTarget = `${pathname}${search}`;
    if (callbackTarget && callbackTarget !== "/") {
      loginUrl.searchParams.set("callbackUrl", callbackTarget);
    }
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
