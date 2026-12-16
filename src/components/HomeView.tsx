"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Plus,
  Trash2,
} from "lucide-react";
import {
  computeBillStatus,
  computeLoanSummary,
  computeSafeToSpend,
  formatPHP,
  parseQuickLog,
} from "@/lib/finance";
import { useLedger } from "@/lib/store";

interface HomeViewProps {
  onOpenQuickLog: () => void;
  onNavigate: (tab: "home" | "loans" | "calendar" | "accounts" | "reports") => void;
}

export function HomeView({ onOpenQuickLog, onNavigate }: HomeViewProps) {
  const { state, today, markLoanPaid, logTransaction, deleteTransaction } = useLedger();
  const [inlineInput, setInlineInput] = useState("");

  const activeAccounts = useMemo(
    () => state.accounts.filter((a) => !a.isArchived),
    [state.accounts]
  );

  const accountById = useMemo(
    () => Object.fromEntries(state.accounts.map((a) => [a.id, a])),
    [state.accounts]
  );

  const safe = useMemo(
    () =>
      computeSafeToSpend(
        state.accounts,
        state.loans,
        today,
        state.settings.payDays,
        state.bills
      ),
    [state.accounts, state.loans, state.bills, today, state.settings.payDays]
  );

  const urgentAlerts = useMemo(() => {
    const items: Array<{ id: string; title: string; dueDate: string; amountCents: number; overdue: boolean }> = [];
    for (const loan of state.loans) {
      if (loan.status !== "active" || loan.kind === "receivable") continue;
      const s = computeLoanSummary(loan, today, state.settings.reminderLeadDays);
      if (s.nextDueDate && (s.dueStatus === "overdue" || s.dueStatus === "due_soon")) {
        items.push({
          id: loan.id,
          title: loan.title,
          dueDate: s.nextDueDate,
          amountCents: loan.monthlyAmountCents,
          overdue: s.dueStatus === "overdue",
        });
      }
    }
    for (const bill of state.bills) {
      if (!bill.isActive) continue;
      const b = computeBillStatus(bill, today, state.settings.reminderLeadDays);
      if (b.dueStatus === "overdue" || b.dueStatus === "due_soon") {
        items.push({
          id: bill.id,
          title: bill.title,
          dueDate: b.dueDate,
          amountCents: bill.amountCents,
          overdue: b.dueStatus === "overdue",
        });
      }
    }
    return items.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [state.loans, state.bills, today, state.settings.reminderLeadDays]);

  const totalRemainingDebtCents = useMemo(
    () =>
      state.loans
        .filter((l) => l.status === "active" && l.kind !== "receivable")
        .reduce(
          (sum, l) => sum + computeLoanSummary(l, today).remainingBalanceCents,
          0
        ),
    [state.loans, today]
  );

  const totalCardUsedCents = useMemo(
    () =>
      activeAccounts
        .filter((a) => a.type === "credit_card")
        .reduce((sum, a) => sum + a.balanceCents, 0),
    [activeAccounts]
  );

  const upNext = useMemo(() => {
    return state.loans
      .filter((l) => l.status === "active" && l.kind !== "receivable")
      .map((loan) => ({
        loan,
        summary: computeLoanSummary(loan, today, state.settings.reminderLeadDays),
      }))
      .filter((item) => item.summary.nextDueDate !== null)
      .sort((a, b) =>
        (a.summary.nextDueDate ?? "").localeCompare(b.summary.nextDueDate ?? "")
      )
      .slice(0, 4);
  }, [state.loans, today, state.settings.reminderLeadDays]);

  const recentTxs = useMemo(
    () =>
      [...state.transactions]
        .sort((a, b) => b.occurredOn.localeCompare(a.occurredOn))
        .slice(0, 5),
    [state.transactions]
  );

  const handleInlineSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inlineInput.trim() || activeAccounts.length === 0) return;
    const parsed = parseQuickLog(inlineInput);
    if (parsed.amountCents <= 0) return;
    const matched =
      (parsed.accountHint &&
        activeAccounts.find((a) =>
          a.name.toLowerCase().includes(parsed.accountHint!)
        )) ||
      activeAccounts[0];

    logTransaction({
      type: parsed.type,
      amountCents: parsed.amountCents,
      category: parsed.category,
      accountId: matched.id,
      occurredOn: today,
      note: parsed.note,
    });
    setInlineInput("");
  };

  const defaultLiquidAccountId =
    activeAccounts.find((a) => a.type !== "credit_card")?.id ??
    activeAccounts[0]?.id;

  return (
    <div className="space-y-6">
      {/* v2 In-App Due-Soon / Overdue Alerts Banner */}
      {urgentAlerts.length > 0 && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-amber-900 dark:text-amber-200">
                {urgentAlerts.length} payment{urgentAlerts.length > 1 ? "s" : ""} need attention
              </p>
              <p className="text-amber-800/90 dark:text-amber-300/90 mt-0.5 tabular-nums">
                {urgentAlerts
                  .slice(0, 3)
                  .map(
                    (a) =>
                      `${a.title} (${formatPHP(a.amountCents)} · ${a.overdue ? "Overdue" : a.dueDate})`
                  )
                  .join(" · ")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("loans")}
            className="shrink-0 self-start sm:self-center rounded-lg border border-amber-600/30 bg-[var(--surface)] px-3 py-1.5 font-medium hover:opacity-90"
          >
            Review
          </button>
        </div>
      )}

      {/* Editorial Hero: Safe to Spend */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-[var(--fg-muted)]">
              Safe to Spend until {safe.nextPayday}
            </p>
            <h1
              className={`mt-2 text-3xl sm:text-4xl font-semibold tracking-tight tabular-nums ${
                safe.safeToSpendCents < 0 ? "text-rose-600 dark:text-rose-400" : ""
              }`}
            >
              {formatPHP(safe.safeToSpendCents)}
            </h1>
            <p className="mt-2 text-xs text-[var(--fg-muted)] tabular-nums">
              {formatPHP(safe.liquidCashCents)} liquid cash &minus;{" "}
              {formatPHP(safe.upcomingObligationsCents)} due before next payday
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenQuickLog}
            className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] px-4 py-2.5 text-xs font-medium hover:opacity-90 transition-opacity duration-150"
          >
            <Plus className="h-4 w-4" />
            Quick Log
          </button>
        </div>

        {/* 3-Metric Strip */}
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3 pt-5 border-t border-[var(--border)]">
          <button
            type="button"
            onClick={() => onNavigate("accounts")}
            className="text-left rounded-xl bg-[var(--surface-muted)] p-3.5 hover:opacity-90 transition-opacity duration-150"
          >
            <p className="text-xs text-[var(--fg-muted)]">Liquid Cash</p>
            <p className="mt-1 text-lg font-semibold tabular-nums">
              {formatPHP(safe.liquidCashCents)}
            </p>
          </button>
          <button
            type="button"
            onClick={() => onNavigate("loans")}
            className="text-left rounded-xl bg-[var(--surface-muted)] p-3.5 hover:opacity-90 transition-opacity duration-150"
          >
            <p className="text-xs text-[var(--fg-muted)]">Remaining Loans</p>
            <p className="mt-1 text-lg font-semibold tabular-nums">
              {formatPHP(totalRemainingDebtCents)}
            </p>
          </button>
          <button
            type="button"
            onClick={() => onNavigate("accounts")}
            className="text-left rounded-xl bg-[var(--surface-muted)] p-3.5 hover:opacity-90 transition-opacity duration-150"
          >
            <p className="text-xs text-[var(--fg-muted)]">Credit Cards Used</p>
            <p className="mt-1 text-lg font-semibold tabular-nums">
              {formatPHP(totalCardUsedCents)}
            </p>
          </button>
        </div>
      </section>

      {/* Inline Natural-Language Quick Entry */}
      <form
        onSubmit={handleInlineSubmit}
        className="flex items-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2 pl-4"
      >
        <input
          type="text"
          value={inlineInput}
          onChange={(e) => setInlineInput(e.target.value)}
          placeholder='Quick entry: "Coffee 180 GCash" or "Grab 240 BPI" — press Enter'
          className="w-full bg-transparent text-sm focus:outline-none placeholder:text-[var(--fg-muted)]"
        />
        <button
          type="submit"
          disabled={!inlineInput.trim()}
          className="shrink-0 rounded-xl bg-[var(--surface-muted)] px-3.5 py-2 text-xs font-medium text-[var(--fg)] disabled:opacity-40 hover:bg-[var(--border)] transition-colors duration-150"
        >
          Log
        </button>
      </form>

      {/* Up Next Due Dates */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold tracking-tight">Up Next — Loan Due Dates</h2>
          <button
            type="button"
            onClick={() => onNavigate("calendar")}
            className="inline-flex items-center gap-1 text-xs text-[var(--fg-muted)] hover:text-[var(--fg)] transition-colors duration-150"
          >
            Open Calendar <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {upNext.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border)] p-6 text-center text-sm text-[var(--fg-muted)]">
            No active loan due dates. Add a loan in the <strong>Loans</strong> tab to automate your schedule.
          </div>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {upNext.map(({ loan, summary }) => {
              const payAccountId = loan.defaultAccountId ?? defaultLiquidAccountId;
              return (
                <div
                  key={loan.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium text-sm truncate">{loan.title}</span>
                      {summary.dueStatus === "overdue" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 px-2 py-0.5 text-[11px] font-medium">
                          <AlertTriangle className="h-3 w-3" /> Overdue
                        </span>
                      ) : summary.dueStatus === "due_soon" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-400 px-2 py-0.5 text-[11px] font-medium">
                          <Clock className="h-3 w-3" /> Due in {summary.daysUntilDue}d
                        </span>
                      ) : (
                        <span className="rounded-full bg-[var(--surface-muted)] text-[var(--fg-muted)] px-2 py-0.5 text-[11px]">
                          {summary.nextDueDate}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--fg-muted)] tabular-nums">
                      {loan.counterparty} &middot; Term {loan.paidTerms + 1} of {loan.totalTerms} ({summary.remainingTerms} left)
                    </p>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3">
                    <span className="text-sm font-semibold tabular-nums">
                      {formatPHP(loan.monthlyAmountCents)}
                    </span>
                    <button
                      type="button"
                      disabled={!payAccountId}
                      onClick={() => payAccountId && markLoanPaid(loan.id, payAccountId)}
                      className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] transition-colors duration-150 disabled:opacity-40"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Mark Paid
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Recent Activity */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold tracking-tight">Recent Activity</h2>
          <button
            type="button"
            onClick={() => onNavigate("reports")}
            className="inline-flex items-center gap-1 text-xs text-[var(--fg-muted)] hover:text-[var(--fg)] transition-colors duration-150"
          >
            Full Report <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {recentTxs.length === 0 ? (
          <p className="text-sm text-[var(--fg-muted)]">No transactions logged yet.</p>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {recentTxs.map((tx) => (
              <div
                key={tx.id}
                className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-medium truncate">{tx.note || tx.category}</p>
                  <p className="text-xs text-[var(--fg-muted)]">
                    {tx.occurredOn} &middot; {tx.category} &middot;{" "}
                    {accountById[tx.accountId]?.name ?? "Account"}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`font-semibold tabular-nums ${
                      tx.type === "income"
                        ? "text-emerald-600 dark:text-emerald-400"
                        : ""
                    }`}
                  >
                    {tx.type === "income" ? "+" : "-"}
                    {formatPHP(tx.amountCents)}
                  </span>
                  {tx.type !== "loan_payment" && (
                    <button
                      type="button"
                      onClick={() => deleteTransaction(tx.id)}
                      className="p-1 text-[var(--fg-muted)] hover:text-rose-600 transition-colors duration-150"
                      aria-label="Delete transaction"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
