import { parsePHPToCents } from "./finance";
import type { PayrollDeduction, PayrollPayout, PayrollProfile } from "./types";

const MONEY_PATTERN = /(?:₱|PHP)?\s*(\d{1,3}(?:,\d{3})*(?:\.\d{2})|\d+\.\d{2})/gi;

function extractLastAmountCents(line: string): number {
  const matches = Array.from(line.matchAll(MONEY_PATTERN));
  if (matches.length === 0) return 0;
  const last = matches[matches.length - 1]?.[1] ?? "";
  return parsePHPToCents(last);
}

const KNOWN_DEDUCTION_PATTERNS: Array<{ pattern: RegExp; cleanLabel: string }> = [
  { pattern: /\bwithholding\s*tax\b/i, cleanLabel: "Withholding Tax" },
  { pattern: /\bsss\s*premium\b(?!.*adjust)/i, cleanLabel: "SSS Premium" },
  { pattern: /\bsss\s*salary\s*loan\b/i, cleanLabel: "SSS Salary Loan" },
  { pattern: /\bsss\s*calamity\s*loan\b/i, cleanLabel: "SSS Calamity Loan" },
  { pattern: /\bphilhealth\b(?!.*adjust)/i, cleanLabel: "PhilHealth" },
  { pattern: /\bpag-?ibig\s*(?:premium|contrib)/i, cleanLabel: "Pag-IBIG Premium" },
  { pattern: /\bpag-?ibig\s*mpl\b/i, cleanLabel: "Pag-IBIG MPL Loan" },
  { pattern: /\bpag-?ibig\s*housing\b/i, cleanLabel: "Pag-IBIG Housing" },
  { pattern: /\bmedicard\b|\bhmo\b/i, cleanLabel: "Medicard / HMO" },
  { pattern: /\binsurance\b/i, cleanLabel: "Insurance" },
  { pattern: /\bdues\b|\bagency\s*fees?\b/i, cleanLabel: "Union / Agency Dues" },
  { pattern: /\babsences?\b|\blates?\b/i, cleanLabel: "Absences / Lates" },
  { pattern: /\bsalary\s*loan\b|\badvances?\b/i, cleanLabel: "Salary Loan / Advances" },
  { pattern: /\bcredit\s*union\b/i, cleanLabel: "Credit Union" },
  { pattern: /\btuition\b/i, cleanLabel: "Tuition Deduction" },
];

/**
 * Parses raw text extracted from any PH or general payslip (PDF, TXT, CSV)
 * into a structured PayrollProfile with itemized deductions and payday splits.
 */
