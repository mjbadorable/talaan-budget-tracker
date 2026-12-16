import { internalActionGeneric, internalQueryGeneric } from "convex/server";
import type {
  ActionBuilder,
  DataModelFromSchemaDefinition,
  QueryBuilder,
} from "convex/server";
import { internal } from "./_generated/api";
import {
  computeBillStatus,
  computeLoanSummary,
  formatPHP,
  getManilaToday,
} from "../src/lib/finance";
import schema from "./schema";

type DataModel = DataModelFromSchemaDefinition<typeof schema>;
const internalQuery = internalQueryGeneric as QueryBuilder<DataModel, "internal">;
const internalAction = internalActionGeneric as ActionBuilder<DataModel, "internal">;

export const getDueAlertsDigest = internalQuery({
  args: {},
  handler: async (ctx) => {
    const today = getManilaToday();
    const [loans, bills] = await Promise.all([
      ctx.db.query("loans").collect(),
      ctx.db.query("bills").collect(),
    ]);

    const alerts: string[] = [];

    for (const loan of loans) {
      if (loan.status !== "active" || loan.kind === "receivable") continue;
      const summary = computeLoanSummary(
        { ...loan, id: loan._id },
        today,
        3
      );
      if (summary.dueStatus === "overdue" || summary.dueStatus === "due_soon") {
        const tag = summary.dueStatus === "overdue" ? "OVERDUE" : `Due ${summary.nextDueDate}`;
        alerts.push(
          `• [Loan] ${loan.title} (${loan.counterparty}) — ${formatPHP(loan.monthlyAmountCents)} (${tag})`
        );
      }
    }

    for (const bill of bills) {
      if (!bill.isActive) continue;
      const status = computeBillStatus({ ...bill, id: bill._id }, today, 3);
      if (status.dueStatus === "overdue" || status.dueStatus === "due_soon") {
        const tag = status.dueStatus === "overdue" ? "OVERDUE" : `Due ${status.dueDate}`;
        alerts.push(
          `• [Bill] ${bill.title} — ${formatPHP(bill.amountCents)} (${tag})`
        );
      }
    }

    return { today, alerts };
  },
});

export const sendDailyDueReminders = internalAction({
  args: {},
  handler: async (
    ctx
  ): Promise<{
    sent: boolean;
    count: number;
    channel?: string;
    reason?: string;
  }> => {
    const digest: { today: string; alerts: string[] } = await ctx.runQuery(
      internal.reminders.getDueAlertsDigest,
      {}
    );
    if (digest.alerts.length === 0) return { sent: false, count: 0 };

    const message = [
      `Talaan Due-Date Reminder (${digest.today})`,
      "",
      ...digest.alerts,
    ].join("\n");

    const webhookUrl = process.env.REMINDER_WEBHOOK_URL?.trim();
    if (webhookUrl) {
      await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: message, text: message }),
      });
      return { sent: true, channel: "webhook", count: digest.alerts.length };
    }

    return { sent: false, reason: "REMINDER_WEBHOOK_URL not configured", count: digest.alerts.length };
  },
});
