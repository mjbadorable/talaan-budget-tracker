import { mutationGeneric, queryGeneric } from "convex/server";
import type {
  DataModelFromSchemaDefinition,
  GenericMutationCtx,
  GenericQueryCtx,
  MutationBuilder,
  QueryBuilder,
} from "convex/server";
import { v } from "convex/values";
import { addMonthsClamped } from "../src/lib/finance";
import schema from "./schema";

type DataModel = DataModelFromSchemaDefinition<typeof schema>;
type QueryCtx = GenericQueryCtx<DataModel>;
type MutationCtx = GenericMutationCtx<DataModel>;

const query = queryGeneric as QueryBuilder<DataModel, "public">;
const mutation = mutationGeneric as MutationBuilder<DataModel, "public">;

async function requireOwnerUserId(ctx: QueryCtx | MutationCtx): Promise<string> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new Error("Unauthorized: sign in with Google to access Talaan.");
  }
  if (identity.emailVerified === false) {
    throw new Error("Unauthorized: verified email is required.");
  }
  const allowedEmail = process.env.ALLOWED_USER_EMAIL?.trim().toLowerCase();
  if (!allowedEmail) {
    throw new Error("Forbidden: ALLOWED_USER_EMAIL is not configured.");
  }
  const email = identity.email?.trim().toLowerCase();
  if (!email || email !== allowedEmail) {
    throw new Error("Forbidden: this Talaan ledger is private.");
  }
  return identity.tokenIdentifier;
}

export const getLedgerSnapshot = query({
  args: {},
  handler: async (ctx) => {
    const userId = await requireOwnerUserId(ctx);
    const [accounts, loans, loanPayments, transactions, budgets, bills, settings] =
      await Promise.all([
        ctx.db
          .query("accounts")
          .withIndex("by_user", (q) => q.eq("userId", userId))
          .collect(),
        ctx.db
          .query("loans")
          .withIndex("by_user_status", (q) => q.eq("userId", userId))
          .collect(),
        ctx.db
          .query("loanPayments")
          .withIndex("by_user_paidDate", (q) => q.eq("userId", userId))
          .collect(),
        ctx.db
          .query("transactions")
          .withIndex("by_user_date", (q) => q.eq("userId", userId))
          .collect(),
        ctx.db
          .query("budgets")
          .withIndex("by_user_period", (q) => q.eq("userId", userId))
          .collect(),
        ctx.db
          .query("bills")
          .withIndex("by_user", (q) => q.eq("userId", userId))
          .collect(),
        ctx.db
          .query("userSettings")
          .withIndex("by_user", (q) => q.eq("userId", userId))
          .unique(),
      ]);

    return { accounts, loans, loanPayments, transactions, budgets, bills, settings };
  },
});

export const addAccount = mutation({
  args: {
    name: v.string(),
    type: v.union(
      v.literal("cash"),
      v.literal("bank"),
      v.literal("ewallet"),
      v.literal("credit_card")
    ),
    balanceCents: v.number(),
    creditLimitCents: v.optional(v.number()),
    statementDay: v.optional(v.number()),
    dueDay: v.optional(v.number()),
    utilizationWarnPct: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const userId = await requireOwnerUserId(ctx);
    return ctx.db.insert("accounts", {
      userId,
      ...args,
      isArchived: false,
    });
  },
});

export const updateAccountBalance = mutation({
  args: {
    accountId: v.id("accounts"),
    balanceCents: v.number(),
  },
  handler: async (ctx, args) => {
    const userId = await requireOwnerUserId(ctx);
    const acc = await ctx.db.get(args.accountId);
    if (!acc || acc.userId !== userId) throw new Error("Account not found.");
    await ctx.db.patch(args.accountId, { balanceCents: args.balanceCents });
  },
});

export const updateAccount = mutation({
  args: {
    accountId: v.id("accounts"),
    name: v.string(),
    balanceCents: v.number(),
    creditLimitCents: v.optional(v.number()),
    statementDay: v.optional(v.number()),
    dueDay: v.optional(v.number()),
    utilizationWarnPct: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const userId = await requireOwnerUserId(ctx);
    const acc = await ctx.db.get(args.accountId);
    if (!acc || acc.userId !== userId) throw new Error("Account not found.");
    const { accountId, ...patch } = args;
    await ctx.db.patch(accountId, patch);
  },
});

