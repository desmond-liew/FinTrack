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
