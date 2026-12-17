"use client";

import React, { useEffect, useState } from "react";

interface LandingPageProps {
  clientId: string;
  googleButtonRef: React.RefObject<HTMLDivElement | null>;
}

const TARGET_SAFE_PESOS = 22170;
const TAGLINES = [
  "Loans on autopilot",
  "Due dates tracked",
  "Zero subscriptions",
];

export function LandingPage({ clientId, googleButtonRef }: LandingPageProps) {
  const [displayPesos, setDisplayPesos] = useState(0);
  const [taglineIndex, setTaglineIndex] = useState(0);

  // Smooth count-up animation for the hero Safe-to-Spend preview
  useEffect(() => {
    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (prefersReduced) {
      const id = requestAnimationFrame(() => setDisplayPesos(TARGET_SAFE_PESOS));
      return () => cancelAnimationFrame(id);
    }

    const duration = 950;
    const start = performance.now();
    let frame = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      // Ease-out quint
      const eased = 1 - Math.pow(1 - t, 5);
      setDisplayPesos(Math.round(TARGET_SAFE_PESOS * eased));
      if (t < 1) {
        frame = requestAnimationFrame(tick);
      }
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  // Subtle rotating 3-word micro-ticker
  useEffect(() => {
    const timer = window.setInterval(() => {
      setTaglineIndex((i) => (i + 1) % TAGLINES.length);
    }, 2600);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="relative min-h-[100dvh] w-full overflow-hidden bg-[#0c0d0e] text-[#f4f3ef] flex flex-col items-center justify-center px-5 py-10 selection:bg-emerald-500/30">
      {/* Subtle Architectural Hairline Grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.14]"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.08) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
          maskImage:
            "radial-gradient(ellipse 70% 60% at 50% 45%, black 25%, transparent 80%)",
        }}
      />

      {/* Breathing Ambient Emerald + Warm Aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[38%] h-[420px] w-[420px] sm:h-[540px] sm:w-[540px] rounded-full animate-talaan-aura"
        style={{
          background:
            "radial-gradient(circle, rgba(16,185,129,0.22) 0%, rgba(16,185,129,0.06) 40%, transparent 72%)",
          filter: "blur(32px)",
        }}
      />

      {/* Centered Minimal Login Stack */}
      <div className="relative z-10 w-full max-w-sm flex flex-col items-center text-center">
        {/* Brand Monogram Pill */}
        <div
          className="animate-talaan-fade-up inline-flex items-center gap-2.5 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 backdrop-blur-md"
          style={{ animationDelay: "0ms" }}
        >
          <span className="h-5 w-5 rounded-md bg-[#f4f3ef] text-[#0c0d0e] flex items-center justify-center text-[11px] font-bold">
            T
          </span>
          <span className="text-xs font-semibold tracking-tight">Talaan</span>
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
        </div>

        {/* One Punchy Headline */}
        <h1
          className="animate-talaan-fade-up mt-6 text-3xl sm:text-4xl font-semibold tracking-tight leading-[1.08]"
          style={{ animationDelay: "80ms" }}
        >
          Your money,
          <br />
          <span className="text-white/55">on autopilot.</span>
        </h1>

        {/* Kinetic Floating Preview Card */}
        <div
          className="animate-talaan-fade-up mt-7 w-full"
          style={{ animationDelay: "160ms" }}
        >
          <div className="animate-talaan-float rounded-2xl border border-white/12 bg-gradient-to-b from-white/[0.07] to-white/[0.02] p-4 text-left shadow-2xl shadow-black/60 backdrop-blur-xl">
            <div className="flex items-center justify-between text-[11px] text-white/50">
              <span className="uppercase tracking-wider font-medium">
                Safe to Spend
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Live
              </span>
            </div>

            <p className="mt-1.5 text-3xl font-semibold tracking-tight tabular-nums text-white">
              ₱{displayPesos.toLocaleString("en-PH")}.00
            </p>

            {/* Animated Loan & Card Bars */}
            <div className="mt-4 space-y-2.5 pt-3 border-t border-white/10">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-white/75 font-medium">Loans</span>
                  <span className="tabular-nums text-white/50">5 / 12 paid</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div className="h-full w-[42%] rounded-full bg-emerald-400 animate-talaan-bar" />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-white/75 font-medium">Credit Limit</span>
                  <span className="tabular-nums text-amber-300">37% used</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div className="h-full w-[37%] rounded-full bg-amber-400 animate-talaan-bar" />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Clean Single Sign-In Action */}
        <div
          className="animate-talaan-fade-up mt-7 w-full flex flex-col items-center gap-3"
          style={{ animationDelay: "240ms" }}
        >
          {clientId ? (
            <div className="min-h-[44px] flex items-center justify-center rounded-xl bg-white p-1 shadow-lg shadow-emerald-500/10 transition-transform duration-150 hover:scale-[1.02] active:scale-[0.98]">
              <div ref={googleButtonRef} />
            </div>
          ) : (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
              Missing <code>NEXT_PUBLIC_GOOGLE_CLIENT_ID</code>
            </div>
          )}

          {/* Minimal Rotating Micro-Ticker */}
          <p
            key={taglineIndex}
            className="animate-talaan-fade-up text-[11px] font-medium tracking-wide text-white/45"
          >
            {TAGLINES[taglineIndex]}
          </p>
        </div>
      </div>
    </div>
  );
}
