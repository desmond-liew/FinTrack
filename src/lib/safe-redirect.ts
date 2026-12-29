export function getSafeCallbackUrl(
  rawUrl: string | null | undefined,
  fallback = "/"
): string {
  if (!rawUrl) return fallback;
  const trimmed = rawUrl.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\")
  ) {
    return fallback;
  }
  return trimmed;
}

export function isAuthRoute(pathname: string | null | undefined): boolean {
  return pathname === "/login" || pathname === "/signup";
}
