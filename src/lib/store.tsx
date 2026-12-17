"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { useAuthSession } from "@/components/CloudAuthGate";
import { addMonthsClamped, getManilaToday } from "./finance";
import type {
  Account,
  BudgetCap,
  BudgetPeriod,
  CoachMemory,
  Loan,
  LoanPayment,
  PayrollProfile,
  RecurringBill,
  Transaction,
  UserSettings,
} from "./types";

export interface LedgerState {
  accounts: Account[];
  loans: Loan[];
  loanPayments: LoanPayment[];
  transactions: Transaction[];
  budgets: BudgetCap[];
  bills: RecurringBill[];
  payrollProfile: PayrollProfile | null;
  coachMemories: CoachMemory[];
  settings: UserSettings;
}

const STORAGE_KEY = "talaan_ledger_v1";

function createId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function createSampleSeedState(anchorDate?: string): LedgerState {
  const today = anchorDate ?? getManilaToday();
  const [year, month] = today.split("-").map(Number);
  const ym = (offsetMonths: number, day: number) => {
    const base = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-01`;
    return addMonthsClamped(base, offsetMonths, day);
  };

  const accounts: Account[] = [
    {
      id: "acc_bpi",
      name: "BPI Savings",
      type: "bank",
      balanceCents: 2450000,
      isArchived: false,
    },
    {
      id: "acc_gcash",
      name: "GCash",
      type: "ewallet",
      balanceCents: 485000,
      isArchived: false,
    },
    {
      id: "acc_cash",
      name: "Cash on Hand",
      type: "cash",
      balanceCents: 165000,
      isArchived: false,
    },
    {
      id: "acc_bdo_cc",
      name: "BDO Visa Classic",
      type: "credit_card",
      balanceCents: 1850000,
      creditLimitCents: 5000000,
      statementDay: 5,
      dueDay: 25,
      utilizationWarnPct: 30,
      isArchived: false,
    },
    {
      id: "acc_ub_cc",
      name: "UnionBank Rewards",
      type: "credit_card",
      balanceCents: 620000,
      creditLimitCents: 3500000,
      statementDay: 12,
      dueDay: 28,
      utilizationWarnPct: 30,
      isArchived: false,
    },
  ];

  const loans: Loan[] = [
    {
      id: "loan_bpi",
      kind: "installment",
      title: "BPI Personal Loan",
      counterparty: "BPI",
      principalCents: 3600000,
      monthlyAmountCents: 325000,
      totalTerms: 12,
      paidTerms: 5,
      dueDay: 20,
      startDate: ym(-5, 20),
      defaultAccountId: "acc_bpi",
      status: "active",
      note: "Auto-debit reference #BPI-409",
    },
    {
      id: "loan_spay",
      kind: "installment",
      title: "SPayLater — Desk Setup",
      counterparty: "Shopee",
      principalCents: 900000,
      monthlyAmountCents: 158000,
      totalTerms: 6,
      paidTerms: 4,
      dueDay: 15,
      startDate: ym(-4, 15),
      defaultAccountId: "acc_gcash",
      status: "active",
    },
    {
      id: "loan_mac",
      kind: "cc_installment",
      title: "Laptop 0% Installment",
      counterparty: "Power Mac Center",
      principalCents: 4800000,
      monthlyAmountCents: 400000,
      totalTerms: 12,
      paidTerms: 7,
      dueDay: 25,
      startDate: ym(-7, 25),
      defaultAccountId: "acc_bpi",
      linkedCardId: "acc_bdo_cc",
      status: "active",
      note: "Billed on BDO Visa Classic",
    },
    {
      id: "loan_recv_1",
      kind: "receivable",
      title: "Concert Ticket Split",
      counterparty: "Mark",
      principalCents: 450000,
      monthlyAmountCents: 150000,
      totalTerms: 3,
      paidTerms: 1,
      dueDay: 22,
      startDate: ym(-1, 22),
      defaultAccountId: "acc_gcash",
      status: "active",
      note: "Pays via GCash every 22nd",
    },
  ];

  const transactions: Transaction[] = [
    {
      id: "tx_1",
      type: "income",
      amountCents: 2800000,
      category: "Salary",
      accountId: "acc_bpi",
      occurredOn: ym(0, 15),
      note: "Mid-month salary",
    },
    {
      id: "tx_2",
      type: "expense",
      amountCents: 24500,
      category: "Food",
      accountId: "acc_gcash",
      occurredOn: today,
      note: "Jollibee lunch",
    },
    {
      id: "tx_3",
      type: "expense",
      amountCents: 18000,
      category: "Food",
      accountId: "acc_cash",
      occurredOn: today,
      note: "Iced coffee",
    },
    {
      id: "tx_4",
      type: "expense",
      amountCents: 32000,
      category: "Transport",
      accountId: "acc_gcash",
      occurredOn: ym(0, Math.max(1, Number(today.slice(8, 10)) - 1)),
      note: "Grab to office",
    },
    {
      id: "tx_5",
      type: "expense",
      amountCents: 185000,
      category: "Groceries",
      accountId: "acc_bdo_cc",
      occurredOn: ym(0, Math.max(1, Number(today.slice(8, 10)) - 2)),
      note: "Weekly groceries",
    },
    {
      id: "tx_6",
      type: "expense",
      amountCents: 95000,
      category: "Food",
      accountId: "acc_gcash",
      occurredOn: ym(0, Math.max(1, Number(today.slice(8, 10)) - 8)),
      note: "Last week dining",
    },
  ];

  const budgets: BudgetCap[] = [
    { id: "bud_w_food", category: "Food", period: "weekly", limitCents: 150000 },
    { id: "bud_w_trans", category: "Transport", period: "weekly", limitCents: 80000 },
    { id: "bud_w_groc", category: "Groceries", period: "weekly", limitCents: 250000 },
    { id: "bud_m_food", category: "Food", period: "monthly", limitCents: 600000 },
    { id: "bud_m_trans", category: "Transport", period: "monthly", limitCents: 300000 },
    { id: "bud_m_groc", category: "Groceries", period: "monthly", limitCents: 900000 },
    { id: "bud_m_bills", category: "Bills & Utilities", period: "monthly", limitCents: 450000 },
  ];

  const settings: UserSettings = {
    payCycle: "semi_monthly",
    payDays: [15, 30],
    reminderLeadDays: 3,
    theme: "system",
  };

  const bills: RecurringBill[] = [
    {
      id: "bill_wifi",
      title: "PLDT Fiber Wi-Fi",
      category: "Bills & Utilities",
      amountCents: 169900,
      dueDay: 18,
      defaultAccountId: "acc_bpi",
      isActive: true,
    },
    {
      id: "bill_spotify",
      title: "Spotify Premium",
      category: "Subscriptions",
      amountCents: 14900,
      dueDay: 24,
      defaultAccountId: "acc_gcash",
      isActive: true,
    },
  ];

  return {
    accounts,
    loans,
    loanPayments: [],
    transactions,
    budgets,
    bills,
    payrollProfile: null,
    coachMemories: [],
    settings,
  };
}

export function createEmptyState(): LedgerState {
  return {
    accounts: [],
    loans: [],
    loanPayments: [],
    transactions: [],
    budgets: [],
    bills: [],
    payrollProfile: null,
    coachMemories: [],
    settings: {
      payCycle: "semi_monthly",
      payDays: [15, 30],
      reminderLeadDays: 3,
      theme: "system",
    },
  };
}

interface LedgerContextValue {
  state: LedgerState;
  hydrated: boolean;
  today: string;
  addAccount: (input: Omit<Account, "id" | "isArchived">) => void;
  updateAccount: (
    accountId: string,
    patch: {
      name: string;
      type?: Account["type"];
      balanceCents: number;
      creditLimitCents?: number;
      statementDay?: number;
      dueDay?: number;
      utilizationWarnPct?: number;
    }
  ) => void;
  updateAccountBalance: (accountId: string, balanceCents: number) => void;
  archiveAccount: (accountId: string) => void;
  deleteAccount: (accountId: string) => void;
  addLoan: (input: Omit<Loan, "id" | "status">) => void;
  updateLoan: (
    loanId: string,
    patch: {
      category?: string;
      title: string;
      counterparty: string;
      monthlyAmountCents: number;
      totalTerms: number;
      paidTerms: number;
      dueDay: number;
      startDate: string;
      defaultAccountId?: string;
      linkedCardId?: string;
      note?: string;
    }
  ) => void;
  deleteLoan: (loanId: string) => void;
  markLoanPaid: (loanId: string, accountId: string, paidDate?: string, note?: string) => void;
  undoLoanPayment: (paymentId: string) => void;
  addBill: (input: Omit<RecurringBill, "id" | "isActive" | "lastPaidMonth">) => void;
  markBillPaid: (billId: string, accountId: string, paidDate?: string) => void;
  deleteBill: (billId: string) => void;
  logTransaction: (input: Omit<Transaction, "id">) => void;
  updateTransaction: (
    txId: string,
    patch: {
      type: "expense" | "income";
      amountCents: number;
      category: string;
      accountId: string;
      occurredOn: string;
      note?: string;
    }
  ) => void;
  deleteTransaction: (txId: string) => void;
  payCreditCard: (fromAccountId: string, cardAccountId: string, amountCents: number, paidDate?: string) => void;
  upsertBudgetCap: (category: string, period: BudgetPeriod, limitCents: number) => void;
  savePayrollProfile: (profile: PayrollProfile) => void;
  addCoachMemory: (input: Omit<CoachMemory, "id" | "createdAt">) => void;
  contributeCoachGoal: (
    memoryId: string,
    amountCents: number,
    fromAccountId?: string
  ) => void;
  deleteCoachMemory: (memoryId: string) => void;
  updateSettings: (patch: Partial<UserSettings>) => void;
  resetToEmpty: () => void;
  loadSampleData: () => void;
  importBackupJSON: (raw: string) => { ok: boolean; error?: string };
  cloudConfigured: boolean;
}

const LedgerContext = createContext<LedgerContextValue | null>(null);

const SERVER_ANCHOR_DATE = "2026-01-15";
const SERVER_SEED_STATE: LedgerState = createSampleSeedState(SERVER_ANCHOR_DATE);
let clientCache: LedgerState | null = null;
const listeners = new Set<() => void>();

function readClientState(): LedgerState {
  if (clientCache) return clientCache;
  if (typeof window === "undefined") return SERVER_SEED_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LedgerState;
      if (parsed && Array.isArray(parsed.accounts) && Array.isArray(parsed.loans)) {
        clientCache = {
          ...parsed,
          bills: Array.isArray(parsed.bills) ? parsed.bills : [],
          payrollProfile: parsed.payrollProfile ?? null,
          coachMemories: Array.isArray(parsed.coachMemories) ? parsed.coachMemories : [],
        };
        return clientCache;
      }
    }
  } catch {
    // Ignore corrupt localStorage and fall back to seed
  }
  clientCache = createSampleSeedState(getManilaToday());
  return clientCache;
}

function setState(updater: (prev: LedgerState) => LedgerState): void {
  const next = updater(readClientState());
  clientCache = next;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  listeners.forEach((fn) => fn());
}

function subscribeStore(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getServerSnapshot(): LedgerState {
  return SERVER_SEED_STATE;
}

function noopSubscribe(): () => void {
  return () => {};
}

function LocalLedgerProvider({ children }: { children: React.ReactNode }) {
  const state = useSyncExternalStore(
    subscribeStore,
    readClientState,
    getServerSnapshot
  );
  const hydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false
  );
  const today = useSyncExternalStore(
    noopSubscribe,
    getManilaToday,
    () => SERVER_ANCHOR_DATE
  );

  // Apply theme class cleanly to documentElement
  useEffect(() => {
    if (!hydrated) return;
    const root = document.documentElement;
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const useDark =
      state.settings.theme === "dark" ||
      (state.settings.theme === "system" && prefersDark);
    root.classList.toggle("dark", useDark);
  }, [state.settings.theme, hydrated]);

  const addAccount = useCallback((input: Omit<Account, "id" | "isArchived">) => {
    setState((prev) => ({
      ...prev,
      accounts: [
        ...prev.accounts,
        { ...input, id: createId("acc"), isArchived: false },
      ],
    }));
  }, []);

  const updateAccount = useCallback(
    (
      accountId: string,
      patch: {
        name: string;
        type?: Account["type"];
        balanceCents: number;
        creditLimitCents?: number;
        statementDay?: number;
        dueDay?: number;
        utilizationWarnPct?: number;
      }
    ) => {
      setState((prev) => ({
        ...prev,
        accounts: prev.accounts.map((a) =>
          a.id === accountId ? { ...a, ...patch } : a
        ),
      }));
    },
    []
  );

  const updateAccountBalance = useCallback((accountId: string, balanceCents: number) => {
    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) =>
        a.id === accountId ? { ...a, balanceCents } : a
      ),
    }));
  }, []);

  const archiveAccount = useCallback((accountId: string) => {
    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) =>
        a.id === accountId ? { ...a, isArchived: true } : a
      ),
    }));
  }, []);

  const deleteAccount = useCallback((accountId: string) => {
    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.filter((a) => a.id !== accountId),
    }));
  }, []);

  const addLoan = useCallback((input: Omit<Loan, "id" | "status">) => {
    const status = input.paidTerms >= input.totalTerms ? "completed" : "active";
    setState((prev) => ({
      ...prev,
      loans: [...prev.loans, { ...input, id: createId("loan"), status }],
    }));
  }, []);

  const updateLoan = useCallback(
    (
      loanId: string,
      patch: {
        category?: string;
        title: string;
        counterparty: string;
        monthlyAmountCents: number;
        totalTerms: number;
        paidTerms: number;
        dueDay: number;
        startDate: string;
        defaultAccountId?: string;
        linkedCardId?: string;
        note?: string;
      }
    ) => {
      setState((prev) => ({
        ...prev,
        loans: prev.loans.map((l) =>
          l.id === loanId
            ? {
                ...l,
                ...patch,
                principalCents: patch.monthlyAmountCents * patch.totalTerms,
                status:
                  patch.paidTerms >= patch.totalTerms ? "completed" : "active",
              }
            : l
        ),
      }));
    },
    []
  );

  const addBill = useCallback(
    (input: Omit<RecurringBill, "id" | "isActive" | "lastPaidMonth">) => {
      setState((prev) => ({
        ...prev,
        bills: [...prev.bills, { ...input, id: createId("bill"), isActive: true }],
      }));
    },
    []
  );

  const markBillPaid = useCallback(
    (billId: string, accountId: string, paidDate?: string) => {
      const effectiveDate = paidDate ?? getManilaToday();
      const monthKey = effectiveDate.slice(0, 7);
      setState((prev) => {
        const bill = prev.bills.find((b) => b.id === billId);
        if (!bill || bill.lastPaidMonth === monthKey) return prev;
        const newTx: Transaction = {
          id: createId("tx"),
          type: "expense",
          amountCents: bill.amountCents,
          category: bill.category,
          accountId,
          occurredOn: effectiveDate,
          note: `${bill.title} (${monthKey})`,
        };
        return {
          ...prev,
          accounts: prev.accounts.map((a) =>
            a.id === accountId
              ? {
                  ...a,
                  balanceCents:
                    a.type === "credit_card"
                      ? a.balanceCents + bill.amountCents
                      : a.balanceCents - bill.amountCents,
                }
              : a
          ),
          bills: prev.bills.map((b) =>
            b.id === billId ? { ...b, lastPaidMonth: monthKey } : b
          ),
          transactions: [newTx, ...prev.transactions],
        };
      });
    },
    []
  );

  const deleteBill = useCallback((billId: string) => {
    setState((prev) => ({
      ...prev,
      bills: prev.bills.filter((b) => b.id !== billId),
    }));
  }, []);

  const deleteLoan = useCallback((loanId: string) => {
    setState((prev) => ({
      ...prev,
      loans: prev.loans.filter((l) => l.id !== loanId),
      loanPayments: prev.loanPayments.filter((p) => p.loanId !== loanId),
    }));
  }, []);

  const markLoanPaid = useCallback(
    (loanId: string, accountId: string, paidDate?: string, note?: string) => {
      const effectiveDate = paidDate ?? getManilaToday();
      setState((prev) => {
        const loan = prev.loans.find((l) => l.id === loanId);
        if (!loan || loan.paidTerms >= loan.totalTerms || loan.status === "completed") {
          return prev;
        }
        const nextTermNumber = loan.paidTerms + 1;
        const alreadyExists = prev.loanPayments.some(
          (p) => p.loanId === loanId && p.termNumber === nextTermNumber
        );
        if (alreadyExists) return prev;

        const dueDate = addMonthsClamped(loan.startDate, loan.paidTerms, loan.dueDay);
        const amountCents = loan.monthlyAmountCents;
        const isReceivable = loan.kind === "receivable";
        const txId = createId("tx");
        const paymentId = createId("lpay");

        const newTx: Transaction = {
          id: txId,
          type: isReceivable ? "income" : "loan_payment",
          amountCents,
          category: isReceivable ? "Loan Repayment" : "Loans",
          accountId,
          loanId,
          occurredOn: effectiveDate,
          note: note ?? `${loan.title} (Term ${nextTermNumber}/${loan.totalTerms})`,
        };

        const newPayment: LoanPayment = {
          id: paymentId,
          loanId,
          termNumber: nextTermNumber,
          dueDate,
          paidDate: effectiveDate,
          amountCents,
          accountId,
          transactionId: txId,
          note,
        };

        const accounts = prev.accounts.map((acc) => {
          if (acc.id === accountId) {
            const delta =
              acc.type === "credit_card"
                ? isReceivable
                  ? -amountCents
                  : amountCents
                : isReceivable
                  ? amountCents
                  : -amountCents;
            return { ...acc, balanceCents: acc.balanceCents + delta };
          }
          if (
            loan.kind === "cc_installment" &&
            loan.linkedCardId &&
            acc.id === loan.linkedCardId &&
            loan.linkedCardId !== accountId
          ) {
            return { ...acc, balanceCents: Math.max(0, acc.balanceCents - amountCents) };
          }
          return acc;
        });

        const loans = prev.loans.map((l) =>
          l.id === loanId
            ? {
                ...l,
                paidTerms: nextTermNumber,
                status: nextTermNumber >= l.totalTerms ? ("completed" as const) : ("active" as const),
              }
            : l
        );

        return {
          ...prev,
          accounts,
          loans,
          loanPayments: [newPayment, ...prev.loanPayments],
          transactions: [newTx, ...prev.transactions],
        };
      });
    },
    []
  );

  const undoLoanPayment = useCallback((paymentId: string) => {
    setState((prev) => {
      const payment = prev.loanPayments.find((p) => p.id === paymentId);
      if (!payment) return prev;
      const loan = prev.loans.find((l) => l.id === payment.loanId);
      if (!loan) return prev;
      const isReceivable = loan.kind === "receivable";

      const accounts = prev.accounts.map((acc) => {
        if (acc.id === payment.accountId) {
          const reverseDelta =
            acc.type === "credit_card"
              ? isReceivable
                ? payment.amountCents
                : -payment.amountCents
              : isReceivable
                ? -payment.amountCents
                : payment.amountCents;
          return { ...acc, balanceCents: acc.balanceCents + reverseDelta };
        }
        if (
          loan.kind === "cc_installment" &&
          loan.linkedCardId &&
          acc.id === loan.linkedCardId &&
          loan.linkedCardId !== payment.accountId
        ) {
          return { ...acc, balanceCents: acc.balanceCents + payment.amountCents };
        }
        return acc;
      });

      const loans = prev.loans.map((l) =>
        l.id === loan.id
          ? { ...l, paidTerms: Math.max(0, l.paidTerms - 1), status: "active" as const }
          : l
      );

      return {
        ...prev,
        accounts,
        loans,
        loanPayments: prev.loanPayments.filter((p) => p.id !== paymentId),
        transactions: prev.transactions.filter((t) => t.id !== payment.transactionId),
      };
    });
  }, []);

  const logTransaction = useCallback((input: Omit<Transaction, "id">) => {
    setState((prev) => {
      const tx: Transaction = { ...input, id: createId("tx") };
      const accounts = prev.accounts.map((acc) => {
        if (acc.id === tx.accountId) {
          if (tx.type === "expense") {
            return {
              ...acc,
              balanceCents:
                acc.type === "credit_card"
                  ? acc.balanceCents + tx.amountCents
                  : acc.balanceCents - tx.amountCents,
            };
          }
          if (tx.type === "income") {
            return {
              ...acc,
              balanceCents:
                acc.type === "credit_card"
                  ? Math.max(0, acc.balanceCents - tx.amountCents)
                  : acc.balanceCents + tx.amountCents,
            };
          }
          if (tx.type === "transfer" || tx.type === "cc_payment") {
            return { ...acc, balanceCents: acc.balanceCents - tx.amountCents };
          }
        }
        if (tx.toAccountId && acc.id === tx.toAccountId) {
          if (tx.type === "cc_payment") {
            return { ...acc, balanceCents: Math.max(0, acc.balanceCents - tx.amountCents) };
          }
          if (tx.type === "transfer") {
            return { ...acc, balanceCents: acc.balanceCents + tx.amountCents };
          }
        }
        return acc;
      });

      return {
        ...prev,
        accounts,
        transactions: [tx, ...prev.transactions],
      };
    });
  }, []);

  const updateTransaction = useCallback(
    (
      txId: string,
      patch: {
        type: "expense" | "income";
        amountCents: number;
        category: string;
        accountId: string;
        occurredOn: string;
        note?: string;
      }
    ) => {
      setState((prev) => {
        const oldTx = prev.transactions.find((t) => t.id === txId);
        if (!oldTx) return prev;

        const afterReverse = prev.accounts.map((acc) => {
          if (acc.id !== oldTx.accountId) return acc;
          if (oldTx.type === "expense") {
            return {
              ...acc,
              balanceCents:
                acc.type === "credit_card"
                  ? Math.max(0, acc.balanceCents - oldTx.amountCents)
                  : acc.balanceCents + oldTx.amountCents,
            };
          }
          if (oldTx.type === "income") {
            return { ...acc, balanceCents: acc.balanceCents - oldTx.amountCents };
          }
          return acc;
        });

        const accounts = afterReverse.map((acc) => {
          if (acc.id !== patch.accountId) return acc;
          if (patch.type === "expense") {
            return {
              ...acc,
              balanceCents:
                acc.type === "credit_card"
                  ? acc.balanceCents + patch.amountCents
                  : acc.balanceCents - patch.amountCents,
            };
          }
          return {
            ...acc,
            balanceCents:
              acc.type === "credit_card"
                ? Math.max(0, acc.balanceCents - patch.amountCents)
                : acc.balanceCents + patch.amountCents,
          };
        });

        return {
          ...prev,
          accounts,
          transactions: prev.transactions.map((t) =>
            t.id === txId ? { ...t, ...patch } : t
          ),
        };
      });
    },
    []
  );

  const deleteTransaction = useCallback((txId: string) => {
    setState((prev) => {
      const tx = prev.transactions.find((t) => t.id === txId);
      if (!tx) return prev;
      const accounts = prev.accounts.map((acc) => {
        if (acc.id === tx.accountId) {
          if (tx.type === "expense") {
            return {
              ...acc,
              balanceCents:
                acc.type === "credit_card"
                  ? Math.max(0, acc.balanceCents - tx.amountCents)
                  : acc.balanceCents + tx.amountCents,
            };
          }
          if (tx.type === "income") {
            return { ...acc, balanceCents: acc.balanceCents - tx.amountCents };
          }
        }
        return acc;
      });
      return {
        ...prev,
        accounts,
        transactions: prev.transactions.filter((t) => t.id !== txId),
      };
    });
  }, []);

  const payCreditCard = useCallback(
    (fromAccountId: string, cardAccountId: string, amountCents: number, paidDate?: string) => {
      logTransaction({
        type: "cc_payment",
        amountCents,
        category: "Bills & Utilities",
        accountId: fromAccountId,
        toAccountId: cardAccountId,
        occurredOn: paidDate ?? getManilaToday(),
        note: "Credit card payment",
      });
    },
    [logTransaction]
  );

  const upsertBudgetCap = useCallback(
    (category: string, period: BudgetPeriod, limitCents: number) => {
      setState((prev) => {
        const existing = prev.budgets.find(
          (b) => b.category === category && b.period === period
        );
        if (limitCents <= 0) {
          return {
            ...prev,
            budgets: prev.budgets.filter(
              (b) => !(b.category === category && b.period === period)
            ),
          };
        }
        if (existing) {
          return {
            ...prev,
            budgets: prev.budgets.map((b) =>
              b.id === existing.id ? { ...b, limitCents } : b
            ),
          };
        }
        return {
          ...prev,
          budgets: [
            ...prev.budgets,
            { id: createId("bud"), category, period, limitCents },
          ],
        };
      });
    },
    []
  );

  const updateSettings = useCallback((patch: Partial<UserSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const savePayrollProfile = useCallback((profile: PayrollProfile) => {
    setState((prev) => {
      const payDays = Array.from(
        new Set(profile.payouts.map((p) => p.payDay).filter((d) => d >= 1 && d <= 31))
      ).sort((a, b) => a - b);
      return {
        ...prev,
        payrollProfile: profile,
        settings:
          payDays.length > 0
            ? {
                ...prev.settings,
                payCycle: payDays.length >= 2 ? "semi_monthly" : "monthly",
                payDays,
              }
            : prev.settings,
      };
    });
  }, []);

  const addCoachMemory = useCallback(
    (input: Omit<CoachMemory, "id" | "createdAt">) => {
      setState((prev) => ({
        ...prev,
        coachMemories: [
          {
            ...input,
            id: createId("mem"),
            createdAt: getManilaToday(),
          },
          ...prev.coachMemories,
        ],
      }));
    },
    []
  );

  const deleteCoachMemory = useCallback((memoryId: string) => {
    setState((prev) => ({
      ...prev,
      coachMemories: prev.coachMemories.filter((m) => m.id !== memoryId),
    }));
  }, []);

  const contributeCoachGoal = useCallback(
    (memoryId: string, amountCents: number, fromAccountId?: string) => {
      if (amountCents <= 0) return;
      const effectiveDate = getManilaToday();
      setState((prev) => {
        const target = prev.coachMemories.find((m) => m.id === memoryId);
        if (!target) return prev;
        const coachMemories = prev.coachMemories.map((m) =>
          m.id === memoryId
            ? { ...m, savedCents: (m.savedCents ?? 0) + amountCents }
            : m
        );
        if (!fromAccountId) {
          return { ...prev, coachMemories };
        }
        const accounts = prev.accounts.map((acc) =>
          acc.id === fromAccountId
            ? { ...acc, balanceCents: acc.balanceCents - amountCents }
            : acc
        );
        const newTx: Transaction = {
          id: createId("tx"),
          type: "expense",
          amountCents,
          category: "Personal",
          accountId: fromAccountId,
          occurredOn: effectiveDate,
          note: `Savings deposit: ${target.title}`,
        };
        return {
          ...prev,
          accounts,
          coachMemories,
          transactions: [newTx, ...prev.transactions],
        };
      });
    },
    []
  );

  const resetToEmpty = useCallback(() => {
    setState(() => createEmptyState());
  }, []);

  const loadSampleData = useCallback(() => {
    setState(() => createSampleSeedState(getManilaToday()));
  }, []);

  const importBackupJSON = useCallback(
    (raw: string): { ok: boolean; error?: string } => {
      if (raw.length > 5_000_000) {
        return { ok: false, error: "Backup file exceeds 5 MB limit." };
      }
      try {
        const parsed = JSON.parse(raw, (key, value) =>
          key === "__proto__" || key === "constructor" || key === "prototype"
            ? undefined
            : value
        ) as Partial<LedgerState>;
        if (
          !parsed ||
          typeof parsed !== "object" ||
          !Array.isArray(parsed.accounts) ||
          !Array.isArray(parsed.loans) ||
          !Array.isArray(parsed.transactions)
        ) {
          return { ok: false, error: "Invalid Talaan backup file format." };
        }
        setState((prev) => ({
          accounts: parsed.accounts!,
          loans: parsed.loans!,
          loanPayments: Array.isArray(parsed.loanPayments)
            ? parsed.loanPayments
            : [],
          transactions: parsed.transactions!,
          budgets: Array.isArray(parsed.budgets) ? parsed.budgets : [],
          bills: Array.isArray(parsed.bills) ? parsed.bills : [],
          payrollProfile: parsed.payrollProfile ?? null,
          coachMemories: Array.isArray(parsed.coachMemories)
            ? parsed.coachMemories
            : [],
          settings: parsed.settings ?? prev.settings,
        }));
        return { ok: true };
      } catch {
        return { ok: false, error: "Could not parse JSON backup." };
      }
    },
    []
  );

  const cloudConfigured = Boolean(process.env.NEXT_PUBLIC_CONVEX_URL);

  const value = useMemo<LedgerContextValue>(
    () => ({
      state,
      hydrated,
      today,
      addAccount,
      updateAccount,
      updateAccountBalance,
      archiveAccount,
      deleteAccount,
      addLoan,
      updateLoan,
      deleteLoan,
      markLoanPaid,
      undoLoanPayment,
      addBill,
      markBillPaid,
      deleteBill,
      logTransaction,
      updateTransaction,
      deleteTransaction,
      payCreditCard,
      upsertBudgetCap,
      savePayrollProfile,
      addCoachMemory,
      contributeCoachGoal,
      deleteCoachMemory,
      updateSettings,
      resetToEmpty,
      loadSampleData,
      importBackupJSON,
      cloudConfigured,
    }),
    [
      state,
      hydrated,
      today,
      addAccount,
      updateAccount,
      updateAccountBalance,
      archiveAccount,
      deleteAccount,
      addLoan,
      updateLoan,
      deleteLoan,
      markLoanPaid,
      undoLoanPayment,
      addBill,
      markBillPaid,
      deleteBill,
      logTransaction,
      updateTransaction,
      deleteTransaction,
      payCreditCard,
      upsertBudgetCap,
      savePayrollProfile,
      addCoachMemory,
      contributeCoachGoal,
      deleteCoachMemory,
      updateSettings,
      resetToEmpty,
      loadSampleData,
      importBackupJSON,
      cloudConfigured,
    ]
  );

  return (
    <LedgerContext.Provider value={value}>{children}</LedgerContext.Provider>
  );
}

function ConvexLedgerProvider({ children }: { children: React.ReactNode }) {
  const auth = useAuthSession();
  const sessionToken = auth.sessionToken ?? undefined;
  const snapshot = useQuery(api.ledger.getLedgerSnapshot, { sessionToken });
  const addAccountMut = useMutation(api.ledger.addAccount);
  const updateAccountMut = useMutation(api.ledger.updateAccount);
  const updateBalanceMut = useMutation(api.ledger.updateAccountBalance);
  const archiveAccountMut = useMutation(api.ledger.archiveAccount);
  const deleteAccountMut = useMutation(api.ledger.deleteAccount);
  const addLoanMut = useMutation(api.ledger.addLoan);
  const updateLoanMut = useMutation(api.ledger.updateLoan);
  const deleteLoanMut = useMutation(api.ledger.deleteLoan);
  const markLoanPaidMut = useMutation(api.ledger.markLoanPaid);
  const undoLoanPaymentMut = useMutation(api.ledger.undoLoanPayment);
  const addBillMut = useMutation(api.ledger.addBill);
  const markBillPaidMut = useMutation(api.ledger.markBillPaid);
  const deleteBillMut = useMutation(api.ledger.deleteBill);
  const logTxMut = useMutation(api.ledger.logTransaction);
  const updateTxMut = useMutation(api.ledger.updateTransaction);
  const deleteTxMut = useMutation(api.ledger.deleteTransaction);
  const upsertBudgetMut = useMutation(api.ledger.upsertBudgetCap);
  const updateSettingsMut = useMutation(api.ledger.updateSettings);
  const clearAllMut = useMutation(api.ledger.clearAllUserData);
  const savePayrollMut = useMutation(api.ledger.savePayrollProfile);
  const addMemoryMut = useMutation(api.ledger.addCoachMemory);
  const contributeGoalMut = useMutation(api.ledger.contributeCoachGoal);
  const deleteMemoryMut = useMutation(api.ledger.deleteCoachMemory);

  const today = useSyncExternalStore(
    noopSubscribe,
    getManilaToday,
    () => SERVER_ANCHOR_DATE
  );

  const state = useMemo<LedgerState>(() => {
    if (!snapshot) return createEmptyState();
    return {
      accounts: snapshot.accounts.map((a) => ({
        id: a._id,
        name: a.name,
        type: a.type,
        balanceCents: a.balanceCents,
        creditLimitCents: a.creditLimitCents,
        statementDay: a.statementDay,
        dueDay: a.dueDay,
        utilizationWarnPct: a.utilizationWarnPct,
        isArchived: a.isArchived,
      })),
      loans: snapshot.loans.map((l) => ({
        id: l._id,
        kind: l.kind,
        category: l.category,
        title: l.title,
        counterparty: l.counterparty,
        principalCents: l.principalCents,
        monthlyAmountCents: l.monthlyAmountCents,
        totalTerms: l.totalTerms,
        paidTerms: l.paidTerms,
        dueDay: l.dueDay,
        startDate: l.startDate,
        defaultAccountId: l.defaultAccountId,
        linkedCardId: l.linkedCardId,
        status: l.status,
        note: l.note,
      })),
      loanPayments: snapshot.loanPayments.map((p) => ({
        id: p._id,
        loanId: p.loanId,
        termNumber: p.termNumber,
        dueDate: p.dueDate,
        paidDate: p.paidDate,
        amountCents: p.amountCents,
        accountId: p.accountId,
        transactionId: p.transactionId,
        note: p.note,
      })),
      transactions: snapshot.transactions.map((t) => ({
        id: t._id,
        type: t.type,
        amountCents: t.amountCents,
        category: t.category,
        accountId: t.accountId,
        toAccountId: t.toAccountId,
        loanId: t.loanId,
        occurredOn: t.occurredOn,
        note: t.note,
      })),
      budgets: snapshot.budgets.map((b) => ({
        id: b._id,
        category: b.category,
        period: b.period,
        limitCents: b.limitCents,
      })),
      bills: (snapshot.bills ?? []).map((b) => ({
        id: b._id,
        title: b.title,
        category: b.category,
        amountCents: b.amountCents,
        dueDay: b.dueDay,
        defaultAccountId: b.defaultAccountId,
        lastPaidMonth: b.lastPaidMonth,
        isActive: b.isActive,
        note: b.note,
      })),
      payrollProfile: snapshot.payrollProfile
        ? {
            label: snapshot.payrollProfile.label,
            grossPayCents: snapshot.payrollProfile.grossPayCents,
            totalDeductionsCents: snapshot.payrollProfile.totalDeductionsCents,
            netPayCents: snapshot.payrollProfile.netPayCents,
            deductions: snapshot.payrollProfile.deductions,
            payouts: snapshot.payrollProfile.payouts,
            defaultDepositAccountId:
              snapshot.payrollProfile.defaultDepositAccountId,
            updatedAt: snapshot.payrollProfile.updatedAt,
          }
        : null,
      coachMemories: (snapshot.coachMemories ?? []).map((m) => ({
        id: m._id,
        kind: m.kind,
        title: m.title,
        targetCents: m.targetCents,
        savedCents: m.savedCents,
        createdAt: m.createdAt,
      })),
      settings: snapshot.settings
        ? {
            payCycle: snapshot.settings.payCycle,
            payDays: snapshot.settings.payDays,
            reminderLeadDays: snapshot.settings.reminderLeadDays,
            theme: snapshot.settings.theme,
          }
        : {
            payCycle: "semi_monthly",
            payDays: [15, 30],
            reminderLeadDays: 3,
            theme: "system",
          },
    };
  }, [snapshot]);

  const hydrated = snapshot !== undefined;

  useEffect(() => {
    if (!hydrated) return;
    const root = document.documentElement;
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const useDark =
      state.settings.theme === "dark" ||
      (state.settings.theme === "system" && prefersDark);
    root.classList.toggle("dark", useDark);
  }, [state.settings.theme, hydrated]);

  const addAccount = useCallback(
    (input: Omit<Account, "id" | "isArchived">) => {
      void addAccountMut({ sessionToken, ...input });
    },
    [addAccountMut, sessionToken]
  );

  const updateAccount = useCallback(
    (
      accountId: string,
      patch: {
        name: string;
        type?: Account["type"];
        balanceCents: number;
        creditLimitCents?: number;
        statementDay?: number;
        dueDay?: number;
        utilizationWarnPct?: number;
      }
    ) => {
      void updateAccountMut({
        sessionToken,
        accountId: accountId as Id<"accounts">,
        ...patch,
      });
    },
    [updateAccountMut, sessionToken]
  );

  const updateAccountBalance = useCallback(
    (accountId: string, balanceCents: number) => {
      void updateBalanceMut({
        sessionToken,
        accountId: accountId as Id<"accounts">,
        balanceCents,
      });
    },
    [updateBalanceMut, sessionToken]
  );

  const archiveAccount = useCallback(
    (accountId: string) => {
      void archiveAccountMut({
        sessionToken,
        accountId: accountId as Id<"accounts">,
      });
    },
    [archiveAccountMut, sessionToken]
  );

  const deleteAccount = useCallback(
    (accountId: string) => {
      void deleteAccountMut({
        sessionToken,
        accountId: accountId as Id<"accounts">,
      });
    },
    [deleteAccountMut, sessionToken]
  );

  const addLoan = useCallback(
    (input: Omit<Loan, "id" | "status">) => {
      void addLoanMut({
        sessionToken,
        ...input,
        defaultAccountId: input.defaultAccountId
          ? (input.defaultAccountId as Id<"accounts">)
          : undefined,
        linkedCardId: input.linkedCardId
          ? (input.linkedCardId as Id<"accounts">)
          : undefined,
      });
    },
    [addLoanMut, sessionToken]
  );

  const updateLoan = useCallback(
    (
      loanId: string,
      patch: {
        category?: string;
        title: string;
        counterparty: string;
        monthlyAmountCents: number;
        totalTerms: number;
        paidTerms: number;
        dueDay: number;
        startDate: string;
        defaultAccountId?: string;
        linkedCardId?: string;
        note?: string;
      }
    ) => {
      void updateLoanMut({
        sessionToken,
        loanId: loanId as Id<"loans">,
        ...patch,
        defaultAccountId: patch.defaultAccountId
          ? (patch.defaultAccountId as Id<"accounts">)
          : undefined,
        linkedCardId: patch.linkedCardId
          ? (patch.linkedCardId as Id<"accounts">)
          : undefined,
      });
    },
    [updateLoanMut, sessionToken]
  );

  const addBill = useCallback(
    (input: Omit<RecurringBill, "id" | "isActive" | "lastPaidMonth">) => {
      void addBillMut({
        sessionToken,
        ...input,
        defaultAccountId: input.defaultAccountId
          ? (input.defaultAccountId as Id<"accounts">)
          : undefined,
      });
    },
    [addBillMut, sessionToken]
  );

  const markBillPaid = useCallback(
    (billId: string, accountId: string, paidDate?: string) => {
      void markBillPaidMut({
        sessionToken,
        billId: billId as Id<"bills">,
        accountId: accountId as Id<"accounts">,
        paidDate: paidDate ?? getManilaToday(),
      });
    },
    [markBillPaidMut, sessionToken]
  );

  const deleteBill = useCallback(
    (billId: string) => {
      void deleteBillMut({ sessionToken, billId: billId as Id<"bills"> });
    },
    [deleteBillMut, sessionToken]
  );

  const deleteLoan = useCallback(
    (loanId: string) => {
      void deleteLoanMut({ sessionToken, loanId: loanId as Id<"loans"> });
    },
    [deleteLoanMut, sessionToken]
  );

  const markLoanPaid = useCallback(
    (loanId: string, accountId: string, paidDate?: string, note?: string) => {
      void markLoanPaidMut({
        sessionToken,
        loanId: loanId as Id<"loans">,
        accountId: accountId as Id<"accounts">,
        paidDate: paidDate ?? getManilaToday(),
        note,
      });
    },
    [markLoanPaidMut, sessionToken]
  );

  const undoLoanPayment = useCallback(
    (paymentId: string) => {
      void undoLoanPaymentMut({
        sessionToken,
        paymentId: paymentId as Id<"loanPayments">,
      });
    },
    [undoLoanPaymentMut, sessionToken]
  );

  const logTransaction = useCallback(
    (input: Omit<Transaction, "id">) => {
      void logTxMut({
        sessionToken,
        type: input.type,
        amountCents: input.amountCents,
        category: input.category,
        accountId: input.accountId as Id<"accounts">,
        toAccountId: input.toAccountId
          ? (input.toAccountId as Id<"accounts">)
          : undefined,
        occurredOn: input.occurredOn,
        note: input.note,
      });
    },
    [logTxMut, sessionToken]
  );

  const updateTransaction = useCallback(
    (
      txId: string,
      patch: {
        type: "expense" | "income";
        amountCents: number;
        category: string;
        accountId: string;
        occurredOn: string;
        note?: string;
      }
    ) => {
      void updateTxMut({
        sessionToken,
        txId: txId as Id<"transactions">,
        ...patch,
        accountId: patch.accountId as Id<"accounts">,
      });
    },
    [updateTxMut, sessionToken]
  );

  const deleteTransaction = useCallback(
    (txId: string) => {
      void deleteTxMut({ sessionToken, txId: txId as Id<"transactions"> });
    },
    [deleteTxMut, sessionToken]
  );

  const payCreditCard = useCallback(
    (
      fromAccountId: string,
      cardAccountId: string,
      amountCents: number,
      paidDate?: string
    ) => {
      void logTxMut({
        sessionToken,
        type: "cc_payment",
        amountCents,
        category: "Bills & Utilities",
        accountId: fromAccountId as Id<"accounts">,
        toAccountId: cardAccountId as Id<"accounts">,
        occurredOn: paidDate ?? getManilaToday(),
        note: "Credit card payment",
      });
    },
    [logTxMut, sessionToken]
  );

  const upsertBudgetCap = useCallback(
    (category: string, period: BudgetPeriod, limitCents: number) => {
      void upsertBudgetMut({ sessionToken, category, period, limitCents });
    },
    [upsertBudgetMut, sessionToken]
  );

  const updateSettings = useCallback(
    (patch: Partial<UserSettings>) => {
      void updateSettingsMut({ sessionToken, ...state.settings, ...patch });
    },
    [updateSettingsMut, state.settings, sessionToken]
  );

  const savePayrollProfile = useCallback(
    (profile: PayrollProfile) => {
      void savePayrollMut({
        sessionToken,
        label: profile.label,
        grossPayCents: profile.grossPayCents,
        totalDeductionsCents: profile.totalDeductionsCents,
        netPayCents: profile.netPayCents,
        deductions: profile.deductions,
        payouts: profile.payouts,
        defaultDepositAccountId: profile.defaultDepositAccountId
          ? (profile.defaultDepositAccountId as Id<"accounts">)
          : undefined,
        updatedAt: profile.updatedAt,
      });
    },
    [savePayrollMut, sessionToken]
  );

  const addCoachMemory = useCallback(
    (input: Omit<CoachMemory, "id" | "createdAt">) => {
      void addMemoryMut({
        sessionToken,
        kind: input.kind,
        title: input.title,
        targetCents: input.targetCents,
        createdAt: getManilaToday(),
      });
    },
    [addMemoryMut, sessionToken]
  );

  const deleteCoachMemory = useCallback(
    (memoryId: string) => {
      void deleteMemoryMut({
        sessionToken,
        memoryId: memoryId as Id<"coachMemories">,
      });
    },
    [deleteMemoryMut, sessionToken]
  );

  const contributeCoachGoal = useCallback(
    (memoryId: string, amountCents: number, fromAccountId?: string) => {
      if (amountCents <= 0) return;
      void contributeGoalMut({
        sessionToken,
        memoryId: memoryId as Id<"coachMemories">,
        amountCents,
        fromAccountId: fromAccountId
          ? (fromAccountId as Id<"accounts">)
          : undefined,
        occurredOn: getManilaToday(),
      });
    },
    [contributeGoalMut, sessionToken]
  );

  const resetToEmpty = useCallback(() => {
    void clearAllMut({ sessionToken });
  }, [clearAllMut, sessionToken]);

  const loadSampleData = useCallback(() => {
    // Cloud ledger uses real user data
  }, []);

  const importBackupJSON = useCallback(
    (): { ok: boolean; error?: string } => ({
      ok: false,
      error: "JSON restore is available in Local Mode. Cloud data is synced live in Convex.",
    }),
    []
  );

  const value = useMemo<LedgerContextValue>(
    () => ({
      state,
      hydrated,
      today,
      addAccount,
      updateAccount,
      updateAccountBalance,
      archiveAccount,
      deleteAccount,
      addLoan,
      updateLoan,
      deleteLoan,
      markLoanPaid,
      undoLoanPayment,
      addBill,
      markBillPaid,
      deleteBill,
      logTransaction,
      updateTransaction,
      deleteTransaction,
      payCreditCard,
      upsertBudgetCap,
      savePayrollProfile,
      addCoachMemory,
      contributeCoachGoal,
      deleteCoachMemory,
      updateSettings,
      resetToEmpty,
      loadSampleData,
      importBackupJSON,
      cloudConfigured: true,
    }),
    [
      state,
      hydrated,
      today,
      addAccount,
      updateAccount,
      updateAccountBalance,
      archiveAccount,
      deleteAccount,
      addLoan,
      updateLoan,
      deleteLoan,
      markLoanPaid,
      undoLoanPayment,
      addBill,
      markBillPaid,
      deleteBill,
      logTransaction,
      updateTransaction,
      deleteTransaction,
      payCreditCard,
      upsertBudgetCap,
      savePayrollProfile,
      addCoachMemory,
      contributeCoachGoal,
      deleteCoachMemory,
      updateSettings,
      resetToEmpty,
      loadSampleData,
      importBackupJSON,
    ]
  );

  return (
    <LedgerContext.Provider value={value}>{children}</LedgerContext.Provider>
  );
}

export function LedgerProvider({ children }: { children: React.ReactNode }) {
  const auth = useAuthSession();
  if (auth.mode === "cloud") {
    return <ConvexLedgerProvider>{children}</ConvexLedgerProvider>;
  }
  return <LocalLedgerProvider>{children}</LocalLedgerProvider>;
}

export function useLedger(): LedgerContextValue {
  const ctx = useContext(LedgerContext);
  if (!ctx) {
    throw new Error("useLedger must be used inside LedgerProvider");
  }
  return ctx;
}
