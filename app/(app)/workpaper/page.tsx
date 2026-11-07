import type { Metadata } from "next";
import { PageFrame } from "@/components/page-frame";
import { WorkpaperView } from "@/components/workpaper-view";
import { getEngagement, fyLabel } from "@/lib/engagement";

export const metadata: Metadata = { title: "Workpaper" };

export default async function WorkpaperPage() {
  const e = await getEngagement();
  return (
    <PageFrame
      title="Workpaper"
      heading="Workpaper"
      description={`Cross-referenced Excel workpaper for ${e.client}, fiscal year ended ${fyLabel(e.fy_end).end}.`}
    >
      <WorkpaperView findings={e.findings} />
    </PageFrame>
  );
}
