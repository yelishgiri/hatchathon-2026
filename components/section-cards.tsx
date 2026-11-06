import { BookOpenTextIcon, CircleCheckIcon, FlagIcon, TriangleAlertIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardAction,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { engagement as e, money } from "@/lib/engagement";

export function SectionCards() {
  const flagged = e.findings.reduce((s, f) => s + f.amount, 0);
  const fraud = e.findings.filter((f) => f.fraud).length;
  const unexplained = e.recs.reduce((s, r) => s + Math.abs(r.unexplained), 0);
  const tied = e.recs.filter((r) => Math.abs(r.unexplained) < 0.005).length;
  const matched = e.recs.reduce((s, r) => s + r.matched, 0);
  const reconciling = e.recs.reduce((s, r) => s + r.flagged, 0);
  const over = e.budget_over[0];

  return (
    <div className="grid grid-cols-1 gap-4 px-4 *:data-[slot=card]:rounded-[10px] *:data-[slot=card]:shadow-none lg:px-6 @xl/main:grid-cols-2 @5xl/main:grid-cols-4">
      <Card className="@container/card">
        <CardHeader>
          <CardDescription>Amount Flagged</CardDescription>
          <CardTitle className="font-strong text-2xl font-bold tracking-tight tabular-nums @[250px]/card:text-[28px]">
            {money(flagged)}
          </CardTitle>
          <CardAction>
            <Badge variant="outline">
              <FlagIcon />
              {e.findings.length}
            </Badge>
          </CardAction>
        </CardHeader>
        <CardFooter className="flex-col items-start gap-1.5 text-sm">
          <div className="text-pencil line-clamp-1 flex items-center gap-2 font-medium">
            {fraud} fraud indicators <TriangleAlertIcon className="size-4" />
          </div>
          <div className="text-muted-foreground">
            Materiality {money(e.materiality).replace(".00", "")}
          </div>
        </CardFooter>
      </Card>

      <Card className="@container/card">
        <CardHeader>
          <CardDescription>Bank Difference</CardDescription>
          <CardTitle className="font-strong text-2xl font-bold tracking-tight tabular-nums @[250px]/card:text-[28px]">
            {money(unexplained)}
          </CardTitle>
          <CardAction>
            <Badge variant="outline" className="text-ledger">
              <CircleCheckIcon />
              {tied} of {e.recs.length} tied
            </Badge>
          </CardAction>
        </CardHeader>
        <CardFooter className="flex-col items-start gap-1.5 text-sm">
          <div className="line-clamp-1 flex items-center gap-2 font-medium">
            Every account ties out <CircleCheckIcon className="text-ledger size-4" />
          </div>
          <div className="text-muted-foreground">
            {matched} items matched, {reconciling} explained
          </div>
        </CardFooter>
      </Card>

      <Card className="@container/card">
        <CardHeader>
          <CardDescription>Budget Used</CardDescription>
          <CardTitle className="font-strong text-2xl font-bold tracking-tight tabular-nums @[250px]/card:text-[28px]">
            {over ? `${Math.round(over.pct * 100)}%` : "Within budget"}
          </CardTitle>
          {over && (
            <CardAction>
              <Badge variant="outline">
                <TriangleAlertIcon />
                {e.budget_over.length} line over
              </Badge>
            </CardAction>
          )}
        </CardHeader>
        {over && (
          <CardFooter className="flex-col items-start gap-1.5 text-sm">
            <div className="line-clamp-1 font-medium">{over.account}</div>
            <div className="text-muted-foreground">
              {money(over.actual - over.budget)} over the adopted budget
            </div>
          </CardFooter>
        )}
      </Card>

      <Card className="@container/card">
        <CardHeader>
          <CardDescription>Transactions Tested</CardDescription>
          <CardTitle className="font-strong text-2xl font-bold tracking-tight tabular-nums @[250px]/card:text-[28px]">
            {e.ledger.transactions.toLocaleString()}
          </CardTitle>
          <CardAction>
            <Badge variant="outline">
              <BookOpenTextIcon />
              {e.tests_run.length} tests
            </Badge>
          </CardAction>
        </CardHeader>
        <CardFooter className="flex-col items-start gap-1.5 text-sm">
          <div className="line-clamp-1 font-medium">
            {e.ledger.lines.toLocaleString()} ledger lines from QuickBooks
          </div>
          <div className="text-muted-foreground">
            {e.ledger.removed} header and total rows cleaned up
          </div>
        </CardFooter>
      </Card>
    </div>
  );
}
