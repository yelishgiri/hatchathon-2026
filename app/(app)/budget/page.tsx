import { Fragment } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { CircleCheckIcon, TriangleAlertIcon } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageFrame } from "@/components/page-frame";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardAction,
  CardDescription,
  CardFooter,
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
import { getEngagement, money, type BudgetLine } from "@/lib/engagement";

export const metadata: Metadata = { title: "Budget vs. Actual" };

const OVER = 1.1; // the engine flags spending above 110% of the adopted budget

export default async function BudgetPage() {
  const e = await getEngagement();
  const lines = e.budget.filter((b) => b.budget > 0);
  const total = lines.reduce((s, b) => s + b.budget, 0);
  const actual = lines.reduce((s, b) => s + b.actual, 0);
  const over = lines.filter((b) => b.actual > b.budget * OVER);
  const funds = [...new Set(lines.map((b) => b.fund))];
  const finding = e.findings.find((f) => f.test_id === "T11");

  if (lines.length === 0) {
    return (
      <PageFrame title="Budget vs. Actual" heading="Budget vs. Actual">
        <EmptyState title="No Adopted Budget">
          This engagement has no budget file, so spending wasn&apos;t compared with it. Upload the
          adopted budget as a CSV or Excel file with an account code and an amount for each line.
        </EmptyState>
      </PageFrame>
    );
  }

  return (
    <PageFrame
      title="Budget vs. Actual"
      heading="Budget vs. Actual"
      description="Expenditures by line against the budget the board adopted. A town may not spend past an adopted line without amending its budget."
    >
      <div className="grid grid-cols-1 gap-4 px-4 *:data-[slot=card]:rounded-[10px] *:data-[slot=card]:shadow-none lg:px-6 @3xl/main:grid-cols-3">
        <Card>
          <CardHeader>
            <CardDescription>Adopted Budget</CardDescription>
            <CardTitle className="font-strong text-2xl font-semibold tabular-nums">
              {money(total)}
            </CardTitle>
          </CardHeader>
          <CardFooter className="flex-col items-start gap-1.5 text-sm">
            <div className="font-medium">{lines.length} expenditure lines</div>
            <div className="text-muted-foreground">Across {funds.length} funds</div>
          </CardFooter>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Spent</CardDescription>
            <CardTitle className="font-strong text-2xl font-semibold tabular-nums">
              {money(actual)}
            </CardTitle>
            <CardAction>
              <Badge variant="outline">{Math.round((actual / total) * 100)}% used</Badge>
            </CardAction>
          </CardHeader>
          <CardFooter className="flex-col items-start gap-1.5 text-sm">
            <div className="font-medium">{money(total - actual)} remaining overall</div>
            <div className="text-muted-foreground">Totals can hide a single line going over</div>
          </CardFooter>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Lines Over Budget</CardDescription>
            <CardTitle
              className={cn(
                "font-strong text-2xl font-semibold tabular-nums",
                over.length && "text-risk",
              )}
            >
              {over.length}
            </CardTitle>
            <CardAction>
              <Badge variant="outline" className={over.length ? "text-risk" : "text-positive"}>
                {over.length ? <TriangleAlertIcon /> : <CircleCheckIcon />}
                {over.length ? "Needs amendment" : "All within"}
              </Badge>
            </CardAction>
          </CardHeader>
          <CardFooter className="flex-col items-start gap-1.5 text-sm">
            <div className="font-medium">{over[0]?.account ?? "Every line is within budget"}</div>
            <div className="text-muted-foreground">
              {over[0] ? (
                <>
                  {money(over[0].actual - over[0].budget)} over.{" "}
                  {finding && (
                    <Link
                      href={`/exceptions?ref=${finding.ref}`}
                      className="text-foreground underline underline-offset-4"
                    >
                      See {finding.ref}
                    </Link>
                  )}
                </>
              ) : (
                "No amendment needed"
              )}
            </div>
          </CardFooter>
        </Card>
      </div>

      <div className="px-4 lg:px-6">
        <div className="bg-card overflow-hidden rounded-[10px] border">
          <Table className="min-w-[880px]">
            <TableHeader className="bg-muted">
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-[100px] pl-4">Code</TableHead>
                <TableHead>Account</TableHead>
                <TableHead className="text-right">Budget</TableHead>
                <TableHead className="text-right">Actual</TableHead>
                <TableHead className="text-right">Remaining</TableHead>
                <TableHead className="w-[260px] pr-4">Used</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {funds.map((fund) => {
                const rows = lines
                  .filter((b) => b.fund === fund)
                  .sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0));
                const fb = rows.reduce((s, b) => s + b.budget, 0);
                const fa = rows.reduce((s, b) => s + b.actual, 0);
                return (
                  <Fragment key={fund}>
                    <TableRow className="bg-muted/50 hover:bg-muted/50">
                      <TableCell colSpan={2} className="pl-4 font-semibold">
                        {fund}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {money(fb)}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {money(fa)}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {money(fb - fa)}
                      </TableCell>
                      <TableCell className="pr-4" />
                    </TableRow>
                    {rows.map((b) => (
                      <Row key={b.code} b={b} />
                    ))}
                  </Fragment>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </div>
    </PageFrame>
  );
}

function Row({ b }: { b: BudgetLine }) {
  const pct = b.pct ?? 0;
  const isOver = b.actual > b.budget * OVER;
  return (
    <TableRow className="h-12">
      <TableCell className="text-muted-foreground pl-4 tabular-nums">{b.code}</TableCell>
      <TableCell className={cn(isOver && "font-medium")}>{b.account}</TableCell>
      <TableCell className="text-right tabular-nums">{money(b.budget)}</TableCell>
      <TableCell className={cn("text-right tabular-nums", isOver && "text-risk")}>
        {money(b.actual)}
      </TableCell>
      <TableCell
        className={cn(
          "text-right tabular-nums",
          b.variance < 0 ? "text-risk" : "text-muted-foreground",
        )}
      >
        {money(b.variance)}
      </TableCell>
      <TableCell className="pr-4">
        <span className="flex items-center gap-3">
          <span className="bg-muted relative h-2 flex-1 overflow-hidden rounded-full">
            <span
              className={cn(
                "absolute inset-y-0 left-0 rounded-full",
                isOver ? "bg-risk" : pct >= 1 ? "bg-warn/80" : "bg-foreground/60",
              )}
              style={{ width: `${Math.min(pct, 1) * 100}%` }}
            />
          </span>
          <span
            className={cn(
              "w-12 text-right text-sm tabular-nums",
              isOver ? "text-risk font-semibold" : "text-muted-foreground",
            )}
          >
            {Math.round(pct * 100)}%
          </span>
        </span>
      </TableCell>
    </TableRow>
  );
}
