import { Suspense } from "react";
import type { Metadata } from "next";
import { ExceptionsWorkspace } from "@/components/exceptions-workspace";
import { PageFrame } from "@/components/page-frame";
import { StartReviewButton } from "@/components/start-review-button";
import { getEngagement } from "@/lib/engagement";

export const metadata: Metadata = { title: "Exceptions" };

export default async function ExceptionsPage() {
  const e = await getEngagement();
  const fraud = e.findings.filter((f) => f.fraud).length;
  return (
    <PageFrame
      title="Exceptions"
      heading="Exceptions"
      description={`${e.findings.length} flagged by ${e.tests_run.length} tests. ${fraud} are potential fraud indicators, reviewed at any amount.`}
      action={<StartReviewButton />}
    >
      <Suspense>
        <ExceptionsWorkspace
          findings={e.findings}
          monthly={e.monthly}
          showChart={false}
          pageSize={20}
        />
      </Suspense>
    </PageFrame>
  );
}
