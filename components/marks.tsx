import { cn } from "@/lib/utils";
import type { Severity } from "@/lib/engagement";

// An auditor circles what needs judgment in red pencil. Red is kept for this alone.
export function PencilMark({ severity, className }: { severity: Severity; className?: string }) {
  if (severity === "Low") {
    return (
      <svg viewBox="0 0 16 16" aria-hidden className={cn("text-faint size-4", className)}>
        <path
          d="M4 8.5c2.6-.6 5.3-.7 8-.3"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  const high = severity === "High";
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden
      className={cn("text-pencil size-4", !high && "opacity-60", className)}
    >
      <path
        d={
          high
            ? "M8.6 2.4C5 2.1 2.3 4.4 2.4 7.9c.1 3.3 2.8 5.7 6 5.6 3.1-.1 5.3-2.6 5.2-5.7-.1-2.9-2.3-5-5.2-5.1-1.2 0-2.2.3-3 .8"
            : "M9.4 3C6 2.4 3 4.6 3 8c0 3 2.4 5.2 5.3 5.1 2.8-.1 4.8-2.3 4.7-5"
        }
        fill="none"
        stroke="currentColor"
        strokeWidth={high ? 1.9 : 1.5}
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Money({
  value,
  className,
  centsClassName,
}: {
  value: number;
  className?: string;
  centsClassName?: string;
}) {
  const [dollars, cents] = (() => {
    const s = Math.abs(value).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    const [d, c] = s.split(".");
    return [`${value < 0 ? "−" : ""}$${d}`, c];
  })();
  return (
    <span className={cn("tabular-nums", className)}>
      {dollars}
      <span className={cn("text-graphite", centsClassName)}>.{cents}</span>
    </span>
  );
}
