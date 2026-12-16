"use client";

import React, { useMemo, useState } from "react";
import {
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
  kind: "loan" | "bill" | "receivable" | "cc_due" | "cc_stmt";
  title: string;
  subtitle: string;
  amountCents?: number;
  isPaid: boolean;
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

export function CalendarView() {
  const { state, today, markLoanPaid, markBillPaid } = useLedger();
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
          subtitle: `${loan.counterparty} · Term ${slot.termNumber}/${loan.totalTerms}`,
          amountCents: slot.amountCents,
          isPaid: slot.status === "paid",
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
          subtitle: "Credit card payment due",
          amountCents: acc.balanceCents,
          isPaid: acc.balanceCents === 0,
        });
      }
      if (acc.statementDay) {
        const stmtISO = toISODate(year, month, Math.min(acc.statementDay, maxDay));
        push({
          id: `cc_stmt_${acc.id}_${year}_${month}`,
          date: stmtISO,
          kind: "cc_stmt",
          title: `${acc.name} — Statement Cut-Off`,
          subtitle: "Billing cycle closes",
          isPaid: false,
        });
      }
    }

    const ymKey = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
    for (const bill of state.bills) {
      if (!bill.isActive) continue;
      const billISO = toISODate(year, month, Math.min(bill.dueDay, maxDay));
      push({
        id: `bill_${bill.id}_${ymKey}`,
        date: billISO,
        kind: "bill",
        title: bill.title,
        subtitle: `Recurring · ${bill.category}`,
        amountCents: bill.amountCents,
        isPaid: bill.lastPaidMonth === ymKey,
        bill,
      });
    }

    return map;
  }, [state.loans, state.accounts, state.bills, state.settings.reminderLeadDays, year, month, today]);

  const totalDays = daysInMonth(year, month);
  const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay(); // 0=Sun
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Due-Date Calendar</h1>
          <p className="text-xs text-[var(--fg-muted)] mt-0.5">
            Every loan installment and credit card due date on one monthly timeline.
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
        <section className="lg:col-span-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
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
                return <div key={`empty-${idx}`} className="h-14 sm:h-16" />;
              }
              const dayEvents = eventsByDate.get(cell.iso) ?? [];
              const isSelected = cell.iso === selectedDate;
              const isToday = cell.iso === today;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => setSelectedDate(cell.iso!)}
                  className={`h-14 sm:h-16 rounded-xl border p-1.5 flex flex-col items-start justify-between text-left transition-colors duration-150 ${
                    isSelected
                      ? "border-[var(--fg)] bg-[var(--fg)] text-[var(--bg)]"
                      : isToday
                        ? "border-amber-500/60 bg-amber-500/5"
                        : "border-[var(--border)] hover:bg-[var(--surface-muted)]"
                  }`}
                >
                  <span className="text-xs font-medium tabular-nums">{cell.day}</span>
                  {dayEvents.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {dayEvents.slice(0, 4).map((ev) => (
                        <span
                          key={ev.id}
                          className={`h-1.5 w-1.5 rounded-full ${
                            ev.isPaid
                              ? "bg-emerald-500"
                              : ev.kind === "loan"
                                ? "bg-amber-500"
                                : ev.kind === "bill"
                                  ? "bg-violet-500"
                                  : ev.kind === "cc_due" || ev.kind === "cc_stmt"
                                    ? "bg-sky-500"
                                    : "bg-emerald-500"
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Legend */}
          <div className="mt-4 pt-3 border-t border-[var(--border)] flex flex-wrap gap-4 text-[11px] text-[var(--fg-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-500" /> Loan Due
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-violet-500" /> Recurring Bill
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-sky-500" /> Credit Card
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-500" /> Paid / Receivable
            </span>
          </div>
        </section>

        {/* Selected Day Drawer */}
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col">
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--fg-muted)]">
            Selected Date
          </p>
          <h3 className="text-base font-semibold mt-1 tabular-nums">{selectedDate}</h3>

          <div className="mt-4 flex-1 space-y-3">
            {selectedEvents.length === 0 ? (
              <p className="text-sm text-[var(--fg-muted)]">
                Nothing due on this date.
              </p>
            ) : (
              selectedEvents.map((ev) => {
                const payAcc =
                  ev.loan?.defaultAccountId ??
                  ev.bill?.defaultAccountId ??
                  liquidDefaultId;
                return (
                  <div
                    key={ev.id}
                    className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium">{ev.title}</p>
                        <p className="text-xs text-[var(--fg-muted)]">{ev.subtitle}</p>
                      </div>
                      {ev.amountCents !== undefined && (
                        <span className="text-sm font-semibold tabular-nums">
                          {formatPHP(ev.amountCents)}
                        </span>
                      )}
                    </div>

                    {ev.isPaid ? (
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
