import { describe, expect, it } from "vitest";
import { computeDebtAdvisor } from "./debtAdvisor";
import type { Account, Loan, RecurringBill } from "./types";

describe("Financial Supervisor Debt Strategy Engine", () => {
  const sampleLoans: Loan[] = [
    {
      id: "l_small",
      kind: "installment",
      title: "SPayLater",
      counterparty: "Shopee",
      principalCents: 600000,
      monthlyAmountCents: 150000,
      totalTerms: 4,
      paidTerms: 1, // 3 left = ₱4,500
      dueDay: 15,
      startDate: "2026-11-15",
      status: "active",
    },
    {
      id: "l_big",
      kind: "installment",
      title: "BPI Personal Loan",
      counterparty: "BPI",
      principalCents: 3600000,
      monthlyAmountCents: 300000,
      totalTerms: 12,
      paidTerms: 2, // 10 left = ₱30,000
      dueDay: 20,
      startDate: "2026-10-20",
      status: "active",
    },
  ];

  const sampleBills: RecurringBill[] = [
    {
      id: "b1",
      title: "Wi-Fi",
      category: "Bills & Utilities",
      amountCents: 150000,
      dueDay: 18,
      isActive: true,
    },
  ];

  const sampleAccounts: Account[] = [
    {
      id: "cc1",
      name: "Atome",
      type: "credit_card",
      balanceCents: 1800000,
      creditLimitCents: 3600000, // 50% used
      isArchived: false,
    },
  ];

  it("orders smallest balance first in Snowball and accelerates payoff with extra payment", () => {
    const report = computeDebtAdvisor({
      loans: sampleLoans,
      bills: sampleBills,
      accounts: sampleAccounts,
      monthlyIncomeCents: 3000000, // ₱30,000
      extraMonthlyCents: 300000, // ₱3,000 extra/mo
      strategy: "snowball",
      today: "2026-12-17",
    });

    expect(report.dtiPct).toBe(15); // 4,500 / 30,000
    expect(report.healthGrade).toBe("healthy");
    expect(report.priorityPlan[0].title).toBe("SPayLater");
    expect(report.priorityPlan[1].title).toBe("BPI Personal Loan");
    expect(report.acceleratedMonths).toBeLessThan(report.baselineMonths);
    expect(report.monthsSaved).toBeGreaterThan(0);
    expect(report.cardActions).toHaveLength(1);
    expect(report.cardActions[0].amountToReach30PctCents).toBe(720000); // 18k - 10.8k = 7.2k
  });

  it("orders highest monthly load first in Cashflow First strategy", () => {
    const report = computeDebtAdvisor({
      loans: sampleLoans,
      bills: [],
      accounts: [],
      monthlyIncomeCents: 800000, // ₱8,000 -> DTI 56%
      extraMonthlyCents: 0,
      strategy: "cashflow_first",
      today: "2026-12-17",
    });

    expect(report.healthGrade).toBe("high_pressure");
    expect(report.priorityPlan[0].title).toBe("BPI Personal Loan");
  });
});
