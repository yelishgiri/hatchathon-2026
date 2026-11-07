"use client";

import Link from "next/link";
import { CircleCheckIcon, TriangleAlertIcon } from "lucide-react";
import { useDispositions } from "@/lib/dispositions";
import { cn } from "@/lib/utils";
import { money } from "@/lib/format";

type Props = {
  flagged: { value: number; items: number; high: number; medium: number; fraud: number };
  materiality: number;
  bank: { unexplained: number; accounts: { name: string; last4: string; tied: boolean }[] };
  budget: { account: string; pct: number; over: number } | undefined;
  hasBudget: boolean;
  refs: string[];
};

// One panel instead of four cards: each figure gets the small picture that explains it,
// and the progress section updates as the auditor works.
export function SummaryStrip({ flagged, materiality, bank, budget, hasBudget, refs }: Props) {
  const { statusOf } = useDispositions();
  const done = refs.filter((r) => statusOf(r) !== "Open").length;
  const tied = bank.accounts.filter((a) => a.tied).length;

  return (
    <section
      aria-label="Engagement summary"
      className="bg-card mx-4 grid overflow-hidden rounded-[12px] border lg:mx-6 @3xl/main:grid-cols-2 @6xl/main:grid-cols-4"
    >
      <Cell label="Flagged Transaction Value" href="/exceptions">
        <Figure>{money(flagged.value)}</Figure>
        <dl className="mt-4 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-sm">
          <dt className="text-muted-foreground">High severity</dt>
          <dd className="text-right tabular-nums">{money(flagged.high)}</dd>
          <dt className="text-muted-foreground">Medium severity</dt>
          <dd className="text-right tabular-nums">{money(flagged.medium)}</dd>
        </dl>
        <Caption>
          {flagged.items} distinct items, each counted once. {flagged.fraud} potential fraud
          indicators. Materiality {money(materiality).replace(".00", "")}.
        </Caption>
      </Cell>

      <Cell label="Unreconciled Difference" href="/bank">
        {bank.accounts.length === 0 ? (
          <>
            <Figure>Not tested</Figure>
            <Caption>No bank statements were uploaded with this engagement.</Caption>
          </>
        ) : (
          <>
            <Figure className={bank.unexplained ? "text-risk" : undefined}>
              {money(bank.unexplained)}
            </Figure>
            <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-sm">
              {bank.accounts.map((a) => (
                <li key={a.last4} className="flex items-center gap-1.5">
                  {a.tied ? (
                    <CircleCheckIcon className="text-positive size-4" />
                  ) : (
                    <TriangleAlertIcon className="text-risk size-4" />
                  )}
                  {a.name}
                </li>
              ))}
            </ul>
            <Caption>
              {tied === bank.accounts.length
                ? `All ${tied} bank accounts reconciled with no outstanding differences.`
                : `${tied} of ${bank.accounts.length} bank accounts reconciled.`}
            </Caption>
          </>
        )}
      </Cell>

      <Cell label="Highest Budget Utilization" href="/budget">
        {budget ? (
          <>
            <Figure className="text-risk">{Math.round(budget.pct * 100)}%</Figure>
            {/* The track runs to 125% so an overrun shows past the 100% line. */}
            <div className="relative mt-4 flex h-2 gap-0.5">
              <span className="bg-navy w-[80%] rounded-l-full" />
              <span
                className="bg-navy/30 rounded-r-full"
                style={{ width: `${((Math.min(budget.pct, 1.25) - 1) / 1.25) * 100}%` }}
              />
              <span className="bg-ink absolute -inset-y-1 left-[80%] w-px" aria-hidden />
            </div>
            <Caption>
              {budget.account}. Actual expenditures exceed the adopted budget by{" "}
              {money(budget.over)}.
            </Caption>
          </>
        ) : (
          <>
            <Figure>{hasBudget ? "Within budget" : "Not tested"}</Figure>
            <Caption>
              {hasBudget
                ? "Every line is within the adopted budget."
                : "No adopted budget was uploaded with this engagement."}
            </Caption>
          </>
        )}
      </Cell>

      <Cell label="Disposition Progress" href="/workpaper">
        <Figure>
          {done} <span className="text-muted-foreground text-xl font-normal">of {refs.length}</span>
        </Figure>
        <div className="mt-4 flex gap-1" aria-hidden>
          {refs.map((r) => (
            <span
              key={r}
              className={cn(
                "h-2 flex-1 rounded-full",
                statusOf(r) === "Open" ? "bg-[rgb(15_23_42/0.08)]" : "bg-positive",
              )}
            />
          ))}
        </div>
        <Caption>
          {done === 0
            ? `No dispositions recorded. All ${refs.length} exceptions remain open.`
            : done === refs.length
              ? "Every exception has a disposition. The workpaper is ready."
              : `${done} recorded. ${refs.length - done} exceptions remain open.`}
        </Caption>
      </Cell>
    </section>
  );
}

function Cell({
  label,
  href,
  children,
}: {
  label: string;
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="hover:bg-muted/40 flex flex-col border-b p-6 transition-colors last:border-b-0 @3xl/main:border-r @6xl/main:border-b-0 @6xl/main:last:border-r-0 @3xl/main:[&:nth-child(2n)]:border-r-0 @6xl/main:[&:nth-child(2n)]:border-r"
    >
      <span className="text-blue text-sm font-medium">{label}</span>
      {children}
    </Link>
  );
}

function Figure({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "font-strong mt-2 text-[30px] leading-none font-semibold tracking-tight tabular-nums",
        className,
      )}
    >
      {children}
    </span>
  );
}

function Caption({ children }: { children: React.ReactNode }) {
  return <p className="text-muted-foreground mt-3 text-sm leading-relaxed">{children}</p>;
}
