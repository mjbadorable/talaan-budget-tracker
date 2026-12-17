import { describe, expect, it } from "vitest";
import { parsePayrollText } from "./payrollParser";

describe("Universal Payroll Parser", () => {
  const syntheticPayslip = `
    ACME ORGANIZATION
    PAYSLIP FOR THE MONTH OF: OCTOBER 2026
    INCOME
    BASIC PAY 20,000.00
    GROSS PAY ₱ 20,000.00
    DEDUCTIONS
    SSS PREMIUM 900.00
    PHILHEALTH PREMIUM 500.00
    PAG-IBIG PREMIUM 200.00
    MEDICARD 450.50
    UNION DUES / AGENCY FEES 100.00
    NET SALARY ₱ 17,849.50
    PAYMENT SCHEDULE OF NET PAY
    15TH PAY 8,924.75
    MONTH END PAY 8,924.75
    TOTAL ₱ 17,849.50
  `;

  it("extracts gross pay, itemized deductions, net salary, and 15th/30th payouts", () => {
    const profile = parsePayrollText(syntheticPayslip, "2026-12-17");

    expect(profile.label).toBe("OCTOBER 2026");
    expect(profile.grossPayCents).toBe(2000000);
    expect(profile.netPayCents).toBe(1784950);
    expect(profile.totalDeductionsCents).toBe(215050);
    expect(profile.deductions).toHaveLength(5);
    expect(profile.payouts).toEqual([
      { label: "15th Pay", payDay: 15, amountCents: 892475 },
      { label: "Month-End Pay", payDay: 30, amountCents: 892475 },
    ]);
  });

  it("creates a default 50/50 semi-monthly payout split when schedule lines are omitted", () => {
    const simpleSlip = `
      GROSS PAY 30,000.00
      WITHHOLDING TAX 2,000.00
      NET PAY 28,000.00
    `;
    const profile = parsePayrollText(simpleSlip, "2026-12-17");
    expect(profile.netPayCents).toBe(2800000);
    expect(profile.payouts).toEqual([
      { label: "15th Pay", payDay: 15, amountCents: 1400000 },
      { label: "Month-End Pay", payDay: 30, amountCents: 1400000 },
    ]);
  });
});
