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

export default function TalaanPage() {
  const [activeTab, setActiveTab] = useState<NavTab>("home");
  const [quickLogOpen, setQuickLogOpen] = useState(false);

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      onOpenQuickLog={() => setQuickLogOpen(true)}
    >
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

      <QuickLogModal
        open={quickLogOpen}
        onClose={() => setQuickLogOpen(false)}
      />
    </AppShell>
  );
}