export const archiveAccount = mutation({
  args: {
    accountId: v.id("accounts"),
  },
  handler: async (ctx, args) => {
    const userId = await requireOwnerUserId(ctx);
    const acc = await ctx.db.get(args.accountId);
    if (!acc || acc.userId !== userId) throw new Error("Account not found.");
    await ctx.db.patch(args.accountId, { isArchived: true });
  },
});

export const addLoan = mutation({
  args: {
    kind: v.union(
      v.literal("installment"),
      v.literal("cc_installment"),
      v.literal("receivable")
    ),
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
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await requireOwnerUserId(ctx);
    const status = args.paidTerms >= args.totalTerms ? "completed" : "active";
    return ctx.db.insert("loans", {
      userId,
      ...args,
      status,
    });
  },
});

export const updateLoan = mutation({
  args: {
    loanId: v.id("loans"),
    title: v.string(),
    counterparty: v.string(),
    monthlyAmountCents: v.number(),
    totalTerms: v.number(),
    paidTerms: v.number(),
    dueDay: v.number(),
    startDate: v.string(),
    defaultAccountId: v.optional(v.id("accounts")),
    linkedCardId: v.optional(v.id("accounts")),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await requireOwnerUserId(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan || loan.userId !== userId) throw new Error("Loan not found.");
    const { loanId, ...patch } = args;
    const status =
      patch.paidTerms >= patch.totalTerms ? "completed" : "active";
    await ctx.db.patch(loanId, {
      ...patch,
      principalCents: patch.monthlyAmountCents * patch.totalTerms,
      status,
    });
  },
});

export const deleteLoan = mutation({
  args: {
    loanId: v.id("loans"),
  },
  handler: async (ctx, args) => {
    const userId = await requireOwnerUserId(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan || loan.userId !== userId) throw new Error("Loan not found.");
    const payments = await ctx.db
      .query("loanPayments")
      .withIndex("by_loan_term", (q) => q.eq("loanId", args.loanId))
      .collect();
    for (const p of payments) {
      await ctx.db.delete(p._id);
    }
    await ctx.db.delete(args.loanId);
  },
});

export const markLoanPaid = mutation({
  args: {
    loanId: v.id("loans"),
    accountId: v.id("accounts"),
    paidDate: v.string(),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await requireOwnerUserId(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan || loan.userId !== userId) {
      throw new Error("Loan not found.");
    }
    if (loan.paidTerms >= loan.totalTerms || loan.status === "completed") {
      return { status: "already_completed" as const };
    }

    const nextTermNumber = loan.paidTerms + 1;
    const existing = await ctx.db
      .query("loanPayments")
      .withIndex("by_loan_term", (q) =>
        q.eq("loanId", args.loanId).eq("termNumber", nextTermNumber)
      )
      .unique();

    if (existing) {
      return { status: "already_paid" as const, paymentId: existing._id };
    }

    const account = await ctx.db.get(args.accountId);
    if (!account || account.userId !== userId) {
      throw new Error("Payment account not found.");
    }

    const dueDate = addMonthsClamped(loan.startDate, loan.paidTerms, loan.dueDay);
    const amountCents = loan.monthlyAmountCents;
    const isReceivable = loan.kind === "receivable";

    const txId = await ctx.db.insert("transactions", {
      userId,
      type: isReceivable ? "income" : "loan_payment",
      amountCents,
      category: isReceivable ? "Loan Repayment" : "Loans",
      accountId: args.accountId,
      loanId: args.loanId,
      occurredOn: args.paidDate,
      note:
        args.note ??
        `${loan.title} (Term ${nextTermNumber}/${loan.totalTerms})`,
    });

    const paymentId = await ctx.db.insert("loanPayments", {
      userId,
      loanId: args.loanId,
      termNumber: nextTermNumber,
      dueDate,
      paidDate: args.paidDate,
      amountCents,
      accountId: args.accountId,
      transactionId: txId,
      note: args.note,
    });

    const balanceDelta =
      account.type === "credit_card"
        ? isReceivable
          ? -amountCents
          : amountCents
        : isReceivable
          ? amountCents
          : -amountCents;

    await ctx.db.patch(args.accountId, {
      balanceCents: account.balanceCents + balanceDelta,
    });

    if (
      loan.kind === "cc_installment" &&
      loan.linkedCardId &&
      loan.linkedCardId !== args.accountId
    ) {
      const linkedCard = await ctx.db.get(loan.linkedCardId);
      if (linkedCard && linkedCard.userId === userId) {
        await ctx.db.patch(loan.linkedCardId, {
          balanceCents: Math.max(0, linkedCard.balanceCents - amountCents),
        });
      }
    }

    const newPaidTerms = nextTermNumber;
    await ctx.db.patch(args.loanId, {
      paidTerms: newPaidTerms,
      status: newPaidTerms >= loan.totalTerms ? "completed" : "active",
    });

    return { status: "paid" as const, paymentId, termNumber: nextTermNumber };
  },
});

