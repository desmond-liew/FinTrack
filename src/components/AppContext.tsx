"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  BYOK_STORAGE_KEY,
  clearClientSessionState,
} from "@/lib/byok";
import { DEFAULT_CURRENCY } from "@/lib/constants";
import { isAuthRoute } from "@/lib/safe-redirect";

interface Notice {
  type: "success" | "error";
  text: string;
}

interface AppContextValue {
  defaultCurrency: string;
  isLoadingSettings: boolean;
  isUpdatingCurrency: boolean;
  transactionCount: number;
  cachedRatesCount: number;
  currencyVersion: number;
  dataVersion: number;
  isDemo: boolean;
  byokKey: string;
  serverKeyConfigured: boolean;
  aiStatus: "byok" | "env" | "none";
  isByokModalOpen: boolean;
  openByokModal: () => void;
  closeByokModal: () => void;
  saveByokKey: (key: string) => void;
  clearByokKey: () => void;
  resetClientSessionState: () => void;
  notifyDataChanged: () => void;
  changeDefaultCurrency: (nextCurrency: string) => Promise<boolean>;
  refreshSettings: () => Promise<void>;
  notice: Notice | null;
  showNotice: (type: "success" | "error", text: string) => void;
  dismissNotice: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const onAuthPage = isAuthRoute(pathname);

  const [defaultCurrency, setDefaultCurrency] = useState<string>(DEFAULT_CURRENCY);
  const [isLoadingSettings, setIsLoadingSettings] = useState(true);
  const [isUpdatingCurrency, setIsUpdatingCurrency] = useState(false);
  const [transactionCount, setTransactionCount] = useState(0);
  const [cachedRatesCount, setCachedRatesCount] = useState(0);
  const [currencyVersion, setCurrencyVersion] = useState(0);
  const [dataVersion, setDataVersion] = useState(0);
  const [isDemo, setIsDemo] = useState(false);

  const [byokKey, setByokKey] = useState("");
  const [serverKeyConfigured, setServerKeyConfigured] = useState(false);
  const [isByokModalOpen, setIsByokModalOpen] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  const showNotice = useCallback((type: "success" | "error", text: string) => {
    setNotice({ type, text });
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const refreshSettings = useCallback(async () => {
    try {
      const res = await fetch("/api/settings", { cache: "no-store" });
      if (res.status === 401) {
        router.replace("/login");
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as {
        defaultCurrency: string;
        isDemo?: boolean;
        serverKeyConfigured: boolean;
        transactionCount: number;
        cachedRatesCount: number;
      };
      setDefaultCurrency(data.defaultCurrency);
      setIsDemo(Boolean(data.isDemo));
      setServerKeyConfigured(data.isDemo ? false : data.serverKeyConfigured);
      setTransactionCount(data.transactionCount);
      setCachedRatesCount(data.cachedRatesCount);
    } finally {
      setIsLoadingSettings(false);
    }
  }, [router]);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(BYOK_STORAGE_KEY) ?? "";
      setByokKey(stored);
    } catch {
      // Ignore storage access errors in restricted browsing modes.
    }
  }, []);

  useEffect(() => {
    if (onAuthPage) {
      setIsLoadingSettings(false);
      return;
    }
    void refreshSettings();
  }, [onAuthPage, pathname, refreshSettings]);

  const saveByokKey = useCallback(
    (key: string) => {
      const trimmed = key.trim();
      setByokKey(trimmed);
      try {
        if (trimmed) {
          window.localStorage.setItem(BYOK_STORAGE_KEY, trimmed);
          showNotice("success", "Gemini API key saved in browser localStorage.");
        } else {
          window.localStorage.removeItem(BYOK_STORAGE_KEY);
          showNotice("success", "Gemini API key cleared from browser.");
        }
      } catch {
        showNotice("error", "Could not access localStorage in this browser.");
      }
    },
    [showNotice]
  );

  const clearByokKey = useCallback(() => {
    saveByokKey("");
  }, [saveByokKey]);

  const notifyDataChanged = useCallback(() => {
    setDataVersion((v) => v + 1);
  }, []);

  const resetClientSessionState = useCallback(() => {
    clearClientSessionState();
    setByokKey("");
    setServerKeyConfigured(false);
    setIsDemo(false);
    setDefaultCurrency(DEFAULT_CURRENCY);
    setTransactionCount(0);
    setCachedRatesCount(0);
    setIsByokModalOpen(false);
    setNotice(null);
    setDataVersion((v) => v + 1);
  }, []);

  const changeDefaultCurrency = useCallback(
    async (nextCurrency: string): Promise<boolean> => {
      if (nextCurrency === defaultCurrency) return true;
      setIsUpdatingCurrency(true);
      try {
        const res = await fetch("/api/settings", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ defaultCurrency: nextCurrency }),
        });
        const data = (await res.json()) as {
          defaultCurrency?: string;
          recalculatedCount?: number;
          error?: string;
        };

        if (res.status === 401) {
          router.replace("/login");
          return false;
        }

        if (!res.ok || !data.defaultCurrency) {
          showNotice(
            "error",
            data.error ?? "Failed to update Global Default Currency."
          );
          return false;
        }

        setDefaultCurrency(data.defaultCurrency);
        setCurrencyVersion((v) => v + 1);
        void refreshSettings();

        const count = data.recalculatedCount ?? 0;
        showNotice(
          "success",
          count > 0
            ? `Default currency updated to ${data.defaultCurrency}. Recalculated ${count} transaction(s) using historical FX rates.`
            : `Default currency updated to ${data.defaultCurrency}.`
        );
        return true;
      } catch {
        showNotice("error", "Network error while updating default currency.");
        return false;
      } finally {
        setIsUpdatingCurrency(false);
      }
    },
    [defaultCurrency, refreshSettings, router, showNotice]
  );

  const aiStatus: "byok" | "env" | "none" = byokKey
    ? "byok"
    : serverKeyConfigured && !isDemo
      ? "env"
      : "none";

  return (
    <AppContext.Provider
      value={{
        defaultCurrency,
        isLoadingSettings,
        isUpdatingCurrency,
        transactionCount,
        cachedRatesCount,
        currencyVersion,
        dataVersion,
        isDemo,
        byokKey,
        serverKeyConfigured,
        aiStatus,
        isByokModalOpen,
        openByokModal: () => setIsByokModalOpen(true),
        closeByokModal: () => setIsByokModalOpen(false),
        saveByokKey,
        clearByokKey,
        resetClientSessionState,
        notifyDataChanged,
        changeDefaultCurrency,
        refreshSettings,
        notice,
        showNotice,
        dismissNotice: () => setNotice(null),
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useAppContext() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useAppContext must be used inside AppProvider");
  }
  return ctx;
}
