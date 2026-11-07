import { Suspense } from "react";
import type { Metadata } from "next";
import { LedgerView } from "@/components/ledger-view";
import { PageFrame } from "@/components/page-frame";
import { getEngagement } from "@/lib/engagement";

export const metadata: Metadata = { title: "General Ledger" };

export default async function LedgerPage() {
  const e = await getEngagement();
  return (
    <PageFrame
      title="General Ledger"
      heading="General Ledger"
      description={`${e.ledger.rows_in.toLocaleString()} rows read from the QuickBooks Desktop export. ${e.ledger.removed} header and total rows were removed, leaving ${e.ledger.lines.toLocaleString()} postings in ${e.ledger.transactions} transactions.`}
    >
      {/* The question is read from the URL on the client so the page can stay static. */}
      <Suspense>
        <LedgerView lines={e.gl} />
      </Suspense>
    </PageFrame>
  );
}
