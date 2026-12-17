import { computeDebtAdvisor } from "./debtAdvisor";
import type { PayoffStrategy } from "./debtAdvisor";
import {
  computeCardMetrics,
  computeLoanSummary,
  computeNextStatementProjection,
  computePeriodReport,
  computeSafeToSpend,
  formatPHP,
  parsePHPToCents,
} from "./finance";
import type {
  Account,
  BudgetCap,
  CoachMemory,
  Loan,
  PayrollProfile,
  RecurringBill,
  Transaction,
} from "./types";

export interface SupervisorContext {
  accounts: Account[];
  loans: Loan[];
  bills: RecurringBill[];
  transactions: Transaction[];
  budgets: BudgetCap[];
  payrollProfile: PayrollProfile | null;
  coachMemories: CoachMemory[];
  payDays: number[];
  monthlyIncomeCents: number;
  extraMonthlyCents: number;
  strategy: PayoffStrategy;
  today: string;
}

export interface SupervisorReply {
  text: string;
  highlights: string[];
  followUps: string[];
}

export const STARTER_PROMPTS: string[] = [
  "Which loan should I pay first?",
  "How should I split my 15th & 30th payday?",
  "What if I add ₱3,000 extra per month?",
  "How do I fix my credit card utilization?",
  "Should I save or pay debt first?",
  "Can I afford a ₱2,000 purchase?",
];

/** Extracts the first peso amount mentioned in a user's chat message (in centavos). */
export function extractPesoAmountFromText(input: string): number | null {
  // Match optional ₱/PHP/P followed by digits with optional commas/decimals and optional k/K suffix
  const kMatch = input.match(/(?:₱|php\s*|p\s*)?(\d+(?:\.\d+)?)\s*k\b/i);
  if (kMatch) {
    const val = Number.parseFloat(kMatch[1]);
    if (Number.isFinite(val) && val > 0) return Math.round(val * 1000 * 100);
  }

  const matches = input.match(/(?:₱|php\s*)?\d[\d,]*(?:\.\d{1,2})?/gi);
  if (!matches) return null;

  for (const raw of matches) {
    // Skip ordinal dates like 15th, 30th, 1st, 2nd, 3rd or small single-digit counts
    const idx = input.indexOf(raw);
    const after = input.slice(idx + raw.length, idx + raw.length + 2).toLowerCase();
    if (["th", "st", "nd", "rd"].includes(after)) continue;
    const cleaned = raw.replace(/^(?:₱|php\s*)/i, "");
    const cents = parsePHPToCents(cleaned);
    // Ignore tiny numbers like "15" or "30" unless prefixed with ₱/PHP
    const hasCurrencyPrefix = /^(?:₱|php)/i.test(raw.trim());
    if (cents >= 10000 || (hasCurrencyPrefix && cents > 0)) {
      return cents;
    }
  }
  return null;
}

export function generateWelcomeMessage(ctx: SupervisorContext): SupervisorReply {
  const report = computeDebtAdvisor({
    loans: ctx.loans,
    bills: ctx.bills,
    accounts: ctx.accounts,
    monthlyIncomeCents: ctx.monthlyIncomeCents,
    extraMonthlyCents: ctx.extraMonthlyCents,
    strategy: ctx.strategy,
    today: ctx.today,
  });
  const safe = computeSafeToSpend(
    ctx.accounts,
    ctx.loans,
    ctx.today,
    ctx.payDays,
    ctx.bills
  );

  const topLoan = report.priorityPlan[0];
  const highlights: string[] = [
    `Debt-to-Income: ${report.dtiPct}% (${report.healthGrade.replace("_", " ")})`,
    `Safe to Spend until ${safe.nextPayday}: ${formatPHP(safe.safeToSpendCents)}`,
  ];
  if (topLoan) {
    highlights.push(
      `#1 Target: ${topLoan.title} (${formatPHP(topLoan.remainingBalanceCents)} left)`
    );
  }

  const intro = topLoan
    ? `I'm your Talaan Financial Supervisor, synced live to your ${report.priorityPlan.length} active loan${report.priorityPlan.length > 1 ? "s" : ""}, wallets, and payroll. Ask me anything about payoff order, extra payments, payday splits, or whether you can afford a purchase.`
    : `I'm your Talaan Financial Supervisor. You currently have no active loans—ask me about payday budgeting, credit card limits, savings goals, or affordability checks.`;

  return {
    text: intro,
    highlights,
    followUps: STARTER_PROMPTS.slice(0, 3),
  };
}

