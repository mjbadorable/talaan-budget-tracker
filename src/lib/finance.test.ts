import { describe, expect, it } from "vitest";
import {
  addMonthsClamped,
  computeBillStatus,
  computeCardMetrics,
  computeLoanSummary,
  computeNextStatementProjection,
  computePeriodReport,
  computeSafeToSpend,
  computeSixMonthTrend,
  exportTransactionsCSV,
  formatPHP,
  generateCalendarICS,
  generateLoanSchedule,
  getNextPayday,
  parsePHPToCents,
  parseQuickLog,
} from "./finance";
import type { Account, BudgetCap, Loan, RecurringBill, Transaction } from "./types";

describe("integer centavos money helpers", () => {
  it("parses PHP strings cleanly without float drift", () => {
    expect(parsePHPToCents("1250.50")).toBe(125050);
    expect(parsePHPToCents("₱1,250.50")).toBe(125050);
    expect(parsePHPToCents("19.99")).toBe(1999);
    expect(parsePHPToCents("500")).toBe(50000);
    expect(parsePHPToCents("")).toBe(0);
    expect(parsePHPToCents("abc")).toBe(0);
  });

  it("formats centavos as PHP currency", () => {
    expect(formatPHP(125050)).toBe("₱1,250.50");
    expect(formatPHP(0)).toBe("₱0.00");
    expect(formatPHP(-45000)).toBe("-₱450.00");
  });
});

describe("Manila date & month-end due-day clamping", () => {
  it("clamps dueDay 31 safely across February, leap years, and 30-day months", () => {
    expect(addMonthsClamped("2026-01-31", 0, 31)).toBe("2026-01-31");
    expect(addMonthsClamped("2026-01-31", 1, 31)).toBe("2026-02-28");
    expect(addMonthsClamped("2026-01-31", 3, 31)).toBe("2026-04-30");
    expect(addMonthsClamped("2026-01-31", 4, 31)).toBe("2026-05-31");
    expect(addMonthsClamped("2028-01-31", 1, 31)).toBe("2028-02-29");
  });

  it("finds the next payday for semi-monthly [15, 30] and clamps February", () => {
    expect(getNextPayday("2026-12-10", [15, 30])).toBe("2026-12-15");
    expect(getNextPayday("2026-12-16", [15, 30])).toBe("2026-12-30");
    expect(getNextPayday("2026-12-31", [15, 30])).toBe("2027-01-15");
    expect(getNextPayday("2026-02-16", [15, 30])).toBe("2026-02-28");
  });
});

describe("loan summary and schedule automation", () => {
  const baseLoan: Loan = {
    id: "loan-1",
    kind: "installment",
    title: "BPI Personal Loan",
    counterparty: "BPI",
    principalCents: 3000000,
    monthlyAmountCents: 250000,
    totalTerms: 12,
    paidTerms: 5,
    dueDay: 15,
    startDate: "2026-07-15",
    status: "active",
  };

  it("computes remaining count, balances, progress %, and next due date", () => {
    const summary = computeLoanSummary(baseLoan, "2026-12-16", 3);
    expect(summary.remainingTerms).toBe(7);
    expect(summary.totalPaidCents).toBe(1250000);
    expect(summary.remainingBalanceCents).toBe(1750000);
    expect(summary.progressPct).toBe(42);
    expect(summary.nextDueDate).toBe("2026-12-15");
    expect(summary.payoffDate).toBe("2027-06-15");
    expect(summary.dueStatus).toBe("overdue");
    expect(summary.isCompleted).toBe(false);
  });

  it("marks completed loans with zero remaining terms and null nextDueDate", () => {
    const completed = computeLoanSummary(
      { ...baseLoan, paidTerms: 12, status: "completed" },
      "2026-12-16",
      3
    );
    expect(completed.remainingTerms).toBe(0);
    expect(completed.remainingBalanceCents).toBe(0);
    expect(completed.progressPct).toBe(100);
    expect(completed.nextDueDate).toBeNull();
    expect(completed.dueStatus).toBe("paid");
    expect(completed.isCompleted).toBe(true);
  });

  it("generates full 12-term schedule with paid/overdue/upcoming statuses", () => {
    const schedule = generateLoanSchedule(baseLoan, "2026-12-16", 3);
    expect(schedule).toHaveLength(12);
    expect(schedule[0]).toMatchObject({ termNumber: 1, dueDate: "2026-07-15", status: "paid" });
    expect(schedule[4]).toMatchObject({ termNumber: 5, dueDate: "2026-11-15", status: "paid" });
    expect(schedule[5]).toMatchObject({ termNumber: 6, dueDate: "2026-12-15", status: "overdue" });
    expect(schedule[6]).toMatchObject({ termNumber: 7, dueDate: "2027-01-15", status: "upcoming" });
  });
});

