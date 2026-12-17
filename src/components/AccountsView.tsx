"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Briefcase,
  CreditCard,
  Landmark,
  Pencil,
  Plus,
  Smartphone,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import {
  computeCardMetrics,
  computeNextStatementProjection,
  formatPHP,
  parsePHPToCents,
} from "@/lib/finance";
import { useLedger } from "@/lib/store";
import type { Account, AccountType } from "@/lib/types";
import { PremiumSelect } from "./PremiumControls";
import { SpringProgressBar, SpringSheet } from "./MotionPrimitives";

export function AccountsView() {
  const {
    state,
    today,
    addAccount,
    updateAccount,
    payCreditCard,
    logTransaction,
    archiveAccount,
    deleteAccount,
  } = useLedger();
  const [showAdd, setShowAdd] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [payCardTarget, setPayCardTarget] = useState<Account | null>(null);
  const [showTransfer, setShowTransfer] = useState(false);
  const [transferFromId, setTransferFromId] = useState("");
  const [transferToId, setTransferToId] = useState("");
  const [transferAmountStr, setTransferAmountStr] = useState("");
  const [transferNote, setTransferNote] = useState("");

  // Add account state
  const [name, setName] = useState("");
  const [type, setType] = useState<AccountType>("ewallet");
  const [balanceStr, setBalanceStr] = useState("");
  const [limitStr, setLimitStr] = useState("");
  const [statementDay, setStatementDay] = useState("5");
  const [dueDay, setDueDay] = useState("25");
  const [warnPct, setWarnPct] = useState("30");

  // Pay card state
  const [payFromId, setPayFromId] = useState("");
  const [payAmountStr, setPayAmountStr] = useState("");

  const activeAccounts = useMemo(
    () => state.accounts.filter((a) => !a.isArchived),
    [state.accounts]
  );
  const wallets = useMemo(
    () => activeAccounts.filter((a) => a.type !== "credit_card"),
    [activeAccounts]
  );
  const creditCards = useMemo(
    () => activeAccounts.filter((a) => a.type === "credit_card"),
    [activeAccounts]
  );

  const totalCashCents = useMemo(
    () => wallets.reduce((s, a) => s + a.balanceCents, 0),
    [wallets]
  );
  const totalCardLimitCents = useMemo(
    () => creditCards.reduce((s, c) => s + (c.creditLimitCents ?? 0), 0),
    [creditCards]
  );
  const totalCardUsedCents = useMemo(
    () => creditCards.reduce((s, c) => s + c.balanceCents, 0),
    [creditCards]
  );

  const openEditAccount = (acc: Account) => {
    setEditingAccount(acc);
    setType(acc.type);
    setName(acc.name);
    setBalanceStr((acc.balanceCents / 100).toString());
    setLimitStr(acc.creditLimitCents ? (acc.creditLimitCents / 100).toString() : "");
    setStatementDay(String(acc.statementDay ?? 5));
    setDueDay(String(acc.dueDay ?? 25));
    setWarnPct(String(acc.utilizationWarnPct ?? 30));
    setShowAdd(true);
  };

  const handleAddAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const balanceCents = parsePHPToCents(balanceStr);
    const creditLimitCents =
      type === "credit_card" ? parsePHPToCents(limitStr) : undefined;
    const payload = {
      name: name.trim(),
      balanceCents,
      creditLimitCents,
      statementDay:
        type === "credit_card"
          ? Math.max(1, Math.min(31, Number(statementDay) || 5))
          : undefined,
      dueDay:
        type === "credit_card"
          ? Math.max(1, Math.min(31, Number(dueDay) || 25))
          : undefined,
      utilizationWarnPct:
        type === "credit_card"
          ? Math.max(10, Math.min(95, Number(warnPct) || 30))
          : undefined,
    };

    if (editingAccount) {
      updateAccount(editingAccount.id, { ...payload, type });
    } else {
      addAccount({ ...payload, type });
    }

    setEditingAccount(null);
    setName("");
    setBalanceStr("");
    setLimitStr("");
    setShowAdd(false);
  };

  const handleTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    const fromId = transferFromId || wallets[0]?.id;
    const toId =
      transferToId || wallets.find((w) => w.id !== fromId)?.id || "";
    const amountCents = parsePHPToCents(transferAmountStr);
    if (!fromId || !toId || fromId === toId || amountCents <= 0) return;

    const fromName = wallets.find((w) => w.id === fromId)?.name ?? "Wallet";
    const toName = wallets.find((w) => w.id === toId)?.name ?? "Wallet";
    logTransaction({
      type: "transfer",
      amountCents,
      category: "Transfer",
      accountId: fromId,
      toAccountId: toId,
      occurredOn: today,
      note: transferNote.trim() || `${fromName} → ${toName}`,
    });
    setTransferAmountStr("");
    setTransferNote("");
    setShowTransfer(false);
  };

  const handlePayCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payCardTarget) return;
    const fromId = payFromId || wallets[0]?.id;
    const amountCents = parsePHPToCents(payAmountStr);
    if (!fromId || amountCents <= 0) return;
    payCreditCard(fromId, payCardTarget.id, amountCents);
    setPayCardTarget(null);
    setPayAmountStr("");
  };

  const iconForType = (t: AccountType) => {
    switch (t) {
      case "payroll":
        return <Briefcase className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />;
      case "bank":
        return <Landmark className="h-4 w-4 text-[var(--fg-muted)]" />;
      case "ewallet":
        return <Smartphone className="h-4 w-4 text-[var(--fg-muted)]" />;
      case "credit_card":
        return <CreditCard className="h-4 w-4 text-[var(--fg-muted)]" />;
      default:
        return <Wallet className="h-4 w-4 text-[var(--fg-muted)]" />;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Wallets & Credit Cards</h1>
          <p className="text-xs text-[var(--fg-muted)] mt-0.5">
            Track liquid cash alongside credit card limits, utilization, and due dates.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {wallets.length >= 2 && (
            <button
              type="button"
              onClick={() => {
                const defaultFrom =
                  wallets.find((w) => w.type === "payroll")?.id ??
                  wallets[0]?.id ??
                  "";
                const defaultTo =
                  wallets.find((w) => w.id !== defaultFrom)?.id ?? "";
                setTransferFromId(defaultFrom);
                setTransferToId(defaultTo);
                setShowTransfer(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-xs font-medium hover:bg-[var(--surface-muted)] transition-colors duration-150"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              Transfer
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setEditingAccount(null);
              setShowAdd(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] px-4 py-2.5 text-xs font-medium hover:opacity-90 transition-opacity duration-150"
          >
            <Plus className="h-4 w-4" />
            Add Account
          </button>
        </div>
      </div>

      {/* Wallets Section */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-semibold tracking-tight">Liquid Wallets</h2>
          <span className="text-xs font-medium text-[var(--fg-muted)] tabular-nums">
            Total: {formatPHP(totalCashCents)}
          </span>
        </div>

        {wallets.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-6 text-center text-sm text-[var(--fg-muted)]">
            No wallets added yet. Add your Cash, Bank, GCash, or Maya wallet.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {wallets.map((acc) => (
              <div
                key={acc.id}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-col justify-between gap-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {iconForType(acc.type)}
                    <span className="text-sm font-medium">{acc.name}</span>
                  </div>
                  <span className="text-[11px] uppercase tracking-wider text-[var(--fg-muted)]">
                    {acc.type}
                  </span>
                </div>
                <div className="flex items-end justify-between">
                  <p className="text-xl font-semibold tabular-nums">
                    {formatPHP(acc.balanceCents)}
                  </p>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => openEditAccount(acc)}
                      aria-label="Edit wallet"
                      className="text-[var(--fg-muted)] hover:text-[var(--fg)]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => archiveAccount(acc.id)}
                      className="text-[11px] text-[var(--fg-muted)] hover:text-[var(--fg)]"
                    >
                      Archive
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteAccount(acc.id)}
                      aria-label={`Delete ${acc.name}`}
                      className="inline-flex items-center gap-1 text-[11px] text-rose-600/80 dark:text-rose-400/80 hover:text-rose-600 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Credit Cards Section */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-semibold tracking-tight">Credit Card Limits</h2>
          <span className="text-xs font-medium text-[var(--fg-muted)] tabular-nums">
            Used {formatPHP(totalCardUsedCents)} of {formatPHP(totalCardLimitCents)}
          </span>
        </div>

        {creditCards.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-6 text-center text-sm text-[var(--fg-muted)]">
            No credit cards tracked yet. Add one to monitor credit limit & utilization %.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {creditCards.map((card) => {
              const m = computeCardMetrics(card);
              const proj = computeNextStatementProjection(card, state.loans);
              const barColor =
                m.health === "danger"
                  ? "bg-rose-600"
                  : m.health === "warning"
                    ? "bg-amber-500"
                    : "bg-emerald-600";
              const pillColor =
                m.health === "danger"
                  ? "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                  : m.health === "warning"
                    ? "bg-amber-500/10 text-amber-700 dark:text-amber-400"
                    : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400";

              return (
                <article
                  key={card.id}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-semibold tracking-tight">
                        {card.name}
                      </h3>
                      <p className="text-xs text-[var(--fg-muted)] mt-0.5">
                        Statement day {card.statementDay ?? "—"} &middot; Due day{" "}
                        {card.dueDay ?? "—"}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${pillColor}`}
                    >
                      {m.utilizationPct}% used
                    </span>
                  </div>

                  {/* Utilization Bar (Spring) */}
                  <div className="space-y-1.5">
                    <SpringProgressBar
                      pct={m.utilizationPct}
                      barClassName={barColor}
                      trackClassName="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]"
                    />
                    <div className="grid grid-cols-3 text-xs tabular-nums pt-1">
                      <div>
                        <span className="text-[var(--fg-muted)] block">Used</span>
                        <span className="font-semibold">{formatPHP(m.usedCents)}</span>
                      </div>
                      <div>
                        <span className="text-[var(--fg-muted)] block">Available</span>
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                          {formatPHP(m.availableLimitCents)}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-[var(--fg-muted)] block">Limit</span>
                        <span className="font-semibold">{formatPHP(m.limitCents)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Next Statement Predictor */}
                  <div className="rounded-xl bg-[var(--surface-muted)] px-3 py-2.5 flex items-center justify-between gap-2 text-xs tabular-nums">
                    <div>
                      <span className="text-[var(--fg-muted)] block">
                        Projected Next Statement
                      </span>
                      <span className="text-[11px] text-[var(--fg-muted)]">
                        {proj.linkedCount > 0
                          ? `Includes +${formatPHP(proj.linkedInstallmentsMonthlyCents)} from ${proj.linkedCount} linked installment${proj.linkedCount > 1 ? "s" : ""}`
                          : "No linked CC installments"}
                      </span>
                    </div>
                    <span className="text-sm font-semibold">
                      {formatPHP(proj.projectedStatementCents)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[var(--border)]">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => openEditAccount(card)}
                        className="inline-flex items-center gap-1 text-xs text-[var(--fg-muted)] hover:text-[var(--fg)]"
                      >
                        <Pencil className="h-3 w-3" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => archiveAccount(card.id)}
                        className="text-xs text-[var(--fg-muted)] hover:text-[var(--fg)]"
                      >
                        Archive
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteAccount(card.id)}
                        className="inline-flex items-center gap-1 text-xs text-rose-600/80 dark:text-rose-400/80 hover:text-rose-600 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-3 w-3" /> Delete
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={wallets.length === 0 || m.usedCents <= 0}
                      onClick={() => {
                        setPayCardTarget(card);
                        setPayFromId(wallets[0]?.id ?? "");
                        setPayAmountStr((m.usedCents / 100).toFixed(2));
                      }}
                      className="rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] px-3.5 py-1.5 text-xs font-medium disabled:opacity-40"
                    >
                      Pay Card
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Add Account Modal */}
      {showAdd && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold">
                {editingAccount ? `Edit ${editingAccount.name}` : "Add Wallet or Credit Card"}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setEditingAccount(null);
                  setShowAdd(false);
                }}
                className="rounded-lg p-1.5 text-[var(--fg-muted)] hover:bg-[var(--surface-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAddAccount} className="space-y-3.5">
              <div className="grid grid-cols-5 gap-1 rounded-xl bg-[var(--surface-muted)] p-1 text-[11px] font-medium">
                {(
                  [
                    ["payroll", "Payroll"],
                    ["bank", "Bank"],
                    ["ewallet", "E-Wallet"],
                    ["cash", "Cash"],
                    ["credit_card", "Card"],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setType(k)}
                    className={`rounded-lg py-1.5 ${
                      type === k
                        ? "bg-[var(--surface)] text-[var(--fg)] shadow-xs"
                        : "text-[var(--fg-muted)]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-xs text-[var(--fg-muted)] mb-1">Account Name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={
                    type === "credit_card"
                      ? "e.g. BPI Blue Mastercard"
                      : type === "payroll"
                        ? "e.g. UnionBank Payroll, BPI Payroll"
                        : "e.g. GCash, Maya, BPI Savings"
                  }
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[var(--fg-muted)] mb-1">
                    {type === "credit_card" ? "Current Used (₱)" : "Current Balance (₱)"}
                  </label>
                  <input
                    required
                    inputMode="decimal"
                    value={balanceStr}
                    onChange={(e) => setBalanceStr(e.target.value)}
                    placeholder="0.00"
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                {type === "credit_card" && (
                  <div>
                    <label className="block text-xs text-[var(--fg-muted)] mb-1">
                      Credit Limit (₱)
                    </label>
                    <input
                      required
                      inputMode="decimal"
                      value={limitStr}
                      onChange={(e) => setLimitStr(e.target.value)}
                      placeholder="50000"
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                )}
              </div>

              {type === "credit_card" && (
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs text-[var(--fg-muted)] mb-1">Statement Day</label>
                    <input
                      type="number"
                      min={1}
                      max={31}
                      value={statementDay}
                      onChange={(e) => setStatementDay(e.target.value)}
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--fg-muted)] mb-1">Due Day</label>
                    <input
                      type="number"
                      min={1}
                      max={31}
                      value={dueDay}
                      onChange={(e) => setDueDay(e.target.value)}
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--fg-muted)] mb-1" title="Turns the bar yellow when usage reaches this %">
                      Alert at (%)
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={95}
                      value={warnPct}
                      onChange={(e) => setWarnPct(e.target.value)}
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                className="w-full rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] py-2.5 text-sm font-medium"
              >
                {editingAccount ? "Save Changes" : "Save Account"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Pay Credit Card Modal */}
      {payCardTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold">Pay {payCardTarget.name}</h2>
              <button
                type="button"
                onClick={() => setPayCardTarget(null)}
                className="rounded-lg p-1.5 text-[var(--fg-muted)] hover:bg-[var(--surface-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handlePayCard} className="space-y-3.5">
              <div>
                <label className="block text-xs text-[var(--fg-muted)] mb-1">Pay From Wallet</label>
                <PremiumSelect
                  value={payFromId || wallets[0]?.id || ""}
                  onChange={setPayFromId}
                  options={wallets.map((w) => ({
                    value: w.id,
                    label: w.name,
                    sublabel: formatPHP(w.balanceCents),
                  }))}
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--fg-muted)] mb-1">Amount (₱)</label>
                <input
                  required
                  inputMode="decimal"
                  value={payAmountStr}
                  onChange={(e) => setPayAmountStr(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] py-2.5 text-sm font-medium"
              >
                Confirm Payment
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Wallet-to-Wallet Transfer Modal */}
      <SpringSheet
        open={showTransfer}
        onClose={() => setShowTransfer(false)}
        ariaLabel="Transfer Between Wallets"
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Transfer Between Wallets</h2>
            <button
              type="button"
              onClick={() => setShowTransfer(false)}
              className="rounded-lg p-1.5 text-[var(--fg-muted)] hover:bg-[var(--surface-muted)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleTransfer} className="space-y-3.5">
            <div>
              <label className="block text-xs text-[var(--fg-muted)] mb-1">From Wallet</label>
              <PremiumSelect
                value={transferFromId || wallets[0]?.id || ""}
                onChange={setTransferFromId}
                options={wallets.map((w) => ({
                  value: w.id,
                  label: w.name,
                  sublabel: formatPHP(w.balanceCents),
                }))}
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--fg-muted)] mb-1">To Wallet</label>
              <PremiumSelect
                value={transferToId}
                onChange={setTransferToId}
                options={wallets
                  .filter((w) => w.id !== (transferFromId || wallets[0]?.id))
                  .map((w) => ({
                    value: w.id,
                    label: w.name,
                    sublabel: formatPHP(w.balanceCents),
                  }))}
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--fg-muted)] mb-1">Amount (₱)</label>
              <input
                required
                inputMode="decimal"
                value={transferAmountStr}
                onChange={(e) => setTransferAmountStr(e.target.value)}
                placeholder="2000.00"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--fg-muted)] mb-1">Note (optional)</label>
              <input
                value={transferNote}
                onChange={(e) => setTransferNote(e.target.value)}
                placeholder="e.g. Move cash to GCash for bills"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] py-2.5 text-sm font-medium"
            >
              Transfer Funds
            </button>
          </form>
        </div>
      </SpringSheet>
    </div>
  );
}
