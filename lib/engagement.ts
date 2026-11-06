// Exported by engine/export_snapshot.py. Import it only from server components so the
// full ledger stays out of the browser bundle; client code uses ./format.
import raw from "@/data/magnolia.json";
import type { Engagement } from "./format";

export * from "./format";
export const engagement = raw as Engagement;
