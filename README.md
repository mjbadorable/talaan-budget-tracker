<div align="center">

<img src="public/icon.svg" alt="Talaan Logo" width="72" height="72" />

# Talaan — Personal Loan & Budget Command Center

**Know what's safe to spend after every loan and bill is covered.**  
A private, zero-subscription personal finance & loan-automation PWA synced in real time across iPhone and desktop.

[![Live App](https://img.shields.io/badge/Live_App-talaan--budget--tracker.vercel.app-141413?style=for-the-badge&logo=vercel&logoColor=white)](https://talaan-budget-tracker.vercel.app/)
[![Next.js 16](https://img.shields.io/badge/Next.js-16.5-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![React 19](https://img.shields.io/badge/React-19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Convex](https://img.shields.io/badge/Convex-Cloud_Sync-EE342F?style=for-the-badge)](https://convex.dev/)
[![Vitest](https://img.shields.io/badge/Vitest-16%2F16_Passing-10B981?style=for-the-badge&logo=vitest&logoColor=white)](https://vitest.dev/)

</div>

---

## Visual Highlights

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/01-safe-to-spend.jpg" alt="Talaan Safe to Spend & Natural Quick Log" />
      <br />
      <strong>1. Safe to Spend &amp; Quick Log</strong><br />
      <sub>Liquid cash minus upcoming loans &amp; bills before your next payday, plus natural-language quick entry.</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/02-automated-loans.jpg" alt="Talaan Automated Loans & Recurring Bills" />
      <br />
      <strong>2. Automated Loans &amp; Bills</strong><br />
      <sub>Fixed loans, CC installments, recurring bills, and receivables with 1-tap Mark Paid, Undo, and payoff countdown.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/03-calendar-and-cards.jpg" alt="Talaan Due-Date Calendar & Credit Card Limits" />
      <br />
      <strong>3. Due-Date Calendar &amp; Card Limits</strong><br />
      <sub>Color-coded monthly schedule with 1-click <code>.ics</code> export and 30%/75% credit card utilization guards.</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/04-reports-and-iphone.jpg" alt="Talaan Weekly Reports & iPhone Widget + Siri" />
      <br />
      <strong>4. Weekly Habits &amp; iPhone Integration</strong><br />
      <sub>Weekly/monthly budget caps, habit delta, CSV backup, live iPhone Home Screen widget, and Siri Quick-Log.</sub>
    </td>
  </tr>
</table>

---

## Why Talaan?

Most personal finance apps lock basic syncing, loan tracking, or budgeting behind monthly subscriptions. **Talaan** is built to run at **₱0/month forever** on Vercel + Convex free tiers while combining the highest-leverage ideas from modern PH finance tools:

- **Loan-First Cashflow ("Safe to Spend"):** Automatically subtracts unpaid loans and recurring bills due before your next payday (`15th & 30th` or `Monthly`) from your liquid cash, while keeping receivables (*Owed to Me*) separate so unpaid *utang* never inflates your safe cash.
- **Set-Once Loan Automation:** Supports **Fixed Installments**, **Credit Card Installments** (linked to card utilization), **Recurring Bills & Subscriptions**, and **Receivables**. Supports pre-existing `paidTerms` so you can migrate ongoing loans in seconds.
- **1-Tap Atomic Payments + Undo:** Marking a loan term paid atomically increments progress (`5/12` → `6/12`), logs the transaction, adjusts your wallet/card balance, advances the next due date, and marks the loan `completed` on the final term—with full 1-tap **Undo**.
- **Due-Date Calendar & Reminders:** Monthly calendar with color-coded dots (Loans, Recurring Bills, Credit Cards, Paid), 1-click `.ics` export for Google/Apple Calendar, an in-app overdue/due-soon banner, and a **daily 8:00 AM Asia/Manila Convex Cron** for webhook alerts.
- **Credit Card Limit Guard:** Tracks Used, Available, and Total Credit Limit per card with `30%` watch and `75%` danger indicators, plus inline **Pay Card** transfers.
- **Weekly & Monthly Habit Reports:** Compares spending week-over-week and month-over-month against editable category budget caps, with formula-injection-safe **CSV export**.

---

## System Architecture

```mermaid
flowchart LR
  subgraph Client["Clients (Zero Subscription)"]
    PWA["iPhone PWA & Desktop Web<br/>Next.js 16 + Tailwind v4"]
    Widget["iPhone Home Screen Widget<br/>Scriptable (Free)"]
    Siri["Hey Siri, Log Expense<br/>Apple Shortcuts (Built-in)"]
  end

  subgraph Edge["Vercel Edge"]
    Next["App Router + Strict CSP<br/>HSTS · XFO DENY · PWA Manifest"]
  end

  subgraph Auth["Identity"]
    Google["Google Identity Services<br/>Forced English (?hl=en)"]
  end

  subgraph Backend["Convex Production (ap-southeast-2)"]
    Gate["requireOwnerUserId<br/>JWT + ALLOWED_USER_EMAIL"]
    DB["7 Relational Tables<br/>accounts · loans · loanPayments<br/>transactions · budgets · bills · userSettings"]
    HTTP["Convex HTTP Router<br/>/api/widget-summary · /api/quick-log<br/>Constant-Time MOBILE_API_TOKEN"]
    Cron["Daily Cron (8:00 AM Manila)<br/>Due-Date Digest Webhook"]
  end

  PWA --> Next
  PWA --> Google
  Google -->|ID Token| Gate
  PWA <-->|Real-Time Sync| Gate
  Gate --> DB
  Widget -->|GET Bearer Token| HTTP
  Siri -->|POST Bearer Token| HTTP
  HTTP --> DB
  Cron --> DB
```

---

## Tech Stack

| Layer | Technology | Role |
|---|---|---|
| **Framework** | Next.js 16.5 (App Router, Turbopack) + React 19 | Static + client-interactive PWA shell, dynamic PNG icon routes (`/apple-icon`, `/icon`), `/manifest.webmanifest` |
| **Language & Styling** | TypeScript 5 + Tailwind CSS v4 + Lucide Icons | Editorial Paper & Obsidian light/dark themes, `tabular-nums`, iOS safe-area insets |
| **Backend & Real-Time DB** | Convex (Production `ap-southeast-2`) | 7-table strictly-validated schema, 17+ atomic mutations/queries, HTTP actions, daily cron |
| **Authentication** | Google Identity Services + Convex JWT Auth | Single-owner private lock (`ALLOWED_USER_EMAIL`), sessionStorage token handling, `CloudSessionErrorBoundary` |
| **Testing & Quality** | Vitest + ESLint + `tsc --noEmit` | 16/16 TDD unit tests for integer centavos, month-end due-day clamping, card utilization, and CSV/ICS |
| **Hosting** | Vercel (Free Tier) | Global edge delivery (`sin1`), strict CSP, HSTS, `nosniff`, `X-Frame-Options: DENY` |

---

## Domain Invariants & Security Guarantees

| Guarantee | Implementation |
|---|---|
| **Zero Floating-Point Money Drift** | All PHP values are stored and computed in integer centavos (`amountCents`) via `parsePHPToCents` / `formatPHP`. |
| **Manila Calendar & Month-End Clamping** | Local `YYYY-MM-DD` dates in `Asia/Manila`; `dueDay: 31` automatically clamps to `Feb 28/29` and `Apr 30`. |
| **Idempotent Atomic Loan Payments** | `by_loan_term` index prevents double-charging on accidental double-taps; `undoLoanPayment` reverses all balances atomically. |
| **Private Single-Owner Lock** | Every Convex query/mutation verifies Google JWT `emailVerified !== false` and `ALLOWED_USER_EMAIL`. |
| **Mobile API Bearer Guard** | Constant-time string comparison against `MOBILE_API_TOKEN` for iPhone Widget & Siri endpoints. |
| **Formula-Safe CSV Export** | Leading `=`, `+`, `-`, `@`, `\t`, `\r` cells are prefixed with `'` to prevent spreadsheet formula injection. |

---

## iPhone PWA, Home Screen Widget & Siri Setup (₱0 Forever)

1. **Install as Full-Screen iPhone App:** Open [talaan-budget-tracker.vercel.app](https://talaan-budget-tracker.vercel.app/) in **Safari** → **Share** → **Add to Home Screen**.
2. **Live Home Screen Widget:** Install the free **Scriptable** app from the App Store, paste [`docs/iphone-widget.js`](docs/iphone-widget.js), set your `MOBILE_API_TOKEN`, and add a Small/Medium Scriptable widget on your Home Screen.
3. **"Hey Siri, Log Expense":** Create an Apple Shortcut that asks for text input and `POST`s `{ "text": "<input>" }` with `Authorization: Bearer <MOBILE_API_TOKEN>` to `https://<your-deployment>.convex.site/api/quick-log`.

---

## Local Development & Deployment

```powershell
# 1. Install dependencies
npm install

# 2. Configure local environment (see .env.example)
# NEXT_PUBLIC_CONVEX_URL=https://<your-deployment>.convex.cloud
# NEXT_PUBLIC_GOOGLE_CLIENT_ID=<your-google-oauth-web-client-id>

# 3. Run verification gates
npm run typecheck
npm run lint
npm test
npm run build

# 4. Start local dev server
npm run dev
```

To push Convex schema, mutations, HTTP endpoints, and daily cron directly to Production:
```powershell
$env:CONVEX_DEPLOY_KEY='prod:<your-production-deploy-key>'
npx convex deploy --yes
```
