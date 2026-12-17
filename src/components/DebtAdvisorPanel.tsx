"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Bookmark,
  Brain,
  CheckCircle2,
  CreditCard,
  FileText,
  Flame,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingDown,
  Upload,
} from "lucide-react";
import { computeDebtAdvisor } from "@/lib/debtAdvisor";
import type { PayoffStrategy } from "@/lib/debtAdvisor";
import { formatPHP, parsePHPToCents } from "@/lib/finance";
import { extractTextFromPayrollFile, parsePayrollText } from "@/lib/payrollParser";
import { useLedger } from "@/lib/store";
import type { CoachMemory, PayrollProfile } from "@/lib/types";
import { PremiumSelect } from "./PremiumControls";
import { SpringProgressBar } from "./MotionPrimitives";

export function DebtAdvisorPanel() {
  const {
    state,
    today,
    savePayrollProfile,
    addCoachMemory,
    contributeCoachGoal,
    deleteCoachMemory,
  } = useLedger();

  const savedPayroll = state.payrollProfile;

  // Prefer saved Payroll Net Salary -> then current month logged income -> fallback ₱30,000
  const detectedMonthlyIncomeCents = useMemo(() => {
    if (savedPayroll && savedPayroll.netPayCents > 0) {
      return savedPayroll.netPayCents;
    }
    const monthPrefix = today.slice(0, 7);
    const thisMonthIncome = state.transactions
      .filter((t) => t.type === "income" && t.occurredOn.startsWith(monthPrefix))
      .reduce((s, t) => s + t.amountCents, 0);
    return thisMonthIncome > 0 ? thisMonthIncome : 3000000;
  }, [savedPayroll, state.transactions, today]);

  const [salaryOverride, setSalaryOverride] = useState<string | null>(null);
  const salaryInput =
    salaryOverride ?? (detectedMonthlyIncomeCents / 100).toFixed(2);

  const [extraPesos, setExtraPesos] = useState<number>(1500);
  const [strategy, setStrategy] = useState<PayoffStrategy>("snowball");

  // Payroll uploader state
  const [parsingPayroll, setParsingPayroll] = useState(false);
  const [payrollError, setPayrollError] = useState<string | null>(null);
  const [draftPayroll, setDraftPayroll] = useState<PayrollProfile | null>(null);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pastedText, setPastedText] = useState("");

  // Coach Memory form state
  const [memKind, setMemKind] = useState<CoachMemory["kind"]>("savings_goal");
  const [memTitle, setMemTitle] = useState("");
  const [memTargetStr, setMemTargetStr] = useState("");

  // Inline savings goal deposit state
  const [depositingGoalId, setDepositingGoalId] = useState<string | null>(null);
  const [depositAmountStr, setDepositAmountStr] = useState("");
  const [depositFromAccountId, setDepositFromAccountId] = useState<string>("none");

  const liquidAccounts = useMemo(
    () =>
      state.accounts.filter((a) => !a.isArchived && a.type !== "credit_card"),
    [state.accounts]
  );

  const handleDepositToGoal = (e: React.FormEvent, goalId: string) => {
    e.preventDefault();
    const cents = parsePHPToCents(depositAmountStr);
    if (cents <= 0) return;
    contributeCoachGoal(
      goalId,
      cents,
      depositFromAccountId === "none" ? undefined : depositFromAccountId
    );
    setDepositAmountStr("");
    setDepositFromAccountId("none");
    setDepositingGoalId(null);
  };

  const monthlyIncomeCents = parsePHPToCents(salaryInput);
  const extraMonthlyCents = Math.max(0, Math.round(extraPesos * 100));

  const report = useMemo(
    () =>
      computeDebtAdvisor({
        loans: state.loans,
        bills: state.bills,
        accounts: state.accounts,
        monthlyIncomeCents,
        extraMonthlyCents,
        strategy,
        today,
      }),
    [
      state.loans,
      state.bills,
      state.accounts,
      monthlyIncomeCents,
      extraMonthlyCents,
      strategy,
      today,
    ]
  );

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPayrollError(null);
    setParsingPayroll(true);
    try {
      const text = await extractTextFromPayrollFile(file);
      const parsed = parsePayrollText(text, today);
      if (parsed.netPayCents <= 0 && parsed.grossPayCents <= 0) {
        setPayrollError(
          "Could not read amounts from that file (it may be a scanned image PDF). Try pasting the payslip text below."
        );
        setShowPasteBox(true);
      } else {
        setDraftPayroll(parsed);
      }
    } catch (err) {
      setPayrollError(
        err instanceof Error ? err.message : "Failed to parse payroll file."
      );
      setShowPasteBox(true);
    } finally {
      setParsingPayroll(false);
      e.target.value = "";
    }
  };

  const handleParsePasted = () => {
    if (!pastedText.trim()) return;
    setPayrollError(null);
    const parsed = parsePayrollText(pastedText, today);
    if (parsed.netPayCents <= 0 && parsed.grossPayCents <= 0) {
      setPayrollError("No peso figures found in the pasted text.");
      return;
    }
    setDraftPayroll(parsed);
    setPastedText("");
    setShowPasteBox(false);
  };

  const handleSaveDraftPayroll = () => {
    if (!draftPayroll) return;
    const defaultLiquid =
      state.accounts.find((a) => !a.isArchived && a.type === "payroll")?.id ??
      state.accounts.find((a) => !a.isArchived && a.type !== "credit_card")?.id;
    savePayrollProfile({
      ...draftPayroll,
      defaultDepositAccountId: defaultLiquid,
      updatedAt: today,
    });
    setSalaryOverride(null);
    setDraftPayroll(null);
  };

  const handleAddMemory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!memTitle.trim()) return;
    const targetCents = memTargetStr.trim()
      ? parsePHPToCents(memTargetStr)
      : undefined;
    addCoachMemory({
      kind: memKind,
      title: memTitle.trim(),
      targetCents: targetCents && targetCents > 0 ? targetCents : undefined,
    });
    setMemTitle("");
    setMemTargetStr("");
  };

  const healthMeta =
    report.healthGrade === "high_pressure"
      ? {
          label: "High Pressure",
          pill: "bg-rose-500/15 text-rose-600 dark:text-rose-400",
          icon: AlertTriangle,
        }
      : report.healthGrade === "tight"
        ? {
            label: "Tight Budget",
            pill: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
            icon: Flame,
          }
        : {
            label: "Healthy DTI",
            pill: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
            icon: ShieldCheck,
          };

  const HealthIcon = healthMeta.icon;

  // Per-payday savings split if payroll payouts are saved
  const perPaydaySplit = useMemo(() => {
    if (!savedPayroll || savedPayroll.payouts.length === 0) return null;
    const count = savedPayroll.payouts.length;
    const loanShare = Math.round(report.monthlyLoanLoadCents / count);
    const billsShare = Math.round(report.monthlyBillsCents / count);
    const saveShare = Math.max(
      0,
      Math.round(report.recommendedExtraCents / count)
    );
    return { loanShare, billsShare, saveShare };
  }, [savedPayroll, report]);

  return (
    <div className="space-y-5">
      {/* Supervisor Brief Hero */}
      <section className="rounded-2xl border border-emerald-500/30 bg-gradient-to-b from-emerald-500/[0.08] to-[var(--surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2">
            <span className="h-7 w-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold tracking-tight leading-none">
                AI Financial Supervisor
              </h2>
              <p className="text-[11px] text-[var(--fg-muted)] mt-0.5">
                {savedPayroll
                  ? `Synced to ${savedPayroll.label} payroll (${formatPHP(savedPayroll.netPayCents)} net/mo)`
                  : "Attach your payroll PDF/CSV to automate paydays & savings strategy"}
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold tabular-nums ${healthMeta.pill}`}
          >
            <HealthIcon className="h-3.5 w-3.5" />
            {healthMeta.label} ({report.dtiPct}% DTI)
          </span>
        </div>

        <div className="space-y-2">
          {report.supervisorBrief.map((line, i) => (
            <p
              key={i}
              className="text-xs sm:text-sm leading-relaxed text-[var(--fg)]/90 flex items-start gap-2"
            >
              <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
              <span>{line}</span>
            </p>
          ))}
        </div>
      </section>

      {/* Payroll Reader & Breakdown Card */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-emerald-500" />
            <div>
              <h3 className="text-sm font-semibold tracking-tight">
                Payroll Reader &amp; Payday Schedule
              </h3>
              <p className="text-[11px] text-[var(--fg-muted)]">
                Upload PDF, CSV, or TXT payslip (parsed privately in your browser) to plot paydays on the Calendar.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPasteBox((v) => !v)}
              className="rounded-xl border border-[var(--border)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--surface-muted)]"
            >
              Paste Text
            </button>
            <label className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] px-3.5 py-1.5 text-xs font-medium cursor-pointer hover:opacity-90">
              <Upload className="h-3.5 w-3.5" />
              {parsingPayroll ? "Reading..." : "Attach Payroll"}
              <input
                type="file"
                accept=".pdf,.txt,.csv,application/pdf,text/plain,text/csv"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {payrollError && (
          <p className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-400">
            {payrollError}
          </p>
        )}

        {showPasteBox && (
          <div className="space-y-2">
            <textarea
              rows={4}
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder="Paste payslip lines (Gross Pay, SSS, PhilHealth, Pag-IBIG, Net Salary, 15th Pay, Month End Pay)..."
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 text-xs focus:outline-none"
            />
            <button
              type="button"
              onClick={handleParsePasted}
              className="rounded-xl bg-emerald-600 text-white px-4 py-1.5 text-xs font-semibold"
            >
              Extract Breakdown
            </button>
          </div>
        )}

        {/* Parsed Draft Review Preview */}
        {draftPayroll && (
          <div className="rounded-xl border border-emerald-500/50 bg-emerald-500/[0.06] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                Extracted Breakdown &mdash; {draftPayroll.label}
              </p>
              <button
                type="button"
                onClick={handleSaveDraftPayroll}
                className="rounded-lg bg-emerald-600 text-white px-3 py-1.5 text-xs font-semibold hover:bg-emerald-500"
              >
                Save &amp; Plot Paydays
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
              <div className="rounded-lg bg-[var(--surface)] p-2.5 border border-[var(--border)]">
                <span className="text-[var(--fg-muted)] block">Gross Pay</span>
                <strong>{formatPHP(draftPayroll.grossPayCents)}</strong>
              </div>
              <div className="rounded-lg bg-[var(--surface)] p-2.5 border border-[var(--border)]">
                <span className="text-[var(--fg-muted)] block">Deductions</span>
                <strong className="text-rose-600 dark:text-rose-400">
                  -{formatPHP(draftPayroll.totalDeductionsCents)}
                </strong>
              </div>
              <div className="rounded-lg bg-[var(--surface)] p-2.5 border border-[var(--border)]">
                <span className="text-[var(--fg-muted)] block">Net Salary</span>
                <strong className="text-emerald-600 dark:text-emerald-400">
                  {formatPHP(draftPayroll.netPayCents)}
                </strong>
              </div>
            </div>
            {draftPayroll.deductions.length > 0 && (
              <div className="flex flex-wrap gap-1.5 text-[11px] tabular-nums">
                {draftPayroll.deductions.map((d) => (
                  <span
                    key={d.label}
                    className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5"
                  >
                    {d.label}: {formatPHP(d.amountCents)}
                  </span>
                ))}
              </div>
            )}
            <div className="flex flex-wrap gap-2 text-xs tabular-nums">
              {draftPayroll.payouts.map((p) => (
                <span
                  key={p.label}
                  className="rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 px-2.5 py-1 font-medium"
                >
                  Day {p.payDay} ({p.label}): {formatPHP(p.amountCents)}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Saved Active Payroll Breakdown */}
        {savedPayroll && !draftPayroll && (
          <div className="space-y-3 pt-1">
            <div className="grid grid-cols-3 gap-2.5 text-xs tabular-nums">
              <div className="rounded-xl bg-[var(--surface-muted)] p-3">
                <span className="text-[var(--fg-muted)] block">Gross Pay</span>
                <span className="text-sm font-semibold">
                  {formatPHP(savedPayroll.grossPayCents)}
                </span>
              </div>
              <div className="rounded-xl bg-[var(--surface-muted)] p-3">
                <span className="text-[var(--fg-muted)] block">Deductions</span>
                <span className="text-sm font-semibold text-rose-600 dark:text-rose-400">
                  -{formatPHP(savedPayroll.totalDeductionsCents)}
                </span>
              </div>
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3">
                <span className="text-emerald-700 dark:text-emerald-400 block font-medium">
                  Net Monthly
                </span>
                <span className="text-sm font-semibold">
                  {formatPHP(savedPayroll.netPayCents)}
                </span>
              </div>
            </div>

            {savedPayroll.deductions.length > 0 && (
              <div className="flex flex-wrap gap-1.5 text-[11px] tabular-nums">
                {savedPayroll.deductions.map((d) => (
                  <span
                    key={d.label}
                    className="rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5 text-[var(--fg-muted)]"
                  >
                    {d.label}: <strong className="text-[var(--fg)]">{formatPHP(d.amountCents)}</strong>
                  </span>
                ))}
              </div>
            )}

            {/* Per-Payday Allocation Guide */}
            {perPaydaySplit && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                {savedPayroll.payouts.map((payout) => {
                  const safeSpendThisCut =
                    payout.amountCents -
                    perPaydaySplit.loanShare -
                    perPaydaySplit.billsShare -
                    perPaydaySplit.saveShare;
                  return (
                    <div
                      key={payout.label}
                      className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 text-xs space-y-1.5 tabular-nums"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">
                          Day {payout.payDay} &middot; {payout.label}
                        </span>
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                          +{formatPHP(payout.amountCents)}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--fg-muted)]">
                        Set aside {formatPHP(perPaydaySplit.loanShare + perPaydaySplit.billsShare)} for loans/bills &middot; Save{" "}
                        {formatPHP(perPaydaySplit.saveShare)} &middot; Daily living:{" "}
                        <strong className="text-[var(--fg)]">
                          {formatPHP(Math.max(0, safeSpendThisCut))}
                        </strong>
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* AI Coach Memory & Savings Goals */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Brain className="h-4 w-4 text-emerald-500" />
          <div>
            <h3 className="text-sm font-semibold tracking-tight">
              Coach Memory &amp; Savings Rules
            </h3>
            <p className="text-[11px] text-[var(--fg-muted)]">
              Save your personal savings targets and money rules so Talaan remembers them every payday.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleAddMemory}
          className="grid grid-cols-1 sm:grid-cols-12 gap-2"
        >
          <div className="sm:col-span-3">
            <PremiumSelect
              value={memKind}
              ariaLabel="Memory type"
              onChange={(val) => setMemKind(val as CoachMemory["kind"])}
              options={[
                { value: "savings_goal", label: "Savings Goal" },
                { value: "rule", label: "Money Rule" },
                { value: "note", label: "Coach Note" },
              ]}
            />
          </div>
          <input
            value={memTitle}
            onChange={(e) => setMemTitle(e.target.value)}
            placeholder="e.g. Save ₱1,500 every 15th & 30th for Emergency Fund"
            className="sm:col-span-5 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs"
          />
          <input
            inputMode="decimal"
            value={memTargetStr}
            onChange={(e) => setMemTargetStr(e.target.value)}
            placeholder="Target ₱ (opt)"
            className="sm:col-span-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs tabular-nums"
          />
          <button
            type="submit"
            disabled={!memTitle.trim()}
            className="sm:col-span-2 inline-flex items-center justify-center gap-1 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] py-2 text-xs font-medium disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" />
            Remember
          </button>
        </form>

        {state.coachMemories.length === 0 ? (
          <p className="text-xs text-[var(--fg-muted)]">
            No saved goals yet. Add a savings goal or spending rule above.
          </p>
        ) : (
          <div className="space-y-2.5">
            {state.coachMemories.map((mem) => {
              const isGoal = mem.kind === "savings_goal";
              const savedCents = mem.savedCents ?? 0;
              const targetCents = mem.targetCents ?? 0;
              const pct =
                targetCents > 0
                  ? Math.min(100, Math.round((savedCents / targetCents) * 100))
                  : 0;
              const isDepositing = depositingGoalId === mem.id;

              return (
                <div
                  key={mem.id}
                  className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3 space-y-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Bookmark className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                      <div className="min-w-0">
                        <p className="font-medium truncate">{mem.title}</p>
                        <p className="text-[10px] text-[var(--fg-muted)] capitalize tabular-nums">
                          {mem.kind.replace("_", " ")}
                          {isGoal && targetCents > 0
                            ? ` · ${formatPHP(savedCents)} / ${formatPHP(targetCents)} (${pct}%)`
                            : isGoal && savedCents > 0
                              ? ` · Saved ${formatPHP(savedCents)}`
                              : targetCents > 0
                                ? ` · Target ${formatPHP(targetCents)}`
                                : ""}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isGoal && (
                        <button
                          type="button"
                          onClick={() => {
                            setDepositingGoalId(isDepositing ? null : mem.id);
                            setDepositAmountStr("");
                          }}
                          className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20"
                        >
                          {isDepositing ? "Cancel" : "+ Deposit"}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => deleteCoachMemory(mem.id)}
                        aria-label="Delete memory"
                        className="p-1 text-[var(--fg-muted)] hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {isGoal && targetCents > 0 && (
                    <SpringProgressBar
                      pct={pct}
                      barClassName="bg-emerald-600 dark:bg-emerald-500"
                      trackClassName="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]"
                    />
                  )}

                  {isGoal && isDepositing && (
                    <form
                      onSubmit={(e) => handleDepositToGoal(e, mem.id)}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1 border-t border-[var(--border)]"
                    >
                      <input
                        required
                        inputMode="decimal"
                        value={depositAmountStr}
                        onChange={(e) => setDepositAmountStr(e.target.value)}
                        placeholder="Deposit ₱ (e.g. 1500)"
                        className="sm:col-span-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs tabular-nums"
                      />
                      <div className="sm:col-span-5">
                        <PremiumSelect
                          ariaLabel="Deduct from wallet"
                          value={depositFromAccountId}
                          onChange={setDepositFromAccountId}
                          options={[
                            { value: "none", label: "Track only (don't deduct wallet)" },
                            ...liquidAccounts.map((a) => ({
                              value: a.id,
                              label: `Deduct from ${a.name}`,
                              sublabel: formatPHP(a.balanceCents),
                            })),
                          ]}
                        />
                      </div>
                      <button
                        type="submit"
                        className="sm:col-span-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white py-1.5 text-xs font-semibold"
                      >
                        Add Deposit
                      </button>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Interactive Strategy Controls */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1.5">
              Monthly Net Salary (₱)
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={salaryInput}
              onChange={(e) => setSalaryOverride(e.target.value)}
              placeholder="15356.89"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-sm font-semibold tabular-nums"
            />
            <p className="text-[11px] text-[var(--fg-muted)] mt-1 tabular-nums">
              Free cash after loans &amp; bills:{" "}
              <strong
                className={
                  report.freeCashflowCents < 0
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-emerald-600 dark:text-emerald-400"
                }
              >
                {formatPHP(report.freeCashflowCents)}/mo
              </strong>
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-[var(--fg-muted)]">
                Extra Monthly Debt Boost
              </label>
              <span className="text-xs font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                +{formatPHP(extraMonthlyCents)}/mo
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={25000}
              step={500}
              value={extraPesos}
              onChange={(e) => setExtraPesos(Number(e.target.value))}
              className="w-full accent-emerald-600 cursor-pointer"
            />
            <div className="flex items-center justify-between text-[11px] text-[var(--fg-muted)] mt-1">
              <span>₱0</span>
              {report.recommendedExtraCents > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setExtraPesos(Math.round(report.recommendedExtraCents / 100))
                  }
                  className="font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
                >
                  Use recommended ({formatPHP(report.recommendedExtraCents)})
                </button>
              )}
              <span>₱25k</span>
            </div>
          </div>
        </div>

        {/* Strategy Selector */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
          <button
            type="button"
            onClick={() => setStrategy("snowball")}
            className={`rounded-xl border p-3 text-left transition-colors duration-150 ${
              strategy === "snowball"
                ? "border-emerald-500/70 bg-emerald-500/10"
                : "border-[var(--border)] bg-[var(--bg)] hover:bg-[var(--surface-muted)]"
            }`}
          >
            <p className="text-xs font-semibold">Snowball — Fastest Quick Wins</p>
            <p className="text-[11px] text-[var(--fg-muted)] mt-0.5">
              Pay smallest remaining balance first to knock out loans quickly and build momentum.
            </p>
          </button>
          <button
            type="button"
            onClick={() => setStrategy("cashflow_first")}
            className={`rounded-xl border p-3 text-left transition-colors duration-150 ${
              strategy === "cashflow_first"
                ? "border-emerald-500/70 bg-emerald-500/10"
                : "border-[var(--border)] bg-[var(--bg)] hover:bg-[var(--surface-muted)]"
            }`}
          >
            <p className="text-xs font-semibold">Cashflow First — Biggest Relief</p>
            <p className="text-[11px] text-[var(--fg-muted)] mt-0.5">
              Attack the highest monthly amortization first to reduce monthly budget pressure fastest.
            </p>
          </button>
        </div>

        {report.priorityPlan.length > 0 && (
          <div className="grid grid-cols-3 gap-3 pt-3 border-t border-[var(--border)] text-xs tabular-nums">
            <div className="rounded-xl bg-[var(--surface-muted)] p-3">
              <span className="text-[var(--fg-muted)] block">Normal Payoff</span>
              <span className="text-sm font-semibold mt-0.5 block">
                {report.baselineDebtFreeDate ?? "—"}
              </span>
              <span className="text-[11px] text-[var(--fg-muted)]">
                {report.baselineMonths} mos
              </span>
            </div>
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3">
              <span className="text-emerald-700 dark:text-emerald-400 block font-medium">
                With Strategy
              </span>
              <span className="text-sm font-semibold mt-0.5 block">
                {report.acceleratedDebtFreeDate ?? "—"}
              </span>
              <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
                {report.acceleratedMonths} mos
              </span>
            </div>
            <div className="rounded-xl bg-[var(--surface-muted)] p-3">
              <span className="text-[var(--fg-muted)] block">Time Saved</span>
              <span className="text-sm font-semibold mt-0.5 inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                <TrendingDown className="h-3.5 w-3.5" />
                {report.monthsSaved} mo{report.monthsSaved === 1 ? "" : "s"}
              </span>
              <span className="text-[11px] text-[var(--fg-muted)] block">
                faster freedom
              </span>
            </div>
          </div>
        )}
      </section>

      {/* Step-by-Step Priority Order */}
      {report.priorityPlan.length > 0 && (
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
          <h3 className="text-sm font-semibold tracking-tight">
            Step-by-Step Payoff Playbook
          </h3>
          <div className="space-y-2.5">
            {report.priorityPlan.map((step) => (
              <div
                key={step.loanId}
                className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3">
                  <span className="h-6 w-6 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    {step.rank}
                  </span>
                  <div>
                    <p className="text-sm font-semibold">{step.title}</p>
                    <p className="text-xs text-[var(--fg-muted)] mt-0.5">
                      {step.rationale}
                    </p>
                  </div>
                </div>
                <div className="sm:text-right shrink-0 text-xs tabular-nums pl-9 sm:pl-0">
                  <p className="font-semibold">{formatPHP(step.remainingBalanceCents)} left</p>
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                    Clear by {step.projectedPayoffDate}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Credit Card Utilization Action Items */}
      {report.cardActions.length > 0 && (
        <section className="rounded-2xl border border-amber-500/35 bg-amber-500/[0.06] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            <h3 className="text-sm font-semibold tracking-tight">
              Credit Card Utilization Targets (&lt; 30%)
            </h3>
          </div>
          <div className="space-y-2">
            {report.cardActions.map((card) => (
              <div
                key={card.cardId}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-semibold">{card.name}</span>{" "}
                  <span className="text-amber-700 dark:text-amber-400 font-medium tabular-nums">
                    ({card.utilizationPct}% used)
                  </span>
                </div>
                <span className="tabular-nums text-[var(--fg-muted)]">
                  Pay{" "}
                  <strong className="text-[var(--fg)]">
                    {formatPHP(card.amountToReach30PctCents)}
                  </strong>{" "}
                  to hit 30%
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
