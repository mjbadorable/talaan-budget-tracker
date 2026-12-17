"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { formatPHP } from "@/lib/finance";

export const IOS_SPRING = {
  type: "spring" as const,
  stiffness: 420,
  damping: 34,
  mass: 0.85,
};

export const SOFT_SPRING = {
  type: "spring" as const,
  stiffness: 320,
  damping: 30,
};

export function MotionRoot({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

/**
 * Smoothly interpolates integer centavos whenever the figure changes.
 */
export function AnimatedPeso({
  cents,
  className = "",
}: {
  cents: number;
  className?: string;
}) {
  const [shown, setShown] = useState(cents);
  const prevRef = useRef(cents);

  useEffect(() => {
    const from = prevRef.current;
    const to = cents;
    if (from === to) return;

    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (prefersReduced) {
      prevRef.current = to;
      const id = requestAnimationFrame(() => setShown(to));
      return () => cancelAnimationFrame(id);
    }

    const duration = 520;
    const start = performance.now();
    let frame = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 4);
      setShown(Math.round(from + (to - from) * eased));
      if (t < 1) {
        frame = requestAnimationFrame(tick);
      } else {
        prevRef.current = to;
      }
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [cents]);

  return <span className={`tabular-nums ${className}`}>{formatPHP(shown)}</span>;
}

/**
 * GPU-composited progress bar with smooth iOS spring fill.
 */
export function SpringProgressBar({
  pct,
  barClassName,
  trackClassName = "h-2 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]",
}: {
  pct: number;
  barClassName: string;
  trackClassName?: string;
}) {
  const clamped = Math.max(0, Math.min(100, pct));
  return (
    <div className={trackClassName}>
      <motion.div
        className={`h-full rounded-full ${barClassName}`}
        initial={{ scaleX: 0 }}
        animate={{ scaleX: clamped / 100 }}
        transition={SOFT_SPRING}
        style={{ transformOrigin: "left center", width: "100%" }}
      />
    </div>
  );
}

/**
 * iOS-style spring bottom sheet (mobile) / spring dialog (desktop).
 */
export function SpringSheet({
  open,
  onClose,
  ariaLabel,
  maxWidthClass = "sm:max-w-sm",
  children,
}: {
  open: boolean;
  onClose: () => void;
  ariaLabel: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="sheet-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
        >
          <motion.div
            key="sheet-panel"
            initial={{ opacity: 0, y: 40, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 32, scale: 0.98 }}
            transition={IOS_SPRING}
            className={`w-full ${maxWidthClass} rounded-t-2xl sm:rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl`}
          >
            <div className="sm:hidden mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--border)]" />
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