export const undoLoanPayment = mutation({
  args: {
    paymentId: v.id("loanPayments"),
  },
  handler: async (ctx, args) => {
    const userId = await requireOwnerUserId(ctx);
    const payment = await ctx.db.get(args.paymentId);
    if (!payment || payment.userId !== userId) {
      throw new Error("Payment not found.");
    }
    const loan = await ctx.db.get(payment.loanId);
    if (!loan || loan.userId !== userId) {
      throw new Error("Loan not found.");
    }

    const account = await ctx.db.get(payment.accountId);
    const isReceivable = loan.kind === "receivable";
    if (account && account.userId === userId) {
      const reverseDelta =
        account.type === "credit_card"
          ? isReceivable
            ? payment.amountCents
            : -payment.amountCents
          : isReceivable
            ? -payment.amountCents
            : payment.amountCents;
      await ctx.db.patch(payment.accountId, {
        balanceCents: account.balanceCents + reverseDelta,
      });
    }

    if (
      loan.kind === "cc_installment" &&
      loan.linkedCardId &&
      loan.linkedCardId !== payment.accountId
    ) {
      const linkedCard = await ctx.db.get(loan.linkedCardId);
      if (linkedCard && linkedCard.userId === userId) {
        await ctx.db.patch(loan.linkedCardId, {
          balanceCents: linkedCard.balanceCents + payment.amountCents,
        });
      }
    }

    await ctx.db.delete(payment.transactionId);
    await ctx.db.delete(payment._id);
    await ctx.db.patch(loan._id, {
      paidTerms: Math.max(0, loan.paidTerms - 1),
      status: "active",
    });

    return { status: "undone" as const };
  },
});

export const logTransaction = mutation({
  args: {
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
    occurredOn: v.string(),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await requireOwnerUserId(ctx);
    const account = await ctx.db.get(args.accountId);
    if (!account || account.userId !== userId) {
      throw new Error("Account not found.");
    }

    const txId = await ctx.db.insert("transactions", {
      userId,
      ...args,
    });

    if (args.type === "expense") {
      await ctx.db.patch(args.accountId, {
        balanceCents:
          account.type === "credit_card"
            ? account.balanceCents + args.amountCents
            : account.balanceCents - args.amountCents,
      });
    } else if (args.type === "income") {
      await ctx.db.patch(args.accountId, {
        balanceCents:
          account.type === "credit_card"
            ? Math.max(0, account.balanceCents - args.amountCents)
            : account.balanceCents + args.amountCents,
      });
    } else if (args.type === "transfer" || args.type === "cc_payment") {
      await ctx.db.patch(args.accountId, {
        balanceCents: account.balanceCents - args.amountCents,
      });
      if (args.toAccountId) {
        const dest = await ctx.db.get(args.toAccountId);
        if (dest && dest.userId === userId) {
          await ctx.db.patch(args.toAccountId, {
            balanceCents:
              args.type === "cc_payment"
                ? Math.max(0, dest.balanceCents - args.amountCents)
                : dest.balanceCents + args.amountCents,
          });
        }
      }
    }

    return txId;
  },
});

export const deleteTransaction = mutation({
  args: {
    txId: v.id("transactions"),
  },
  handler: async (ctx, args) => {
    const userId = await requireOwnerUserId(ctx);
    const tx = await ctx.db.get(args.txId);
    if (!tx || tx.userId !== userId) throw new Error("Transaction not found.");
    const account = await ctx.db.get(tx.accountId);
    if (account && account.userId === userId) {
      if (tx.type === "expense") {
        await ctx.db.patch(tx.accountId, {
          balanceCents:
            account.type === "credit_card"
              ? Math.max(0, account.balanceCents - tx.amountCents)
              : account.balanceCents + tx.amountCents,
        });
      } else if (tx.type === "income") {
        await ctx.db.patch(tx.accountId, {
          balanceCents: account.balanceCents - tx.amountCents,
        });
      }
    }
    await ctx.db.delete(args.txId);
  },
});

