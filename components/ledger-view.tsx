"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CodeIcon,
  CornerDownLeftIcon,
  LoaderIcon,
  SearchIcon,
  SparklesIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { fmtDate, money, type LedgerLine } from "@/lib/format";

type AskResult = {
  question: string;
  engine: string;
  explanation: string;
  spec: unknown;
  count: number;
  total: number;
  rows: {
    date: string;
    type: string;
    num: string;
    name: string;
    memo: string;
    amount: number;
    fund: string;
    user: string;
    source_rows: string;
  }[];
};

const EXAMPLES = [
  "Payments to Riverbend",
  "Journal entries on weekends",
  "Checks over $4,000 in September",
  "Top 5 largest checks from the street fund",
];
const PAGE = 25;

export function LedgerView({ lines }: { lines: LedgerLine[] }) {
  const params = useSearchParams();
  const router = useRouter();
  const initial = params.get("q") ?? "";
  const [q, setQ] = useState(initial);
  const [result, setResult] = useState<AskResult | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const [showSpec, setShowSpec] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const run = useCallback(
    async (question: string) => {
      const text = question.trim();
      if (!text) return;
      setQ(text);
      setState("loading");
      router.replace(`/ledger?q=${encodeURIComponent(text)}`, { scroll: false });
      try {
        const res = await fetch("/api/ask", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ question: text }),
        });
        if (!res.ok) throw new Error(String(res.status));
        setResult((await res.json()) as AskResult);
        setState("idle");
      } catch {
        setResult(null);
        setState("error");
      }
    },
    [router],
  );

  // A question passed from the Ask bar on another page runs once, not on every render.
  const ran = useRef(false);
  useEffect(() => {
    if (initial && !ran.current) {
      ran.current = true;
      void run(initial);
    }
  }, [initial, run]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === "/" && !["INPUT", "TEXTAREA"].includes(t.tagName)) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <div className="px-4 lg:px-6">
        <Card className="rounded-[10px] shadow-none">
          <CardHeader>
            <CardTitle className="font-title text-lg">Ask the Ledger</CardTitle>
            <CardDescription>
              Your question becomes a filter you can read, then runs on the ledger. AI never
              calculates the numbers.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void run(q);
              }}
              className="bg-background focus-within:border-sky flex h-11 items-center gap-3 rounded-lg border px-3"
            >
              <SparklesIcon className="text-sky size-4" />
              <label htmlFor="ledger-ask" className="sr-only">
                Question
              </label>
              <input
                id="ledger-ask"
                ref={inputRef}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Checks over $2,500 to new vendors in September"
                className="placeholder:text-muted-foreground h-full flex-1 bg-transparent text-[15px] outline-none"
                autoComplete="off"
              />
              <Button type="submit" size="sm" disabled={state === "loading" || !q.trim()}>
                {state === "loading" ? (
                  <LoaderIcon className="animate-spin" />
                ) : (
                  <CornerDownLeftIcon />
                )}
                Ask
              </Button>
            </form>
            <div className="flex flex-wrap gap-2">
              {EXAMPLES.map((x) => (
                <Button
                  key={x}
                  variant="outline"
                  size="sm"
                  className="bg-card"
                  onClick={() => void run(x)}
                >
                  {x}
                </Button>
              ))}
            </div>

            {state === "error" && (
              <p className="bg-pencil-wash text-pencil flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm">
                <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" />
                <span>
                  The audit engine isn&apos;t answering. Start it from the repo with{" "}
                  <code className="font-mono">.venv/bin/uvicorn api.server:app --port 8000</code>,
                  then ask again.
                </span>
              </p>
            )}

            {result && (
              <section className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <p className="font-medium">{result.explanation || "Filter"}</p>
                  <Badge variant="outline" className="text-muted-foreground">
                    {result.engine === "claude" ? "Parsed by Claude" : "Parsed by rules"}
                  </Badge>
                  <span className="text-muted-foreground text-sm tabular-nums">
                    {result.count} {result.count === 1 ? "transaction" : "transactions"},{" "}
                    {money(result.total)}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="ml-auto"
                    onClick={() => setShowSpec((s) => !s)}
                  >
                    <CodeIcon data-icon="inline-start" />
                    {showSpec ? "Hide the filter" : "Show the filter that ran"}
                  </Button>
                </div>
                {showSpec && (
                  <pre className="bg-muted overflow-x-auto rounded-lg p-3 font-mono text-xs leading-relaxed">
                    {JSON.stringify(result.spec, null, 2)}
                  </pre>
                )}
                <div className="overflow-hidden rounded-lg border">
                  <Table>
                    <TableHeader className="bg-muted">
                      <TableRow className="hover:bg-transparent">
                        <TableHead className="pl-3">Date</TableHead>
                        <TableHead>Entry</TableHead>
                        <TableHead>Name</TableHead>
                        <TableHead>Memo</TableHead>
                        <TableHead>Fund</TableHead>
                        <TableHead className="text-right">Amount</TableHead>
                        <TableHead className="pr-3">GL rows</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {result.rows.map((r, i) => (
                        <TableRow key={i} className="h-10">
                          <TableCell className="text-muted-foreground pl-3 tabular-nums">
                            {fmtDate(r.date)}
                          </TableCell>
                          <TableCell>
                            {r.type}
                            {r.num && <span className="text-muted-foreground"> #{r.num}</span>}
                          </TableCell>
                          <TableCell className="font-medium">{r.name}</TableCell>
                          <TableCell className="text-muted-foreground max-w-[220px] truncate">
                            {r.memo}
                          </TableCell>
                          <TableCell className="text-muted-foreground">{r.fund}</TableCell>
                          <TableCell className="text-right tabular-nums">
                            {money(r.amount)}
                          </TableCell>
                          <TableCell className="text-muted-foreground pr-3 tabular-nums">
                            {r.source_rows}
                          </TableCell>
                        </TableRow>
                      ))}
                      {result.rows.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={7} className="text-muted-foreground h-16 text-center">
                            Nothing matched. Try a different name, amount, or month.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </section>
            )}
          </CardContent>
        </Card>
      </div>

      <FullLedger lines={lines} />
    </>
  );
}