describe("credit card metrics", () => {
  it("computes healthy, warning (>=30%), and over-limit danger states", () => {
    const healthy = computeCardMetrics({
      id: "cc-1",
      name: "BPI Blue",
      type: "credit_card",
      balanceCents: 1000000,
      creditLimitCents: 5000000,
      utilizationWarnPct: 30,
      isArchived: false,
    });
    expect(healthy).toEqual({
      limitCents: 5000000,
      usedCents: 1000000,
      availableLimitCents: 4000000,
      utilizationPct: 20,
      health: "healthy",
    });

    const warning = computeCardMetrics({
      id: "cc-2",
      name: "BDO Visa",
      type: "credit_card",
      balanceCents: 1800000,
      creditLimitCents: 5000000,
      utilizationWarnPct: 30,
      isArchived: false,
    });
    expect(warning.utilizationPct).toBe(36);
    expect(warning.health).toBe("warning");

    const overLimit = computeCardMetrics({
      id: "cc-3",
      name: "UB Rewards",
      type: "credit_card",
      balanceCents: 5200000,
      creditLimitCents: 5000000,
      utilizationWarnPct: 30,
      isArchived: false,
    });
    expect(overLimit.availableLimitCents).toBe(0);
    expect(overLimit.utilizationPct).toBe(104);
    expect(overLimit.health).toBe("danger");
  });
});

describe("Safe to Spend calculation", () => {
  it("subtracts upcoming loans due before next payday and ignores receivables & credit cards", () => {
    const accounts: Account[] = [
      { id: "a1", name: "BPI Savings", type: "bank", balanceCents: 2000000, isArchived: false },
      { id: "a2", name: "GCash", type: "ewallet", balanceCents: 500000, isArchived: false },
      {
        id: "a3",
        name: "BDO Visa",
        type: "credit_card",
        balanceCents: 400000,
        creditLimitCents: 3000000,
        isArchived: false,
      },
      { id: "a4", name: "Old Bank", type: "bank", balanceCents: 999900, isArchived: true },
    ];
    const loans: Loan[] = [
      {
        id: "l1",
        kind: "installment",
        title: "SPayLater",
        counterparty: "Shopee",
        principalCents: 600000,
        monthlyAmountCents: 200000,
        totalTerms: 3,
        paidTerms: 1,
        dueDay: 20,
        startDate: "2026-11-20",
        status: "active",
      },
      {
        id: "l2",
        kind: "receivable",
        title: "Lent to Friend",
        counterparty: "Juan",
        principalCents: 500000,
        monthlyAmountCents: 500000,
        totalTerms: 1,
        paidTerms: 0,
        dueDay: 18,
        startDate: "2026-12-18",
        status: "active",
      },
    ];

    const result = computeSafeToSpend(accounts, loans, "2026-12-16", [15, 30]);
    expect(result.liquidCashCents).toBe(2500000);
    expect(result.upcomingObligationsCents).toBe(200000);
    expect(result.safeToSpendCents).toBe(2300000);
    expect(result.nextPayday).toBe("2026-12-30");
  });
});

describe("quick log natural-language parser", () => {
  it("parses expense amount, note, category, and account hint", () => {
    const parsed = parseQuickLog("Jollibee 245.50 GCash");
    expect(parsed).toEqual({
      type: "expense",
      amountCents: 24550,
      note: "Jollibee",
      category: "Food",
      accountHint: "gcash",
    });
  });

  it("detects income entries cleanly", () => {
    const parsed = parseQuickLog("Salary 28000 BPI");
    expect(parsed.type).toBe("income");
    expect(parsed.amountCents).toBe(2800000);
    expect(parsed.category).toBe("Salary");
    expect(parsed.accountHint).toBe("bpi");
  });
});

