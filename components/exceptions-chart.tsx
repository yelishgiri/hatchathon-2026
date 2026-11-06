"use client";

import { useState } from "react";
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
import { money, type Flagged } from "@/lib/format";

const areaConfig = {
  flagged: { label: "Flagged", color: "var(--navy)" },
} satisfies ChartConfig;

const monthConfig = {
  disbursed: { label: "Cash paid out", color: "var(--graphite)" },
  flagged: { label: "Flagged", color: "var(--risk)" },
} satisfies ChartConfig;

const short = (n: number) => (n >= 1000 ? `$${Math.round(n / 1000)}K` : `$${n}`);

export function ExceptionsChart({
  flagged,
  monthly,
  area,
  onArea,
}: {
  flagged: Flagged;
  monthly: { month: string; amount: number }[];
  area: string | null;
  onArea: (a: string | null) => void;
}) {
  const [mode, setMode] = useState<"area" | "month">("area");

  const byArea = flagged.by_area.map((d) => ({ area: d.area, flagged: d.value, count: d.count }));
  const byMonth = monthly.map((m) => ({
    month: new Date(m.month + "-01T00:00:00").toLocaleDateString("en-US", { month: "short" }),
    disbursed: Math.round(m.amount),
    flagged: Math.round(flagged.by_month[m.month] ?? 0),
  }));

  return (
    <Card className="@container/card rounded-[10px] shadow-none">
      <CardHeader>
        <CardTitle className="font-title text-lg">
          {mode === "area" ? "Flagged Amounts by Audit Area" : "Flagged Amounts by Month"}
        </CardTitle>
        <CardDescription>
          {mode === "area"
            ? area
              ? `Showing ${area}. Click the bar again to show everything.`
              : "Total value of flagged transactions by audit area. Select a bar to view related exceptions."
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
