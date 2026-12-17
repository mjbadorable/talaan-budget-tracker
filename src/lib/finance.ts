import type {
  Account,
  BudgetCap,
  BudgetPeriod,
  Loan,
  RecurringBill,
  Transaction,
  TransactionType,
} from "./types";

/**
 * Parse a PHP currency string into integer centavos without floating-point drift.
 */
export function parsePHPToCents(raw: string): number {
  const cleaned = raw.replace(/[₱,\s]/g, "").trim();
  if (!cleaned) return 0;
  const match = /^(-?)(\d+)(?:\.(\d*))?$/.exec(cleaned);
  if (!match) return 0;
  const sign = match[1] === "-" ? -1 : 1;
  const whole = Number.parseInt(match[2], 10);
  const fracRaw = (match[3] ?? "").padEnd(2, "0").slice(0, 2);
  const frac = Number.parseInt(fracRaw || "0", 10);
  return sign * (whole * 100 + frac);
}

/**
 * Format integer centavos into a localized PHP string (e.g., ₱1,250.50).
 */
export function formatPHP(cents: number): string {
  const negative = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const pesos = Math.floor(abs / 100);
  const centavos = String(abs % 100).padStart(2, "0");
  const formattedPesos = pesos.toLocaleString("en-PH");
  return `${negative ? "-" : ""}₱${formattedPesos}.${centavos}`;
}

export function getManilaToday(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

export function daysInMonth(year: number, month1To12: number): number {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
}

export function parseISODate(iso: string): { year: number; month: number; day: number } {
  const [y, m, d] = iso.split("-").map((n) => Number.parseInt(n, 10));
  return { year: y, month: m, day: d };
}

export function toISODate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * Add N months to a YYYY-MM-DD start date and clamp to `dueDay` (e.g., 31 -> Feb 28/29).
 */
export function addMonthsClamped(
  startDate: string,
  monthsToAdd: number,
  dueDay: number
): string {
  const { year, month } = parseISODate(startDate);
  const totalMonths = year * 12 + (month - 1) + monthsToAdd;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12) + 1;
  const maxDay = daysInMonth(targetYear, targetMonth);
  const clampedDay = Math.max(1, Math.min(dueDay, maxDay));
  return toISODate(targetYear, targetMonth, clampedDay);
}

export function diffDays(fromISO: string, toISO: string): number {
  const a = parseISODate(fromISO);
  const b = parseISODate(toISO);
  const utcA = Date.UTC(a.year, a.month - 1, a.day);
  const utcB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((utcB - utcA) / 86_400_000);
}