export function answerSupervisorQuestion(
  rawQuestion: string,
  ctx: SupervisorContext
): SupervisorReply {
  const question = rawQuestion.trim();
  const q = question.toLowerCase();

  const report = computeDebtAdvisor({
    loans: ctx.loans,
    bills: ctx.bills,
    accounts: ctx.accounts,
    monthlyIncomeCents: ctx.monthlyIncomeCents,
    extraMonthlyCents: ctx.extraMonthlyCents,
    strategy: ctx.strategy,
    today: ctx.today,
  });

  const safe = computeSafeToSpend(
    ctx.accounts,
    ctx.loans,
    ctx.today,
    ctx.payDays,
    ctx.bills
  );

  const mentionedAmount = extractPesoAmountFromText(question);

  // 1. Check if user is asking about a specific loan by name/counterparty
  const activeLoans = ctx.loans.filter(
    (l) => l.status === "active" && l.kind !== "receivable"
  );
  const matchedLoan = activeLoans.find(
    (l) =>
      q.includes(l.title.toLowerCase()) ||
      (l.counterparty.length >= 3 && q.includes(l.counterparty.toLowerCase()))
  );
  if (
    matchedLoan &&
    !q.includes("which loan") &&
    !q.includes("all loans") &&
    !q.includes("payday")
  ) {
    const summary = computeLoanSummary(matchedLoan, ctx.today);
    const planStep = report.priorityPlan.find((p) => p.loanId === matchedLoan.id);
    const highlights = [
      `Remaining: ${formatPHP(summary.remainingBalanceCents)} (${summary.remainingTerms} of ${matchedLoan.totalTerms} terms left)`,
      `Monthly: ${formatPHP(matchedLoan.monthlyAmountCents)} · Next due: ${summary.nextDueDate ?? "Settled"}`,
      planStep
        ? `Payoff Rank #${planStep.rank} (${ctx.strategy === "snowball" ? "Snowball" : "Cashflow-First"}) · Projected clear: ${planStep.projectedPayoffDate}`
        : `Normal payoff: ${summary.payoffDate}`,
    ];
    let advice = `${matchedLoan.title} (${matchedLoan.counterparty}) has ${summary.remainingTerms} monthly payments left.`;
    if (mentionedAmount && mentionedAmount > 0) {
      const termsCleared = Math.floor(
        mentionedAmount / Math.max(1, matchedLoan.monthlyAmountCents)
      );
      const afterLump = Math.max(0, summary.remainingBalanceCents - mentionedAmount);
      advice += ` Putting ${formatPHP(mentionedAmount)} toward it cuts the balance to ${formatPHP(afterLump)}${termsCleared > 0 ? ` (about ${termsCleared} term${termsCleared > 1 ? "s" : ""} ahead)` : ""}.`;
    } else if (planStep && planStep.rank === 1) {
      advice += ` This is currently your #1 priority loan—direct any extra cash here first so you free up ${formatPHP(matchedLoan.monthlyAmountCents)}/mo fastest.`;
    } else if (planStep) {
      advice += ` Keep paying the regular ${formatPHP(matchedLoan.monthlyAmountCents)} on time while your extra cash focuses on #1 (${report.priorityPlan[0]?.title}).`;
    }
    return {
      text: advice,
      highlights,
      followUps: [
        `What if I add ₱3,000 extra per month?`,
        "Which loan should I pay first?",
        "How should I split my 15th & 30th payday?",
      ],
    };
  }

  // 2. Affordability check ("Can I afford ...", "Should I buy ...")
  if (
    q.includes("afford") ||
    q.includes("buy") ||
    q.includes("spend") && mentionedAmount !== null
  ) {
    const cost = mentionedAmount ?? 0;
    if (cost <= 0) {
      return {
        text: `Your current Safe to Spend until ${safe.nextPayday} is ${formatPHP(safe.safeToSpendCents)}. Tell me the exact peso amount (e.g., "Can I afford a ₱2,500 purchase?") and I'll run the impact on your cutoff and debt plan.`,
        highlights: [
          `Liquid Cash: ${formatPHP(safe.liquidCashCents)}`,
          `Upcoming Obligations: ${formatPHP(safe.upcomingObligationsCents)}`,
          `Safe to Spend: ${formatPHP(safe.safeToSpendCents)}`,
        ],
        followUps: [
          "Can I afford a ₱2,000 purchase?",
          "How should I split my 15th & 30th payday?",
        ],
      };
    }

    const remainingSafe = safe.safeToSpendCents - cost;
    const verdict =
      remainingSafe >= 100000
        ? `Yes—you can afford ${formatPHP(cost)} without touching your upcoming loan or bill reserves.`
        : remainingSafe >= 0
          ? `Technically yes, but it's tight—you'll only have ${formatPHP(remainingSafe)} left in Safe to Spend until ${safe.nextPayday}.`
          : `No—spending ${formatPHP(cost)} puts you ${formatPHP(Math.abs(remainingSafe))} short of the loans and bills due before ${safe.nextPayday}. Wait until after payday.`;

    const topLoan = report.priorityPlan[0];
    const altNote = topLoan
      ? `Opportunity cost: putting ${formatPHP(cost)} into ${topLoan.title} instead would knock down its balance from ${formatPHP(topLoan.remainingBalanceCents)} to ${formatPHP(Math.max(0, topLoan.remainingBalanceCents - cost))}.`
      : "Make sure your savings goal deposit for this cutoff is already covered first.";

    return {
      text: `${verdict} ${altNote}`,
      highlights: [
        `Safe to Spend before purchase: ${formatPHP(safe.safeToSpendCents)}`,
        `Safe to Spend after ${formatPHP(cost)}: ${formatPHP(remainingSafe)}`,
        `Next payday: ${safe.nextPayday}`,
      ],
      followUps: [
        "How should I split my 15th & 30th payday?",
        "Which loan should I pay first?",
      ],
    };
  }

  // 3. Extra payment / bonus / windfall simulation
  if (
    (q.includes("extra") ||
      q.includes("bonus") ||
      q.includes("13th") ||
      q.includes("windfall") ||
      q.includes("what if") ||
      q.includes("faster")) &&
    (mentionedAmount !== null || q.includes("pay"))
  ) {
    const isOneTimeBonus =
      q.includes("bonus") || q.includes("13th") || q.includes("windfall") || q.includes("lump");

    if (report.priorityPlan.length === 0) {
      return {
        text: "You have no active loans to accelerate right now. Direct any extra funds into your highest-priority Savings Goal or keep your credit cards below 30% utilization.",
        highlights: [
          `Liquid Cash: ${formatPHP(safe.liquidCashCents)}`,
          `Credit Cards above 30%: ${report.cardActions.length}`,
        ],
        followUps: ["Should I save or pay debt first?", "How do I fix my credit card utilization?"],
      };
    }

    if (isOneTimeBonus && mentionedAmount) {
      const top = report.priorityPlan[0];
      const topCard = report.cardActions[0];
      const highlights: string[] = [];
      let text = "";

      if (topCard && topCard.utilizationPct >= 50) {
        const cardPay = Math.min(mentionedAmount, topCard.amountToReach30PctCents);
        const leftover = mentionedAmount - cardPay;
        text = `Split your ${formatPHP(mentionedAmount)} windfall smartly: first put ${formatPHP(cardPay)} on ${topCard.name} to drop utilization from ${topCard.utilizationPct}% down to 30% (avoiding high revolving interest).`;
        if (leftover > 0) {
          text += ` Put the remaining ${formatPHP(leftover)} directly into #1 loan ${top.title}.`;
        }
        highlights.push(
          `Step 1 (Card): ${formatPHP(cardPay)} → ${topCard.name}`,
          `Step 2 (Loan): ${formatPHP(leftover)} → ${top.title}`
        );
      } else {
        const afterBalance = Math.max(0, top.remainingBalanceCents - mentionedAmount);
        const overflow = Math.max(0, mentionedAmount - top.remainingBalanceCents);
        text =
          overflow > 0 && report.priorityPlan[1]
            ? `Your ${formatPHP(mentionedAmount)} bonus completely wipes out ${top.title} (${formatPHP(top.remainingBalanceCents)}), freeing up ${formatPHP(top.monthlyAmountCents)}/mo immediately—and leaves ${formatPHP(overflow)} to jump-start ${report.priorityPlan[1].title}!`
            : `Put ${formatPHP(mentionedAmount)} straight into ${top.title}. That drops its balance from ${formatPHP(top.remainingBalanceCents)} to ${formatPHP(afterBalance)} and moves your debt-free date closer.`;
        highlights.push(
          `Target #1: ${top.title}`,
          `New Balance: ${formatPHP(afterBalance)}`,
          `Monthly Freed if Closed: ${formatPHP(top.monthlyAmountCents)}/mo`
        );
      }

      return {
        text,
        highlights,
        followUps: [
          "Which loan should I pay first?",
          "Should I save or pay debt first?",
        ],
      };
    }

    const simExtra = mentionedAmount ?? Math.max(200000, report.recommendedExtraCents);
    const sim = computeDebtAdvisor({
      loans: ctx.loans,
      bills: ctx.bills,
      accounts: ctx.accounts,
      monthlyIncomeCents: ctx.monthlyIncomeCents,
      extraMonthlyCents: simExtra,
      strategy: ctx.strategy,
      today: ctx.today,
    });

    const affordabilityNote =
      simExtra > Math.max(0, report.freeCashflowCents)
        ? `Note: ${formatPHP(simExtra)}/mo exceeds your current free cashflow (${formatPHP(Math.max(0, report.freeCashflowCents))}/mo), so you'd need to trim discretionary spending or add side income to sustain it.`
        : `This fits comfortably inside your ${formatPHP(report.freeCashflowCents)}/mo free cashflow.`;

    return {
      text: `Adding ${formatPHP(simExtra)}/mo using ${ctx.strategy === "snowball" ? "Snowball" : "Cashflow-First"} moves your debt-free date from ${sim.baselineDebtFreeDate} (${sim.baselineMonths} mos) to ${sim.acceleratedDebtFreeDate} (${sim.acceleratedMonths} mos)—saving ${sim.monthsSaved} month${sim.monthsSaved === 1 ? "" : "s"}. ${affordabilityNote}`,
      highlights: [
        `Normal Payoff: ${sim.baselineDebtFreeDate} (${sim.baselineMonths} mos)`,
        `With +${formatPHP(simExtra)}/mo: ${sim.acceleratedDebtFreeDate} (${sim.acceleratedMonths} mos)`,
        `Time Saved: ${sim.monthsSaved} month${sim.monthsSaved === 1 ? "" : "s"}`,
      ],
      followUps: [
        "Compare Snowball vs Cashflow-First",
        "How should I split my 15th & 30th payday?",
      ],
    };
  }

  // 4. Compare Snowball vs Cashflow-First OR "Which loan should I pay first?"
  if (
    q.includes("snowball") ||
    q.includes("cashflow") ||
    q.includes("avalanche") ||
    q.includes("which loan") ||
    q.includes("first") ||
    q.includes("priority") ||
    q.includes("strategy") ||
    q.includes("order") ||
    q.includes("plan")
  ) {
    if (report.priorityPlan.length === 0) {
      return {
        text: "You're currently debt-free on fixed loans! Focus on keeping credit cards paid in full every statement and growing your Emergency Fund.",
        highlights: [
          `Active Loans: 0`,
          `Liquid Cash: ${formatPHP(safe.liquidCashCents)}`,
        ],
        followUps: ["How do I fix my credit card utilization?", "Should I save or pay debt first?"],
      };
    }

    const snowball = computeDebtAdvisor({
      loans: ctx.loans,
      bills: ctx.bills,
      accounts: ctx.accounts,
      monthlyIncomeCents: ctx.monthlyIncomeCents,
      extraMonthlyCents: Math.max(ctx.extraMonthlyCents, report.recommendedExtraCents),
      strategy: "snowball",
      today: ctx.today,
    });
    const cashflow = computeDebtAdvisor({
      loans: ctx.loans,
      bills: ctx.bills,
      accounts: ctx.accounts,
      monthlyIncomeCents: ctx.monthlyIncomeCents,
      extraMonthlyCents: Math.max(ctx.extraMonthlyCents, report.recommendedExtraCents),
      strategy: "cashflow_first",
      today: ctx.today,
    });

    const recommendedMode =
      report.dtiPct >= 40 ? "Cashflow-First" : "Snowball";
    const activePlan =
      recommendedMode === "Cashflow-First" ? cashflow.priorityPlan : snowball.priorityPlan;
    const top = activePlan[0];
    const second = activePlan[1];

    const reason =
      report.dtiPct >= 40
        ? `Because your DTI is ${report.dtiPct}% (tight/high pressure), I recommend Cashflow-First: attack ${top.title} first to drop your monthly bill load by ${formatPHP(top.monthlyAmountCents)}/mo as fast as possible.`
        : `With a ${report.dtiPct}% DTI, Snowball works great: knock out ${top.title} (${formatPHP(top.remainingBalanceCents)} left) first for a fast win, then roll its ${formatPHP(top.monthlyAmountCents)}/mo into the next loan.`;

    const highlights = [
      `#1 Pay First: ${top.title} — ${formatPHP(top.remainingBalanceCents)} left (clear by ${top.projectedPayoffDate})`,
      ...(second
        ? [
            `#2 Next Up: ${second.title} — ${formatPHP(second.remainingBalanceCents)} left (clear by ${second.projectedPayoffDate})`,
          ]
        : []),
      `Snowball payoff: ${snowball.acceleratedDebtFreeDate} (${snowball.acceleratedMonths} mos) · Cashflow-First: ${cashflow.acceleratedDebtFreeDate} (${cashflow.acceleratedMonths} mos)`,
    ];

    return {
      text: reason,
      highlights,
      followUps: [
        "What if I add ₱3,000 extra per month?",
        "How should I split my 15th & 30th payday?",
        "How do I fix my credit card utilization?",
      ],
    };
  }

  // 5. Payday / 15th & 30th / Payroll split
  if (
    q.includes("payday") ||
    q.includes("15th") ||
    q.includes("30th") ||
    q.includes("salary") ||
    q.includes("payroll") ||
    q.includes("cutoff") ||
    q.includes("split")
  ) {
    const payouts = ctx.payrollProfile?.payouts ?? [];
    const perCutCount = payouts.length > 0 ? payouts.length : Math.max(1, ctx.payDays.length);
    const perCutIncome =
      payouts.length > 0
        ? payouts[0].amountCents
        : Math.round(ctx.monthlyIncomeCents / perCutCount);
    const loanShare = Math.round(report.monthlyLoanLoadCents / perCutCount);
    const billsShare = Math.round(report.monthlyBillsCents / perCutCount);
    const saveShare = Math.max(0, Math.round(report.recommendedExtraCents / perCutCount));
    const livingShare = perCutIncome - loanShare - billsShare - saveShare;

    const text =
      livingShare < 0
        ? `Heads up: your combined loans + bills (${formatPHP(loanShare + billsShare)}/cutoff) exceed a single cutoff payout of ${formatPHP(perCutIncome)}. Freeze non-essential spending, leave 100% of obligations in your Payroll wallet, and focus on closing your highest-monthly loan first.`
        : `Every payday (${ctx.payDays.join(" & ")}), immediately ring-fence ${formatPHP(loanShare + billsShare)} inside your Payroll account for loans & bills before moving anything to GCash/spending wallets. Put ${formatPHP(saveShare)} toward extra debt/savings, leaving ${formatPHP(livingShare)} safe for daily living.`;

    return {
      text,
      highlights: [
        `Cutoff Income: ${formatPHP(perCutIncome)} · Due before ${safe.nextPayday}: ${formatPHP(safe.upcomingObligationsCents)}`,
        `Reserve for Loans & Bills: ${formatPHP(loanShare + billsShare)} / cutoff`,
        `Debt Boost / Savings: ${formatPHP(saveShare)} · Daily Living: ${formatPHP(Math.max(0, livingShare))}`,
      ],
      followUps: [
        "Which loan should I pay first?",
        "Should I save or pay debt first?",
      ],
    };
  }

  // 6. Credit Cards / Utilization / Statement
  if (
    q.includes("card") ||
    q.includes("credit") ||
    q.includes("limit") ||
    q.includes("utilization") ||
    q.includes("statement")
  ) {
    const cards = ctx.accounts.filter(
      (a) => !a.isArchived && a.type === "credit_card"
    );
    if (cards.length === 0) {
      return {
        text: "You don't have any active credit cards tracked in the Cards tab yet. Add one there to monitor utilization % and next-statement projections.",
        highlights: ["Active Credit Cards: 0"],
        followUps: ["Which loan should I pay first?", "How should I split my 15th & 30th payday?"],
      };
    }

    const highlights = cards.map((card) => {
      const m = computeCardMetrics(card);
      const proj = computeNextStatementProjection(card, ctx.loans);
      return `${card.name}: ${m.utilizationPct}% used (${formatPHP(m.usedCents)} / ${formatPHP(m.limitCents)}) · Projected next statement: ${formatPHP(proj.projectedStatementCents)}`;
    });

    const topAlert = report.cardActions[0];
    const text = topAlert
      ? `${topAlert.name} is at ${topAlert.utilizationPct}% utilization—above the healthy 30% ceiling. Pay at least ${formatPHP(topAlert.amountToReach30PctCents)} before statement cut-off to protect your credit score and avoid finance charges.`
      : "All your credit cards are under the healthy 30% utilization ceiling! Keep paying full statement balances before the due day so you never pay 3% monthly finance interest.";

    return {
      text,
      highlights,
      followUps: [
        "Which loan should I pay first?",
        "Can I afford a ₱2,000 purchase?",
      ],
    };
  }

  // 7. Savings / Emergency Fund vs Debt
  if (
    q.includes("save") ||
    q.includes("saving") ||
    q.includes("emergency") ||
    q.includes("goal") ||
    q.includes("fund")
  ) {
    const goals = ctx.coachMemories.filter((m) => m.kind === "savings_goal");
    const totalSaved = goals.reduce((s, g) => s + (g.savedCents ?? 0), 0);
    const totalTarget = goals.reduce((s, g) => s + (g.targetCents ?? 0), 0);
    const starterBufferTarget = 1000000; // ₱10,000 starter emergency cushion

    const text =
      safe.liquidCashCents < starterBufferTarget && report.priorityPlan.length > 0
        ? `Build a quick ₱10,000 starter buffer first so unexpected expenses don't push you back onto credit cards. Once your liquid cash stays above ₱10,000 after bills, send 80% of extra cash to #1 loan (${report.priorityPlan[0].title}) and 20% to your Savings Goal.`
        : report.priorityPlan.length > 0
          ? `Your liquid cash (${formatPHP(safe.liquidCashCents)}) covers a starter emergency cushion. Split your ${formatPHP(report.recommendedExtraCents)}/mo boost 70% toward #1 loan (${report.priorityPlan[0].title}) and 30% toward your Savings Goal so you eliminate debt while steadily building reserves.`
          : `You're debt-free on loans—channel your ${formatPHP(Math.max(0, report.freeCashflowCents))}/mo free cashflow directly into your Savings Goals until you hit 3–6 months of living expenses.`;

    const highlights = [
      `Liquid Cash: ${formatPHP(safe.liquidCashCents)}`,
      goals.length > 0
        ? `Savings Goals (${goals.length}): ${formatPHP(totalSaved)} saved${totalTarget > 0 ? ` of ${formatPHP(totalTarget)}` : ""}`
        : "No Savings Goal saved yet — add one in Coach Memory above.",
      `Recommended Monthly Boost: ${formatPHP(report.recommendedExtraCents)}/mo`,
    ];

    return {
      text,
      highlights,
      followUps: [
        "How should I split my 15th & 30th payday?",
        "Which loan should I pay first?",
      ],
    };
  }

  // 8. Spending habits / budget leaks
  if (
    q.includes("spending") ||
    q.includes("budget") ||
    q.includes("habit") ||
    q.includes("cut") ||
    q.includes("leak") ||
    q.includes("expense")
  ) {
    const monthly = computePeriodReport(
      ctx.transactions,
      ctx.budgets,
      "monthly",
      ctx.today
    );
    const topCats = monthly.categoryBreakdown.slice(0, 3);
    const topSummary =
      topCats.length > 0
        ? `Your top spending categories this month are ${topCats.map((c) => `${c.category} (${formatPHP(c.spentCents)})`).join(", ")}.`
        : "You haven't logged expenses this month yet—use Quick Log on Home to track daily leaks.";

    const trimTarget = Math.round(monthly.totalExpenseCents * 0.15);
    const text =
      topCats.length > 0
        ? `${topSummary} Trimming just 15% (${formatPHP(trimTarget)}/mo) from ${topCats[0].category} and redirecting it to your #1 loan accelerates your debt-free timeline without feeling restrictive.`
        : topSummary;

    return {
      text,
      highlights: [
        `This Month Spending: ${formatPHP(monthly.totalExpenseCents)}`,
        `This Month Loan Payments: ${formatPHP(monthly.totalLoanPaymentsCents)}`,
        ...(topCats.length > 0
          ? [`15% Trim Opportunity: +${formatPHP(trimTarget)}/mo for debt`]
          : []),
      ],
      followUps: [
        "Which loan should I pay first?",
        "What if I add ₱2,000 extra per month?",
      ],
    };
  }

  // 9. General Executive Financial Checkup Fallback
  const topLoan = report.priorityPlan[0];
  return {
    text: `Here's your live financial snapshot: your Debt-to-Income is ${report.dtiPct}% (${report.healthGrade.replace("_", " ")}), with ${formatPHP(report.freeCashflowCents)}/mo free cashflow after loans and bills. ${
      topLoan
        ? `Focus on clearing ${topLoan.title} (${formatPHP(topLoan.remainingBalanceCents)} left) first.`
        : "You have no active fixed loans right now."
    } Try asking me about payoff order, extra payments, payday splits, credit cards, or a specific purchase amount.`,
    highlights: [
      `Safe to Spend until ${safe.nextPayday}: ${formatPHP(safe.safeToSpendCents)}`,
      `Monthly Loans + Bills: ${formatPHP(report.monthlyLoanLoadCents + report.monthlyBillsCents)}`,
      `Recommended Extra Boost: ${formatPHP(report.recommendedExtraCents)}/mo`,
    ],
    followUps: STARTER_PROMPTS.slice(0, 3),
  };
}
