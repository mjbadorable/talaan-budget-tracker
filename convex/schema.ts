import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  accounts: defineTable({
    userId: v.string(),
    name: v.string(),
    type: v.union(
      v.literal("cash"),
      v.literal("bank"),
      v.literal("payroll"),
      v.literal("ewallet"),
      v.literal("credit_card")
    ),
    /** Integer centavos. For credit_card, current balance USED/owed. */
    balanceCents: v.number(),
    creditLimitCents: v.optional(v.number()),
    statementDay: v.optional(v.number()),
    dueDay: v.optional(v.number()),
    utilizationWarnPct: v.optional(v.number()),
    isArchived: v.boolean(),
  }).index("by_user", ["userId"]),

  loans: defineTable({
    userId: v.string(),
    kind: v.union(
      v.literal("installment"),
      v.literal("cc_installment"),
      v.literal("receivable")
    ),
    category: v.optional(v.string()),
    title: v.string(),
    counterparty: v.string(),
    principalCents: v.number(),
    monthlyAmountCents: v.number(),
    totalTerms: v.number(),
    paidTerms: v.number(),
    dueDay: v.number(),
    startDate: v.string(),
    defaultAccountId: v.optional(v.id("accounts")),
    linkedCardId: v.optional(v.id("accounts")),
    status: v.union(
      v.literal("active"),
      v.literal("completed"),
      v.literal("archived")
    ),
    note: v.optional(v.string()),
  }).index("by_user_status", ["userId", "status"]),

  loanPayments: defineTable({
    userId: v.string(),
    loanId: v.id("loans"),
    termNumber: v.number(),
    dueDate: v.string(),
    paidDate: v.string(),
    amountCents: v.number(),
    accountId: v.id("accounts"),
    transactionId: v.id("transactions"),
    note: v.optional(v.string()),
  })
    .index("by_loan_term", ["loanId", "termNumber"])
    .index("by_user_paidDate", ["userId", "paidDate"]),

  transactions: defineTable({
    userId: v.string(),
    type: v.union(
      v.literal("expense"),
      v.literal("income"),
      v.literal("transfer"),
      v.literal("loan_payment"),
      v.literal("cc_payment")
    ),
    amountCents: v.number(),
    category: v.string(),
    accountId: v.id("accounts"),
    toAccountId: v.optional(v.id("accounts")),
    loanId: v.optional(v.id("loans")),
    occurredOn: v.string(),
    note: v.optional(v.string()),
  })
    .index("by_user_date", ["userId", "occurredOn"])
    .index("by_account", ["accountId"]),

  budgets: defineTable({
    userId: v.string(),
    category: v.string(),
    period: v.union(v.literal("weekly"), v.literal("monthly")),
    limitCents: v.number(),
  }).index("by_user_period", ["userId", "period"]),

  bills: defineTable({
    userId: v.string(),
    title: v.string(),
    category: v.string(),
    amountCents: v.number(),
    dueDay: v.number(),
    defaultAccountId: v.optional(v.id("accounts")),
    lastPaidMonth: v.optional(v.string()),
    isActive: v.boolean(),
    note: v.optional(v.string()),
  }).index("by_user", ["userId"]),

  userSettings: defineTable({
    userId: v.string(),
    payCycle: v.union(v.literal("monthly"), v.literal("semi_monthly")),
    payDays: v.array(v.number()),
    reminderLeadDays: v.number(),
    theme: v.union(v.literal("light"), v.literal("dark"), v.literal("system")),
  }).index("by_user", ["userId"]),

  sessions: defineTable({
    userId: v.string(),
    email: v.string(),
    tokenHash: v.string(),
    createdAt: v.number(),
    revokedAt: v.optional(v.number()),
  }).index("by_tokenHash", ["tokenHash"]),

  payrollProfiles: defineTable({
    userId: v.string(),
    label: v.string(),
    grossPayCents: v.number(),
    totalDeductionsCents: v.number(),
    netPayCents: v.number(),
    deductions: v.array(
      v.object({
        label: v.string(),
        amountCents: v.number(),
      })
    ),
    payouts: v.array(
      v.object({
        label: v.string(),
        payDay: v.number(),
        amountCents: v.number(),
      })
    ),
    defaultDepositAccountId: v.optional(v.id("accounts")),
    updatedAt: v.string(),
  }).index("by_user", ["userId"]),

  coachMemories: defineTable({
    userId: v.string(),
    kind: v.union(
      v.literal("savings_goal"),
      v.literal("rule"),
      v.literal("note")
    ),
    title: v.string(),
    targetCents: v.optional(v.number()),
    savedCents: v.optional(v.number()),
    createdAt: v.string(),
  }).index("by_user", ["userId"]),
});
