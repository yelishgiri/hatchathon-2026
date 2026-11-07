export type Severity = "High" | "Medium" | "Low";

export type Evidence = { kind: string; ref: string; detail: string };

export type Finding = {
  ref: string;
  test_id: string;
  test: string;
  assertion: string;
  area: string;
  headline: string;
  subject: string;
  severity: Severity;
  title: string;
  explanation: string;
  amount: number;
  date: string;
  fraud: boolean;
  evidence: Evidence[];
};

export type BankRec = {
  account: string;
  file: string;
  bank: number;
  book: number;
  matched: number;
  unexplained: number;
  flagged: number;
};

export type Engagement = {
  id: string;
  client: string;
  state: string;
  fy_start: string;
  fy_end: string;
  materiality: number;
  trivial: number;
  ledger: { lines: number; transactions: number; format: string; rows_in: number; removed: number };
  tests: { id: string; name: string }[];
  tests_run: string[];
  findings: Finding[];
  recs: BankRec[];
  budget_over: {
    code: string;
    account: string;
    fund: string;
    budget: number;
    actual: number;
    pct: number;
  }[];
  monthly: { month: string; amount: number }[];
  flagged: Flagged;
  rec_detail: RecDetail[];
  budget: BudgetLine[];
  gl: LedgerLine[];
};

const SEV_ORDER: Record<Severity, number> = { High: 0, Medium: 1, Low: 2 };

// Worst first: severity, then fraud indicators at any amount, then the largest amount.
export function triageOrder(findings: Finding[]): Finding[] {
  return [...findings].sort(
    (a, b) =>
      SEV_ORDER[a.severity] - SEV_ORDER[b.severity] ||
      Number(b.fraud) - Number(a.fraud) ||
      b.amount - a.amount,
  );
}

const usd = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function money(n: number): string {
  return `${n < 0 ? "−" : ""}$${usd.format(Math.abs(n))}`;
}

// QuickBooks names cash accounts like "Cash - Operating (FMB x4410)".
export function accountLabel(account: string) {
  const last4 = account.match(/x(\d{4})/)?.[1] ?? "";
  const name = account.replace(/^Cash\s*-\s*/, "").replace(/\s*\(.*\)$/, "");
  return { name, last4 };
}

export function fmtDate(d: string) {
  if (!d) return "";
  return new Date(d + "T00:00:00").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function fyLabel(fyEnd: string) {
  const d = new Date(fyEnd + "T00:00:00");
  return {
    year: d.getFullYear(),
    end: d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }),
  };
}

export type GLItem = {
  date: string;
  type: string;
  num: string;
  name: string;
  memo: string;
  amount: number;
  row: number;
};
export type BankItem = {
  date: string;
  description: string;
  check_no: string;
  amount: number;
  page: number;
  line: number;
};
export type RecDetail = {
  account: string;
  file: string;
  last4: string;
  beginning: number;
  bank: number;
  book: number;
  matched: number;
  unexplained: number;
  adjusted_bank: number;
  adjusted_book: number;
  outstanding: GLItem[];
  stale: GLItem[];
  unrecorded: BankItem[];
  discrepancies: { book: GLItem; bank: BankItem; reason: string }[];
};
export type BudgetLine = {
  code: string;
  fund: string;
  account: string;
  budget: number;
  actual: number;
  variance: number;
  pct: number | null;
};
export type LedgerLine = {
  row: number;
  trans: string;
  date: string;
  type: string;
  num: string;
  name: string;
  memo: string;
  code: string;
  account: string;
  fund: string;
  debit: number;
  credit: number;
  user: string;
  entered: string;
};

export type Flagged = {
  value: number;
  items: number;
  high: number;
  medium: number;
  by_area: { area: string; value: number; count: number }[];
  by_month: Record<string, number>;
};
