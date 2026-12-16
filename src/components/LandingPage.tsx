"use client";

import React from "react";
import {
  BarChart3,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  Layers,
  Lock,
  Smartphone,
} from "lucide-react";

interface LandingPageProps {
  clientId: string;
  googleButtonRef: React.RefObject<HTMLDivElement | null>;
}

const FEATURES = [
  {
    icon: Layers,
    title: "Automated Loan Schedules",
    description:
      "Set each loan, credit card installment, or receivable once. Track paid vs. remaining terms automatically and mark payments done in one tap.",
  },
  {
    icon: CalendarDays,
    title: "Due-Date Calendar & .ICS",
    description:
      "See every loan, recurring bill, and credit card due date on a single monthly timeline, or export directly to Google and Apple Calendar.",
  },
  {
    icon: CreditCard,
    title: "Credit Card Limit Guard",
    description:
      "Monitor Used, Available, and Total Credit Limit per card with automatic 30% and 75% utilization warnings before statement cut-off.",
  },
  {
    icon: BarChart3,
    title: "Weekly & Monthly Reports",
    description:
      "Compare spending habits week-over-week and month-over-month against your budget caps, with one-click CSV backup.",
  },
];

export function LandingPage({ clientId, googleButtonRef }: LandingPageProps) {
  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--fg)] flex flex-col">
      {/* Top Navigation */}
      <header className="sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--bg)]/90 backdrop-blur">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-7 w-7 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] flex items-center justify-center font-bold text-sm">
              T
            </div>
            <span className="text-sm font-semibold tracking-tight">Talaan</span>
          </div>

          <nav className="hidden sm:flex items-center gap-6 text-xs font-medium text-[var(--fg-muted)]">
            <a href="#features" className="hover:text-[var(--fg)] transition-colors">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-[var(--fg)] transition-colors">
              How it works
            </a>
            <a
              href="#sign-in"
              className="rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] px-3.5 py-1.5 hover:opacity-90 transition-opacity"
            >
              Sign in
            </a>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        {/* Editorial Split Hero */}
        <section
          id="sign-in"
          className="mx-auto max-w-5xl px-4 sm:px-6 pt-12 pb-16 sm:pt-20 sm:pb-24"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left: Value Prop + English Google Sign-In */}
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-[11px] font-medium text-[var(--fg-muted)]">
                <Lock className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                Zero subscriptions &middot; Private personal ledger
              </div>

              <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight leading-[1.1]">
                Know what&apos;s safe to spend after every loan is covered.
              </h1>

              <p className="text-sm sm:text-base text-[var(--fg-muted)] leading-relaxed max-w-xl">
                Talaan automates your loan installments, recurring bills, credit
                card limits, and weekly budget reports in one calm workspace
                &mdash; synced in real time across your phone and laptop.
              </p>

              {/* Sign-In Box */}
              <div className="max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3 shadow-xs">
                <p className="text-xs font-medium text-[var(--fg-muted)]">
                  Sign in to access your private ledger
                </p>

                {clientId ? (
                  <div className="min-h-[44px] flex items-center">
                    <div ref={googleButtonRef} />
                  </div>
                ) : (
                  <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
                    Missing <code>NEXT_PUBLIC_GOOGLE_CLIENT_ID</code> in environment variables.
                  </div>
                )}

                <div className="flex items-center gap-4 pt-1 text-[11px] text-[var(--fg-muted)]">
                  <span className="inline-flex items-center gap-1">
                    <Smartphone className="h-3 w-3" /> Installable PWA
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />{" "}
                    Allowlisted access only
                  </span>
                </div>
              </div>
            </div>

            {/* Right: Editorial Live-Style Preview Card */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4 shadow-sm">
                <div className="flex items-center justify-between text-xs text-[var(--fg-muted)]">
                  <span className="uppercase tracking-wider font-medium">
                    Safe to Spend
                  </span>
                  <span className="rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 px-2 py-0.5 text-[11px] font-medium">
                    Live Preview
                  </span>
                </div>

                <div>
                  <p className="text-3xl font-semibold tracking-tight tabular-nums">
                    ₱22,170.00
                  </p>
                  <p className="text-xs text-[var(--fg-muted)] mt-1 tabular-nums">
                    ₱31,000.00 cash &minus; ₱8,830.00 due before payday
                  </p>
                </div>

                {/* Sample Loan Progress */}
                <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium">Personal Installment</span>
                    <span className="font-semibold tabular-nums">5 / 12 paid</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                    <div className="h-full w-[42%] rounded-full bg-emerald-600" />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[var(--fg-muted)] tabular-nums">
                    <span>7 terms remaining</span>
                    <span>₱3,250.00 / mo</span>
                  </div>
                </div>

                {/* Sample Credit Card Gauge */}
                <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium">Credit Card Limit</span>
                    <span className="rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-400 px-2 py-0.5 text-[11px] font-semibold tabular-nums">
                      37% used
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                    <div className="h-full w-[37%] rounded-full bg-amber-500" />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[var(--fg-muted)] tabular-nums">
                    <span>Available: ₱31,500.00</span>
                    <span>Limit: ₱50,000.00</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features Grid */}
        <section
          id="features"
          className="border-t border-[var(--border)] bg-[var(--surface)]/50 py-14 sm:py-20"
        >
          <div className="mx-auto max-w-5xl px-4 sm:px-6 space-y-8">
            <div className="max-w-xl">
              <p className="text-xs font-medium uppercase tracking-wider text-[var(--fg-muted)]">
                Built for clarity
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight">
                Everything you need to stay ahead of due dates &mdash; nothing you don&apos;t.
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {FEATURES.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-2.5"
                  >
                    <div className="h-8 w-8 rounded-lg bg-[var(--surface-muted)] flex items-center justify-center">
                      <Icon className="h-4 w-4 text-[var(--fg)]" />
                    </div>
                    <h3 className="text-sm font-semibold tracking-tight">
                      {feat.title}
                    </h3>
                    <p className="text-xs text-[var(--fg-muted)] leading-relaxed">
                      {feat.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section
          id="how-it-works"
          className="border-t border-[var(--border)] py-14 sm:py-16"
        >
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <p className="text-xs font-medium uppercase tracking-wider text-[var(--fg-muted)]">
              How it works
            </p>
            <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-6">
              {[
                {
                  step: "01",
                  title: "Add wallets & cards",
                  body: "Enter your Cash, Bank, GCash, Maya, and credit card limits once.",
                },
                {
                  step: "02",
                  title: "Set loans & bills",
                  body: "Input monthly amounts, terms already paid, and due days to generate your calendar.",
                },
                {
                  step: "03",
                  title: "Tap paid, stay safe",
                  body: "One tap updates your remaining balance, wallet cash, and Safe to Spend automatically.",
                },
              ].map((item) => (
                <div key={item.step} className="space-y-1.5">
                  <span className="text-xs font-mono text-[var(--fg-muted)]">
                    {item.step}
                  </span>
                  <h3 className="text-sm font-semibold">{item.title}</h3>
                  <p className="text-xs text-[var(--fg-muted)] leading-relaxed">
                    {item.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Minimal Editorial Footer */}
      <footer className="border-t border-[var(--border)] py-6">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[var(--fg-muted)]">
          <span>Talaan &mdash; Personal Loan &amp; Budget Command Center</span>
          <span>Zero subscriptions &middot; Private cloud sync</span>
        </div>
      </footer>
    </div>
  );
}
