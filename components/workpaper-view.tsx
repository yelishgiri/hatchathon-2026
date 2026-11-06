"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  CircleCheckIcon,
  DownloadIcon,
  FileSpreadsheetIcon,
  LoaderIcon,
  RotateCcwIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { StatusIcon } from "@/components/exceptions-workspace";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { DISPOSITIONS, useDispositions, type Status } from "@/lib/dispositions";
import { cn } from "@/lib/utils";
import { money, type Finding } from "@/lib/format";

const SHEETS = [
  ["A", "Index", "Engagement summary, exception counts by test, and sign-off."],
  [
    "B",
    "Exceptions",
    "Every exception with its assertion, explanation, source evidence, your disposition and notes.",
  ],
  [
    "C",
    "Bank Recs",
    "Each account reconciled bank to books, with reconciling items and their sources.",
  ],
  [
    "D",
    "Budget vs Actual",
    "Every expenditure line against the adopted budget, lines over 110% flagged.",
  ],
  ["E", "Tickmarks", "The legend for every tickmark used in the workpaper."],
] as const;

const SIGN_KEY = "auditbridge:magnolia:signoff:v1";
type SignOff = { prepared: string; reviewed: string };
const NO_SIGN: SignOff = { prepared: "", reviewed: "" };
const signListeners = new Set<() => void>();
let signCache: SignOff | null = null;

// Remembered in this browser, like the dispositions.
function useSignOff(): [SignOff, (s: SignOff) => void] {
  const value = useSyncExternalStore(
    (l) => {
      signListeners.add(l);
      return () => signListeners.delete(l);
    },
    () => {
      if (!signCache) {
        try {
          signCache = { ...NO_SIGN, ...JSON.parse(localStorage.getItem(SIGN_KEY) ?? "{}") };
        } catch {
          signCache = NO_SIGN;
        }
      }
      return signCache!;
    },
    () => NO_SIGN,
  );
  const set = useCallback((s: SignOff) => {
    signCache = s;
    try {
      localStorage.setItem(SIGN_KEY, JSON.stringify(s));
    } catch {}
    signListeners.forEach((l) => l());
  }, []);
  return [value, set];
}

