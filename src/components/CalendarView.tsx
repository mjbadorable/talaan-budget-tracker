"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
} from "lucide-react";
import {
  daysInMonth,
  formatPHP,
  generateCalendarICS,
  generateLoanSchedule,
  parseISODate,
  toISODate,
} from "@/lib/finance";
import { useLedger } from "@/lib/store";
import type { Loan, RecurringBill } from "@/lib/types";

interface CalendarEvent {
  id: string;
  date: string;
  kind: "loan" | "bill" | "receivable" | "cc_due" | "cc_stmt" | "payday";
  title: string;
  shortTitle: string;
  subtitle: string;
  amountCents?: number;
  isPaid: boolean;
  isOverdue: boolean;
  loan?: Loan;
  bill?: RecurringBill;
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function formatCompactPHP(cents: number): string {
  const pesos = Math.round(cents / 100);
  if (pesos >= 10000) {
    return `₱${(pesos / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  }
  return `₱${pesos.toLocaleString("en-PH")}`;
}

export function CalendarView() {
  const { state, today, markLoanPaid, markBillPaid, logTransaction } = useLedger();
  const initial = parseISODate(today);
  const [year, setYear] = useState(initial.year);
  const [month, setMonth] = useState(initial.month);
  const [selectedDate, setSelectedDate] = useState(today);

  const liquidDefaultId = useMemo(
    () =>
      state.accounts.find((a) => !a.isArchived && a.type !== "credit_card")?.id ??
      state.accounts[0]?.id,
    [state.accounts]
  );

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    const push = (ev: CalendarEvent) => {
      const list = map.get(ev.date) ?? [];
      list.push(ev);
      map.set(ev.date, list);
    };

    const monthPrefix = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-`;

    for (const loan of state.loans) {
      if (loan.status === "archived") continue;
      const slots = generateLoanSchedule(
        loan,
        today,
        state.settings.reminderLeadDays
      );
      for (const slot of slots) {
        if (!slot.dueDate.startsWith(monthPrefix)) continue;
        push({
          id: `${loan.id}_${slot.termNumber}`,
          date: slot.dueDate,
          kind: loan.kind === "receivable" ? "receivable" : "loan",
          title: loan.title,
          shortTitle: loan.title,
          subtitle: `${loan.counterparty} · Term ${slot.termNumber}/${loan.totalTerms}`,
          amountCents: slot.amountCents,
          isPaid: slot.status === "paid",
          isOverdue: slot.status === "overdue",
          loan,
        });
      }
    }

    const maxDay = daysInMonth(year, month);
    for (const acc of state.accounts) {
      if (acc.isArchived || acc.type !== "credit_card") continue;
      if (acc.dueDay) {
        const dueISO = toISODate(year, month, Math.min(acc.dueDay, maxDay));
        push({
          id: `cc_due_${acc.id}_${year}_${month}`,
          date: dueISO,
          kind: "cc_due",
          title: `${acc.name} — Due Date`,
          shortTitle: `${acc.name} Due`,
          subtitle: "Credit card payment due",
          amountCents: acc.balanceCents,
          isPaid: acc.balanceCents === 0,
          isOverdue: acc.balanceCents > 0 && dueISO < today,
        });
      }
      if (acc.statementDay) {
        const stmtISO = toISODate(year, month, Math.min(acc.statementDay, maxDay));
        push({
          id: `cc_stmt_${acc.id}_${year}_${month}`,
          date: stmtISO,
          kind: "cc_stmt",
          title: `${acc.name} — Statement Cut-Off`,
          shortTitle: `${acc.name} Cut-off`,
          subtitle: "Billing cycle closes",
          isPaid: false,
          isOverdue: false,
        });
      }
    }

    const ymKey = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
    for (const bill of state.bills) {
      if (!bill.isActive) continue;
      const billISO = toISODate(year, month, Math.min(bill.dueDay, maxDay));
      const isPaid = bill.lastPaidMonth === ymKey;
      push({
        id: `bill_${bill.id}_${ymKey}`,
        date: billISO,
        kind: "bill",
        title: bill.title,
        shortTitle: bill.title,
        subtitle: `Recurring · ${bill.category}`,
        amountCents: bill.amountCents,
        isPaid,
        isOverdue: !isPaid && billISO < today,
        bill,
      });
    }

    // Plot saved Payroll Paydays (e.g., 15th Pay & Month-End Pay) every month
    if (state.payrollProfile && state.payrollProfile.payouts.length > 0) {
      for (const payout of state.payrollProfile.payouts) {
        const payISO = toISODate(year, month, Math.min(payout.payDay, maxDay));
        push({
          id: `payday_${payout.payDay}_${ymKey}`,
          date: payISO,
          kind: "payday",
          title: `Payday — ${payout.label}`,
          shortTitle: `Payday +${formatCompactPHP(payout.amountCents)}`,
          subtitle: `Payroll deposit (${state.payrollProfile.label})`,
          amountCents: payout.amountCents,
          isPaid: true,
          isOverdue: false,
        });
      }
    }

    return map;
  }, [
    state.loans,
    state.accounts,
    state.bills,
    state.payrollProfile,
    state.settings.reminderLeadDays,
    year,
    month,
    today,
  ]);