export function parsePayrollText(rawText: string, todayISO: string): PayrollProfile {
  const lines = rawText
    .replace(/\r/g, "\n")
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  let label = "Monthly Payroll";
  let grossPayCents = 0;
  let netPayCents = 0;
  const deductions: PayrollDeduction[] = [];
  const seenDeductions = new Set<string>();
  let pay15Cents = 0;
  let pay30Cents = 0;

  for (const line of lines) {
    // Pay period label (e.g., "PAYSLIP FOR THE MONTH OF: AUGUST 2026")
    const periodMatch = /(?:month\s+of|pay\s*period|period)[:\s]+([A-Za-z]+\s+\d{4})/i.exec(
      line
    );
    if (periodMatch?.[1]) {
      label = periodMatch[1].trim();
    }

    const amount = extractLastAmountCents(line);
    if (amount <= 0) continue;

    if (/\bgross\s*(?:pay|income|salary)\b/i.test(line)) {
      grossPayCents = amount;
      continue;
    }

    if (/\bnet\s*(?:salary|pay|income)\b|\btake\s*home\b/i.test(line)) {
      netPayCents = amount;
      continue;
    }

    if (/\b15th\s*pay\b|\b15th\s*cut/i.test(line)) {
      pay15Cents = amount;
      continue;
    }

    if (/\bmonth\s*end\s*pay\b|\b30th\s*pay\b|\bend\s*of\s*month\b/i.test(line)) {
      pay30Cents = amount;
      continue;
    }

    for (const rule of KNOWN_DEDUCTION_PATTERNS) {
      if (rule.pattern.test(line) && !seenDeductions.has(rule.cleanLabel)) {
        seenDeductions.add(rule.cleanLabel);
        deductions.push({ label: rule.cleanLabel, amountCents: amount });
        break;
      }
    }
  }

  const summedDeductions = deductions.reduce((s, d) => s + d.amountCents, 0);

  // Infer missing totals safely
  if (netPayCents === 0 && pay15Cents + pay30Cents > 0) {
    netPayCents = pay15Cents + pay30Cents;
  }
  if (grossPayCents === 0 && netPayCents > 0) {
    grossPayCents = netPayCents + summedDeductions;
  }
  if (netPayCents === 0 && grossPayCents > 0) {
    netPayCents = Math.max(0, grossPayCents - summedDeductions);
  }

  const totalDeductionsCents =
    grossPayCents > netPayCents ? grossPayCents - netPayCents : summedDeductions;

  const payouts: PayrollPayout[] = [];
  if (pay15Cents > 0 || pay30Cents > 0) {
    if (pay15Cents > 0) {
      payouts.push({ label: "15th Pay", payDay: 15, amountCents: pay15Cents });
    }
    if (pay30Cents > 0) {
      payouts.push({ label: "Month-End Pay", payDay: 30, amountCents: pay30Cents });
    }
  } else if (netPayCents > 0) {
    // Default semi-monthly 50/50 split (editable by user before saving)
    const firstHalf = Math.ceil(netPayCents / 2);
    const secondHalf = netPayCents - firstHalf;
    payouts.push(
      { label: "15th Pay", payDay: 15, amountCents: firstHalf },
      { label: "Month-End Pay", payDay: 30, amountCents: secondHalf }
    );
  }

  return {
    label,
    grossPayCents,
    totalDeductionsCents,
    netPayCents,
    deductions,
    payouts,
    updatedAt: todayISO,
  };
}

/**
 * Extracts readable text client-side from PDF, TXT, or CSV payslip files.
 * Runs 100% locally in the browser — never uploads your payslip file to any external AI server.
 */
export async function extractTextFromPayrollFile(file: File): Promise<string> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".txt") || lower.endsWith(".csv") || file.type.startsWith("text/")) {
    return file.text();
  }

  if (lower.endsWith(".pdf") || file.type === "application/pdf") {
    const pdfjs = await import("pdfjs-dist");
    // Use unpkg CDN worker matching installed pdfjs-dist version or disableWorker fallback
    const buffer = await file.arrayBuffer();
    const loadingTask = pdfjs.getDocument({
      data: new Uint8Array(buffer),
      useWorkerFetch: false,
    });
    const pdf = await loadingTask.promise;
    const pageTexts: string[] = [];

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();
      // Group text items by approximate Y coordinate so table rows stay on one line
      const rows = new Map<number, Array<{ x: number; str: string }>>();
      for (const rawItem of content.items) {
        if (!("str" in rawItem) || !rawItem.str.trim()) continue;
        const transform = rawItem.transform as number[];
        const x = transform[4] ?? 0;
        const y = Math.round((transform[5] ?? 0) / 4) * 4;
        const bucket = rows.get(y) ?? [];
        bucket.push({ x, str: rawItem.str });
        rows.set(y, bucket);
      }
      const sortedYs = Array.from(rows.keys()).sort((a, b) => b - a);
      for (const y of sortedYs) {
        const line = (rows.get(y) ?? [])
          .sort((a, b) => a.x - b.x)
          .map((item) => item.str)
          .join(" ");
        pageTexts.push(line);
      }
    }
    return pageTexts.join("\n");
  }

  throw new Error(
    "Unsupported file format. Please upload a PDF, TXT, or CSV payslip (or paste the payslip text below)."
  );
}
