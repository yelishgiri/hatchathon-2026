"use client";

import { EngagementId } from "@/lib/stored";

export function EngagementProvider({ id, children }: { id: string; children: React.ReactNode }) {
  return <EngagementId value={id}>{children}</EngagementId>;
}
