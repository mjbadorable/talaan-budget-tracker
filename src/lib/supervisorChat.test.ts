import { describe, expect, it } from "vitest";
import {
  answerSupervisorQuestion,
  extractPesoAmountFromText,
  generateWelcomeMessage,
} from "./supervisorChat";
import type { SupervisorContext } from "./supervisorChat";

const baseCtx: SupervisorContext = {
  accounts: [
    {
      id: "acc_pay",
      name: "UnionBank Payroll",
      type: "payroll",
      balanceCents: 1800000,
      isArchived: false,
    },
    {
      id: "acc_cc",
      name: "BDO Visa",
      type: "credit_card",
      balanceCents: 2500000,
      creditLimitCents: 5000000,
      statementDay: 5,
      dueDay: 25,
      utilizationWarnPct: 30,
      isArchived: false,
    },
  ],
  loans: [
    {
      id: "l1",
      kind: "installment",
      category: "E-Wallet / BNPL",
      title: "SPayLater",
      counterparty: "Shopee",
      principalCents: 600000,
      monthlyAmountCents: 150000,
      totalTerms: 4,
      paidTerms: 2,
      dueDay: 15,
      startDate: "2026-10-15",
      status: "active",
    },
    {
      id: "l2",
      kind: "installment",
      category: "Personal Loan",
      title: "BPI Personal Loan",
      counterparty: "BPI",
      principalCents: 3600000,
      monthlyAmountCents: 300000,
      totalTerms: 12,
      paidTerms: 2,
      dueDay: 20,
      startDate: "2026-10-20",
      status: "active",
    },
  ],
  bills: [
    {
      id: "b1",
      title: "Wi-Fi",
      category: "Bills & Utilities",
      amountCents: 150000,
      dueDay: 18,
      isActive: true,
    },
  ],
  transactions: [
    {
      id: "t1",
      type: "expense",
      amountCents: 400000,
      category: "Food",
      accountId: "acc_pay",
      occurredOn: "2026-12-10",
      note: "Dining",
    },
  ],
  budgets: [],
  payrollProfile: {
    label: "Monthly Payroll",
    grossPayCents: 3600000,
    totalDeductionsCents: 600000,
    netPayCents: 3000000,
    deductions: [],
    payouts: [
      { label: "15th Pay", payDay: 15, amountCents: 1500000 },
      { label: "Month End Pay", payDay: 30, amountCents: 1500000 },
    ],
    updatedAt: "2026-12-01",
  },
  coachMemories: [
    {
      id: "m1",
      kind: "savings_goal",
      title: "Emergency Fund",
      targetCents: 2000000,
      savedCents: 500000,
      createdAt: "2026-12-01",
    },
  ],
  payDays: [15, 30],
  monthlyIncomeCents: 3000000,
  extraMonthlyCents: 200000,
  strategy: "snowball",
  today: "2026-12-12",
};

describe("Financial Supervisor Chat Engine", () => {
  it("extracts peso amounts including k-suffix and ignores ordinal dates", () => {
    expect(extractPesoAmountFromText("What if I add ₱3,000 extra?")).toBe(300000);
    expect(extractPesoAmountFromText("I got a 5k bonus")).toBe(500000);
    expect(extractPesoAmountFromText("How do I split my 15th & 30th payday?")).toBeNull();
  });

  it("answers priority loan, extra payment simulation, credit cards, and affordability accurately", () => {
    const welcome = generateWelcomeMessage(baseCtx);
    expect(welcome.text).toContain("2 active loans");

    const priority = answerSupervisorQuestion("Which loan should I pay first?", baseCtx);
    expect(priority.text).toContain("SPayLater");
    expect(priority.highlights.length).toBeGreaterThanOrEqual(2);

    const extra = answerSupervisorQuestion("What if I add ₱5,000 extra per month?", baseCtx);
    expect(extra.text).toContain("₱5,000.00/mo");
    expect(extra.highlights.some((h) => h.includes("Time Saved"))).toBe(true);

    const card = answerSupervisorQuestion("How do I fix my credit card utilization?", baseCtx);
    expect(card.text).toContain("BDO Visa");
    expect(card.text).toContain("50%");

    const afford = answerSupervisorQuestion("Can I afford a ₱2,000 purchase?", baseCtx);
    expect(afford.text).toContain("Yes");
    expect(afford.text).toContain("₱2,000.00");
  });
});
