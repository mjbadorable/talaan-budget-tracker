import { addMonthsClamped, computeCardMetrics, computeLoanSummary, formatPHP } from "./finance";
import type { Account, Loan, RecurringBill } from "./types";

export type PayoffStrategy = "snowball" | "cashflow_first";

export interface DebtTargetStep {
  rank: number;
  loanId: string;
  title: string;
  counterparty: string;
  remainingBalanceCents: number;
  monthlyAmountCents: number;
  remainingTerms: number;
  projectedPayoffMonths: number;
  projectedPayoffDate: string;
  freedMonthlyCents: number;
  rationale: string;
}

export interface CardActionItem {
  cardId: string;
  name: string;
  utilizationPct: number;
  amountToReach30PctCents: number;
}

export interface DebtAdvisorReport {
  monthlyIncomeCents: number;
  monthlyLoanLoadCents: number;
  monthlyBillsCents: number;
  totalRemainingDebtCents: number;
  freeCashflowCents: number;
  dtiPct: number;
  healthGrade: "healthy" | "tight" | "high_pressure";
  recommendedExtraCents: number;
  baselineMonths: number;
  acceleratedMonths: number;
  monthsSaved: number;
  baselineDebtFreeDate: string | null;
  acceleratedDebtFreeDate: string | null;
  strategy: PayoffStrategy;
  priorityPlan: DebtTargetStep[];
  cardActions: CardActionItem[];
  supervisorBrief: string[];
}

/**
 * Simulates month-by-month debt payoff with snowball rollover when an extra
 * monthly payment is applied to the top-priority active loan.
 */
function simulatePayoff(
  loans: Array<{
    id: string;
    title: string;
    counterparty: string;
    remainingBalanceCents: number;
    monthlyAmountCents: number;
    remainingTerms: number;
  }>,
  extraMonthlyCents: number,
  strategy: PayoffStrategy,
  today: string
): {
  totalMonths: number;
  payoffMonthById: Map<string, number>;
  ordered: typeof loans;
} {
  const ordered = [...loans].sort((a, b) => {
    if (strategy === "snowball") {
      return a.remainingBalanceCents - b.remainingBalanceCents;
    }
    return b.monthlyAmountCents - a.monthlyAmountCents;
  });

  const balances = new Map<string, number>(
    ordered.map((l) => [l.id, l.remainingBalanceCents])
  );
  const payoffMonthById = new Map<string, number>();

  let month = 0;
  const MAX_MONTHS = 360;

  while (month < MAX_MONTHS) {
    const active = ordered.filter((l) => (balances.get(l.id) ?? 0) > 0);
    if (active.length === 0) break;

    month += 1;

    // Freed monthly payments from already-paid-off loans roll into the extra pool
    const freedFromPaid = ordered
      .filter((l) => (balances.get(l.id) ?? 0) <= 0)
      .reduce((sum, l) => sum + l.monthlyAmountCents, 0);

    let extraPool = Math.max(0, extraMonthlyCents) + freedFromPaid;

    // 1. Apply each active loan's regular monthly payment
    for (const loan of active) {
      const bal = balances.get(loan.id) ?? 0;
      const pay = Math.min(bal, loan.monthlyAmountCents);
      const nextBal = bal - pay;
      balances.set(loan.id, nextBal);
      if (nextBal <= 0 && !payoffMonthById.has(loan.id)) {
        payoffMonthById.set(loan.id, month);
      }
    }

    // 2. Direct all extra/rolled-over cash to the highest-priority remaining loan
    for (const loan of active) {
      if (extraPool <= 0) break;
      const bal = balances.get(loan.id) ?? 0;
      if (bal <= 0) continue;
      const boost = Math.min(bal, extraPool);
      const nextBal = bal - boost;
      balances.set(loan.id, nextBal);
      extraPool -= boost;
      if (nextBal <= 0 && !payoffMonthById.has(loan.id)) {
        payoffMonthById.set(loan.id, month);
      }
    }
  }

  // Reference today to avoid unused parameter lint while preserving signature
  void today;
  return { totalMonths: month, payoffMonthById, ordered };
}

