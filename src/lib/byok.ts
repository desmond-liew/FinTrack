export const BYOK_STORAGE_KEY = "fintrack_gemini_api_key";
export const BYOK_HEADER_NAME = "x-gemini-api-key";

/**
 * Extracts the Gemini API key on the server:
 * 1. Browser BYOK request header (`x-gemini-api-key`)
 * 2. Optional server-side `.env` fallback (`process.env.GEMINI_API_KEY`)
 */
export function resolveServerGeminiKey(headers: Headers): {
  apiKey: string | null;
  source: "byok" | "env" | "none";
} {
  const headerKey = headers.get(BYOK_HEADER_NAME)?.trim();
  if (headerKey) {
    return { apiKey: headerKey, source: "byok" };
  }

  const envKey = process.env.GEMINI_API_KEY?.trim();
  if (envKey && envKey !== "your_api_key_here") {
    return { apiKey: envKey, source: "env" };
  }

  return { apiKey: null, source: "none" };
}

export function isServerEnvKeyConfigured(): boolean {
  const envKey = process.env.GEMINI_API_KEY?.trim();
  return Boolean(envKey && envKey !== "your_api_key_here");
}

const CLIENT_STORAGE_PREFIX = "fintrack_";

/**
 * Clears user-scoped browser storage (BYOK Gemini key and any other `fintrack_*`
 * keys) when signing out or switching accounts so credentials never bleed across users.
 */
export function clearClientSessionState(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(BYOK_STORAGE_KEY);
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith(CLIENT_STORAGE_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage access errors in restricted browsing modes.
  }
}
