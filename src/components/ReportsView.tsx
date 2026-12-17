"use client";

import React, { useMemo, useState } from "react";
import {
  Download,
  Pencil,
  Search,
  SlidersHorizontal,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import {
  computePeriodReport,
  computeSixMonthTrend,
  exportTransactionsCSV,
  formatPHP,
  parsePHPToCents,
} from "@/lib/finance";
import { useLedger } from "@/lib/store";
import { EXPENSE_CATEGORIES } from "@/lib/types";
import type { BudgetPeriod, Transaction } from "@/lib/types";
import { EditTransactionModal } from "./EditTransactionModal";
import { PremiumSelect } from "./PremiumControls";

export function ReportsView() {
  const { state, today, upsertBudgetCap, deleteTransaction } = useLedger();
  const [period, setPeriod] = useState<BudgetPeriod>("weekly");
  const [editingBudgets, setEditingBudgets] = useState(false);
  const [draftCaps, setDraftCaps] = useState<Record<string, string>>({});
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [walletFilter, setWalletFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");

  const accountById = useMemo(
    () => Object.fromEntries(state.accounts.map((a) => [a.id, a])),
    [state.accounts]
  );

  const report = useMemo(
    () => computePeriodReport(state.transactions, state.budgets, period, today),
    [state.transactions, state.budgets, period, today]
  );

  const sixMonthTrend = useMemo(
    () => computeSixMonthTrend(state.transactions, today),
    [state.transactions, today]
  );

  const maxTrendCents = useMemo(() => {
    let max = 0;
    for (const m of sixMonthTrend) {
      max = Math.max(max, m.incomeCents, m.expenseCents, m.loanCents);
    }
    return max;
  }, [sixMonthTrend]);

  const periodTransactions = useMemo(
    () =>
      state.transactions
        .filter((tx) => tx.occurredOn >= report.start && tx.occurredOn <= report.end)
        .sort((a, b) => b.occurredOn.localeCompare(a.occurredOn)),
    [state.transactions, report.start, report.end]
  );

  const availableCategories = useMemo(
    () =>
      Array.from(new Set(periodTransactions.map((tx) => tx.category))).sort((a, b) =>
        a.localeCompare(b)
      ),
    [periodTransactions]
  );

  const filteredPeriodTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return periodTransactions.filter((tx) => {
      if (walletFilter !== "all" && tx.accountId !== walletFilter) return false;
      if (categoryFilter !== "all" && tx.category !== categoryFilter) return false;
      if (q) {
        const hay = `${tx.note ?? ""} ${tx.category} ${accountById[tx.accountId]?.name ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [periodTransactions, searchQuery, walletFilter, categoryFilter, accountById]);

  const hasActiveFilter =
    searchQuery.trim().length > 0 ||
    walletFilter !== "all" ||
    categoryFilter !== "all";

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

      {/* 6-Month Cashflow & Loan Paydown Trend (Pure SVG) */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold tracking-tight">
              6-Month Cashflow &amp; Debt Paydown
            </h2>
            <p className="text-[11px] text-[var(--fg-muted)]">
              Income vs. daily spending vs. loan payments over the last 6 months.
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-[var(--fg-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
              Income
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-zinc-400 dark:bg-zinc-500" />
              Spending
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" />
              Loans
            </span>
          </div>
        </div>

        {maxTrendCents === 0 ? (
          <p className="text-xs text-[var(--fg-muted)]">
            Log income, expenses, or loan payments to visualize your 6-month trajectory.
          </p>
        ) : (
          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 600 180"
              className="w-full min-w-[420px] h-44"
              role="img"
              aria-label="6-month income, spending, and loan payments bar chart"
            >
              {/* Horizontal guide lines */}
              {[0.25, 0.5, 0.75, 1].map((ratio) => {
                const y = 148 - ratio * 124;
                return (
                  <line
                    key={ratio}
                    x1={8}
                    x2={592}
                    y1={y}
                    y2={y}
                    stroke="currentColor"
                    strokeOpacity={0.08}
                    strokeDasharray="3 3"
                  />
                );
              })}

              {sixMonthTrend.map((m, idx) => {
                const groupWidth = 96;
                const baseX = 16 + idx * groupWidth;
                const barW = 18;
                const gap = 4;
                const scale = (cents: number) =>
                  cents <= 0 ? 2 : Math.max(4, Math.round((cents / maxTrendCents) * 124));

                const incH = scale(m.incomeCents);
                const expH = scale(m.expenseCents);
                const loanH = scale(m.loanCents);

                return (
                  <g key={m.monthKey}>
                    <rect
                      x={baseX}
                      y={148 - incH}
                      width={barW}
                      height={incH}
                      rx={4}
                      className="fill-emerald-500"
                    >
                      <title>{`${m.label} Income: ${formatPHP(m.incomeCents)}`}</title>
                    </rect>
                    <rect
                      x={baseX + barW + gap}
                      y={148 - expH}
                      width={barW}
                      height={expH}
                      rx={4}
                      className="fill-zinc-400 dark:fill-zinc-500"
                    >
                      <title>{`${m.label} Spending: ${formatPHP(m.expenseCents)}`}</title>
                    </rect>
                    <rect
                      x={baseX + (barW + gap) * 2}
                      y={148 - loanH}
                      width={barW}
                      height={loanH}
                      rx={4}
                      className="fill-amber-500"
                    >
                      <title>{`${m.label} Loans: ${formatPHP(m.loanCents)}`}</title>
                    </rect>
                    <text
                      x={baseX + barW * 1.5 + gap}
                      y={168}
                      textAnchor="middle"
                      className="fill-[var(--fg-muted)] text-[11px] font-medium"
                    >
                      {m.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </section>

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
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold tracking-tight">
            Logged Entries ({filteredPeriodTransactions.length}
            {hasActiveFilter ? ` of ${periodTransactions.length}` : ""})
          </h2>
          <span className="text-[11px] text-[var(--fg-muted)] tabular-nums">
            {report.start} &ndash; {report.end}
          </span>
        </div>

        {/* Search & Filter Controls */}
        {periodTransactions.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <div className="relative sm:col-span-5">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--fg-muted)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search note, category, or wallet..."
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-8 pr-3 py-2 text-xs focus:outline-none focus:border-emerald-500/60"
              />
            </div>
            <div className="sm:col-span-3">
              <PremiumSelect
                ariaLabel="Filter by wallet"
                value={walletFilter}
                onChange={setWalletFilter}
                options={[
                  { value: "all", label: "All Wallets" },
                  ...state.accounts.map((a) => ({ value: a.id, label: a.name })),
                ]}
              />
            </div>
            <div className="sm:col-span-3">
              <PremiumSelect
                ariaLabel="Filter by category"
                value={categoryFilter}
                onChange={setCategoryFilter}
                options={[
                  { value: "all", label: "All Categories" },
                  ...availableCategories.map((c) => ({ value: c, label: c })),
                ]}
              />
            </div>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setWalletFilter("all");
                  setCategoryFilter("all");
                }}
                className="sm:col-span-1 rounded-xl border border-[var(--border)] px-2.5 py-2 text-xs font-medium text-[var(--fg-muted)] hover:text-[var(--fg)]"
              >
                Clear
              </button>
            )}
          </div>
        )}

        {filteredPeriodTransactions.length === 0 ? (
          <p className="text-sm text-[var(--fg-muted)]">
            {hasActiveFilter
              ? "No logged entries match your search or filters."
              : "No transactions logged in this window yet."}
          </p>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {filteredPeriodTransactions.map((tx) => (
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
