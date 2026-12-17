"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { daysInMonth, parseISODate, toISODate } from "@/lib/finance";

export interface SelectOption {
  value: string;
  label: string;
  sublabel?: string;
}

interface PremiumSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  emptyText?: string;
  ariaLabel?: string;
}

export function PremiumSelect({
  value,
  onChange,
  options,
  placeholder = "Select option",
  emptyText = "No options available",
  ariaLabel,
}: PremiumSelectProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const selected = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value]
  );

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`w-full flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm text-left transition-all duration-150 ${
          open
            ? "border-emerald-500/70 ring-2 ring-emerald-500/15 bg-[var(--bg)]"
            : "border-[var(--border)] bg-[var(--bg)] hover:border-[var(--fg)]/35"
        }`}
      >
        <span className="truncate font-medium">
          {selected ? (
            selected.label
          ) : (
            <span className="text-[var(--fg-muted)] font-normal">
              {placeholder}
            </span>
          )}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[var(--fg-muted)] transition-transform duration-150 ${
            open ? "rotate-180 text-[var(--fg)]" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute left-0 right-0 z-50 mt-1.5 max-h-56 overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-xl shadow-black/25 backdrop-blur-xl animate-talaan-fade-up"
        >
          {options.length === 0 ? (
            <p className="px-3 py-2.5 text-xs text-[var(--fg-muted)]">
              {emptyText}
            </p>
          ) : (
            options.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm transition-colors duration-100 ${
                    isSelected
                      ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-medium"
                      : "text-[var(--fg)] hover:bg-[var(--surface-muted)]"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate leading-tight">{opt.label}</p>
                    {opt.sublabel && (
                      <p className="text-[11px] text-[var(--fg-muted)] truncate mt-0.5 tabular-nums">
                        {opt.sublabel}
                      </p>
                    )}
                  </div>
                  {isSelected && (
                    <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  )}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const MONTH_FULL = [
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

function formatHumanDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const { year, month, day } = parseISODate(iso);
  return `${MONTH_SHORT[month - 1] ?? "Jan"} ${day}, ${year}`;
}

interface PremiumDatePickerProps {
  value: string;
  onChange: (isoDate: string) => void;
  todayISO: string;
  ariaLabel?: string;
}

export function PremiumDatePicker({
  value,
  onChange,
  todayISO,
  ariaLabel = "Select date",
}: PremiumDatePickerProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const initialParsed = parseISODate(
    /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : todayISO
  );
  const [viewYear, setViewYear] = useState(initialParsed.year);
  const [viewMonth, setViewMonth] = useState(initialParsed.month);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const openPicker = () => {
    const parsed = parseISODate(
      /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : todayISO
    );
    setViewYear(parsed.year);
    setViewMonth(parsed.month);
    setOpen((o) => !o);
  };

  const prevMonth = () => {
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 12) {
      setViewYear((y) => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const totalDays = daysInMonth(viewYear, viewMonth);
  const firstWeekday = new Date(Date.UTC(viewYear, viewMonth - 1, 1)).getUTCDay();
  const cells: Array<{ day: number | null; iso: string | null }> = [];
  for (let i = 0; i < firstWeekday; i++) cells.push({ day: null, iso: null });
  for (let d = 1; d <= totalDays; d++) {
    cells.push({ day: d, iso: toISODate(viewYear, viewMonth, d) });
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={openPicker}
        className={`w-full flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm text-left tabular-nums transition-all duration-150 ${
          open
            ? "border-emerald-500/70 ring-2 ring-emerald-500/15 bg-[var(--bg)]"
            : "border-[var(--border)] bg-[var(--bg)] hover:border-[var(--fg)]/35"
        }`}
      >
        <span className="font-medium truncate">{formatHumanDate(value)}</span>
        <CalendarDays className="h-4 w-4 shrink-0 text-[var(--fg-muted)]" />
      </button>

      {open && (
        <div className="absolute left-0 z-50 mt-1.5 w-72 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-2xl shadow-black/30 backdrop-blur-xl animate-talaan-fade-up">
          {/* Month Header */}
          <div className="flex items-center justify-between mb-3">
            <button
              type="button"
              onClick={prevMonth}
              className="rounded-lg border border-[var(--border)] p-1.5 text-[var(--fg-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--fg)]"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="text-xs font-semibold tracking-tight">
              {MONTH_FULL[viewMonth - 1]} {viewYear}
            </span>
            <button
              type="button"
              onClick={nextMonth}
              className="rounded-lg border border-[var(--border)] p-1.5 text-[var(--fg-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--fg)]"
              aria-label="Next month"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Weekday Labels */}
          <div className="grid grid-cols-7 text-center text-[10px] font-medium text-[var(--fg-muted)] mb-1">
            {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          {/* Day Grid */}
          <div className="grid grid-cols-7 gap-1">
            {cells.map((cell, idx) => {
              if (!cell.day || !cell.iso) {
                return <div key={`blank-${idx}`} className="h-8" />;
              }
              const isSelected = cell.iso === value;
              const isToday = cell.iso === todayISO;
              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => {
                    onChange(cell.iso!);
                    setOpen(false);
                  }}
                  className={`h-8 rounded-lg text-xs font-medium tabular-nums transition-colors duration-100 ${
                    isSelected
                      ? "bg-emerald-600 text-white font-semibold shadow-xs"
                      : isToday
                        ? "border border-emerald-500/50 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10"
                        : "hover:bg-[var(--surface-muted)]"
                  }`}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          {/* Footer Quick Today */}
          <div className="mt-2.5 pt-2 border-t border-[var(--border)] flex items-center justify-between text-[11px]">
            <button
              type="button"
              onClick={() => {
                onChange(todayISO);
                setOpen(false);
              }}
              className="font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              Select Today
            </button>
            <span className="text-[var(--fg-muted)] tabular-nums">{value}</span>
          </div>
        </div>
      )}
    </div>
  );
}
