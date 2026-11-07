import { Suspense } from "react";
import { ExceptionsWorkspace } from "@/components/exceptions-workspace";
import { PageFrame } from "@/components/page-frame";
import { StartReviewButton } from "@/components/start-review-button";
import { SummaryStrip } from "@/components/summary-strip";
import { accountLabel, getEngagement, fyLabel } from "@/lib/engagement";

export default async function Overview() {
  const e = await getEngagement();
  const fy = fyLabel(e.fy_end);
  const over = e.budget_over[0];

  return (
    <PageFrame
      title="Overview"
      heading={`${e.findings.length} Exceptions Awaiting Review`}
      description={`${e.client}, ${e.state}. ${e.ledger.transactions} transactions tested for the fiscal year ended ${fy.end}.`}
      action={<StartReviewButton />}
    >
      <SummaryStrip
        flagged={{ ...e.flagged, fraud: e.findings.filter((f) => f.fraud).length }}
        materiality={e.materiality}
        bank={{
          unexplained: e.recs.reduce((t, r) => t + Math.abs(r.unexplained), 0),
          accounts: e.recs.map((r) => ({
            ...accountLabel(r.account),
            tied: Math.abs(r.unexplained) < 0.005,
          })),
        }}
        budget={
          over && {
            account: over.account,
            pct: over.pct,
            over: over.actual - over.budget,
          }
        }
        hasBudget={e.budget.length > 0}
        refs={e.findings.map((f) => f.ref)}
      />
      {/* TanStack reads Date.now() in development, which prerendering only allows inside Suspense. */}
      <Suspense>
        <ExceptionsWorkspace findings={e.findings} monthly={e.monthly} flagged={e.flagged} />
      </Suspense>
    </PageFrame>
  );
}
