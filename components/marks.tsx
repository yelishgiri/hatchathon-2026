import { cn } from "@/lib/utils";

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
