import type { Metadata } from "next";
import { BankRecs } from "@/components/bank-recs";
import { EmptyState } from "@/components/empty-state";
import { PageFrame } from "@/components/page-frame";
import { getEngagement, fyLabel } from "@/lib/engagement";

export const metadata: Metadata = { title: "Bank Reconciliations" };

export default async function BankPage() {
  const e = await getEngagement();
  const tied = e.rec_detail.filter((r) => Math.abs(r.unexplained) < 0.005).length;
  return (
    <PageFrame
      title="Bank Reconciliations"
      heading="Bank Reconciliations"
      description={
        e.rec_detail.length === 0
          ? "Reconcile each cash account to its bank statement."
          : `${tied} of ${e.rec_detail.length} accounts tie out at ${fyLabel(e.fy_end).end}. Balances come straight from the PDF statements and the QuickBooks ledger.`
      }
    >
      {e.rec_detail.length ? (
        <BankRecs recs={e.rec_detail} findings={e.findings} />
      ) : (
        <EmptyState title="No Bank Statements">
          This engagement has no bank statements, so cash wasn&apos;t reconciled. Upload the PDF
          statements with the ledger; each one matches the cash account ending in the same four
          digits.
        </EmptyState>
      )}
    </PageFrame>
  );
}
