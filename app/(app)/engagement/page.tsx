import type { Metadata } from "next";
import { EngagementUpload } from "@/components/engagement-upload";
import { PageFrame } from "@/components/page-frame";
import { getEngagement } from "@/lib/engagement";

export const metadata: Metadata = { title: "New Engagement" };

export default async function EngagementPage() {
  const e = await getEngagement();
  return (
    <PageFrame
      title="New Engagement"
      heading="New Engagement"
      description={`Now reviewing ${e.client}. Upload another client's books to test them instead.`}
    >
      <EngagementUpload isDemo={e.id === "magnolia"} />
    </PageFrame>
  );
}
