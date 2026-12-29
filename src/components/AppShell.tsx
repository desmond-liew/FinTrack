"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  ArrowLeftRight,
  Upload,
  BarChart3,
  Settings,
  Wallet,
  KeyRound,
  Loader2,
  LogOut,
  RotateCcw,
  ShieldAlert,
  X,
} from "lucide-react";
import { signOut, useSession } from "@/lib/auth-client";
import { SUPPORTED_CURRENCIES } from "@/lib/constants";
import { isAuthRoute } from "@/lib/safe-redirect";
import { useAppContext } from "@/components/AppContext";
import { ByokModal } from "@/components/ByokModal";
import { ConfirmDialog } from "@/components/ConfirmDialog";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", shortLabel: "Home", icon: LayoutDashboard },
  {
    href: "/transactions",
    label: "Transactions",
    shortLabel: "Ledger",
    icon: ArrowLeftRight,
  },
  { href: "/import", label: "Import CSV", shortLabel: "Import", icon: Upload },
  { href: "/reports", label: "Reports", shortLabel: "Reports", icon: BarChart3 },
  { href: "/settings", label: "Settings", shortLabel: "Settings", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session } = useSession();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [isResettingDemo, setIsResettingDemo] = useState(false);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);

  const {
    defaultCurrency,
    isUpdatingCurrency,
    changeDefaultCurrency,
    isDemo,
    aiStatus,
    openByokModal,
    refreshSettings,
    notifyDataChanged,
    resetClientSessionState,
    notice,
    dismissNotice,
    showNotice,
  } = useAppContext();

  if (isAuthRoute(pathname)) {
    return (
      <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-slate-50 text-slate-900">
        {children}
      </div>
    );
  }

  const sessionUserIsDemo = Boolean(
    isDemo ||
      (session?.user as { isDemo?: boolean } | undefined)?.isDemo
  );

  const handleSignOut = async () => {
    if (isSigningOut) return;
    setIsSigningOut(true);
    let signOutSucceeded = false;
    try {
      const result = await signOut();
      if (result?.error) {
        showNotice("error", result.error.message || "Failed to sign out.");
      } else {
        signOutSucceeded = true;
      }
    } catch {
      showNotice("error", "Network error while signing out.");
    } finally {
      // Always clear local BYOK key and in-memory state on sign-out,
      // even if the remote sign-out request failed.
      resetClientSessionState();
      setIsSigningOut(false);
      router.push("/login");
      if (signOutSucceeded) {
        router.refresh();
      }
    }
  };

  const handleResetDemoData = async () => {
    if (isResettingDemo) return;
    setIsResettingDemo(true);
    try {
      const clearRes = await fetch("/api/demo/seed?scope=all", {
        method: "DELETE",
      });
      const clearData = (await clearRes.json()) as { error?: string };
      if (!clearRes.ok) {
        showNotice(
          "error",
          clearData.error ?? "Failed to clear existing demo data."
        );
        return;
      }

      const seedRes = await fetch("/api/demo/seed", { method: "POST" });
      const seedData = (await seedRes.json()) as {
        insertedCount?: number;
        error?: string;
      };
      if (!seedRes.ok) {
        showNotice(
          "error",
          seedData.error ?? "Failed to reload sample demo data."
        );
        return;
      }

      setResetDialogOpen(false);
      await refreshSettings();
      notifyDataChanged();
      showNotice(
        "success",
        `Demo sandbox reset with ${seedData.insertedCount ?? 0} sample transaction(s).`
      );
    } catch {
      showNotice("error", "Network error while resetting demo data.");
    } finally {
      setIsResettingDemo(false);
    }
  };

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname.startsWith(href);
  };

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-slate-50 text-slate-900">
      {/* Desktop Left Sidebar */}
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200 bg-white md:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-700 text-white shadow-sm">
            <Wallet className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-base font-semibold tracking-tight text-slate-900">
              FinTrack
            </p>
            <p className="truncate text-[11px] font-medium text-slate-500">
              Multi-Currency Finance
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-teal-50 text-teal-800"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? "text-teal-700" : "text-slate-400"
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4">
          {session?.user && (
            <div className="mb-3 min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
              <p className="truncate text-xs font-semibold text-slate-800">
                {session.user.name || "Account"}
              </p>
              <p className="truncate text-[11px] text-slate-500">
                {session.user.email}
              </p>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                disabled={isSigningOut}
                className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-60"
              >
                {isSigningOut ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <LogOut className="h-3.5 w-3.5" />
                )}
                <span>{isSigningOut ? "Signing out..." : "Sign Out"}</span>
              </button>
            </div>
          )}
          <p className="text-xs font-medium text-slate-500">
            Historical FX &bull; Decimal.js
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Global base:{" "}
            <span className="font-semibold text-slate-600">
              {defaultCurrency}
            </span>
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-h-screen w-full min-w-0 flex-col md:pl-64">
        {/* Top Header */}
        <header className="no-print sticky top-0 z-20 flex h-16 items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-4 backdrop-blur md:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-700 text-white md:hidden">
              <Wallet className="h-4 w-4" />
            </div>
            <span className="truncate text-sm font-semibold text-slate-900 md:text-base">
              {NAV_ITEMS.find((item) => isActive(item.href))?.label ??
                "FinTrack"}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {/* Global Default Currency Selector */}
            <label className="sr-only" htmlFor="global-default-currency-select">
              Global Default Currency
            </label>
            <div className="relative flex items-center">
              {isUpdatingCurrency && (
                <Loader2 className="pointer-events-none absolute left-2 h-3.5 w-3.5 animate-spin text-teal-700" />
              )}
              <select
                id="global-default-currency-select"
                value={defaultCurrency}
                disabled={isUpdatingCurrency}
                onChange={(e) => void changeDefaultCurrency(e.target.value)}
                title="Global Default Currency (recalculates all transactions using historical FX)"
                className={`rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-2 text-xs font-semibold text-slate-800 transition-colors hover:border-slate-300 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:opacity-60 ${
                  isUpdatingCurrency ? "pl-7" : "pl-2.5"
                }`}
              >
                {SUPPORTED_CURRENCIES.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </div>

            {/* BYOK Gemini API Key Trigger */}
            <button
              type="button"
              onClick={openByokModal}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                aiStatus === "byok"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                  : aiStatus === "env"
                    ? "border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
              title="Manage Gemini API Key (BYOK)"
            >
              <KeyRound className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">
                {aiStatus === "byok"
                  ? "AI Key (BYOK)"
                  : aiStatus === "env"
                    ? "AI Key (.env)"
                    : "Add AI Key"}
              </span>
            </button>

            {/* Mobile Sign Out Button (< 768px) */}
            {session?.user && (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                disabled={isSigningOut}
                className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 md:hidden"
                aria-label="Sign Out"
                title="Sign Out"
              >
                {isSigningOut ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <LogOut className="h-4 w-4" />
                )}
              </button>
            )}
          </div>
        </header>

        {/* Demo Sandbox Banner */}
        {sessionUserIsDemo && (
          <div className="no-print border-b border-amber-200 bg-amber-50/95 px-4 py-2 md:px-8">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
              <div className="flex min-w-0 items-center gap-2">
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-200/80 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-amber-950">
                  <ShieldAlert className="h-3 w-3" />
                  Demo Mode
                </span>
                <span className="min-w-0 truncate sm:whitespace-normal">
                  Shared sandbox for previewing FinTrack &mdash; do not enter real personal financial data.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setResetDialogOpen(true)}
                disabled={isResettingDemo}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 transition-colors hover:bg-amber-100 disabled:opacity-60"
              >
                {isResettingDemo ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <RotateCcw className="h-3 w-3" />
                )}
                Reset Demo Data
              </button>
            </div>
          </div>
        )}

        {/* Subtle Global Toast Banner */}
        {notice && (
          <div className="no-print px-4 pt-3 md:px-8">
            <div
              className={`mx-auto flex max-w-6xl items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs font-medium ${
                notice.type === "success"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-rose-200 bg-rose-50 text-rose-800"
              }`}
            >
              <span>{notice.text}</span>
              <button
                type="button"
                onClick={dismissNotice}
                className="shrink-0 rounded p-0.5 opacity-70 hover:opacity-100"
                aria-label="Dismiss notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Page Content */}
        <main className="w-full min-w-0 flex-1 px-4 py-6 pb-24 md:px-8 md:py-8 md:pb-10">
          <div className="mx-auto w-full max-w-6xl min-w-0">{children}</div>
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (< 768px) */}
      <nav
        className="no-print fixed inset-x-0 bottom-0 z-30 flex h-16 items-center justify-around border-t border-slate-200 bg-white px-1 pb-[env(safe-area-inset-bottom)] md:hidden"
        aria-label="Mobile navigation"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[11px] font-medium transition-colors ${
                active
                  ? "text-teal-700"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <Icon className="h-5 w-5 shrink-0" />
              <span className="truncate">{item.shortLabel}</span>
            </Link>
          );
        })}
      </nav>

      {/* BYOK Gemini API Key Modal */}
      <ByokModal />

      {/* Reset Demo Data Confirmation Dialog */}
      <ConfirmDialog
        open={resetDialogOpen}
        title="Reset Demo Data"
        description="This clears all transactions in the shared Demo sandbox and reloads the curated multi-currency sample dataset."
        confirmLabel="Reset Sandbox"
        isLoading={isResettingDemo}
        onConfirm={handleResetDemoData}
        onCancel={() => setResetDialogOpen(false)}
      />
    </div>
  );
}
