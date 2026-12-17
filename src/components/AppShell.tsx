"use client";

import React, { useState } from "react";
import { motion } from "motion/react";
import {
  BarChart3,
  CalendarDays,
  Cloud,
  CreditCard,
  Download,
  HardDrive,
  Home,
  Layers,
  LogOut,
  Moon,
  Plus,
  Settings,
  Sun,
  Monitor,
  Share,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useAuthSession } from "@/components/CloudAuthGate";
import { IOS_SPRING, SpringSheet } from "@/components/MotionPrimitives";
import { useLedger } from "@/lib/store";

export type NavTab = "home" | "loans" | "calendar" | "accounts" | "reports";

interface AppShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenQuickLog: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "home", label: "Home", icon: Home },
  { id: "loans", label: "Loans", icon: Layers },
  { id: "calendar", label: "Calendar", icon: CalendarDays },
  { id: "accounts", label: "Cards", icon: CreditCard },
  { id: "reports", label: "Reports", icon: BarChart3 },
];

export function AppShell({
  activeTab,
  onSelectTab,
  onOpenQuickLog,
  children,
}: AppShellProps) {
  const auth = useAuthSession();
  const {
    state,
    today,
    updateSettings,
    resetToEmpty,
    loadSampleData,
    importBackupJSON,
    cloudConfigured,
  } = useLedger();
  const [showSettings, setShowSettings] = useState(false);
  const [showAccount, setShowAccount] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const [dismissedIosHint, setDismissedIosHint] = useState(false);

  const initials = (auth.name || auth.email || "U")
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const showIosInstallBanner =
    !dismissedIosHint &&
    typeof window !== "undefined" &&
    /iPhone|iPad|iPod/i.test(window.navigator.userAgent) &&
    !(window.navigator as Navigator & { standalone?: boolean }).standalone;

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `talaan-backup-${today}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupNotice("Backup exported.");
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = importBackupJSON(text);
    setBackupNotice(res.ok ? "Backup restored successfully." : (res.error ?? "Import failed."));
    e.target.value = "";
  };

  const cycleTheme = () => {
    const order = ["system", "light", "dark"] as const;
    const idx = order.indexOf(state.settings.theme);
    const next = order[(idx + 1) % order.length];
    updateSettings({ theme: next });
  };

  const ThemeIcon =
    state.settings.theme === "dark"
      ? Moon
      : state.settings.theme === "light"
        ? Sun
        : Monitor;

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[var(--bg)] text-[var(--fg)]">
      {/* Desktop Slim Sidebar */}
      <aside className="hidden md:flex md:w-60 md:flex-col md:fixed md:inset-y-0 border-r border-[var(--border)] bg-[var(--surface)] px-4 py-5 justify-between">
        <div className="space-y-6">
          <div className="flex items-center gap-2.5 px-2">
            <div className="h-7 w-7 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] flex items-center justify-center font-bold text-sm">
              T
            </div>
            <div>
              <p className="text-sm font-semibold tracking-tight leading-none">
                Talaan
              </p>
              <p className="text-[11px] text-[var(--fg-muted)] mt-0.5">
                Loan & Budget Ledger
              </p>
            </div>
          </div>

          <nav className="space-y-1" aria-label="Main navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`relative w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors duration-150 ${
                    active
                      ? "text-[var(--accent-fg)]"
                      : "text-[var(--fg-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--fg)]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="desktopNavPill"
                      transition={IOS_SPRING}
                      className="absolute inset-0 rounded-xl bg-[var(--accent)]"
                    />
                  )}
                  <Icon className="relative z-10 h-4 w-4" />
                  <span className="relative z-10">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2 pt-4 border-t border-[var(--border)]">
          <div className="flex items-center justify-between px-3 py-1.5 text-[11px] text-[var(--fg-muted)]">
            <span className="inline-flex items-center gap-1.5">
              {cloudConfigured ? (
                <>
                  <Cloud className="h-3.5 w-3.5 text-emerald-500" />
                  Convex Cloud
                </>
              ) : (
                <>
                  <HardDrive className="h-3.5 w-3.5" />
                  Local Mode
                </>
              )}
            </span>
            <span
              className={`h-2 w-2 rounded-full ${
                cloudConfigured ? "bg-emerald-500" : "bg-amber-500"
              }`}
            />
          </div>
          <button
            type="button"
            onClick={cycleTheme}
            className="w-full flex items-center justify-between rounded-xl px-3 py-2 text-xs text-[var(--fg-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--fg)]"
          >
            <span className="inline-flex items-center gap-2">
              <ThemeIcon className="h-3.5 w-3.5" />
              Theme
            </span>
            <span className="capitalize">{state.settings.theme}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-xs text-[var(--fg-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--fg)]"
          >
            <Settings className="h-3.5 w-3.5" />
            Payday & Data
          </button>
          <button
            type="button"
            onClick={() => setShowAccount(true)}
            className="w-full flex items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2.5 py-2 text-left hover:bg-[var(--surface-muted)] transition-colors duration-150"
          >
            {auth.picture ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={auth.picture}
                alt={auth.name ?? "Account"}
                referrerPolicy="no-referrer"
                className="h-7 w-7 rounded-full object-cover shrink-0"
              />
            ) : (
              <div className="h-7 w-7 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] flex items-center justify-center text-[11px] font-semibold shrink-0">
                {initials}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium truncate">
                {auth.name ?? "Signed In"}
              </p>
              <p className="text-[10px] text-[var(--fg-muted)] truncate">
                {auth.email ?? "Manage account"}
              </p>
            </div>
          </button>
        </div>
      </aside>

      {/* Mobile Top Bar (iPhone safe-area aware) */}
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="flex items-center gap-2">
          <div className="h-6 w-6 rounded-md bg-[var(--accent)] text-[var(--accent-fg)] flex items-center justify-center font-bold text-xs">
            T
          </div>
          <span className="text-sm font-semibold tracking-tight">Talaan</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={cycleTheme}
            className="rounded-lg p-2 text-[var(--fg-muted)] hover:bg-[var(--surface-muted)]"
            aria-label="Cycle theme"
          >
            <ThemeIcon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="rounded-lg p-2 text-[var(--fg-muted)] hover:bg-[var(--surface-muted)]"
            aria-label="Settings"
          >
            <Settings className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowAccount(true)}
            className="ml-1 rounded-full focus:outline-none"
            aria-label="Open account"
          >
            {auth.picture ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={auth.picture}
                alt={auth.name ?? "Account"}
                referrerPolicy="no-referrer"
                className="h-7 w-7 rounded-full object-cover border border-[var(--border)]"
              />
            ) : (
              <div className="h-7 w-7 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] flex items-center justify-center text-[11px] font-semibold">
                {initials}
              </div>
            )}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 md:pl-60 pb-28 md:pb-10">
        {showIosInstallBanner && (
          <div className="md:hidden mx-4 mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-[var(--fg-muted)]">
              <Share className="h-3.5 w-3.5 shrink-0 text-[var(--fg)]" />
              Tap <strong className="text-[var(--fg)]">Share</strong> &rarr;{" "}
              <strong className="text-[var(--fg)]">Add to Home Screen</strong> for full-screen app mode.
            </span>
            <button
              type="button"
              onClick={() => setDismissedIosHint(true)}
              className="p-1 text-[var(--fg-muted)]"
              aria-label="Dismiss install hint"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        <div className="mx-auto max-w-4xl px-4 sm:px-6 py-6">{children}</div>
      </main>

      {/* Mobile Floating Quick Log Button */}
      <motion.button
        type="button"
        whileTap={{ scale: 0.9 }}
        transition={IOS_SPRING}
        onClick={onOpenQuickLog}
        aria-label="Quick Log Transaction"
        className="md:hidden fixed right-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 h-12 w-12 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] shadow-lg flex items-center justify-center"
      >
        <Plus className="h-5 w-5" />
      </motion.button>

      {/* Mobile Bottom Navigation (iPhone Home Indicator safe-area + sliding pill) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      >
        <div className="grid grid-cols-5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <motion.button
                key={item.id}
                type="button"
                whileTap={{ scale: 0.92 }}
                onClick={() => onSelectTab(item.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-medium transition-colors duration-150 ${
                  active ? "text-[var(--fg)]" : "text-[var(--fg-muted)]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mobileNavPill"
                    transition={IOS_SPRING}
                    className="absolute inset-x-1.5 inset-y-0.5 rounded-xl bg-[var(--surface-muted)]"
                  />
                )}
                <Icon className="relative z-10 h-4 w-4" />
                <span className="relative z-10">{item.label}</span>
              </motion.button>
            );
          })}
        </div>
      </nav>

      {/* Account Modal (iOS Spring Sheet) */}
      <SpringSheet
        open={showAccount}
        onClose={() => setShowAccount(false)}
        ariaLabel="User Account"
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Account</h2>
            <button
              type="button"
              onClick={() => setShowAccount(false)}
              className="rounded-lg p-1.5 text-[var(--fg-muted)] hover:bg-[var(--surface-muted)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
            {auth.picture ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={auth.picture}
                alt={auth.name ?? "Account"}
                referrerPolicy="no-referrer"
                className="h-10 w-10 rounded-full object-cover shrink-0"
              />
            ) : (
              <div className="h-10 w-10 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] flex items-center justify-center text-sm font-semibold shrink-0">
                {initials}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">
                {auth.name ?? "Talaan Owner"}
              </p>
              <p className="text-xs text-[var(--fg-muted)] truncate">
                {auth.email ?? "Signed in"}
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-[var(--surface-muted)] px-3.5 py-2.5 flex items-center justify-between text-xs">
            <span className="text-[var(--fg-muted)]">Sync Status</span>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span
                className={`h-2 w-2 rounded-full ${
                  cloudConfigured ? "bg-emerald-500" : "bg-amber-500"
                }`}
              />
              {cloudConfigured ? "Convex Cloud Live" : "Local Storage"}
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              setShowAccount(false);
              auth.signOut();
            }}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-rose-500/40 text-rose-600 dark:text-rose-400 py-2.5 text-xs font-medium hover:bg-rose-500/10 transition-colors duration-150"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out / Switch Account
          </button>
        </div>
      </SpringSheet>

      {/* Settings Modal (iOS Spring Sheet) */}
      <SpringSheet
        open={showSettings}
        onClose={() => {
          setConfirmClearAll(false);
          setShowSettings(false);
        }}
        ariaLabel="Payday and Data Settings"
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Payday & Data Settings</h2>
            <button
              type="button"
              onClick={() => {
                setConfirmClearAll(false);
                setShowSettings(false);
              }}
              className="rounded-lg p-1.5 text-[var(--fg-muted)] hover:bg-[var(--surface-muted)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-[var(--fg-muted)]">
                Payday Cycle (for Safe to Spend)
              </p>
              <div className="grid grid-cols-2 gap-2 text-xs font-medium">
                <button
                  type="button"
                  onClick={() =>
                    updateSettings({ payCycle: "semi_monthly", payDays: [15, 30] })
                  }
                  className={`rounded-xl border py-2 ${
                    state.settings.payCycle === "semi_monthly"
                      ? "border-[var(--fg)] bg-[var(--fg)] text-[var(--bg)]"
                      : "border-[var(--border)]"
                  }`}
                >
                  15th & 30th
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateSettings({ payCycle: "monthly", payDays: [30] })
                  }
                  className={`rounded-xl border py-2 ${
                    state.settings.payCycle === "monthly"
                      ? "border-[var(--fg)] bg-[var(--fg)] text-[var(--bg)]"
                      : "border-[var(--border)]"
                  }`}
                >
                  Monthly (30th)
                </button>
              </div>
            </div>

            <div className="pt-3 border-t border-[var(--border)] space-y-2">
              <p className="text-xs font-medium text-[var(--fg-muted)]">
                Backup & Restore (.JSON)
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleExportBackup}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] py-2 text-xs font-medium hover:bg-[var(--surface-muted)]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export
                </button>
                <label className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] py-2 text-xs font-medium hover:bg-[var(--surface-muted)] cursor-pointer">
                  <Upload className="h-3.5 w-3.5" />
                  Restore
                  <input
                    type="file"
                    accept="application/json"
                    onChange={handleImportBackup}
                    className="hidden"
                  />
                </label>
              </div>
              {backupNotice && (
                <p className="text-[11px] text-[var(--fg-muted)]">{backupNotice}</p>
              )}
            </div>

            <div className="pt-3 border-t border-[var(--border)] space-y-2">
              <p className="text-xs font-medium text-[var(--fg-muted)]">
                Workspace Data ({cloudConfigured ? "Convex Cloud" : "Local Browser Storage"})
              </p>
              {confirmClearAll ? (
                <div className="rounded-xl border border-rose-500/50 bg-rose-500/10 p-3 space-y-2">
                  <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                    Delete all wallets, cards, loans, bills, budgets, and transactions?
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmClearAll(false)}
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface)] py-1.5 text-xs font-medium"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        resetToEmpty();
                        setConfirmClearAll(false);
                        setShowSettings(false);
                      }}
                      className="rounded-lg bg-rose-600 text-white py-1.5 text-xs font-semibold hover:bg-rose-500"
                    >
                      Yes, Clear All
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(true)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/40 text-rose-600 dark:text-rose-400 py-2 text-xs font-medium hover:bg-rose-500/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Clear All Data
                  </button>
                  {!cloudConfigured && (
                    <button
                      type="button"
                      onClick={() => {
                        loadSampleData();
                        setShowSettings(false);
                      }}
                      className="rounded-xl border border-[var(--border)] py-2 text-xs font-medium hover:bg-[var(--surface-muted)]"
                    >
                      Load Sample
                    </button>
                  )}
                </div>
              )}
            </div>
        </div>
      </SpringSheet>
    </div>
  );
}