export const upsertBudgetCap = mutation({
  args: {
    category: v.string(),
    period: v.union(v.literal("weekly"), v.literal("monthly")),
    limitCents: v.number(),
  },
  handler: async (ctx, args) => {
    const userId = await requireOwnerUserId(ctx);
    const existingList = await ctx.db
      .query("budgets")
      .withIndex("by_user_period", (q) =>
        q.eq("userId", userId).eq("period", args.period)
      )
      .collect();
    const existing = existingList.find((b) => b.category === args.category);
    if (args.limitCents <= 0) {
      if (existing) await ctx.db.delete(existing._id);
      return;
    }
    if (existing) {
      await ctx.db.patch(existing._id, { limitCents: args.limitCents });
    } else {
      await ctx.db.insert("budgets", {
        userId,
        category: args.category,
        period: args.period,
        limitCents: args.limitCents,
      });
    }
  },
});

export const updateSettings = mutation({
  args: {
    payCycle: v.union(v.literal("monthly"), v.literal("semi_monthly")),
    payDays: v.array(v.number()),
    reminderLeadDays: v.number(),
    theme: v.union(v.literal("light"), v.literal("dark"), v.literal("system")),
  },
  handler: async (ctx, args) => {
    const userId = await requireOwnerUserId(ctx);
    const existing = await ctx.db
      .query("userSettings")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .unique();
    if (existing) {
      await ctx.db.patch(existing._id, args);
    } else {
      await ctx.db.insert("userSettings", { userId, ...args });
    }
  },
});

export const addBill = mutation({
  args: {
    title: v.string(),
    category: v.string(),
    amountCents: v.number(),
    dueDay: v.number(),
    defaultAccountId: v.optional(v.id("accounts")),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await requireOwnerUserId(ctx);
    return ctx.db.insert("bills", {
      userId,
      ...args,
      isActive: true,
    });
  },
});

export const updateBill = mutation({
  args: {
    billId: v.id("bills"),
    title: v.string(),
    category: v.string(),
    amountCents: v.number(),
    dueDay: v.number(),
    defaultAccountId: v.optional(v.id("accounts")),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await requireOwnerUserId(ctx);
    const bill = await ctx.db.get(args.billId);
    if (!bill || bill.userId !== userId) throw new Error("Bill not found.");
    const { billId, ...patch } = args;
    await ctx.db.patch(billId, patch);
  },
});

export const markBillPaid = mutation({
  args: {
    billId: v.id("bills"),
    accountId: v.id("accounts"),
    paidDate: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await requireOwnerUserId(ctx);
    const bill = await ctx.db.get(args.billId);
    if (!bill || bill.userId !== userId) throw new Error("Bill not found.");
    const monthKey = args.paidDate.slice(0, 7);
    if (bill.lastPaidMonth === monthKey) {
      return { status: "already_paid" as const };
    }
    const account = await ctx.db.get(args.accountId);
    if (!account || account.userId !== userId) {
      throw new Error("Payment account not found.");
    }

    await ctx.db.insert("transactions", {
      userId,
      type: "expense",
      amountCents: bill.amountCents,
      category: bill.category,
      accountId: args.accountId,
      occurredOn: args.paidDate,
      note: `${bill.title} (${monthKey})`,
    });

    await ctx.db.patch(args.accountId, {
      balanceCents:
        account.type === "credit_card"
          ? account.balanceCents + bill.amountCents
          : account.balanceCents - bill.amountCents,
    });

    await ctx.db.patch(args.billId, { lastPaidMonth: monthKey });
    return { status: "paid" as const };
  },
});

export const deleteBill = mutation({
  args: {
    billId: v.id("bills"),
  },
  handler: async (ctx, args) => {
    const userId = await requireOwnerUserId(ctx);
    const bill = await ctx.db.get(args.billId);
    if (!bill || bill.userId !== userId) throw new Error("Bill not found.");
    await ctx.db.delete(args.billId);
  },
});
