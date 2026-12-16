import { internalMutationGeneric, internalQueryGeneric } from "convex/server";
import type {
  DataModelFromSchemaDefinition,
  MutationBuilder,
  QueryBuilder,
} from "convex/server";
import { v } from "convex/values";
import {
  computeBillStatus,
  computeLoanSummary,
  computeSafeToSpend,
  formatPHP,
  getManilaToday,
  parseQuickLog,
} from "../src/lib/finance";
import schema from "./schema";

type DataModel = DataModelFromSchemaDefinition<typeof schema>;
const internalQuery = internalQueryGeneric as QueryBuilder<DataModel, "internal">;
const internalMutation = internalMutationGeneric as MutationBuilder<DataModel, "internal">;

export const getWidgetSummary = internalQuery({
  args: {},
  handler: async (ctx) => {
    const today = getManilaToday();
    const [rawAccounts, rawLoans, rawBills, rawSettings] = await Promise.all([
      ctx.db.query("accounts").collect(),
      ctx.db.query("loans").collect(),
      ctx.db.query("bills").collect(),
      ctx.db.query("userSettings").first(),
    ]);

    const accounts = rawAccounts.map((a) => ({ ...a, id: a._id }));
    const loans = rawLoans.map((l) => ({ ...l, id: l._id }));
    const bills = rawBills.map((b) => ({ ...b, id: b._id }));
    const payDays = rawSettings?.payDays ?? [15, 30];
    const leadDays = rawSettings?.reminderLeadDays ?? 3;

    const safe = computeSafeToSpend(accounts, loans, today, payDays, bills);

    const upcomingItems: Array<{
      title: string;
      dueDate: string;
      amountCents: number;
      status: string;
      kind: "loan" | "bill";
    }> = [];

    for (const loan of loans) {
      if (loan.status !== "active" || loan.kind === "receivable") continue;
      const s = computeLoanSummary(loan, today, leadDays);
      if (!s.nextDueDate) continue;
      upcomingItems.push({
        title: loan.title,
        dueDate: s.nextDueDate,
        amountCents: loan.monthlyAmountCents,
        status: s.dueStatus,
        kind: "loan",
      });
    }

    for (const bill of bills) {
      if (!bill.isActive) continue;
      const b = computeBillStatus(bill, today, leadDays);
      if (b.isPaidThisMonth) continue;
      upcomingItems.push({
        title: bill.title,
        dueDate: b.dueDate,
        amountCents: bill.amountCents,
        status: b.dueStatus,
        kind: "bill",
      });
    }

    upcomingItems.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const nextItem = upcomingItems[0] ?? null;

    const activeLoansCount = loans.filter(
      (l) => l.status === "active" && l.kind !== "receivable"
    ).length;

    return {
      today,
      safeToSpend: formatPHP(safe.safeToSpendCents),
      safeToSpendCents: safe.safeToSpendCents,
      liquidCash: formatPHP(safe.liquidCashCents),
      upcomingObligations: formatPHP(safe.upcomingObligationsCents),
      nextPayday: safe.nextPayday,
      activeLoansCount,
      nextDue: nextItem
        ? {
            title: nextItem.title,
            dueDate: nextItem.dueDate,
            amount: formatPHP(nextItem.amountCents),
            status: nextItem.status,
            kind: nextItem.kind,
          }
        : null,
    };
  },
});

export const logQuickTextFromMobile = internalMutation({
  args: {
    text: v.string(),
  },
  handler: async (ctx, args) => {
    const parsed = parseQuickLog(args.text);
    if (parsed.amountCents <= 0) {
      return {
        ok: false as const,
        error: "Could not find an amount. Try saying: Coffee 180 GCash",
      };
    }

    const accounts = (await ctx.db.query("accounts").collect()).filter(
      (a) => !a.isArchived
    );
    if (accounts.length === 0) {
      return {
        ok: false as const,
        error: "No wallets found yet. Add at least one wallet in Talaan first.",
      };
    }

    const matched =
      (parsed.accountHint &&
        accounts.find((a) =>
          a.name.toLowerCase().includes(parsed.accountHint!)
        )) ||
      accounts.find((a) => a.type !== "credit_card") ||
      accounts[0];

    const today = getManilaToday();
    const userId = matched.userId;

    await ctx.db.insert("transactions", {
      userId,
      type: parsed.type,
      amountCents: parsed.amountCents,
      category: parsed.category,
      accountId: matched._id,
      occurredOn: today,
      note: parsed.note,
    });

    const newBalance =
      parsed.type === "income"
        ? matched.type === "credit_card"
          ? Math.max(0, matched.balanceCents - parsed.amountCents)
          : matched.balanceCents + parsed.amountCents
        : matched.type === "credit_card"
          ? matched.balanceCents + parsed.amountCents
          : matched.balanceCents - parsed.amountCents;

    await ctx.db.patch(matched._id, { balanceCents: newBalance });

    const sign = parsed.type === "income" ? "+" : "-";
    return {
      ok: true as const,
      summary: `Logged ${sign}${formatPHP(parsed.amountCents)} for ${parsed.note} (${parsed.category}) on ${matched.name}.`,
    };
  },
});
