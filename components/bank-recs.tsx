"use client";

import { useState } from "react";
import Link from "next/link";
import { CircleCheckIcon, FileTextIcon, LandmarkIcon, TriangleAlertIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { accountLabel, fmtDate, money, type Finding, type RecDetail } from "@/lib/format";

type Item = {
  kind: "Outstanding" | "Stale check" | "Not in books" | "Recording difference";
  date: string;
  description: string;
  source: string;
  amount: number;
  flagged: boolean;
  ref?: string;
};

function items(r: RecDetail, refs: Finding[]): Item[] {
  const find = (pred: (f: Finding) => boolean) => refs.find(pred)?.ref;
  return [
    ...r.stale.map<Item>((x) => ({
      kind: "Stale check",
      date: x.date,
      description: `Check #${x.num} to ${x.name}`,
      source: `GL row ${x.row}`,
      amount: x.amount,
      flagged: true,
      ref: find((f) => f.headline.startsWith("Check never cleared")),
    })),
    ...r.unrecorded.map<Item>((x) => ({
      kind: "Not in books",
      date: x.date,
      description: x.description,
      source: `${r.file} p.${x.page}`,
      amount: x.amount,
      flagged: true,
      ref: find((f) => f.headline.startsWith("Bank withdrawal missing")),
    })),
    ...r.discrepancies.map<Item>((d) => ({
      kind: "Recording difference",
      date: d.book.date,
      description: `Books ${money(d.book.amount)}, bank ${money(d.bank.amount)}. ${d.reason}.`,
      source: `GL row ${d.book.row}, ${r.file} p.${d.bank.page}`,
      amount: d.bank.amount - d.book.amount,
      flagged: true,
      ref: find((f) => f.headline.startsWith("Books and bank disagree")),
    })),
    ...r.outstanding.map<Item>((x) => ({
      kind: "Outstanding",
      date: x.date,
      description: `${x.type}${x.num ? ` #${x.num}` : ""} ${x.name}`.trim(),
      source: `GL row ${x.row}`,
      amount: x.amount,
      flagged: false,
    })),
  ];
}

export function BankRecs({ recs, findings }: { recs: RecDetail[]; findings: Finding[] }) {
  const [active, setActive] = useState(0);
  const r = recs[active];
  const { name, last4 } = accountLabel(r.account);
  const bankFindings = findings.filter(
    (f) => f.test_id === "T10" && f.subject.includes(`••${last4}`),
  );
  const list = items(r, bankFindings);
  const sum = (k: Item["kind"]) =>
    list.filter((i) => i.kind === k).reduce((s, i) => s + i.amount, 0);
  const tied = Math.abs(r.unexplained) < 0.005;

  return (
    <>
      <div className="grid grid-cols-1 gap-4 px-4 lg:px-6 @3xl/main:grid-cols-3">
        {recs.map((x, i) => {
          const a = accountLabel(x.account);
          const ok = Math.abs(x.unexplained) < 0.005;
          const flagged = x.stale.length + x.unrecorded.length + x.discrepancies.length;
          return (
            <button
              key={x.account}
              onClick={() => setActive(i)}
              className="text-left"
              aria-pressed={i === active}
            >
              <Card
                className={cn(
                  "hover:ring-foreground/25 rounded-[10px] shadow-none transition-shadow",
                  i === active && "ring-foreground hover:ring-foreground ring-2",
                )}
              >
                <CardHeader>
                  <CardDescription className="flex items-center gap-2">
                    <LandmarkIcon className="size-4" />
                    {a.name} ••{a.last4}
                  </CardDescription>
                  <CardTitle className="font-strong text-2xl font-bold tabular-nums">
                    {money(x.bank)}
                  </CardTitle>
                  <CardAction>
                    <Badge variant="outline" className={ok ? "text-ledger" : "text-pencil"}>
                      {ok ? <CircleCheckIcon /> : <TriangleAlertIcon />}
                      {ok ? "Ties out" : money(x.unexplained)}
                    </Badge>
                  </CardAction>
                </CardHeader>
                <CardContent className="text-muted-foreground text-sm">
                  {x.matched} matched{flagged ? `, ${flagged} flagged` : ", nothing flagged"}
                </CardContent>
              </Card>
            </button>
          );
        })}
      </div>

      <div className="px-4 lg:px-6">
        <Card className="rounded-[10px] shadow-none">
          <CardHeader>
            <CardTitle className="font-title text-lg">
              {name} ••{last4} Reconciliation
            </CardTitle>
            <CardDescription>
              Statement {r.file}, ending balance at {fmtDate("2026-09-30")}. Beginning balance{" "}
              {money(r.beginning)}.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-6 @3xl/main:grid-cols-2">
              <Waterfall
                title="Per bank"
                start={["Balance per bank statement", r.bank]}
                lines={[
                  ["Outstanding checks and deposits in transit", sum("Outstanding"), false],
                  ["Stale outstanding checks", sum("Stale check"), true],
                ]}
                end={["Adjusted bank balance", r.adjusted_bank]}
              />
              <Waterfall
                title="Per books"
                start={["Balance per general ledger", r.book]}
                lines={[
                  ["Bank items not recorded in books", sum("Not in books"), true],
                  ["Recording differences", sum("Recording difference"), true],
                ]}
                end={["Adjusted book balance", r.adjusted_book]}
              />
            </div>
            <div
              className={cn(
                "mt-6 flex items-center justify-between rounded-lg px-4 py-3",
                tied ? "bg-ledger-wash text-ledger" : "bg-pencil-wash text-pencil",
              )}
            >
              <span className="flex items-center gap-2 text-sm font-semibold">
                {tied ? (
                  <CircleCheckIcon className="size-4" />
                ) : (
                  <TriangleAlertIcon className="size-4" />
                )}
                {tied
                  ? "Adjusted balances agree. Every difference is explained."
                  : "Unexplained difference"}
              </span>
              <span className="font-strong text-lg font-bold tabular-nums">
                {money(Math.abs(r.unexplained))}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="px-4 lg:px-6">
        <h3 className="mb-3 text-sm font-semibold">Reconciling Items</h3>
        <div className="bg-card overflow-hidden rounded-[10px] border">
          <Table className="min-w-[860px]">
            <TableHeader className="bg-muted">
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">Item</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Description</TableHead>
                <TableHead>Source</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="pr-4">Exception</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((i, n) => (
                <TableRow key={n} className="h-11">
                  <TableCell className="pl-4">
                    <Badge
                      variant="outline"
                      className={cn(
                        "px-1.5",
                        i.flagged
                          ? "bg-pencil-wash text-pencil border-transparent"
                          : "text-muted-foreground",
                      )}
                    >
                      {i.kind}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground whitespace-nowrap tabular-nums">
                    {fmtDate(i.date)}
                  </TableCell>
                  <TableCell className="max-w-[320px] truncate" title={i.description}>
                    {i.description}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <FileTextIcon className="size-3.5" />
                      {i.source}
                    </span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{money(i.amount)}</TableCell>
                  <TableCell className="pr-4">
                    {i.ref ? (
                      <Link
                        href={`/exceptions?ref=${i.ref}`}
                        className="text-foreground font-medium underline underline-offset-4"
                      >
                        {i.ref}
                      </Link>
                    ) : (
                      <span className="text-muted-foreground">Expected</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {list.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-muted-foreground h-20 text-center">
                    No reconciling items. Bank and books agree line for line.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </>
  );
}

function Waterfall({
  title,
  start,
  lines,
  end,
}: {
  title: string;
  start: [string, number];
  lines: [string, number, boolean][];
  end: [string, number];
}) {
  return (
    <section>
      <h4 className="text-muted-foreground text-sm font-semibold">{title}</h4>
      <dl className="mt-2 divide-y rounded-lg border">
        <Line label={start[0]} value={start[1]} strong />
        {lines.map(([label, value, flagged]) => (
          <Line key={label} label={label} value={value} flagged={flagged && value !== 0} />
        ))}
        <Line label={end[0]} value={end[1]} strong total />
      </dl>
    </section>
  );
}

function Line({
  label,
  value,
  strong,
  total,
  flagged,
}: {
  label: string;
  value: number;
  strong?: boolean;
  total?: boolean;
  flagged?: boolean;
}) {
  return (
    <div
      className={cn("flex items-center justify-between px-3 py-2.5 text-sm", total && "bg-muted")}
    >
      <dt
        className={cn(strong ? "font-semibold" : "text-muted-foreground", flagged && "text-pencil")}
      >
        {!strong && <span className="text-faint mr-2">{value < 0 ? "Less" : "Add"}</span>}
        {label}
      </dt>
      <dd className={cn("tabular-nums", strong && "font-semibold", flagged && "text-pencil")}>
        {value === 0 && !strong ? <span className="text-faint">None</span> : money(value)}
      </dd>
    </div>
  );
}
