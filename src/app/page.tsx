"use client";

import React, { useState } from "react";
import { AppShell } from "@/components/AppShell";
import type { NavTab } from "@/components/AppShell";
import { HomeView } from "@/components/HomeView";
import { LoansView } from "@/components/LoansView";
import { CalendarView } from "@/components/CalendarView";
import { AccountsView } from "@/components/AccountsView";
import { ReportsView } from "@/components/ReportsView";
import { QuickLogModal } from "@/components/QuickLogModal";
import { useLedger } from "@/lib/store";

export default function TalaanPage() {
  const { hydrated, cloudConfigured } = useLedger();
  const [activeTab, setActiveTab] = useState<NavTab>("home");
  const [quickLogOpen, setQuickLogOpen] = useState(false);

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      onOpenQuickLog={() => setQuickLogOpen(true)}
    >
      {cloudConfigured && !hydrated ? (
        <div className="space-y-4 animate-pulse" aria-label="Loading ledger">
          <div className="h-44 rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
          <div className="h-12 rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
          <div className="h-56 rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
        </div>
      ) : (
        <>
          {activeTab === "home" && (
            <HomeView
              onOpenQuickLog={() => setQuickLogOpen(true)}
              onNavigate={setActiveTab}
            />
          )}
          {activeTab === "loans" && <LoansView />}
          {activeTab === "calendar" && <CalendarView />}
          {activeTab === "accounts" && <AccountsView />}
          {activeTab === "reports" && <ReportsView />}
        </>
      )}

      <QuickLogModal
        open={quickLogOpen}
        onClose={() => setQuickLogOpen(false)}
      />
    </AppShell>
  );
}