export function addDays(iso: string, delta: number): string {
  const { year, month, day } = parseISODate(iso);
  const dt = new Date(Date.UTC(year, month - 1, day + delta));
  return toISODate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/**
 * Return the next upcoming payday (YYYY-MM-DD) strictly on or after `today`.
 */
export function getNextPayday(today: string, payDays: number[]): string {
  const sorted = [...payDays].filter((d) => d >= 1 && d <= 31).sort((a, b) => a - b);
  const days = sorted.length > 0 ? sorted : [15, 30];
  const { year, month } = parseISODate(today);

  for (let offset = 0; offset <= 2; offset++) {
    const totalMonths = year * 12 + (month - 1) + offset;
    const y = Math.floor(totalMonths / 12);
    const m = (totalMonths % 12) + 1;
    const maxDay = daysInMonth(y, m);
    for (const rawDay of days) {
      const candidate = toISODate(y, m, Math.min(rawDay, maxDay));
      if (candidate >= today) {
        return candidate;
      }
    }
  }
  return addDays(today, 15);
}

export type DueStatus = "paid" | "overdue" | "due_soon" | "upcoming";

export function getDueStatus(
  dueDate: string,
  today: string,
  leadDays = 3
): Exclude<DueStatus, "paid"> {
  const daysUntil = diffDays(today, dueDate);
  if (daysUntil < 0) return "overdue";
  if (daysUntil <= leadDays) return "due_soon";
  return "upcoming";
}

export interface LoanSummary {
  remainingTerms: number;
  totalPayableCents: number;
  totalPaidCents: number;
  remainingBalanceCents: number;
  progressPct: number;
  nextDueDate: string | null;
  payoffDate: string;
  dueStatus: DueStatus;
  daysUntilDue: number | null;
  isCompleted: boolean;
}

export function computeLoanSummary(
  loan: Loan,
  today: string,
  leadDays = 3
): LoanSummary {
  const totalTerms = Math.max(1, loan.totalTerms);
  const paidTerms = Math.max(0, Math.min(loan.paidTerms, totalTerms));
  const remainingTerms = totalTerms - paidTerms;
  const totalPayableCents = loan.monthlyAmountCents * totalTerms;
  const totalPaidCents = loan.monthlyAmountCents * paidTerms;
  const remainingBalanceCents = loan.monthlyAmountCents * remainingTerms;
  const progressPct = Math.round((paidTerms / totalTerms) * 100);
  const isCompleted = remainingTerms === 0 || loan.status === "completed";
  const payoffDate = addMonthsClamped(loan.startDate, totalTerms - 1, loan.dueDay);

  if (isCompleted) {
    return {
      remainingTerms: 0,
      totalPayableCents,
      totalPaidCents,
      remainingBalanceCents: 0,
      progressPct: 100,
      nextDueDate: null,
      payoffDate,
      dueStatus: "paid",
      daysUntilDue: null,
      isCompleted: true,
    };
  }

  const nextDueDate = addMonthsClamped(loan.startDate, paidTerms, loan.dueDay);
  const daysUntilDue = diffDays(today, nextDueDate);
  const dueStatus = getDueStatus(nextDueDate, today, leadDays);

  return {
    remainingTerms,
    totalPayableCents,
    totalPaidCents,
    remainingBalanceCents,
    progressPct,
    nextDueDate,
    payoffDate,
    dueStatus,
    daysUntilDue,
    isCompleted: false,
  };
}

export interface LoanScheduleSlot {
  termNumber: number;
  dueDate: string;
  amountCents: number;
  status: DueStatus;
}

export function generateLoanSchedule(
  loan: Loan,
  today: string,
  leadDays = 3
): LoanScheduleSlot[] {
  const slots: LoanScheduleSlot[] = [];
  for (let idx = 0; idx < loan.totalTerms; idx++) {
    const termNumber = idx + 1;
    const dueDate = addMonthsClamped(loan.startDate, idx, loan.dueDay);
    const status: DueStatus =
      termNumber <= loan.paidTerms ? "paid" : getDueStatus(dueDate, today, leadDays);
    slots.push({
      termNumber,
      dueDate,
      amountCents: loan.monthlyAmountCents,
      status,
    });
  }
  return slots;
}

export interface CardMetrics {
  limitCents: number;
  usedCents: number;
  availableLimitCents: number;
  utilizationPct: number;
  health: "healthy" | "warning" | "danger";
}

export function computeCardMetrics(account: Account): CardMetrics {
  const limitCents = Math.max(0, account.creditLimitCents ?? 0);
  const usedCents = Math.max(0, account.balanceCents);
  const availableLimitCents = Math.max(0, limitCents - usedCents);
  const utilizationPct =
    limitCents > 0 ? Math.round((usedCents / limitCents) * 100) : 0;
  const warnPct = account.utilizationWarnPct ?? 30;
  const health: CardMetrics["health"] =
    utilizationPct >= 75
      ? "danger"
      : utilizationPct >= warnPct
        ? "warning"
        : "healthy";

  return {
    limitCents,
    usedCents,
    availableLimitCents,
    utilizationPct,
    health,
  };
}

export interface StatementProjection {
  currentUsedCents: number;
  linkedInstallmentsMonthlyCents: number;
  projectedStatementCents: number;
  linkedCount: number;
}

export function computeNextStatementProjection(
  card: Account,
  loans: Loan[]
): StatementProjection {
  const linked = loans.filter(
    (l) =>
      l.status === "active" &&
      l.kind === "cc_installment" &&
      l.linkedCardId === card.id
  );
  const linkedInstallmentsMonthlyCents = linked.reduce(
    (sum, l) => sum + l.monthlyAmountCents,
    0
  );
  const currentUsedCents = Math.max(0, card.balanceCents);
  return {
    currentUsedCents,
    linkedInstallmentsMonthlyCents,
    projectedStatementCents: currentUsedCents + linkedInstallmentsMonthlyCents,
    linkedCount: linked.length,
  };
}

export interface MonthlyTrendPoint {
  monthKey: string;
  label: string;
  incomeCents: number;
  expenseCents: number;
  loanCents: number;
}

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export function computeSixMonthTrend(
  transactions: Transaction[],
  anchorISO: string
): MonthlyTrendPoint[] {
  const { year, month } = parseISODate(anchorISO);
  const points: MonthlyTrendPoint[] = [];

  for (let offset = -5; offset <= 0; offset++) {
    const totalMonths = year * 12 + (month - 1) + offset;
    const y = Math.floor(totalMonths / 12);
    const m = (totalMonths % 12) + 1;
    const monthKey = `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}`;
    let incomeCents = 0;
    let expenseCents = 0;
    let loanCents = 0;
    for (const tx of transactions) {
      if (!tx.occurredOn.startsWith(monthKey)) continue;
      if (tx.type === "income") incomeCents += tx.amountCents;
      else if (tx.type === "expense") expenseCents += tx.amountCents;
      else if (tx.type === "loan_payment") loanCents += tx.amountCents;
    }
    points.push({
      monthKey,
      label: SHORT_MONTHS[m - 1] ?? monthKey,
      incomeCents,
      expenseCents,
      loanCents,
    });
  }
  return points;
}

export interface BillStatusSummary {
  dueDate: string;
  isPaidThisMonth: boolean;
  dueStatus: DueStatus;
  daysUntilDue: number;
}

export function computeBillStatus(
  bill: RecurringBill,
  today: string,
  leadDays = 3
): BillStatusSummary {
  const { year, month } = parseISODate(today);
  const currentMonth = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
  const maxDay = daysInMonth(year, month);
  const dueDate = toISODate(year, month, Math.min(Math.max(1, bill.dueDay), maxDay));
  const isPaidThisMonth = bill.lastPaidMonth === currentMonth;
  const daysUntilDue = diffDays(today, dueDate);
  const dueStatus: DueStatus = isPaidThisMonth
    ? "paid"
    : getDueStatus(dueDate, today, leadDays);
  return { dueDate, isPaidThisMonth, dueStatus, daysUntilDue };
}

export interface SafeToSpendResult {
  liquidCashCents: number;
  upcomingObligationsCents: number;
  safeToSpendCents: number;
  nextPayday: string;
  upcomingLoans: Array<{ loan: Loan; dueDate: string; dueStatus: DueStatus }>;
  upcomingBills: Array<{ bill: RecurringBill; dueDate: string; dueStatus: DueStatus }>;
}

export function computeSafeToSpend(
  accounts: Account[],
  loans: Loan[],
  today: string,
  payDays: number[],
  bills: RecurringBill[] = []
): SafeToSpendResult {
  const nextPayday = getNextPayday(today, payDays);

  const liquidCashCents = accounts
    .filter((a) => !a.isArchived && a.type !== "credit_card")
    .reduce((sum, a) => sum + a.balanceCents, 0);

  const upcomingLoans: SafeToSpendResult["upcomingLoans"] = [];
  const upcomingBills: SafeToSpendResult["upcomingBills"] = [];
  let upcomingObligationsCents = 0;

  for (const loan of loans) {
    if (loan.status !== "active" || loan.kind === "receivable") continue;
    const summary = computeLoanSummary(loan, today);
    if (!summary.nextDueDate) continue;
    if (summary.nextDueDate <= nextPayday) {
      upcomingObligationsCents += loan.monthlyAmountCents;
      upcomingLoans.push({
        loan,
        dueDate: summary.nextDueDate,
        dueStatus: summary.dueStatus,
      });
    }
  }

  for (const bill of bills) {
    if (!bill.isActive) continue;
    const status = computeBillStatus(bill, today);
    if (status.isPaidThisMonth) continue;
    if (status.dueDate <= nextPayday) {
      upcomingObligationsCents += bill.amountCents;
      upcomingBills.push({
        bill,
        dueDate: status.dueDate,
        dueStatus: status.dueStatus,
      });
    }
  }

  upcomingLoans.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  upcomingBills.sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  return {
    liquidCashCents,
    upcomingObligationsCents,
    safeToSpendCents: liquidCashCents - upcomingObligationsCents,
    nextPayday,
    upcomingLoans,
    upcomingBills,
  };
}

export interface ParsedQuickLog {
  type: Extract<TransactionType, "expense" | "income">;
  amountCents: number;
  note: string;
  category: string;
  accountHint: string | null;
}

const ACCOUNT_HINTS = [
  "gcash",
  "maya",
  "gotyme",
  "bpi",
  "bdo",
  "unionbank",
  "ub",
  "metrobank",
  "seabank",
  "cash",
  "visa",
  "mastercard",
  "card",
];

const CATEGORY_RULES: Array<{ category: string; keywords: string[] }> = [
  {
    category: "Food",
    keywords: [
      "jollibee",
      "mcdo",
      "starbucks",
      "coffee",
      "lunch",
      "dinner",
      "breakfast",
      "merienda",
      "food",
      "kape",
      "milk tea",
      "grabfood",
      "foodpanda",
      "restaurant",
      "snacks",
    ],
  },
  {
    category: "Transport",
    keywords: ["grab", "angkas", "joyride", "jeep", "gas", "fuel", "toll", "parking", "fare", "taxi", "mrt", "lrt"],
  },
  {
    category: "Groceries",
    keywords: ["grocery", "groceries", "supermarket", "puregold", "sm hyper", "landers", "s&r", "palengke"],
  },
  {
    category: "Bills & Utilities",
    keywords: ["meralco", "water", "maynilad", "pldt", "globe", "smart", "converge", "wifi", "internet", "rent", "electric"],
  },
  {
    category: "Shopping",
    keywords: ["shopee", "lazada", "uniqlo", "mall", "clothes", "shoes", "gadget"],
  },
  {
    category: "Health",
    keywords: ["mercury", "watsons", "medicine", "doctor", "gym", "pharmacy", "vitamins"],
  },
  {
    category: "Subscriptions",
    keywords: ["netflix", "spotify", "youtube", "icloud", "chatgpt", "claude", "canva"],
  },
];

const INCOME_KEYWORDS = ["salary", "sahod", "sweldo", "freelance", "bonus", "income", "payout", "repayment"];

export function parseQuickLog(input: string): ParsedQuickLog {
  const trimmed = input.trim();
  const tokens = trimmed.split(/\s+/).filter(Boolean);

  let amountCents = 0;
  let amountTokenIndex = -1;
  for (let i = 0; i < tokens.length; i++) {
    const clean = tokens[i].replace(/^₱/, "");
    if (/^\d[\d,]*(?:\.\d{1,2})?$/.test(clean)) {
      amountCents = parsePHPToCents(clean);
      amountTokenIndex = i;
      break;
    }
  }

  let accountHint: string | null = null;
  let accountTokenIndex = -1;
  for (let i = tokens.length - 1; i >= 0; i--) {
    if (i === amountTokenIndex) continue;
    const lower = tokens[i].toLowerCase();
    if (ACCOUNT_HINTS.includes(lower)) {
      accountHint = lower;
      accountTokenIndex = i;
      break;
    }
  }

  const noteTokens = tokens.filter(
    (_, idx) => idx !== amountTokenIndex && idx !== accountTokenIndex
  );
  const note = noteTokens.join(" ").trim() || trimmed;
  const lowerAll = trimmed.toLowerCase();

  const isIncome = INCOME_KEYWORDS.some((kw) => lowerAll.includes(kw));
  let category = isIncome ? "Salary" : "Other";
  if (!isIncome) {
    for (const rule of CATEGORY_RULES) {
      if (rule.keywords.some((kw) => lowerAll.includes(kw))) {
        category = rule.category;
        break;
      }
    }
  }

  return {
    type: isIncome ? "income" : "expense",
    amountCents,
    note,
    category,
    accountHint,
  };
}

export function getWeekRange(anchorISO: string): { start: string; end: string } {
  const { year, month, day } = parseISODate(anchorISO);
  const dt = new Date(Date.UTC(year, month - 1, day));
  const dow = dt.getUTCDay(); // 0=Sun..6=Sat
  const diffToMonday = dow === 0 ? -6 : 1 - dow;
  const start = addDays(anchorISO, diffToMonday);
  const end = addDays(start, 6);
  return { start, end };
}

export function getMonthRange(anchorISO: string): { start: string; end: string } {
  const { year, month } = parseISODate(anchorISO);
  const maxDay = daysInMonth(year, month);
  return {
    start: toISODate(year, month, 1),
    end: toISODate(year, month, maxDay),
  };
}

export interface CategoryBreakdownItem {
  category: string;
  spentCents: number;
  limitCents: number | null;
  pctOfLimit: number | null;
}

export interface PeriodReport {
  period: BudgetPeriod;
  start: string;
  end: string;
  totalIncomeCents: number;
  totalExpenseCents: number;
  totalLoanPaymentsCents: number;
  netCashflowCents: number;
  previousExpenseCents: number;
  expenseDeltaPct: number | null;
  categoryBreakdown: CategoryBreakdownItem[];
}

export function computePeriodReport(
  transactions: Transaction[],
  budgets: BudgetCap[],
  period: BudgetPeriod,
  anchorISO: string
): PeriodReport {
  const current =
    period === "weekly" ? getWeekRange(anchorISO) : getMonthRange(anchorISO);
  const prevAnchor =
    period === "weekly"
      ? addDays(current.start, -1)
      : addDays(current.start, -1);
  const previous =
    period === "weekly" ? getWeekRange(prevAnchor) : getMonthRange(prevAnchor);

  let totalIncomeCents = 0;
  let totalExpenseCents = 0;
  let totalLoanPaymentsCents = 0;
  const categoryTotals = new Map<string, number>();

  for (const tx of transactions) {
    if (tx.occurredOn < current.start || tx.occurredOn > current.end) continue;
    if (tx.type === "income") {
      totalIncomeCents += tx.amountCents;
    } else if (tx.type === "expense") {
      totalExpenseCents += tx.amountCents;
      categoryTotals.set(
        tx.category,
        (categoryTotals.get(tx.category) ?? 0) + tx.amountCents
      );
    } else if (tx.type === "loan_payment") {
      totalLoanPaymentsCents += tx.amountCents;
    }
  }

  let previousExpenseCents = 0;
  for (const tx of transactions) {
    if (tx.occurredOn < previous.start || tx.occurredOn > previous.end) continue;
    if (tx.type === "expense") {
      previousExpenseCents += tx.amountCents;
    }
  }

  const expenseDeltaPct =
    previousExpenseCents > 0
      ? Math.round(
          ((totalExpenseCents - previousExpenseCents) / previousExpenseCents) *
            100
        )
      : null;

  const capByCategory = new Map<string, number>();
  for (const b of budgets) {
    if (b.period === period) {
      capByCategory.set(b.category, b.limitCents);
    }
  }

  const allCategories = new Set<string>([
    ...categoryTotals.keys(),
    ...capByCategory.keys(),
  ]);

  const categoryBreakdown: CategoryBreakdownItem[] = Array.from(allCategories)
    .map((category) => {
      const spentCents = categoryTotals.get(category) ?? 0;
      const limitCents = capByCategory.get(category) ?? null;
      const pctOfLimit =
        limitCents && limitCents > 0
          ? Math.round((spentCents / limitCents) * 100)
          : null;
      return { category, spentCents, limitCents, pctOfLimit };
    })
    .sort((a, b) => b.spentCents - a.spentCents);

  return {
    period,
    start: current.start,
    end: current.end,
    totalIncomeCents,
    totalExpenseCents,
    totalLoanPaymentsCents,
    netCashflowCents: totalIncomeCents - totalExpenseCents - totalLoanPaymentsCents,
    previousExpenseCents,
    expenseDeltaPct,
    categoryBreakdown,
  };
}

function escapeCSVCell(raw: string): string {
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function exportTransactionsCSV(
  transactions: Transaction[],
  accountNamesById: Record<string, string>
): string {
  const header = ["Date", "Type", "Category", "Account", "Amount (PHP)", "Note"];
  const rows = [...transactions]
    .sort((a, b) => b.occurredOn.localeCompare(a.occurredOn))
    .map((tx) => [
      escapeCSVCell(tx.occurredOn),
      escapeCSVCell(tx.type),
      escapeCSVCell(tx.category),
      escapeCSVCell(accountNamesById[tx.accountId] ?? tx.accountId),
      escapeCSVCell((tx.amountCents / 100).toFixed(2)),
      escapeCSVCell(tx.note ?? ""),
    ]);
  return [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
}

function formatICSDate(iso: string): string {
  return iso.replace(/-/g, "");
}

function escapeICSText(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}

export function generateCalendarICS(
  loans: Loan[],
  accounts: Account[] = [],
  bills: RecurringBill[] = []
): string {
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Talaan//Personal Loan & Budget Tracker//EN",
    "CALSCALE:GREGORIAN",
  ];

  const today = getManilaToday();

  for (const loan of loans) {
    if (loan.status !== "active") continue;
    const summary = computeLoanSummary(loan, today);
    if (!summary.nextDueDate) continue;
    const start = formatICSDate(summary.nextDueDate);
    const end = formatICSDate(addDays(summary.nextDueDate, 1));
    const prefix = loan.kind === "receivable" ? "Receivable Due" : "Loan Due";
    lines.push(
      "BEGIN:VEVENT",
      `UID:talaan-loan-${loan.id}-term-${loan.paidTerms + 1}@talaan.local`,
      `DTSTART;VALUE=DATE:${start}`,
      `DTEND;VALUE=DATE:${end}`,
      `SUMMARY:${escapeICSText(`${prefix}: ${loan.title}`)}`,
      `DESCRIPTION:${escapeICSText(
        `${loan.counterparty} — Term ${loan.paidTerms + 1}/${loan.totalTerms} (${formatPHP(loan.monthlyAmountCents)})`
      )}`,
      "END:VEVENT"
    );
  }

  const { year, month } = parseISODate(today);
  for (const acc of accounts) {
    if (acc.isArchived || acc.type !== "credit_card" || !acc.dueDay) continue;
    const maxDay = daysInMonth(year, month);
    const dueISO = toISODate(year, month, Math.min(acc.dueDay, maxDay));
    lines.push(
      "BEGIN:VEVENT",
      `UID:talaan-cc-${acc.id}-${year}-${month}@talaan.local`,
      `DTSTART;VALUE=DATE:${formatICSDate(dueISO)}`,
      `DTEND;VALUE=DATE:${formatICSDate(addDays(dueISO, 1))}`,
      `SUMMARY:${escapeICSText(`Credit Card Due: ${acc.name}`)}`,
      `DESCRIPTION:${escapeICSText(`Current Balance: ${formatPHP(acc.balanceCents)}`)}`,
      "END:VEVENT"
    );
  }

  for (const bill of bills) {
    if (!bill.isActive) continue;
    const status = computeBillStatus(bill, today);
    if (status.isPaidThisMonth) continue;
    lines.push(
      "BEGIN:VEVENT",
      `UID:talaan-bill-${bill.id}-${year}-${month}@talaan.local`,
      `DTSTART;VALUE=DATE:${formatICSDate(status.dueDate)}`,
      `DTEND;VALUE=DATE:${formatICSDate(addDays(status.dueDate, 1))}`,
      `SUMMARY:${escapeICSText(`Bill Due: ${bill.title}`)}`,
      `DESCRIPTION:${escapeICSText(`${bill.category} — ${formatPHP(bill.amountCents)}`)}`,
      "END:VEVENT"
    );
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}