describe("weekly & monthly reporting + CSV + ICS", () => {
  const txs: Transaction[] = [
    {
      id: "t1",
      type: "expense",
      amountCents: 50000,
      category: "Food",
      accountId: "a1",
      occurredOn: "2026-12-15",
      note: "Lunch",
    },
    {
      id: "t2",
      type: "expense",
      amountCents: 100000,
      category: "Food",
      accountId: "a1",
      occurredOn: "2026-12-08",
      note: "Last week food",
    },
    {
      id: "t3",
      type: "loan_payment",
      amountCents: 250000,
      category: "Loans",
      accountId: "a1",
      occurredOn: "2026-12-15",
      note: "BPI Loan",
    },
    {
      id: "t4",
      type: "income",
      amountCents: 1500000,
      category: "Salary",
      accountId: "a1",
      occurredOn: "2026-12-15",
      note: "Mid-month pay",
    },
  ];
  const budgets: BudgetCap[] = [
    { id: "b1", category: "Food", period: "weekly", limitCents: 100000 },
  ];

  it("computes weekly spend, loan totals, budget progress, and week-over-week delta", () => {
    const report = computePeriodReport(txs, budgets, "weekly", "2026-12-16");
    expect(report.totalIncomeCents).toBe(1500000);
    expect(report.totalExpenseCents).toBe(50000);
    expect(report.totalLoanPaymentsCents).toBe(250000);
    expect(report.expenseDeltaPct).toBe(-50); // 500 vs 1000 last week
    expect(report.categoryBreakdown[0]).toMatchObject({
      category: "Food",
      spentCents: 50000,
      limitCents: 100000,
      pctOfLimit: 50,
    });
  });

  it("sanitizes formula injection in CSV export", () => {
    const csv = exportTransactionsCSV(
      [{ ...txs[0], note: "=CMD|' /C calc'!A0" }],
      { a1: "BPI Savings" }
    );
    expect(csv).toContain("'=CMD");
  });

  it("generates RFC 5545 ICS calendar events for active loans", () => {
    const ics = generateCalendarICS([
      {
        id: "l1",
        kind: "installment",
        title: "GLoan",
        counterparty: "GCash",
        principalCents: 1000000,
        monthlyAmountCents: 100000,
        totalTerms: 10,
        paidTerms: 2,
        dueDay: 20,
        startDate: "2026-10-20",
        status: "active",
      },
    ]);
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("SUMMARY:Loan Due: GLoan");
    expect(ics).toContain("DTSTART;VALUE=DATE:20261220");
    expect(ics).toContain("END:VCALENDAR");
  });
});

describe("v2 recurring bills & subscriptions", () => {
  const wifiBill: RecurringBill = {
    id: "bill-1",
    title: "PLDT Fiber",
    category: "Bills & Utilities",
    amountCents: 169900,
    dueDay: 31,
    isActive: true,
  };

  it("clamps bill dueDay 31 in February and marks paid for current month", () => {
    const unpaid = computeBillStatus(wifiBill, "2026-02-26", 3);
    expect(unpaid.dueDate).toBe("2026-02-28");
    expect(unpaid.isPaidThisMonth).toBe(false);
    expect(unpaid.dueStatus).toBe("due_soon");

    const paid = computeBillStatus(
      { ...wifiBill, lastPaidMonth: "2026-02" },
      "2026-02-26",
      3
    );
    expect(paid.isPaidThisMonth).toBe(true);
    expect(paid.dueStatus).toBe("paid");
  });

  it("includes unpaid upcoming bills in Safe to Spend and excludes paid ones", () => {
    const accounts: Account[] = [
      { id: "a1", name: "BPI", type: "bank", balanceCents: 1000000, isArchived: false },
    ];
    const bills: RecurringBill[] = [
      { ...wifiBill, dueDay: 20 },
      { ...wifiBill, id: "bill-2", title: "Netflix", dueDay: 18, lastPaidMonth: "2026-12" },
    ];
    const result = computeSafeToSpend(accounts, [], "2026-12-16", [15, 30], bills);
    expect(result.upcomingObligationsCents).toBe(169900);
    expect(result.safeToSpendCents).toBe(830100);
    expect(result.upcomingBills).toHaveLength(1);
  });
});

describe("Tier 2 & 3 helpers: CC statement projection and 6-month trend", () => {
  it("projects next credit card statement by adding linked CC installments", () => {
    const card: Account = {
      id: "cc1",
      name: "BDO Visa",
      type: "credit_card",
      balanceCents: 1000000,
      creditLimitCents: 5000000,
      isArchived: false,
    };
    const loans: Loan[] = [
      {
        id: "l1",
        kind: "cc_installment",
        title: "Laptop 0%",
        counterparty: "PMC",
        principalCents: 4800000,
        monthlyAmountCents: 400000,
        totalTerms: 12,
        paidTerms: 3,
        dueDay: 25,
        startDate: "2026-09-25",
        linkedCardId: "cc1",
        status: "active",
      },
    ];
    const proj = computeNextStatementProjection(card, loans);
    expect(proj.linkedCount).toBe(1);
    expect(proj.projectedStatementCents).toBe(1400000);
  });

  it("builds a 6-month income/expense/loan trend series", () => {
    const txs: Transaction[] = [
      {
        id: "t1",
        type: "income",
        amountCents: 1500000,
        category: "Salary",
        accountId: "a1",
        occurredOn: "2026-12-15",
      },
      {
        id: "t2",
        type: "loan_payment",
        amountCents: 300000,
        category: "Loans",
        accountId: "a1",
        occurredOn: "2026-11-20",
      },
    ];
    const trend = computeSixMonthTrend(txs, "2026-12-17");
    expect(trend).toHaveLength(6);
    expect(trend[4]).toMatchObject({ monthKey: "2026-11", loanCents: 300000 });
    expect(trend[5]).toMatchObject({ monthKey: "2026-12", incomeCents: 1500000 });
  });
});