export function WorkpaperView({ findings }: { findings: Finding[] }) {
  const { map, statusOf, noteOf, reset } = useDispositions();
  const [sign, setSign] = useSignOff();
  const { prepared, reviewed } = sign;
  const [state, setState] = useState<"idle" | "loading" | "error" | "done">("idle");

  const counts = (["Open", ...DISPOSITIONS.map((d) => d.status)] as Status[]).map((s) => ({
    status: s,
    n: findings.filter((f) => statusOf(f.ref) === s).length,
  }));
  const open = findings.filter((f) => statusOf(f.ref) === "Open");
  const done = findings.length - open.length;
  const complete = open.length === 0;
  const reportable = findings.filter((f) => statusOf(f.ref) === "Report as finding");
  const adjustments = findings.filter((f) => statusOf(f.ref) === "Proposed adjustment");

  const download = async () => {
    setState("loading");
    try {
      const res = await fetch("/api/workpaper", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ dispositions: map, prepared_by: prepared, reviewed_by: reviewed }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const blob = await res.blob();
      const name =
        /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ??
        "workpaper.xlsx";
      const url = URL.createObjectURL(blob);
      const a = Object.assign(document.createElement("a"), { href: url, download: name });
      a.click();
      URL.revokeObjectURL(url);
      setState("done");
    } catch {
      setState("error");
    }
  };

  return (
    <>
      <div className="grid grid-cols-1 gap-4 px-4 lg:px-6 @4xl/main:grid-cols-[1fr_360px]">
        <Card className="rounded-[10px] shadow-none">
          <CardHeader>
            <CardDescription>Dispositions</CardDescription>
            <CardTitle className="font-strong text-3xl font-semibold tabular-nums">
              {done} of {findings.length}
            </CardTitle>
            <CardAction>
              <Badge
                variant="outline"
                className={complete ? "text-positive" : "text-muted-foreground"}
              >
                {complete ? <CircleCheckIcon /> : <TriangleAlertIcon />}
                {complete ? "Ready for review" : `${open.length} still open`}
              </Badge>
            </CardAction>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="bg-muted flex h-2.5 overflow-hidden rounded-full">
              {counts
                .filter((c) => c.status !== "Open" && c.n)
                .map((c) => (
                  <span
                    key={c.status}
                    title={`${c.status}: ${c.n}`}
                    className={cn(
                      c.status === "Cleared" && "bg-positive",
                      c.status === "Proposed adjustment" && "bg-blue",
                      c.status === "Report as finding" && "bg-risk",
                      c.status === "Passed" && "bg-faint",
                    )}
                    style={{ width: `${(c.n / findings.length) * 100}%` }}
                  />
                ))}
            </div>
            <ul className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
              {counts.map((c) => (
                <li key={c.status} className="flex items-center gap-2 [&_svg]:size-4">
                  <StatusIcon s={c.status} />
                  <span className="text-muted-foreground whitespace-nowrap">{c.status}</span>
                  <span className="font-semibold tabular-nums">{c.n}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card id="settings" className="scroll-mt-20 rounded-[10px] shadow-none">
          <CardHeader>
            <CardTitle className="font-title text-lg">Sign-Off</CardTitle>
            <CardDescription>Printed on every sheet with today&apos;s date.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <Field
              label="Prepared by"
              value={prepared}
              onChange={(v) => setSign({ prepared: v, reviewed })}
              placeholder="Dana Whitfield"
            />
            <Field
              label="Reviewed by"
              value={reviewed}
              onChange={(v) => setSign({ prepared, reviewed: v })}
              placeholder="Engagement partner"
            />
          </CardContent>
        </Card>
      </div>

      <div className="px-4 lg:px-6">
        <Card className="rounded-[10px] shadow-none">
          <CardHeader>
            <CardTitle className="font-title text-lg">Excel Workpaper</CardTitle>
            <CardDescription>
              Built by the audit engine from the same results you reviewed, with your dispositions
              and notes.
            </CardDescription>
            <CardAction className="flex items-center gap-2">
              <Button
                variant={complete ? "default" : "outline"}
                onClick={download}
                disabled={state === "loading"}
                className={cn(!complete && "bg-card")}
              >
                {state === "loading" ? <LoaderIcon className="animate-spin" /> : <DownloadIcon />}
                {complete ? "Download workpaper" : "Download draft"}
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {!complete && (
              <p className="text-muted-foreground text-sm">
                A draft marks the {open.length} open{" "}
                {open.length === 1 ? "exception" : "exceptions"} as Open in sheet B. The final
                version unlocks when every exception has a disposition.
              </p>
            )}
            {state === "error" && (
              <p className="bg-risk-wash text-risk flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm">
                <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" />
                <span>
                  The audit engine isn&apos;t answering. Start it with{" "}
                  <code className="font-mono">.venv/bin/uvicorn api.server:app --port 8000</code>{" "}
                  and try again.
                </span>
              </p>
            )}
            {state === "done" && (
              <p className="text-positive flex items-center gap-2 text-sm">
                <CircleCheckIcon className="size-4" /> Downloaded. Check your Downloads folder.
              </p>
            )}
            <ul className="divide-y rounded-lg border">
              {SHEETS.map(([ref, name, desc]) => (
                <li key={ref} className="flex items-start gap-3 px-4 py-3">
                  <span className="bg-muted font-strong grid size-7 shrink-0 place-items-center rounded-md text-sm font-semibold">
                    {ref}
                  </span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-2 text-sm font-semibold">
                      <FileSpreadsheetIcon className="text-muted-foreground size-4" />
                      {name}
                    </span>
                    <span className="text-muted-foreground mt-0.5 block text-sm">{desc}</span>
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 px-4 lg:px-6 @4xl/main:grid-cols-2">
        <ListCard
          title="Still Open"
          empty="Nothing open. Every exception has a disposition."
          items={open}
          render={(f) => (
            <Link
              href={`/exceptions?ref=${f.ref}`}
              className="font-medium underline-offset-4 hover:underline"
            >
              Review
            </Link>
          )}
        />
        <ListCard
          title="For the Report"
          empty="Mark exceptions “Report as finding” and they will be listed here with your notes."
          items={[...reportable, ...adjustments]}
          render={(f) => (
            <span className="text-muted-foreground text-xs">
              {statusOf(f.ref) === "Report as finding" ? "Finding" : "Adjustment"}
            </span>
          )}
          note={noteOf}
        />
      </div>

      {done > 0 && (
        <div className="px-4 pb-4 lg:px-6">
          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground"
            onClick={() => {
              if (window.confirm("Clear every disposition and note for this engagement?")) reset();
            }}
          >
            <RotateCcwIcon data-icon="inline-start" />
            Start the review over
          </Button>
        </div>
      )}
    </>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <label className="block">
      <span className="text-sm font-medium">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={80}
        className="bg-card placeholder:text-muted-foreground focus:border-ring mt-1.5 h-9 w-full rounded-lg border px-3 text-sm outline-none"
      />
    </label>
  );
}

function ListCard({
  title,
  empty,
  items,
  render,
  note,
}: {
  title: string;
  empty: string;
  items: Finding[];
  render: (f: Finding) => React.ReactNode;
  note?: (ref: string) => string;
}) {
  return (
    <Card className="rounded-[10px] shadow-none">
      <CardHeader>
        <CardTitle className="font-title text-lg">{title}</CardTitle>
        <CardAction>
          <Badge variant="secondary" className="tabular-nums">
            {items.length}
          </Badge>
        </CardAction>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="text-muted-foreground rounded-lg border border-dashed px-4 py-6 text-center text-sm">
            {empty}
          </p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {items.map((f) => (
              <li key={f.ref} className="flex items-start gap-3 px-3 py-2.5 text-sm">
                <span className="text-muted-foreground w-12 shrink-0 tabular-nums">{f.ref}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{f.headline}</span>
                  {note?.(f.ref) ? (
                    <span className="text-muted-foreground block">{note(f.ref)}</span>
                  ) : (
                    <span className="text-muted-foreground block truncate">{f.subject}</span>
                  )}
                </span>
                <span className="shrink-0 text-right">
                  <span className="block tabular-nums">{f.amount > 0 ? money(f.amount) : ""}</span>
                  {render(f)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