export function computeDebtAdvisor(params: {
  loans: Loan[];
  bills: RecurringBill[];
  accounts: Account[];
  monthlyIncomeCents: number;
  extraMonthlyCents: number;
  strategy: PayoffStrategy;
  today: string;
}): DebtAdvisorReport {
  const {
    loans,
    bills,
    accounts,
    monthlyIncomeCents,
    extraMonthlyCents,
    strategy,
    today,
  } = params;

  const activeDebts = loans
    .filter((l) => l.status === "active" && l.kind !== "receivable")
    .map((l) => {
      const s = computeLoanSummary(l, today);
      return {
        id: l.id,
        title: l.title,
        counterparty: l.counterparty,
        remainingBalanceCents: s.remainingBalanceCents,
        monthlyAmountCents: l.monthlyAmountCents,
        remainingTerms: s.remainingTerms,
      };
    })
    .filter((d) => d.remainingBalanceCents > 0);

  const monthlyLoanLoadCents = activeDebts.reduce(
    (sum, d) => sum + d.monthlyAmountCents,
    0
  );
  const totalRemainingDebtCents = activeDebts.reduce(
    (sum, d) => sum + d.remainingBalanceCents,
    0
  );
  const monthlyBillsCents = bills
    .filter((b) => b.isActive)
    .reduce((sum, b) => sum + b.amountCents, 0);

  const freeCashflowCents =
    monthlyIncomeCents - monthlyLoanLoadCents - monthlyBillsCents;

  const dtiPct =
    monthlyIncomeCents > 0
      ? Math.round((monthlyLoanLoadCents / monthlyIncomeCents) * 100)
      : 0;

  const healthGrade: DebtAdvisorReport["healthGrade"] =
    dtiPct >= 50 ? "high_pressure" : dtiPct >= 30 ? "tight" : "healthy";

  const recommendedExtraCents =
    freeCashflowCents > 0
      ? Math.round((freeCashflowCents * 0.4) / 10000) * 10000
      : 0;

  const baseline = simulatePayoff(activeDebts, 0, strategy, today);
  const accelerated = simulatePayoff(
    activeDebts,
    extraMonthlyCents,
    strategy,
    today
  );

  const monthsSaved = Math.max(0, baseline.totalMonths - accelerated.totalMonths);
  const dayNum = Number(today.slice(8, 10)) || 15;
  const baselineDebtFreeDate =
    baseline.totalMonths > 0
      ? addMonthsClamped(today, baseline.totalMonths, dayNum)
      : null;
  const acceleratedDebtFreeDate =
    accelerated.totalMonths > 0
      ? addMonthsClamped(today, accelerated.totalMonths, dayNum)
      : null;

  const priorityPlan: DebtTargetStep[] = accelerated.ordered.map((d, idx) => {
    const months = accelerated.payoffMonthById.get(d.id) ?? d.remainingTerms;
    const payoffDate = addMonthsClamped(today, months, dayNum);
    const rationale =
      idx === 0
        ? strategy === "snowball"
          ? `Smallest remaining balance (${formatPHP(d.remainingBalanceCents)}). Knocking this out first frees ${formatPHP(d.monthlyAmountCents)}/mo fast.`
          : `Heaviest monthly load (${formatPHP(d.monthlyAmountCents)}/mo). Eliminating this gives you the biggest monthly cashflow relief.`
        : `Roll all freed payments into ${d.title} next to finish in ~${months} month${months === 1 ? "" : "s"}.`;

    return {
      rank: idx + 1,
      loanId: d.id,
      title: d.title,
      counterparty: d.counterparty,
      remainingBalanceCents: d.remainingBalanceCents,
      monthlyAmountCents: d.monthlyAmountCents,
      remainingTerms: d.remainingTerms,
      projectedPayoffMonths: months,
      projectedPayoffDate: payoffDate,
      freedMonthlyCents: d.monthlyAmountCents,
      rationale,
    };
  });

  const cardActions: CardActionItem[] = accounts
    .filter((a) => !a.isArchived && a.type === "credit_card")
    .map((card) => {
      const m = computeCardMetrics(card);
      const target30Cents = Math.floor(m.limitCents * 0.3);
      const amountToReach30PctCents = Math.max(0, m.usedCents - target30Cents);
      return {
        cardId: card.id,
        name: card.name,
        utilizationPct: m.utilizationPct,
        amountToReach30PctCents,
      };
    })
    .filter((c) => c.utilizationPct >= 30)
    .sort((a, b) => b.utilizationPct - a.utilizationPct);

  // Build concise, grounded Supervisor Brief
  const supervisorBrief: string[] = [];
  if (activeDebts.length === 0) {
    supervisorBrief.push(
      "You have zero active loans right now. Focus on building a 3–6 month emergency fund and keeping credit card utilization below 30%."
    );
  } else {
    if (monthlyIncomeCents <= 0) {
      supervisorBrief.push(
        "Enter your monthly net salary above so I can calculate your exact Debt-to-Income ratio and safe extra payment."
      );
    } else if (healthGrade === "high_pressure") {
      supervisorBrief.push(
        `Your loan load is ${dtiPct}% of your salary (${formatPHP(monthlyLoanLoadCents)}/mo). Pause new installments and focus strictly on clearing ${priorityPlan[0].title} first to unlock ${formatPHP(priorityPlan[0].freedMonthlyCents)}/mo.`
      );
    } else if (healthGrade === "tight") {
      supervisorBrief.push(
        `Your loan load is ${dtiPct}% of your salary — manageable, but tight. Directing ${formatPHP(Math.max(extraMonthlyCents, recommendedExtraCents))}/mo extra toward ${priorityPlan[0].title} will noticeably ease your monthly budget.`
      );
    } else {
      supervisorBrief.push(
        `Healthy Debt-to-Income ratio (${dtiPct}%). You have ${formatPHP(Math.max(0, freeCashflowCents))}/mo after loans and bills — putting ${formatPHP(recommendedExtraCents)}/mo extra accelerates payoff without squeezing daily life.`
      );
    }

    if (monthsSaved > 0 && acceleratedDebtFreeDate) {
      supervisorBrief.push(
        `Adding ${formatPHP(extraMonthlyCents)}/mo cuts ${monthsSaved} month${monthsSaved === 1 ? "" : "s"} off your schedule — moving your debt-free date to ${acceleratedDebtFreeDate}.`
      );
    }
  }

  if (cardActions.length > 0) {
    const topCard = cardActions[0];
    supervisorBrief.push(
      `Credit Card Priority: ${topCard.name} is at ${topCard.utilizationPct}% utilization. Paying ${formatPHP(topCard.amountToReach30PctCents)} brings it back to a healthy 30%.`
    );
  }

  return {
    monthlyIncomeCents,
    monthlyLoanLoadCents,
    monthlyBillsCents,
    totalRemainingDebtCents,
    freeCashflowCents,
    dtiPct,
    healthGrade,
    recommendedExtraCents,
    baselineMonths: baseline.totalMonths,
    acceleratedMonths: accelerated.totalMonths,
    monthsSaved,
    baselineDebtFreeDate,
    acceleratedDebtFreeDate,
    strategy,
    priorityPlan,
    cardActions,
    supervisorBrief,
  };
}