  const monthEventsList = useMemo(() => {
    return Array.from(eventsByDate.values())
      .flat()
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [eventsByDate]);

  const monthUnpaidTotalCents = useMemo(() => {
    return monthEventsList
      .filter(
        (ev) =>
          !ev.isPaid &&
          ev.kind !== "receivable" &&
          ev.kind !== "cc_stmt" &&
          ev.kind !== "payday"
      )
      .reduce((sum, ev) => sum + (ev.amountCents ?? 0), 0);
  }, [monthEventsList]);

  const totalDays = daysInMonth(year, month);
  const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const cells: Array<{ day: number | null; iso: string | null }> = [];
  for (let i = 0; i < firstWeekday; i++) cells.push({ day: null, iso: null });
  for (let d = 1; d <= totalDays; d++) {
    cells.push({ day: d, iso: toISODate(year, month, d) });
  }

  const prevMonth = () => {
    if (month === 1) {
      setYear((y) => y - 1);
      setMonth(12);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (month === 12) {
      setYear((y) => y + 1);
      setMonth(1);
    } else {
      setMonth((m) => m + 1);
    }
  };

  const handleExportICS = () => {
    const ics = generateCalendarICS(state.loans, state.accounts, state.bills);
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "talaan-due-dates.ics";
    a.click();
    URL.revokeObjectURL(url);
  };

  const selectedEvents = eventsByDate.get(selectedDate) ?? [];

  const cellHighlightClass = (dayEvents: CalendarEvent[], isSelected: boolean, isToday: boolean) => {
    if (isSelected) {
      return "border-[var(--fg)] bg-[var(--fg)] text-[var(--bg)] shadow-sm";
    }
    if (dayEvents.length > 0) {
      const hasOverdue = dayEvents.some((e) => e.isOverdue);
      const hasUnpaidLoan = dayEvents.some((e) => !e.isPaid && e.kind === "loan");
      const hasUnpaidBill = dayEvents.some((e) => !e.isPaid && e.kind === "bill");
      const hasCard = dayEvents.some((e) => e.kind === "cc_due" || e.kind === "cc_stmt");
      const allPaid = dayEvents.every((e) => e.isPaid);

      if (hasOverdue) {
        return "border-rose-500/70 bg-rose-500/15 hover:bg-rose-500/20";
      }
      if (hasUnpaidLoan) {
        return "border-amber-500/70 bg-amber-500/15 hover:bg-amber-500/20";
      }
      if (hasUnpaidBill) {
        return "border-violet-500/60 bg-violet-500/15 hover:bg-violet-500/20";
      }
      if (hasCard) {
        return "border-sky-500/60 bg-sky-500/15 hover:bg-sky-500/20";
      }
      if (allPaid) {
        return "border-emerald-500/50 bg-emerald-500/10 hover:bg-emerald-500/15";
      }
    }
    if (isToday) {
      return "border-emerald-500/70 bg-emerald-500/5";
    }
    return "border-[var(--border)] hover:bg-[var(--surface-muted)]";
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Due-Date Calendar</h1>
          <p className="text-xs text-[var(--fg-muted)] mt-0.5 tabular-nums">
            {eventsByDate.size} highlighted date{eventsByDate.size === 1 ? "" : "s"} in{" "}
            {MONTH_NAMES[month - 1]} &middot;{" "}
            <strong className="text-[var(--fg)]">
              {formatPHP(monthUnpaidTotalCents)}
            </strong>{" "}
            unpaid due
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportICS}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium hover:bg-[var(--surface-muted)] transition-colors duration-150 self-start sm:self-auto"
        >
          <Download className="h-3.5 w-3.5" />
          Export .ICS
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Calendar Grid */}
        <section className="lg:col-span-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold">
              {MONTH_NAMES[month - 1]} {year}
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={prevMonth}
                className="rounded-lg border border-[var(--border)] p-1.5 hover:bg-[var(--surface-muted)]"
                aria-label="Previous month"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setYear(initial.year);
                  setMonth(initial.month);
                  setSelectedDate(today);
                }}
                className="rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs font-medium hover:bg-[var(--surface-muted)]"
              >
                Today
              </button>
              <button
                type="button"
                onClick={nextMonth}
                className="rounded-lg border border-[var(--border)] p-1.5 hover:bg-[var(--surface-muted)]"
                aria-label="Next month"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 text-center text-[11px] font-medium text-[var(--fg-muted)] mb-2">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {cells.map((cell, idx) => {
              if (!cell.day || !cell.iso) {
                return <div key={`empty-${idx}`} className="h-16 sm:h-20" />;
              }
              const dayEvents = eventsByDate.get(cell.iso) ?? [];
              const isSelected = cell.iso === selectedDate;
              const isToday = cell.iso === today;
              const firstEvent = dayEvents[0];
              const dayTotalCents = dayEvents
                .filter((e) => !e.isPaid && e.kind !== "cc_stmt" && e.kind !== "receivable")
                .reduce((s, e) => s + (e.amountCents ?? 0), 0);

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => setSelectedDate(cell.iso!)}
                  className={`h-16 sm:h-20 rounded-xl border p-1.5 flex flex-col items-start justify-between text-left transition-all duration-150 overflow-hidden ${cellHighlightClass(
                    dayEvents,
                    isSelected,
                    isToday
                  )}`}
                >
                  <div className="w-full flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold tabular-nums leading-none">
                      {cell.day}
                    </span>
                    {dayEvents.length > 0 && (
                      <span
                        className={`h-2 w-2 rounded-full shrink-0 ${
                          firstEvent.isPaid
                            ? "bg-emerald-500"
                            : firstEvent.isOverdue
                              ? "bg-rose-500 animate-pulse"
                              : firstEvent.kind === "loan"
                                ? "bg-amber-500"
                                : firstEvent.kind === "bill"
                                  ? "bg-violet-500"
                                  : "bg-sky-500"
                        }`}
                      />
                    )}
                  </div>

                  {dayEvents.length > 0 && (
                    <div className="w-full space-y-0.5">
                      <p
                        className={`text-[10px] font-semibold leading-tight truncate ${
                          isSelected ? "text-[var(--bg)]" : "text-[var(--fg)]"
                        }`}
                      >
                        {firstEvent.shortTitle}
                      </p>
                      <div className="flex items-center justify-between gap-1">
                        {dayTotalCents > 0 ? (
                          <span
                            className={`text-[9px] font-medium tabular-nums truncate ${
                              isSelected
                                ? "text-[var(--bg)]/80"
                                : "text-[var(--fg-muted)]"
                            }`}
                          >
                            {formatCompactPHP(dayTotalCents)}
                          </span>
                        ) : (
                          <span
                            className={`text-[9px] truncate ${
                              isSelected
                                ? "text-[var(--bg)]/80"
                                : "text-[var(--fg-muted)]"
                            }`}
                          >
                            {firstEvent.isPaid ? "Paid" : "Cut-off"}
                          </span>
                        )}
                        {dayEvents.length > 1 && (
                          <span className="text-[9px] font-semibold opacity-75">
                            +{dayEvents.length - 1}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Legend */}
          <div className="mt-4 pt-3 border-t border-[var(--border)] flex flex-wrap gap-4 text-[11px] text-[var(--fg-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-rose-500/80" /> Overdue
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-amber-500/80" /> Loan Due
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-violet-500/80" /> Recurring Bill
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-sky-500/80" /> Credit Card
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500/80" /> Paid / Payday
            </span>
          </div>
        </section>

        {/* Selected Day Drawer + Month Agenda Fallback */}
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col">
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--fg-muted)]">
            Selected Date
          </p>
          <h3 className="text-base font-semibold mt-1 tabular-nums">{selectedDate}</h3>

          <div className="mt-4 flex-1 space-y-3">
            {selectedEvents.length === 0 ? (
              <div className="space-y-4">
                <p className="text-xs text-[var(--fg-muted)]">
                  Nothing due on this date.
                </p>

                {monthEventsList.length > 0 && (
                  <div className="pt-3 border-t border-[var(--border)] space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                      All Due Dates in {MONTH_NAMES[month - 1]}
                    </p>
                    <div className="space-y-2">
                      {monthEventsList.map((ev) => (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => setSelectedDate(ev.date)}
                          className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-left hover:border-[var(--fg)]/40 transition-colors flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-medium truncate">
                              {ev.title}
                            </p>
                            <p className="text-[11px] text-[var(--fg-muted)] tabular-nums">
                              {ev.date}
                            </p>
                          </div>
                          {ev.amountCents !== undefined && (
                            <span className="text-xs font-semibold tabular-nums shrink-0">
                              {formatPHP(ev.amountCents)}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              selectedEvents.map((ev) => {
                const payAcc =
                  ev.loan?.defaultAccountId ??
                  ev.bill?.defaultAccountId ??
                  liquidDefaultId;
                return (
                  <div
                    key={ev.id}
                    className={`rounded-xl border p-3.5 space-y-2 ${
                      ev.isOverdue
                        ? "border-rose-500/50 bg-rose-500/10"
                        : "border-[var(--border)] bg-[var(--bg)]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5">
                          {ev.isOverdue && (
                            <AlertCircle className="h-3.5 w-3.5 text-rose-500 shrink-0" />
                          )}
                          <p className="text-sm font-medium">{ev.title}</p>
                        </div>
                        <p className="text-xs text-[var(--fg-muted)]">{ev.subtitle}</p>
                      </div>
                      {ev.amountCents !== undefined && (
                        <span className="text-sm font-semibold tabular-nums">
                          {formatPHP(ev.amountCents)}
                        </span>
                      )}
                    </div>

                    {ev.kind === "payday" && liquidDefaultId && ev.amountCents ? (
                      state.transactions.some(
                        (t) =>
                          t.type === "income" &&
                          t.occurredOn === ev.date &&
                          t.note === ev.title
                      ) ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Deposited
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            logTransaction({
                              type: "income",
                              amountCents: ev.amountCents!,
                              category: "Salary",
                              accountId:
                                state.payrollProfile?.defaultDepositAccountId ??
                                state.accounts.find(
                                  (a) => !a.isArchived && a.type === "payroll"
                                )?.id ??
                                liquidDefaultId,
                              occurredOn: ev.date,
                              note: ev.title,
                            })
                          }
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 text-white py-1.5 text-xs font-medium hover:bg-emerald-500"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Log Payday Deposit
                        </button>
                      )
                    ) : ev.isPaid ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Paid
                      </span>
                    ) : ev.loan && payAcc ? (
                      <button
                        type="button"
                        onClick={() => markLoanPaid(ev.loan!.id, payAcc)}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] py-1.5 text-xs font-medium"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Mark Paid
                      </button>
                    ) : ev.bill && payAcc ? (
                      <button
                        type="button"
                        onClick={() => markBillPaid(ev.bill!.id, payAcc)}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] py-1.5 text-xs font-medium"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Mark Paid
                      </button>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
