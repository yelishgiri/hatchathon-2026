"use client";

import { PlayIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { START_REVIEW_EVENT } from "@/components/exceptions-workspace";

export function StartReviewButton() {
  return (
    <Button
      className="h-9 rounded-[6px] px-4"
      onClick={() => window.dispatchEvent(new Event(START_REVIEW_EVENT))}
    >
      <PlayIcon data-icon="inline-start" className="fill-current" />
      Review exceptions
    </Button>
  );
}
