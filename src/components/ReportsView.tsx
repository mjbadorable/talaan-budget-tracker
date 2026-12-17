"use client";

import React, { useMemo, useState } from "react";
import { Download, Pencil, SlidersHorizontal, Trash2, TrendingDown, TrendingUp, X } from "lucide-react";
import {
  computePeriodReport,
  exportTransactionsCSV,
  formatPHP,
  parsePHPToCents,
} from "@/lib/finance";
import { useLedger } from "@/lib/store";
import { EXPENSE_CATEGORIES } from "@/lib/types";
import type { BudgetPeriod, Transaction } from "@/lib/types";
import { EditTransactionModal } from "./EditTransactionModal";

export function ReportsView() {
  const { state, today, upsertBudgetCap, deleteTransaction } = useLedger();
  const [period, setPeriod] = useState<BudgetPeriod>("weekly");
  const [editingBudgets, setEditingBudgets] = useState(false);
  const [draftCaps, setDraftCaps] = useState<Record<string, string>>({});
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  const accountById = useMemo(
    () => Object.fromEntries(state.accounts.map((a) => [a.id, a])),
    [state.accounts]
  );

  const report = useMemo(
    () => computePeriodReport(state.transactions, state.budgets, period, today),
    [state.transactions, state.budgets, period, today]
  );

  const periodTransactions = useMemo(
    () =>
      state.transactions
        .filter((tx) => tx.occurredOn >= report.start && tx.occurredOn <= report.end)
        .sort((a, b) => b.occurredOn.localeCompare(a.occurredOn)),
    [state.transactions, report.start, report.end]
  );

  const openBudgetEditor = () => {
    const next: Record<string, string> = {};
    for (const cat of EXPENSE_CATEGORIES) {
      const existing = state.budgets.find(
        (b) => b.category === cat && b.period === period
      );
      next[cat] = existing ? (existing.limitCents / 100).toString() : "";
    }
    setDraftCaps(next);
    setEditingBudgets(true);
  };

  const handleSaveCaps = (e: React.FormEvent) => {
    e.preventDefault();
    for (const cat of EXPENSE_CATEGORIES) {
      const cents = parsePHPToCents(draftCaps[cat] ?? "");
      upsertBudgetCap(cat, period, cents);
    }
    setEditingBudgets(false);
  };

  const handleExportCSV = () => {
    const names = Object.fromEntries(state.accounts.map((a) => [a.id, a.name]));
    const csv = exportTransactionsCSV(state.transactions, names);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `talaan-${period}-report-${today}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            {period === "weekly" ? "Weekly" : "Monthly"} Budget Report
          </h1>
          <p className="text-xs text-[var(--fg-muted)] mt-0.5 tabular-nums">
            Window: {report.start} to {report.end}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-muted)]"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={openBudgetEditor}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] px-3.5 py-2 text-xs font-medium hover:opacity-90"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Edit Budget Caps
          </button>
        </div>
      </div>

      {/* Period Toggle */}
      <div className="inline-flex rounded-xl bg-[var(--surface-muted)] p-1 text-xs font-medium">
        {(
          [
            ["weekly", "This Week"],
            ["monthly", "This Month"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setPeriod(k)}
            className={`rounded-lg px-4 py-1.5 transition-colors duration-150 ${
              period === k
                ? "bg-[var(--surface)] text-[var(--fg)] shadow-xs"
                : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Habit Delta Insight */}
      {report.expenseDeltaPct !== null && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 flex items-center gap-3 text-sm">
          {report.expenseDeltaPct <= 0 ? (
            <TrendingDown className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : (
            <TrendingUp className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0" />
          )}
          <p>
            You spent{" "}
            <strong className="tabular-nums">
              {Math.abs(report.expenseDeltaPct)}%{" "}
              {report.expenseDeltaPct <= 0 ? "less" : "more"}
            </strong>{" "}
            than last {period === "weekly" ? "week" : "month"} (
            <span className="tabular-nums">
              {formatPHP(report.totalExpenseCents)}
            </span>{" "}
            vs{" "}
            <span className="tabular-nums">
              {formatPHP(report.previousExpenseCents)}
            </span>
            ).
          </p>
        </div>
      )}

      {/* 4-Metric Cashflow Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs text-[var(--fg-muted)]">Income</p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
            {formatPHP(report.totalIncomeCents)}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs text-[var(--fg-muted)]">Spending</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">
            {formatPHP(report.totalExpenseCents)}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs text-[var(--fg-muted)]">Loan Payments</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">
            {formatPHP(report.totalLoanPaymentsCents)}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs text-[var(--fg-muted)]">Net Cashflow</p>
          <p
            className={`mt-1 text-xl font-semibold tabular-nums ${
              report.netCashflowCents < 0 ? "text-rose-600 dark:text-rose-400" : ""
            }`}
          >
            {formatPHP(report.netCashflowCents)}
          </p>
        </div>
      </div>

      {/* Category Breakdown vs Budget Caps */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
        <h2 className="text-sm font-semibold tracking-tight">
          Spending Habits & Budget Caps
        </h2>

        {report.categoryBreakdown.length === 0 ? (
          <p className="text-sm text-[var(--fg-muted)]">
            No expenses or budget caps set for this {period === "weekly" ? "week" : "month"} yet.
          </p>
        ) : (
          <div className="space-y-4">
            {report.categoryBreakdown.map((item) => {
              const overCap = item.pctOfLimit !== null && item.pctOfLimit > 100;
              const warnCap =
                item.pctOfLimit !== null && item.pctOfLimit >= 80 && item.pctOfLimit <= 100;
              const widthPct =
                item.pctOfLimit !== null
                  ? Math.min(100, item.pctOfLimit)
                  : report.totalExpenseCents > 0
                    ? Math.round((item.spentCents / report.totalExpenseCents) * 100)
                    : 0;

              return (
                <div key={item.category} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium">{item.category}</span>
                    <span className="tabular-nums text-[var(--fg-muted)]">
                      <strong className="text-[var(--fg)]">
                        {formatPHP(item.spentCents)}
                      </strong>
                      {item.limitCents !== null
                        ? ` / ${formatPHP(item.limitCents)} (${item.pctOfLimit}%)`
                        : " · no cap"}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                    <div
                      className={`h-full rounded-full transition-all duration-200 ${
                        overCap
                          ? "bg-rose-600"
                          : warnCap
                            ? "bg-amber-500"
                            : "bg-[var(--fg)]"
                      }`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Editable Log Entries in this Window */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold tracking-tight">
            Logged Entries ({periodTransactions.length})
          </h2>
          <span className="text-[11px] text-[var(--fg-muted)] tabular-nums">
            {report.start} &ndash; {report.end}
          </span>
        </div>

        {periodTransactions.length === 0 ? (
          <p className="text-sm text-[var(--fg-muted)]">
            No transactions logged in this window yet.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {periodTransactions.map((tx) => (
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
                  {(tx.type === "expense" || tx.type === "income") && (
                    <button
                      type="button"
                      onClick={() => setEditingTx(tx)}
                      aria-label="Edit entry"
                      className="p-1 text-[var(--fg-muted)] hover:text-[var(--fg)]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {tx.type !== "loan_payment" && (
                    <button
                      type="button"
                      onClick={() => deleteTransaction(tx.id)}
                      aria-label="Delete entry"
                      className="p-1 text-[var(--fg-muted)] hover:text-rose-600"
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

      <EditTransactionModal
        transaction={editingTx}
        onClose={() => setEditingTx(null)}
      />

      {/* Edit Budget Caps Modal */}
      {editingBudgets && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full sm:max-w-md max-h-[85vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold capitalize">
                {period} Budget Caps (₱)
              </h2>
              <button
                type="button"
                onClick={() => setEditingBudgets(false)}
                className="rounded-lg p-1.5 text-[var(--fg-muted)] hover:bg-[var(--surface-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCaps} className="space-y-3">
              {EXPENSE_CATEGORIES.map((cat) => (
                <div key={cat} className="flex items-center justify-between gap-3">
                  <label className="text-xs font-medium">{cat}</label>
                  <input
                    inputMode="decimal"
                    value={draftCaps[cat] ?? ""}
                    onChange={(e) =>
                      setDraftCaps((prev) => ({ ...prev, [cat]: e.target.value }))
                    }
                    placeholder="No cap"
                    className="w-32 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-xs text-right tabular-nums"
                  />
                </div>
              ))}
              <button
                type="submit"
                className="mt-2 w-full rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] py-2.5 text-sm font-medium"
              >
                Save {period === "weekly" ? "Weekly" : "Monthly"} Caps
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
