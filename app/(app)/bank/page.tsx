import type { Metadata } from "next";
import { BankRecs } from "@/components/bank-recs";
import { PageFrame } from "@/components/page-frame";
import { engagement as e, fyLabel } from "@/lib/engagement";

export const metadata: Metadata = { title: "Bank Reconciliations" };

export default function BankPage() {
  const tied = e.rec_detail.filter((r) => Math.abs(r.unexplained) < 0.005).length;
  return (
    <PageFrame
      title="Bank Reconciliations"
      heading="Bank Reconciliations"
      description={`${tied} of ${e.rec_detail.length} accounts tie out at ${fyLabel(e.fy_end).end}. Balances come straight from the PDF statements and the QuickBooks ledger.`}
    >
      <BankRecs recs={e.rec_detail} findings={e.findings} />
    </PageFrame>
  );
}
