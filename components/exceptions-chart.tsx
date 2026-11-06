"use client";

import { useMemo, useState } from "react";
import { Area, Bar, BarChart, CartesianGrid, Cell, ComposedChart, XAxis, YAxis } from "recharts";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { money, type Finding } from "@/lib/format";

const areaConfig = {
  flagged: { label: "Flagged", color: "var(--ink)" },
} satisfies ChartConfig;

const monthConfig = {
  disbursed: { label: "Cash paid out", color: "var(--graphite)" },
  flagged: { label: "Flagged", color: "var(--pencil)" },
} satisfies ChartConfig;

const short = (n: number) => (n >= 1000 ? `$${Math.round(n / 1000)}K` : `$${n}`);

export function ExceptionsChart({
  findings,
  monthly,
  area,
  onArea,
}: {
  findings: Finding[];
  monthly: { month: string; amount: number }[];
  area: string | null;
  onArea: (a: string | null) => void;
}) {
  const [mode, setMode] = useState<"area" | "month">("area");

  const byArea = useMemo(() => {
    const m = new Map<string, { area: string; flagged: number; count: number }>();
    for (const f of findings) {
      const r = m.get(f.area) ?? { area: f.area, flagged: 0, count: 0 };
      r.flagged += f.amount;
      r.count += 1;
      m.set(f.area, r);
    }
    return [...m.values()].sort((a, b) => b.flagged - a.flagged);
  }, [findings]);

  const byMonth = useMemo(() => {
    const flagged = new Map<string, number>();
    for (const f of findings)
      if (f.date)
        flagged.set(f.date.slice(0, 7), (flagged.get(f.date.slice(0, 7)) ?? 0) + f.amount);
    return monthly.map((m) => ({
      month: new Date(m.month + "-01T00:00:00").toLocaleDateString("en-US", { month: "short" }),
      disbursed: Math.round(m.amount),
      flagged: Math.round(flagged.get(m.month) ?? 0),
    }));
  }, [findings, monthly]);

  return (
    <Card className="@container/card rounded-[10px] shadow-none">
      <CardHeader>
        <CardTitle className="font-title text-lg">
          {mode === "area" ? "Where the Risk Is" : "Flagged Against Cash Paid Out"}
        </CardTitle>
        <CardDescription>
          {mode === "area"
            ? area
              ? `Showing ${area}. Click the bar again to show everything.`
              : "Flagged amount by audit area. Click a bar to filter the exceptions."
            : "Monthly disbursements for the fiscal year, with flagged amounts on top."}
        </CardDescription>
        <CardAction>
          <ToggleGroup
            multiple={false}
            value={[mode]}
            onValueChange={(v) => v[0] && setMode(v[0] as "area" | "month")}
            variant="outline"
            className="*:data-[slot=toggle-group-item]:px-4!"
          >
            <ToggleGroupItem value="area">By area</ToggleGroupItem>
            <ToggleGroupItem value="month">By month</ToggleGroupItem>
          </ToggleGroup>
        </CardAction>
      </CardHeader>
      <CardContent className="px-2 pt-2 sm:px-6">
        {mode === "area" ? (
          <ChartContainer config={areaConfig} className="aspect-auto h-[220px] w-full">
            <BarChart data={byArea} margin={{ left: 4, right: 4, top: 8 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="area" tickLine={false} axisLine={false} tickMargin={10} />
              <YAxis tickLine={false} axisLine={false} width={48} tickFormatter={short} />
              <ChartTooltip
                cursor={{ fill: "var(--muted)" }}
                content={
                  <ChartTooltipContent
                    formatter={(v, _n, item) => (
                      <span className="flex w-full justify-between gap-4">
                        <span className="text-muted-foreground">
                          {item.payload.count} exceptions
                        </span>
                        <span className="font-medium tabular-nums">{money(Number(v))}</span>
                      </span>
                    )}
                  />
                }
              />
              <Bar
                dataKey="flagged"
                radius={[6, 6, 0, 0]}
                maxBarSize={72}
                isAnimationActive={false}
                className="cursor-pointer"
                onClick={(d) => {
                  const a = (d as unknown as { area: string }).area;
                  onArea(area === a ? null : a);
                }}
              >
                {byArea.map((d) => (
                  <Cell
                    key={d.area}
                    fill="var(--color-flagged)"
                    fillOpacity={!area || area === d.area ? 0.88 : 0.18}
                  />
                ))}
              </Bar>
            </BarChart>
          </ChartContainer>
        ) : (
          <ChartContainer config={monthConfig} className="aspect-auto h-[220px] w-full">
            <ComposedChart data={byMonth} margin={{ left: 4, right: 4, top: 8 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="month" tickLine={false} axisLine={false} tickMargin={10} />
              <YAxis tickLine={false} axisLine={false} width={48} tickFormatter={short} />
              <ChartTooltip cursor={false} content={<ChartTooltipContent indicator="dot" />} />
              <Area
                isAnimationActive={false}
                dataKey="disbursed"
                type="monotone"
                fill="var(--color-disbursed)"
                fillOpacity={0.1}
                stroke="var(--color-disbursed)"
                strokeWidth={1.5}
              />
              <Bar
                isAnimationActive={false}
                dataKey="flagged"
                fill="var(--color-flagged)"
                radius={[4, 4, 0, 0]}
                barSize={14}
              />
            </ComposedChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}
