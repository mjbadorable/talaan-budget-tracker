export type AccountType = "cash" | "bank" | "payroll" | "ewallet" | "credit_card";

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  /** Integer centavos. For credit_card, this represents current balance USED/owed. */
  balanceCents: number;
  creditLimitCents?: number;
  statementDay?: number;
  dueDay?: number;
  utilizationWarnPct?: number;
  isArchived: boolean;
}

export type LoanKind = "installment" | "cc_installment" | "receivable";
export type LoanStatus = "active" | "completed" | "archived";

export interface Loan {
  id: string;
  kind: LoanKind;
  category?: string;
  title: string;
  counterparty: string;
  principalCents: number;
  monthlyAmountCents: number;
  totalTerms: number;
  paidTerms: number;
  /** 1..31, automatically clamped to month-end (e.g., Feb 28/29). */
  dueDay: number;
  /** YYYY-MM-DD of term #1 due date. */
  startDate: string;
  defaultAccountId?: string;
  linkedCardId?: string;
  status: LoanStatus;
  note?: string;
}

export interface LoanPayment {
  id: string;
  loanId: string;
  termNumber: number;
  dueDate: string;
  paidDate: string;
  amountCents: number;
  accountId: string;
  transactionId: string;
  note?: string;
}

export type TransactionType =
  | "expense"
  | "income"
  | "transfer"
  | "loan_payment"
  | "cc_payment";

export interface Transaction {
  id: string;
  type: TransactionType;
  amountCents: number;
  category: string;
  accountId: string;
  toAccountId?: string;
  loanId?: string;
  occurredOn: string;
  note?: string;
}

export type BudgetPeriod = "weekly" | "monthly";

export interface BudgetCap {
  id: string;
  category: string;
  period: BudgetPeriod;
  limitCents: number;
}

export interface RecurringBill {
  id: string;
  title: string;
  category: string;
  amountCents: number;
  /** 1..31, automatically clamped to month-end. */
  dueDay: number;
  defaultAccountId?: string;
  /** YYYY-MM of the most recent month this bill was marked paid. */
  lastPaidMonth?: string;
  isActive: boolean;
  note?: string;
}

export interface PayrollDeduction {
  label: string;
  amountCents: number;
}

export interface PayrollPayout {
  label: string;
  /** Day of month (1..31; 30/31 automatically clamped to month-end). */
  payDay: number;
  amountCents: number;
}

export interface PayrollProfile {
  label: string;
  grossPayCents: number;
  totalDeductionsCents: number;
  netPayCents: number;
  deductions: PayrollDeduction[];
  payouts: PayrollPayout[];
  defaultDepositAccountId?: string;
  updatedAt: string;
}

export interface CoachMemory {
  id: string;
  kind: "savings_goal" | "rule" | "note";
  title: string;
  targetCents?: number;
  savedCents?: number;
  createdAt: string;
}

export interface UserSettings {
  payCycle: "monthly" | "semi_monthly";
  payDays: number[];
  reminderLeadDays: number;
  theme: "light" | "dark" | "system";
}

export const EXPENSE_CATEGORIES = [
  "Food",
  "Transport",
  "Bills & Utilities",
  "Groceries",
  "Loans",
  "Shopping",
  "Health",
  "Subscriptions",
  "Personal",
  "Other",
] as const;

export const INCOME_CATEGORIES = [
  "Salary",
  "Freelance",
  "Loan Repayment",
  "Bonus",
  "Other Income",
] as const;

export const LOAN_CATEGORIES = [
  "Personal Loan",
  "Credit Card",
  "BNPL / E-Wallet",
  "Gadget / Appliance",
  "Vehicle / Housing",
  "Education / Family",
  "Other",
] as const;
