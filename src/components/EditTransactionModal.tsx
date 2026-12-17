"use client";

import React, { useMemo, useState } from "react";
import { X } from "lucide-react";
import { formatPHP, parsePHPToCents } from "@/lib/finance";
import { useLedger } from "@/lib/store";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from "@/lib/types";
import type { Transaction } from "@/lib/types";
import { SpringSheet } from "./MotionPrimitives";
import { PremiumDatePicker, PremiumSelect } from "./PremiumControls";

interface EditTransactionModalProps {
  transaction: Transaction | null;
  onClose: () => void;
}

function EditTransactionForm({
  tx,
  onClose,
}: {
  tx: Transaction;
  onClose: () => void;
}) {
  const { state, today, updateTransaction } = useLedger();
  const activeAccounts = useMemo(
    () => state.accounts.filter((a) => !a.isArchived),
    [state.accounts]
  );

  const [txType, setTxType] = useState<"expense" | "income">(
    tx.type === "income" ? "income" : "expense"
  );
  const [amountStr, setAmountStr] = useState((tx.amountCents / 100).toFixed(2));
  const [category, setCategory] = useState(tx.category);
  const [accountId, setAccountId] = useState(tx.accountId);
  const [occurredOn, setOccurredOn] = useState(tx.occurredOn);
  const [note, setNote] = useState(tx.note ?? "");

  const categories = txType === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amountCents = parsePHPToCents(amountStr);
    const chosenAccount = accountId || activeAccounts[0]?.id;
    if (amountCents <= 0 || !chosenAccount) return;

    updateTransaction(tx.id, {
      type: txType,
      amountCents,
      category,
      accountId: chosenAccount,
      occurredOn,
      note: note.trim() || category,
    });
    onClose();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold tracking-tight">Edit Log Entry</h2>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-[var(--fg-muted)] hover:bg-[var(--surface-muted)]"
          aria-label="Close"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div className="grid grid-cols-2 gap-2">
          {(["expense", "income"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setTxType(t);
                setCategory(t === "income" ? "Salary" : "Food");
              }}
              className={`rounded-xl border py-2 text-xs font-medium capitalize transition-colors duration-150 ${
                txType === t
                  ? "border-[var(--fg)] bg-[var(--fg)] text-[var(--bg)]"
                  : "border-[var(--border)] text-[var(--fg-muted)]"
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-[var(--fg-muted)] mb-1">Amount (₱)</label>
            <input
              type="text"
              inputMode="decimal"
              required
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--fg-muted)] mb-1">Date</label>
            <PremiumDatePicker
              value={occurredOn}
              todayISO={today}
              ariaLabel="Entry date"
              onChange={setOccurredOn}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-[var(--fg-muted)] mb-1">Category</label>
            <PremiumSelect
              value={category}
              onChange={setCategory}
              options={categories.map((c) => ({ value: c, label: c }))}
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--fg-muted)] mb-1">Wallet / Card</label>
            <PremiumSelect
              value={accountId}
              onChange={setAccountId}
              options={activeAccounts.map((a) => ({
                value: a.id,
                label: a.name,
                sublabel: formatPHP(a.balanceCents),
              }))}
            />
          </div>
        </div>

        <div>
          <label className="block text-xs text-[var(--fg-muted)] mb-1">Note</label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Merchant or description"
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
          />
        </div>

        <button
          type="submit"
          className="w-full rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] py-2.5 text-sm font-medium"
        >
          Save Changes
        </button>
      </form>
    </div>
  );
}

export function EditTransactionModal({
  transaction,
  onClose,
}: EditTransactionModalProps) {
  return (
    <SpringSheet
      open={Boolean(transaction)}
      onClose={onClose}
      ariaLabel="Edit Log Entry"
      maxWidthClass="sm:max-w-md"
    >
      {transaction && (
        <EditTransactionForm
          key={transaction.id}
          tx={transaction}
          onClose={onClose}
        />
      )}
    </SpringSheet>
  );
}
