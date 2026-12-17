"use client";

import React, { useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  computeBillStatus,
  computeLoanSummary,
  formatPHP,
  generateLoanSchedule,
  parsePHPToCents,
} from "@/lib/finance";
import { useLedger } from "@/lib/store";
import { EXPENSE_CATEGORIES, LOAN_CATEGORIES } from "@/lib/types";
import type { Loan, LoanKind } from "@/lib/types";
import { PremiumDatePicker, PremiumSelect } from "./PremiumControls";
import { DebtAdvisorPanel } from "./DebtAdvisorPanel";
import { IOS_SPRING, SpringProgressBar, SpringSheet } from "./MotionPrimitives";

export function LoansView() {
  const {
    state,
    today,
    addLoan,
    updateLoan,
    deleteLoan,
    markLoanPaid,
    undoLoanPayment,
    addBill,
    markBillPaid,
    deleteBill,
  } = useLedger();

  const [tab, setTab] = useState<
    "my_loans" | "bills" | "advisor" | "receivable" | "completed"
  >("my_loans");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [editingLoan, setEditingLoan] = useState<Loan | null>(null);
  const [showAddBill, setShowAddBill] = useState(false);

  // Confirm Loan Payment modal (wallet + optional reference #)
  const [payingLoan, setPayingLoan] = useState<Loan | null>(null);
  const [payWalletId, setPayWalletId] = useState("");
  const [payRefNote, setPayRefNote] = useState("");

  // Add Bill form state
  const [billTitle, setBillTitle] = useState("");
  const [billCategory, setBillCategory] = useState<string>("Bills & Utilities");
  const [billAmountStr, setBillAmountStr] = useState("");
  const [billDueDay, setBillDueDay] = useState("15");
  const [billAccountId, setBillAccountId] = useState("");
  const [billNote, setBillNote] = useState("");

  // Category filter & sort state
  const [categoryFilter, setCategoryFilter] = useState<string>("All");
  const [sortBy, setSortBy] = useState<
    "due_soon" | "balance_asc" | "balance_desc" | "monthly_desc" | "progress_desc"
  >("due_soon");

  // Add Loan form state
  const [kind, setKind] = useState<LoanKind>("installment");
  const [loanCategory, setLoanCategory] = useState<string>("Personal Loan");
  const [title, setTitle] = useState("");
  const [counterparty, setCounterparty] = useState("");
  const [monthlyStr, setMonthlyStr] = useState("");
  const [totalTerms, setTotalTerms] = useState("12");
  const [paidTerms, setPaidTerms] = useState("0");
  const [dueDay, setDueDay] = useState("15");
  const [startDate, setStartDate] = useState(today);
  const [defaultAccountId, setDefaultAccountId] = useState(
    state.accounts.find((a) => !a.isArchived && a.type !== "credit_card")?.id ?? ""
  );
  const [linkedCardId, setLinkedCardId] = useState(
    state.accounts.find((a) => !a.isArchived && a.type === "credit_card")?.id ?? ""
  );
  const [note, setNote] = useState("");

  const activeAccounts = useMemo(
    () => state.accounts.filter((a) => !a.isArchived),
    [state.accounts]
  );
  const creditCards = useMemo(
    () => activeAccounts.filter((a) => a.type === "credit_card"),
    [activeAccounts]
  );
  const liquidAccounts = useMemo(
    () => activeAccounts.filter((a) => a.type !== "credit_card"),
    [activeAccounts]
  );

  const metrics = useMemo(() => {
    const activeDebt = state.loans.filter(
      (l) => l.status === "active" && l.kind !== "receivable"
    );
    const totalRemainingCents = activeDebt.reduce(
      (sum, l) => sum + computeLoanSummary(l, today).remainingBalanceCents,
      0
    );
    const monthlyLoadCents = activeDebt.reduce(
      (sum, l) => sum + l.monthlyAmountCents,
      0
    );
    const debtFreeDate = activeDebt.reduce<string | null>((latest, l) => {
      const payoff = computeLoanSummary(l, today).payoffDate;
      if (!latest || payoff > latest) return payoff;
      return latest;
    }, null);

    return {
      activeCount: activeDebt.length,
      totalRemainingCents,
      monthlyLoadCents,
      debtFreeDate,
    };
  }, [state.loans, today]);

  const getEffectiveCategory = (loan: Loan): string => {
    if (loan.category) return loan.category;
    if (loan.kind === "cc_installment") return "Credit Card";
    if (loan.kind === "receivable") return "Education / Family";
    return "Personal Loan";
  };

  const tabBaseLoans = useMemo(() => {
    if (tab === "completed") {
      return state.loans.filter((l) => l.status === "completed");
    }
    if (tab === "receivable") {
      return state.loans.filter(
        (l) => l.status === "active" && l.kind === "receivable"
      );
    }
    return state.loans.filter(
      (l) => l.status === "active" && l.kind !== "receivable"
    );
  }, [state.loans, tab]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const l of tabBaseLoans) {
      const cat = getEffectiveCategory(l);
      counts.set(cat, (counts.get(cat) ?? 0) + 1);
    }
    return counts;
  }, [tabBaseLoans]);

  const filteredLoans = useMemo(() => {
    const byCategory =
      categoryFilter === "All"
        ? tabBaseLoans
        : tabBaseLoans.filter((l) => getEffectiveCategory(l) === categoryFilter);

    return [...byCategory].sort((a, b) => {
      const sa = computeLoanSummary(a, today, state.settings.reminderLeadDays);
      const sb = computeLoanSummary(b, today, state.settings.reminderLeadDays);
      switch (sortBy) {
        case "balance_asc":
          return sa.remainingBalanceCents - sb.remainingBalanceCents;
        case "balance_desc":
          return sb.remainingBalanceCents - sa.remainingBalanceCents;
        case "monthly_desc":
          return b.monthlyAmountCents - a.monthlyAmountCents;
        case "progress_desc":
          return sb.progressPct - sa.progressPct;
        default:
          return (sa.nextDueDate ?? "9999-12-31").localeCompare(
            sb.nextDueDate ?? "9999-12-31"
          );
      }
    });
  }, [tabBaseLoans, categoryFilter, sortBy, today, state.settings.reminderLeadDays]);

  const openEditLoan = (loan: Loan) => {
    setEditingLoan(loan);
    setKind(loan.kind);
    setLoanCategory(getEffectiveCategory(loan));
    setTitle(loan.title);
    setCounterparty(loan.counterparty);
    setMonthlyStr((loan.monthlyAmountCents / 100).toString());
    setTotalTerms(String(loan.totalTerms));
    setPaidTerms(String(loan.paidTerms));
    setDueDay(String(loan.dueDay));
    setStartDate(loan.startDate);
    setDefaultAccountId(loan.defaultAccountId ?? liquidAccounts[0]?.id ?? "");
    setLinkedCardId(loan.linkedCardId ?? creditCards[0]?.id ?? "");
    setNote(loan.note ?? "");
    setShowAdd(true);
  };

  const handleAddLoan = (e: React.FormEvent) => {
    e.preventDefault();
    const monthlyAmountCents = parsePHPToCents(monthlyStr);
    const terms = Math.max(1, Number.parseInt(totalTerms, 10) || 1);
    const paid = Math.max(0, Math.min(terms, Number.parseInt(paidTerms, 10) || 0));
    const day = Math.max(1, Math.min(31, Number.parseInt(dueDay, 10) || 15));
    if (!title.trim() || !counterparty.trim() || monthlyAmountCents <= 0) return;

    if (editingLoan) {
      updateLoan(editingLoan.id, {
        category: loanCategory,
        title: title.trim(),
        counterparty: counterparty.trim(),
        monthlyAmountCents,
        totalTerms: terms,
        paidTerms: paid,
        dueDay: day,
        startDate,
        defaultAccountId: defaultAccountId || liquidAccounts[0]?.id,
        linkedCardId:
          editingLoan.kind === "cc_installment"
            ? linkedCardId || creditCards[0]?.id
            : undefined,
        note: note.trim() || undefined,
      });
    } else {
      addLoan({
        kind,
        category: loanCategory,
        title: title.trim(),
        counterparty: counterparty.trim(),
        principalCents: monthlyAmountCents * terms,
        monthlyAmountCents,
        totalTerms: terms,
        paidTerms: paid,
        dueDay: day,
        startDate,
        defaultAccountId: defaultAccountId || liquidAccounts[0]?.id,
        linkedCardId:
          kind === "cc_installment" ? linkedCardId || creditCards[0]?.id : undefined,
        note: note.trim() || undefined,
      });
    }

    setEditingLoan(null);
    setTitle("");
    setCounterparty("");
    setMonthlyStr("");
    setPaidTerms("0");
    setNote("");
    setShowAdd(false);
  };

  const openPayModal = (loan: Loan) => {
    const defaultWallet =
      loan.defaultAccountId ?? liquidAccounts[0]?.id ?? activeAccounts[0]?.id ?? "";
    setPayingLoan(loan);
    setPayWalletId(defaultWallet);
    setPayRefNote("");
  };

  const handleConfirmLoanPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingLoan || !payWalletId) return;
    markLoanPaid(
      payingLoan.id,
      payWalletId,
      today,
      payRefNote.trim() || undefined
    );
    setPayingLoan(null);
    setPayRefNote("");
  };

  const handleAddBill = (e: React.FormEvent) => {
    e.preventDefault();
    const amountCents = parsePHPToCents(billAmountStr);
    const day = Math.max(1, Math.min(31, Number.parseInt(billDueDay, 10) || 15));
    if (!billTitle.trim() || amountCents <= 0) return;
    addBill({
      title: billTitle.trim(),
      category: billCategory,
      amountCents,
      dueDay: day,
      defaultAccountId: billAccountId || liquidAccounts[0]?.id,
      note: billNote.trim() || undefined,
    });
    setBillTitle("");
    setBillAmountStr("");
    setBillNote("");
    setShowAddBill(false);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Loans & Installments</h1>
          <p className="text-xs text-[var(--fg-muted)] mt-0.5">
            Set once, track progress automatically, and mark terms paid in one tap.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAddBill(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-xs font-medium hover:bg-[var(--surface-muted)] transition-colors duration-150"
          >
            <Plus className="h-4 w-4" />
            Add Bill
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingLoan(null);
              setShowAdd(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] px-4 py-2.5 text-xs font-medium hover:opacity-90 transition-opacity duration-150"
          >
            <Plus className="h-4 w-4" />
            Add Loan
          </button>
        </div>
      </div>

      {/* 4-Metric Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs text-[var(--fg-muted)]">Active Loans</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">{metrics.activeCount}</p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs text-[var(--fg-muted)]">Total Remaining</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">
            {formatPHP(metrics.totalRemainingCents)}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs text-[var(--fg-muted)]">Monthly Load</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">
            {formatPHP(metrics.monthlyLoadCents)}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs text-[var(--fg-muted)]">Debt-Free Date</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">
            {metrics.debtFreeDate ?? "Debt Free"}
          </p>
        </div>
      </div>

      {/* Segmented Tabs (Sliding iOS Pill) */}
      <div className="inline-flex flex-wrap rounded-xl bg-[var(--surface-muted)] p-1 text-xs font-medium">
        {(
          [
            ["my_loans", "My Loans"],
            ["bills", "Bills & Subs"],
            ["advisor", "AI Supervisor"],
            ["receivable", "Owed to Me"],
            ["completed", "Completed"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`relative inline-flex items-center gap-1 rounded-lg px-3.5 py-1.5 transition-colors duration-150 ${
              tab === key
                ? "text-[var(--fg)]"
                : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
            }`}
          >
            {tab === key && (
              <motion.span
                layoutId="loansSegmentPill"
                transition={IOS_SPRING}
                className="absolute inset-0 rounded-lg bg-[var(--surface)] shadow-xs"
              />
            )}
            {key === "advisor" && (
              <Sparkles className="relative z-10 h-3 w-3 text-emerald-500" />
            )}
            <span className="relative z-10">{label}</span>
          </button>
        ))}
      </div>

      {/* AI Financial Supervisor Tab */}
      {tab === "advisor" ? (
        <DebtAdvisorPanel />
      ) : tab === "bills" ? (
        state.bills.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--fg-muted)]">
            No recurring bills or subscriptions yet. Click <strong>+ Add Bill</strong> to track rent, Wi-Fi, or subscriptions.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {state.bills.map((bill) => {
              const status = computeBillStatus(
                bill,
                today,
                state.settings.reminderLeadDays
              );
              const payAcc =
                bill.defaultAccountId ?? liquidAccounts[0]?.id ?? activeAccounts[0]?.id;
              return (
                <article
                  key={bill.id}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-base font-semibold tracking-tight">
                          {bill.title}
                        </h2>
                        <span className="rounded-md bg-[var(--surface-muted)] px-2 py-0.5 text-[11px] text-[var(--fg-muted)]">
                          {bill.category}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--fg-muted)] mt-1">
                        Due day {bill.dueDay} &middot; This month: {status.dueDate}
                      </p>
                    </div>
                    <span className="text-base font-semibold tabular-nums">
                      {formatPHP(bill.amountCents)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-[var(--border)]">
                    {status.isPaidThisMonth ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Paid this month
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={!payAcc}
                        onClick={() => payAcc && markBillPaid(bill.id, payAcc)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] px-3.5 py-1.5 text-xs font-medium disabled:opacity-40"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Mark Paid
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => deleteBill(bill.id)}
                      aria-label="Delete bill"
                      className="rounded-xl border border-[var(--border)] p-1.5 text-[var(--fg-muted)] hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : (
        <div className="space-y-4">
          {/* Category Filter Pills & Sort Controls */}
          {tabBaseLoans.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCategoryFilter("All")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${
                    categoryFilter === "All"
                      ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                      : "bg-[var(--surface-muted)] text-[var(--fg-muted)] hover:text-[var(--fg)]"
                  }`}
                >
                  All ({tabBaseLoans.length})
                </button>
                {LOAN_CATEGORIES.filter((c) => (categoryCounts.get(c) ?? 0) > 0).map(
                  (cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${
                        categoryFilter === cat
                          ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                          : "bg-[var(--surface-muted)] text-[var(--fg-muted)] hover:text-[var(--fg)]"
                      }`}
                    >
                      {cat} ({categoryCounts.get(cat)})
                    </button>
                  )
                )}
              </div>

              <div className="w-full sm:w-52 shrink-0">
                <PremiumSelect
                  ariaLabel="Sort loans"
                  value={sortBy}
                  onChange={(v) => setSortBy(v as typeof sortBy)}
                  options={[
                    { value: "due_soon", label: "Sort: Soonest Due" },
                    { value: "balance_asc", label: "Sort: Smallest Balance" },
                    { value: "balance_desc", label: "Sort: Largest Balance" },
                    { value: "monthly_desc", label: "Sort: Highest Monthly" },
                    { value: "progress_desc", label: "Sort: Most Paid %" },
                  ]}
                />
              </div>
            </div>
          )}

          {filteredLoans.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--fg-muted)]">
              No loans match this category yet. Click <strong>+ Add Loan</strong> or switch back to <strong>All</strong>.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredLoans.map((loan) => {
            const summary = computeLoanSummary(
              loan,
              today,
              state.settings.reminderLeadDays
            );
            const payments = state.loanPayments.filter((p) => p.loanId === loan.id);
            const latestPayment = payments[0];
            const isExpanded = expandedId === loan.id;
            const payAccountId =
              loan.defaultAccountId ?? liquidAccounts[0]?.id ?? activeAccounts[0]?.id;

            return (
              <article
                key={loan.id}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-base font-semibold tracking-tight">
                        {loan.title}
                      </h2>
                      <span className="rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 px-2 py-0.5 text-[11px] font-medium">
                        {getEffectiveCategory(loan)}
                      </span>
                      <span className="rounded-md bg-[var(--surface-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--fg-muted)]">
                        {loan.kind === "cc_installment"
                          ? "CC Installment"
                          : loan.kind === "receivable"
                            ? "Owed to Me"
                            : "Fixed Loan"}
                      </span>
                      {summary.dueStatus === "overdue" && (
                        <span className="rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400 px-2 py-0.5 text-[11px] font-medium">
                          Overdue
                        </span>
                      )}
                      {summary.dueStatus === "due_soon" && (
                        <span className="rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-400 px-2 py-0.5 text-[11px] font-medium">
                          Due soon
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--fg-muted)] mt-1">
                      {loan.counterparty} &middot; Due every day {loan.dueDay}
                      {summary.nextDueDate
                        ? ` · Next due: ${summary.nextDueDate}`
                        : " · Fully settled"}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {!summary.isCompleted && (
                      <button
                        type="button"
                        disabled={!payAccountId}
                        onClick={() => openPayModal(loan)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] px-3.5 py-2 text-xs font-medium hover:opacity-90 transition-opacity duration-150 disabled:opacity-40"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {loan.kind === "receivable" ? "Mark Received" : "Mark Paid"}
                      </button>
                    )}
                    {latestPayment && (
                      <button
                        type="button"
                        onClick={() => undoLoanPayment(latestPayment.id)}
                        title="Undo latest payment"
                        className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] px-2.5 py-2 text-xs text-[var(--fg-muted)] hover:text-[var(--fg)] transition-colors duration-150"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Undo
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditLoan(loan)}
                      aria-label="Edit loan"
                      className="rounded-xl border border-[var(--border)] p-2 text-[var(--fg-muted)] hover:text-[var(--fg)] transition-colors duration-150"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteLoan(loan.id)}
                      aria-label="Delete loan"
                      className="rounded-xl border border-[var(--border)] p-2 text-[var(--fg-muted)] hover:text-rose-600 transition-colors duration-150"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Progress Bar & Counts */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium tabular-nums">
                      {loan.paidTerms} of {loan.totalTerms} paid{" "}
                      <span className="text-[var(--fg-muted)] font-normal">
                        ({summary.remainingTerms} remaining)
                      </span>
                    </span>
                    <span className="font-semibold tabular-nums">
                      {summary.progressPct}%
                    </span>
                  </div>
                  <SpringProgressBar
                    pct={summary.progressPct}
                    barClassName="bg-emerald-600 dark:bg-emerald-500"
                  />
                  <div className="grid grid-cols-3 gap-2 pt-1 text-xs tabular-nums">
                    <div>
                      <span className="text-[var(--fg-muted)] block">Monthly</span>
                      <span className="font-semibold">
                        {formatPHP(loan.monthlyAmountCents)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[var(--fg-muted)] block">Total Paid</span>
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                        {formatPHP(summary.totalPaidCents)}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[var(--fg-muted)] block">Remaining</span>
                      <span className="font-semibold">
                        {formatPHP(summary.remainingBalanceCents)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Expandable Schedule */}
                <div className="pt-2 border-t border-[var(--border)]">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : loan.id)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--fg-muted)] hover:text-[var(--fg)] transition-colors duration-150"
                  >
                    {isExpanded ? (
                      <>
                        Hide schedule <ChevronUp className="h-3.5 w-3.5" />
                      </>
                    ) : (
                      <>
                        View {loan.totalTerms}-month schedule <ChevronDown className="h-3.5 w-3.5" />
                      </>
                    )}
                  </button>

                  {isExpanded && (
                    <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                      {generateLoanSchedule(
                        loan,
                        today,
                        state.settings.reminderLeadDays
                      ).map((slot) => {
                        const matchedPayment = payments.find(
                          (p) => p.termNumber === slot.termNumber
                        );
                        return (
                          <div
                            key={slot.termNumber}
                            className={`rounded-xl border p-2.5 text-xs tabular-nums ${
                              slot.status === "paid"
                                ? "border-emerald-500/30 bg-emerald-500/5"
                                : slot.status === "overdue"
                                  ? "border-rose-500/40 bg-rose-500/5"
                                  : "border-[var(--border)] bg-[var(--bg)]"
                            }`}
                          >
                            <div className="flex items-center justify-between font-medium">
                              <span>#{slot.termNumber}</span>
                              <span className="capitalize text-[10px] text-[var(--fg-muted)]">
                                {slot.status.replace("_", " ")}
                              </span>
                            </div>
                            <p className="mt-1 text-[11px] text-[var(--fg-muted)]">
                              {slot.dueDate}
                            </p>
                            <p className="font-medium mt-0.5">
                              {formatPHP(slot.amountCents)}
                            </p>
                            {matchedPayment?.note && (
                              <p
                                className="mt-1 truncate rounded bg-[var(--surface-muted)] px-1.5 py-0.5 text-[10px] text-[var(--fg-muted)]"
                                title={matchedPayment.note}
                              >
                                Ref: {matchedPayment.note}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
            </div>
          )}
        </div>
      )}

      {/* Add Loan Modal */}
      {showAdd && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Add Loan"
        >
          <div className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold tracking-tight">
                {editingLoan ? "Edit Loan" : "Add Loan / Installment"}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setEditingLoan(null);
                  setShowAdd(false);
                }}
                className="rounded-lg p-1.5 text-[var(--fg-muted)] hover:bg-[var(--surface-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAddLoan} className="space-y-3.5">
              <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[var(--surface-muted)] p-1 text-xs font-medium">
                {(
                  [
                    ["installment", "Fixed Loan"],
                    ["cc_installment", "CC Installment"],
                    ["receivable", "Owed to Me"],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setKind(k)}
                    className={`rounded-lg py-1.5 transition-colors duration-150 ${
                      kind === k
                        ? "bg-[var(--surface)] text-[var(--fg)] shadow-xs"
                        : "text-[var(--fg-muted)]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-xs text-[var(--fg-muted)] mb-1">Category</label>
                <PremiumSelect
                  value={loanCategory}
                  onChange={setLoanCategory}
                  options={LOAN_CATEGORIES.map((c) => ({ value: c, label: c }))}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[var(--fg-muted)] mb-1">Loan Name</label>
                  <input
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. GLoan, Laptop 0%"
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--fg-muted)] mb-1">
                    {kind === "receivable" ? "Person" : "Lender / Merchant"}
                  </label>
                  <input
                    required
                    value={counterparty}
                    onChange={(e) => setCounterparty(e.target.value)}
                    placeholder={kind === "receivable" ? "e.g. Mark" : "e.g. BPI, Shopee"}
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-[var(--fg-muted)] mb-1">Monthly (₱)</label>
                  <input
                    required
                    inputMode="decimal"
                    value={monthlyStr}
                    onChange={(e) => setMonthlyStr(e.target.value)}
                    placeholder="2500"
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--fg-muted)] mb-1">Total Terms</label>
                  <input
                    required
                    type="number"
                    min={1}
                    max={360}
                    value={totalTerms}
                    onChange={(e) => setTotalTerms(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--fg-muted)] mb-1">Already Paid</label>
                  <input
                    required
                    type="number"
                    min={0}
                    value={paidTerms}
                    onChange={(e) => setPaidTerms(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[var(--fg-muted)] mb-1">First Due Date</label>
                  <PremiumDatePicker
                    value={startDate}
                    todayISO={today}
                    ariaLabel="First Due Date"
                    onChange={(iso) => {
                      setStartDate(iso);
                      const d = Number(iso.slice(8, 10));
                      if (d >= 1 && d <= 31) setDueDay(String(d));
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--fg-muted)] mb-1">Monthly Due Day (1-31)</label>
                  <input
                    required
                    type="number"
                    min={1}
                    max={31}
                    value={dueDay}
                    onChange={(e) => setDueDay(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[var(--fg-muted)] mb-1">
                    {kind === "receivable" ? "Deposit Wallet" : "Default Payment Wallet"}
                  </label>
                  <PremiumSelect
                    value={defaultAccountId || liquidAccounts[0]?.id || ""}
                    onChange={setDefaultAccountId}
                    placeholder="Choose wallet"
                    emptyText="Add a wallet in Cards tab first"
                    options={liquidAccounts.map((a) => ({
                      value: a.id,
                      label: a.name,
                      sublabel: `${a.type.toUpperCase()} · ${formatPHP(a.balanceCents)}`,
                    }))}
                  />
                </div>

                {kind === "cc_installment" && (
                  <div>
                    <label className="block text-xs text-[var(--fg-muted)] mb-1">Linked Credit Card</label>
                    <PremiumSelect
                      value={linkedCardId || creditCards[0]?.id || ""}
                      onChange={setLinkedCardId}
                      placeholder="Choose credit card"
                      emptyText="Add a credit card first"
                      options={creditCards.map((c) => ({
                        value: c.id,
                        label: c.name,
                        sublabel: `Limit ${formatPHP(c.creditLimitCents ?? 0)}`,
                      }))}
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs text-[var(--fg-muted)] mb-1">Note (optional)</label>
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Account number or reminder"
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
                />
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] py-2.5 text-sm font-medium"
              >
                {editingLoan ? "Save Changes" : "Save Loan Schedule"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add Recurring Bill Modal */}
      {showAddBill && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Add Recurring Bill"
        >
          <div className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold">Add Recurring Bill / Subscription</h2>
              <button
                type="button"
                onClick={() => setShowAddBill(false)}
                className="rounded-lg p-1.5 text-[var(--fg-muted)] hover:bg-[var(--surface-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAddBill} className="space-y-3.5">
              <div>
                <label className="block text-xs text-[var(--fg-muted)] mb-1">Bill Name</label>
                <input
                  required
                  value={billTitle}
                  onChange={(e) => setBillTitle(e.target.value)}
                  placeholder="e.g. PLDT Fiber, Meralco, Rent, Spotify"
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[var(--fg-muted)] mb-1">Monthly Amount (₱)</label>
                  <input
                    required
                    inputMode="decimal"
                    value={billAmountStr}
                    onChange={(e) => setBillAmountStr(e.target.value)}
                    placeholder="1699"
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--fg-muted)] mb-1">Due Day (1-31)</label>
                  <input
                    required
                    type="number"
                    min={1}
                    max={31}
                    value={billDueDay}
                    onChange={(e) => setBillDueDay(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[var(--fg-muted)] mb-1">Category</label>
                  <PremiumSelect
                    value={billCategory}
                    onChange={setBillCategory}
                    options={EXPENSE_CATEGORIES.map((c) => ({
                      value: c,
                      label: c,
                    }))}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--fg-muted)] mb-1">Payment Wallet</label>
                  <PremiumSelect
                    value={billAccountId || liquidAccounts[0]?.id || ""}
                    onChange={setBillAccountId}
                    placeholder="Choose wallet"
                    options={liquidAccounts.map((a) => ({
                      value: a.id,
                      label: a.name,
                      sublabel: formatPHP(a.balanceCents),
                    }))}
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] py-2.5 text-sm font-medium"
              >
                Save Recurring Bill
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Loan Payment Sheet (Wallet + Optional Reference #) */}
      <SpringSheet
        open={Boolean(payingLoan)}
        onClose={() => setPayingLoan(null)}
        ariaLabel="Confirm Loan Payment"
      >
        {payingLoan && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold">
                  {payingLoan.kind === "receivable"
                    ? "Mark Payment Received"
                    : "Mark Term Paid"}
                </h2>
                <p className="text-xs text-[var(--fg-muted)] mt-0.5 tabular-nums">
                  {payingLoan.title} &middot; Term {payingLoan.paidTerms + 1} of{" "}
                  {payingLoan.totalTerms} ({formatPHP(payingLoan.monthlyAmountCents)})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayingLoan(null)}
                className="rounded-lg p-1.5 text-[var(--fg-muted)] hover:bg-[var(--surface-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmLoanPayment} className="space-y-3.5">
              <div>
                <label className="block text-xs text-[var(--fg-muted)] mb-1">
                  {payingLoan.kind === "receivable" ? "Deposit To Wallet" : "Pay From Wallet"}
                </label>
                <PremiumSelect
                  value={payWalletId}
                  onChange={setPayWalletId}
                  options={activeAccounts.map((a) => ({
                    value: a.id,
                    label: a.name,
                    sublabel: formatPHP(a.balanceCents),
                  }))}
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--fg-muted)] mb-1">
                  Payment Reference # / Note (optional)
                </label>
                <input
                  value={payRefNote}
                  onChange={(e) => setPayRefNote(e.target.value)}
                  placeholder="e.g. GCash Ref #901283 · InstaPay"
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={!payWalletId}
                className="w-full rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] py-2.5 text-sm font-medium disabled:opacity-40"
              >
                Confirm {formatPHP(payingLoan.monthlyAmountCents)}
              </button>
            </form>
          </div>
        )}
      </SpringSheet>
    </div>
  );
}
