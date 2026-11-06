import { Suspense } from "react";
import { ExceptionsWorkspace } from "@/components/exceptions-workspace";
import { PageFrame } from "@/components/page-frame";
import { SectionCards } from "@/components/section-cards";
import { StartReviewButton } from "@/components/start-review-button";
import { engagement as e, fyLabel } from "@/lib/engagement";

export default function Overview() {
  const fy = fyLabel(e.fy_end);
  return (
    <PageFrame
      title="Overview"
      heading={`${e.findings.length} Exceptions Need Your Judgment`}
      description={`${e.client}, Mississippi. Fiscal year ended ${fy.end}.`}
      action={<StartReviewButton />}
    >
      <SectionCards />
      {/* TanStack reads Date.now() in development, which prerendering only allows inside Suspense. */}
      <Suspense>
        <ExceptionsWorkspace findings={e.findings} monthly={e.monthly} />
      </Suspense>
    </PageFrame>
  );
}
