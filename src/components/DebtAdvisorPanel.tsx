"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Flame,
  ShieldCheck,
  Sparkles,
  TrendingDown,
} from "lucide-react";
import { computeDebtAdvisor } from "@/lib/debtAdvisor";
import type { PayoffStrategy } from "@/lib/debtAdvisor";
import { formatPHP, parsePHPToCents } from "@/lib/finance";
import { useLedger } from "@/lib/store";

export function DebtAdvisorPanel() {
  const { state, today } = useLedger();

  // Auto-estimate monthly salary from logged income in current month if available
  const detectedMonthlyIncomeCents = useMemo(() => {
    const monthPrefix = today.slice(0, 7);
    const thisMonthIncome = state.transactions
      .filter((t) => t.type === "income" && t.occurredOn.startsWith(monthPrefix))
      .reduce((s, t) => s + t.amountCents, 0);
    return thisMonthIncome > 0 ? thisMonthIncome : 3000000; // Default ₱30,000 editable
  }, [state.transactions, today]);

  const [salaryInput, setSalaryInput] = useState<string>(() =>
    String(Math.round(detectedMonthlyIncomeCents / 100))
  );
  const [extraPesos, setExtraPesos] = useState<number>(2000);
  const [strategy, setStrategy] = useState<PayoffStrategy>("snowball");

  const monthlyIncomeCents = parsePHPToCents(salaryInput);
  const extraMonthlyCents = Math.max(0, Math.round(extraPesos * 100));

  const report = useMemo(
    () =>
      computeDebtAdvisor({
        loans: state.loans,
        bills: state.bills,
        accounts: state.accounts,
        monthlyIncomeCents,
        extraMonthlyCents,
        strategy,
        today,
      }),
    [
      state.loans,
      state.bills,
      state.accounts,
      monthlyIncomeCents,
      extraMonthlyCents,
      strategy,
      today,
    ]
  );

  const healthMeta =
    report.healthGrade === "high_pressure"
      ? {
          label: "High Pressure",
          pill: "bg-rose-500/15 text-rose-600 dark:text-rose-400",
          icon: AlertTriangle,
        }
      : report.healthGrade === "tight"
        ? {
            label: "Tight Budget",
            pill: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
            icon: Flame,
          }
        : {
            label: "Healthy DTI",
            pill: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
            icon: ShieldCheck,
          };

  const HealthIcon = healthMeta.icon;

  return (
    <div className="space-y-5">
      {/* Supervisor Brief Hero */}
      <section className="rounded-2xl border border-emerald-500/30 bg-gradient-to-b from-emerald-500/[0.08] to-[var(--surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2">
            <span className="h-7 w-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold tracking-tight leading-none">
                Financial Supervisor
              </h2>
              <p className="text-[11px] text-[var(--fg-muted)] mt-0.5">
                Live debt strategy calculated from your exact loans, bills &amp; salary
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold tabular-nums ${healthMeta.pill}`}
          >
            <HealthIcon className="h-3.5 w-3.5" />
            {healthMeta.label} ({report.dtiPct}% DTI)
          </span>
        </div>

        {/* Grounded Supervisor Guidance Bullets */}
        <div className="space-y-2">
          {report.supervisorBrief.map((line, i) => (
            <p
              key={i}
              className="text-xs sm:text-sm leading-relaxed text-[var(--fg)]/90 flex items-start gap-2"
            >
              <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
              <span>{line}</span>
            </p>
          ))}
        </div>
      </section>

      {/* Interactive Strategy Controls */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1.5">
              Monthly Net Salary (₱)
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={salaryInput}
              onChange={(e) => setSalaryInput(e.target.value)}
              placeholder="30000"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-sm font-semibold tabular-nums"
            />
            <p className="text-[11px] text-[var(--fg-muted)] mt-1 tabular-nums">
              Free cash after loans &amp; bills:{" "}
              <strong
                className={
                  report.freeCashflowCents < 0
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-emerald-600 dark:text-emerald-400"
                }
              >
                {formatPHP(report.freeCashflowCents)}/mo
              </strong>
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-[var(--fg-muted)]">
                Extra Monthly Debt Boost
              </label>
              <span className="text-xs font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                +{formatPHP(extraMonthlyCents)}/mo
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={25000}
              step={500}
              value={extraPesos}
              onChange={(e) => setExtraPesos(Number(e.target.value))}
              className="w-full accent-emerald-600 cursor-pointer"
            />
            <div className="flex items-center justify-between text-[11px] text-[var(--fg-muted)] mt-1">
              <span>₱0</span>
              {report.recommendedExtraCents > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setExtraPesos(Math.round(report.recommendedExtraCents / 100))
                  }
                  className="font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
                >
                  Use recommended ({formatPHP(report.recommendedExtraCents)})
                </button>
              )}
              <span>₱25k</span>
            </div>
          </div>
        </div>

        {/* Strategy Selector */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
          <button
            type="button"
            onClick={() => setStrategy("snowball")}
            className={`rounded-xl border p-3 text-left transition-colors duration-150 ${
              strategy === "snowball"
                ? "border-emerald-500/70 bg-emerald-500/10"
                : "border-[var(--border)] bg-[var(--bg)] hover:bg-[var(--surface-muted)]"
            }`}
          >
            <p className="text-xs font-semibold">Snowball — Fastest Quick Wins</p>
            <p className="text-[11px] text-[var(--fg-muted)] mt-0.5">
              Pay smallest remaining balance first to knock out loans quickly and build momentum.
            </p>
          </button>
          <button
            type="button"
            onClick={() => setStrategy("cashflow_first")}
            className={`rounded-xl border p-3 text-left transition-colors duration-150 ${
              strategy === "cashflow_first"
                ? "border-emerald-500/70 bg-emerald-500/10"
                : "border-[var(--border)] bg-[var(--bg)] hover:bg-[var(--surface-muted)]"
            }`}
          >
            <p className="text-xs font-semibold">Cashflow First — Biggest Relief</p>
            <p className="text-[11px] text-[var(--fg-muted)] mt-0.5">
              Attack the highest monthly amortization first to reduce monthly budget pressure fastest.
            </p>
          </button>
        </div>

        {/* Payoff Projection Comparison */}
        {report.priorityPlan.length > 0 && (
          <div className="grid grid-cols-3 gap-3 pt-3 border-t border-[var(--border)] text-xs tabular-nums">
            <div className="rounded-xl bg-[var(--surface-muted)] p-3">
              <span className="text-[var(--fg-muted)] block">Normal Payoff</span>
              <span className="text-sm font-semibold mt-0.5 block">
                {report.baselineDebtFreeDate ?? "—"}
              </span>
              <span className="text-[11px] text-[var(--fg-muted)]">
                {report.baselineMonths} mos
              </span>
            </div>
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3">
              <span className="text-emerald-700 dark:text-emerald-400 block font-medium">
                With Strategy
              </span>
              <span className="text-sm font-semibold mt-0.5 block">
                {report.acceleratedDebtFreeDate ?? "—"}
              </span>
              <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
                {report.acceleratedMonths} mos
              </span>
            </div>
            <div className="rounded-xl bg-[var(--surface-muted)] p-3">
              <span className="text-[var(--fg-muted)] block">Time Saved</span>
              <span className="text-sm font-semibold mt-0.5 inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                <TrendingDown className="h-3.5 w-3.5" />
                {report.monthsSaved} mo{report.monthsSaved === 1 ? "" : "s"}
              </span>
              <span className="text-[11px] text-[var(--fg-muted)] block">
                faster freedom
              </span>
            </div>
          </div>
        )}
      </section>

      {/* Step-by-Step Priority Order */}
      {report.priorityPlan.length > 0 && (
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
          <h3 className="text-sm font-semibold tracking-tight">
            Step-by-Step Payoff Playbook
          </h3>
          <div className="space-y-2.5">
            {report.priorityPlan.map((step) => (
              <div
                key={step.loanId}
                className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3">
                  <span className="h-6 w-6 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    {step.rank}
                  </span>
                  <div>
                    <p className="text-sm font-semibold">{step.title}</p>
                    <p className="text-xs text-[var(--fg-muted)] mt-0.5">
                      {step.rationale}
                    </p>
                  </div>
                </div>
                <div className="sm:text-right shrink-0 text-xs tabular-nums pl-9 sm:pl-0">
                  <p className="font-semibold">{formatPHP(step.remainingBalanceCents)} left</p>
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                    Clear by {step.projectedPayoffDate}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Credit Card Utilization Action Items */}
      {report.cardActions.length > 0 && (
        <section className="rounded-2xl border border-amber-500/35 bg-amber-500/[0.06] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            <h3 className="text-sm font-semibold tracking-tight">
              Credit Card Utilization Targets (&lt; 30%)
            </h3>
          </div>
          <div className="space-y-2">
            {report.cardActions.map((card) => (
              <div
                key={card.cardId}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-semibold">{card.name}</span>{" "}
                  <span className="text-amber-700 dark:text-amber-400 font-medium tabular-nums">
                    ({card.utilizationPct}% used)
                  </span>
                </div>
                <span className="tabular-nums text-[var(--fg-muted)]">
                  Pay{" "}
                  <strong className="text-[var(--fg)]">
                    {formatPHP(card.amountToReach30PctCents)}
                  </strong>{" "}
                  to hit 30%
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
