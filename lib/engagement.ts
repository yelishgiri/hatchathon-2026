import { cacheTag } from "next/cache";
import demo from "@/data/magnolia.json";
import type { Engagement } from "./format";

export * from "./format";

const API = process.env.AUDITBRIDGE_API ?? "http://127.0.0.1:8000";

// The engagement the engine holds now. Server components only, so the full ledger stays
// out of the browser bundle. An upload calls updateTag("engagement") to refresh every
// page; when the engine isn't running, the bundled Magnolia Springs demo keeps the app up.
export async function getEngagement(): Promise<Engagement> {
  "use cache";
  cacheTag("engagement");
  try {
    const res = await fetch(`${API}/api/engagement`);
    if (res.ok) return (await res.json()) as Engagement;
  } catch {
    // Engine not running: fall through to the demo.
  }
  return demo as Engagement;
}
