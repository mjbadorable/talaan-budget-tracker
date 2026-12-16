"use client";

import React, { useMemo, useState } from "react";
import { X, Sparkles } from "lucide-react";
import { formatPHP, parsePHPToCents, parseQuickLog } from "@/lib/finance";
import { useLedger } from "@/lib/store";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from "@/lib/types";

interface QuickLogModalProps {
  open: boolean;
  onClose: () => void;
}

export function QuickLogModal({ open, onClose }: QuickLogModalProps) {
  const { state, today, logTransaction } = useLedger();
  const activeAccounts = useMemo(
    () => state.accounts.filter((a) => !a.isArchived),
    [state.accounts]
  );

  const [mode, setMode] = useState<"quick" | "form">("quick");
  const [quickText, setQuickText] = useState("");

  const [txType, setTxType] = useState<"expense" | "income">("expense");
  const [amountStr, setAmountStr] = useState("");
  const [category, setCategory] = useState<string>("Food");
  const [accountId, setAccountId] = useState<string>(activeAccounts[0]?.id ?? "");
  const [occurredOn, setOccurredOn] = useState(today);
  const [note, setNote] = useState("");

  const parsed = useMemo(() => {
    if (!quickText.trim()) return null;
    return parseQuickLog(quickText);
  }, [quickText]);

  const matchedAccount = useMemo(() => {
    if (!activeAccounts.length) return null;
    if (parsed?.accountHint) {
      const hit = activeAccounts.find((a) =>
        a.name.toLowerCase().includes(parsed.accountHint!)
      );
      if (hit) return hit;
    }
    return activeAccounts[0];
  }, [activeAccounts, parsed]);

  if (!open) return null;

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsed || parsed.amountCents <= 0 || !matchedAccount) return;
    logTransaction({
      type: parsed.type,
      amountCents: parsed.amountCents,
      category: parsed.category,
      accountId: matchedAccount.id,
      occurredOn: today,
      note: parsed.note,
    });
    setQuickText("");
    onClose();
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amountCents = parsePHPToCents(amountStr);
    const chosenAccount = accountId || activeAccounts[0]?.id;
    if (amountCents <= 0 || !chosenAccount) return;
    logTransaction({
      type: txType,
      amountCents,
      category,
      accountId: chosenAccount,
      occurredOn,
      note: note.trim() || category,
    });
    setAmountStr("");
    setNote("");
    onClose();
  };

  const categories = txType === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Quick Log Transaction"
    >
      <div className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold tracking-tight">Log Transaction</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--fg-muted)] hover:bg-[var(--surface-muted)] transition-colors duration-150"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1 rounded-lg bg-[var(--surface-muted)] p-1 mb-4 text-xs font-medium">
          <button
            type="button"
            onClick={() => setMode("quick")}
            className={`rounded-md py-1.5 transition-colors duration-150 ${
              mode === "quick"
                ? "bg-[var(--surface)] text-[var(--fg)] shadow-xs"
                : "text-[var(--fg-muted)]"
            }`}
          >
            Quick Type
          </button>
          <button
            type="button"
            onClick={() => setMode("form")}
            className={`rounded-md py-1.5 transition-colors duration-150 ${
              mode === "form"
                ? "bg-[var(--surface)] text-[var(--fg)] shadow-xs"
                : "text-[var(--fg-muted)]"
            }`}
          >
            Full Form
          </button>
        </div>

        {activeAccounts.length === 0 ? (
          <p className="text-sm text-[var(--fg-muted)] py-4">
            Add at least one wallet or card in the <strong>Cards</strong> tab before logging a transaction.
          </p>
        ) : mode === "quick" ? (
          <form onSubmit={handleQuickSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1.5">
                Type naturally (amount + item + wallet)
              </label>
              <input
                type="text"
                autoFocus
                value={quickText}
                onChange={(e) => setQuickText(e.target.value)}
                placeholder="e.g. Jollibee 245 GCash or Salary 28000 BPI"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--fg)]/20"
              />
            </div>

            {parsed && parsed.amountCents > 0 && matchedAccount && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 font-medium text-[var(--fg-muted)]">
                    <Sparkles className="h-3.5 w-3.5" /> Parsed preview
                  </span>
                  <span
                    className={`font-semibold tabular-nums ${
                      parsed.type === "income" ? "text-emerald-600 dark:text-emerald-400" : ""
                    }`}
                  >
                    {parsed.type === "income" ? "+" : "-"}
                    {formatPHP(parsed.amountCents)}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <span className="rounded-md bg-[var(--surface)] px-2 py-0.5 border border-[var(--border)]">
                    {parsed.category}
                  </span>
                  <span className="rounded-md bg-[var(--surface)] px-2 py-0.5 border border-[var(--border)]">
                    {matchedAccount.name}
                  </span>
                  <span className="rounded-md bg-[var(--surface)] px-2 py-0.5 border border-[var(--border)] truncate max-w-[180px]">
                    {parsed.note}
                  </span>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={!parsed || parsed.amountCents <= 0}
              className="w-full rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] py-2.5 text-sm font-medium disabled:opacity-40 transition-opacity duration-150"
            >
              Save Entry
            </button>
          </form>
        ) : (
          <form onSubmit={handleFormSubmit} className="space-y-3">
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
                  placeholder="250.00"
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--fg-muted)] mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={occurredOn}
                  onChange={(e) => setOccurredOn(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[var(--fg-muted)] mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-[var(--fg-muted)] mb-1">Wallet / Card</label>
                <select
                  value={accountId || activeAccounts[0]?.id}
                  onChange={(e) => setAccountId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
                >
                  {activeAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs text-[var(--fg-muted)] mb-1">Note</label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Optional note"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] py-2.5 text-sm font-medium"
            >
              Log {txType === "income" ? "Income" : "Expense"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