function FullLedger({ lines }: { lines: LedgerLine[] }) {
  const [search, setSearch] = useState("");
  const [fund, setFund] = useState("All funds");
  const [page, setPage] = useState(0);
  const funds = useMemo(
    () => ["All funds", ...[...new Set(lines.map((l) => l.fund))].sort()],
    [lines],
  );

  const rows = useMemo(() => {
    const s = search.trim().toLowerCase();
    return lines.filter(
      (l) =>
        (fund === "All funds" || l.fund === fund) &&
        (!s ||
          [l.name, l.memo, l.num, l.account, l.code, l.user, String(l.row)].some((x) =>
            x.toLowerCase().includes(s),
          )),
    );
  }, [lines, search, fund]);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const shown = rows.slice(page * PAGE, page * PAGE + PAGE);

  return (
    <div className="flex flex-col gap-3 px-4 lg:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold">General Ledger</h3>
          <p className="text-muted-foreground text-sm">
            {lines.length.toLocaleString()} postings from the QuickBooks Desktop export. Row numbers
            match the original file.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="bg-card focus-within:border-ring flex h-8 w-56 items-center gap-2 rounded-lg border px-2.5 text-sm">
            <SearchIcon className="text-muted-foreground size-4" />
            <span className="sr-only">Search the ledger</span>
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
              placeholder="Name, memo, account, row"
              className="placeholder:text-muted-foreground min-w-0 flex-1 bg-transparent outline-none"
            />
          </label>
          <Select
            value={fund}
            onValueChange={(v) => {
              if (v) {
                setFund(v);
                setPage(0);
              }
            }}
            items={funds.map((f) => ({ label: f, value: f }))}
          >
            <SelectTrigger size="sm" className="bg-card w-44" aria-label="Fund">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {funds.map((f) => (
                  <SelectItem key={f} value={f}>
                    {f}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="bg-card overflow-hidden rounded-[10px] border">
        <Table className="min-w-[1080px] text-[13px]">
          <TableHeader className="bg-muted">
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-4">Row</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Entry</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Memo</TableHead>
              <TableHead>Account</TableHead>
              <TableHead className="text-right">Debit</TableHead>
              <TableHead className="text-right">Credit</TableHead>
              <TableHead className="pr-4">Entered by</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((l) => (
              <TableRow key={`${l.row}-${l.code}`} className="h-10">
                <TableCell className="text-muted-foreground pl-4 tabular-nums">{l.row}</TableCell>
                <TableCell className="whitespace-nowrap tabular-nums">{fmtDate(l.date)}</TableCell>
                <TableCell className="whitespace-nowrap">
                  {l.type}
                  {l.num && <span className="text-muted-foreground"> #{l.num}</span>}
                </TableCell>
                <TableCell className="max-w-[180px] truncate">{l.name}</TableCell>
                <TableCell className="text-muted-foreground max-w-[180px] truncate">
                  {l.memo}
                </TableCell>
                <TableCell
                  className="text-muted-foreground max-w-[220px] truncate"
                  title={l.account}
                >
                  <span className="tabular-nums">{l.code}</span> {l.account}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {l.debit ? money(l.debit) : ""}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {l.credit ? money(l.credit) : ""}
                </TableCell>
                <TableCell className="text-muted-foreground pr-4">{l.user}</TableCell>
              </TableRow>
            ))}
            {shown.length === 0 && (
              <TableRow>
                <TableCell colSpan={9} className="text-muted-foreground h-20 text-center">
                  No postings match. Clear the search or choose another fund.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-between pb-2 text-sm">
        <span className="text-muted-foreground tabular-nums">
          {rows.length.toLocaleString()} postings
        </span>
        <div className="flex items-center gap-3">
          <span className="font-medium tabular-nums">
            Page {page + 1} of {pages}
          </span>
          <Button
            variant="outline"
            size="icon"
            className="bg-card size-8"
            onClick={() => setPage((p) => p - 1)}
            disabled={page === 0}
          >
            <span className="sr-only">Previous page</span>
            <ChevronLeftIcon />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="bg-card size-8"
            onClick={() => setPage((p) => p + 1)}
            disabled={page >= pages - 1}
          >
            <span className="sr-only">Next page</span>
            <ChevronRightIcon />
          </Button>
        </div>
      </div>
    </div>
  );
}
