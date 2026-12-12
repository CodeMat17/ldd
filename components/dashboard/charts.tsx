"use client";

import { useState } from "react";
import { useReducedMotion } from "framer-motion";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, XAxis, YAxis, Tooltip } from "recharts";
import { ChartContainer, type ChartConfig } from "@/components/ui/chart";
import { ZONE_COLOR } from "@/lib/bands";
import { formatMonth } from "@/lib/format";
import { ChartTip } from "./chart-tooltip";

/** Animate only on first mount, never on live updates. */
function useFirstMountAnimation() {
  const reduce = useReducedMotion();
  const [active, setActive] = useState(!reduce);
  return { isAnimationActive: active, onAnimationEnd: () => setActive(false), animationDuration: 600 };
}

const monthlyConfig = {
  renewed: { label: "Renewed", color: "var(--chart-1)" },
  issued: { label: "Newly issued", color: "var(--chart-2)" },
} satisfies ChartConfig;

export function MonthlyChart({ data }: { data: { month: number; issued: number; renewed: number }[] }) {
  const anim = useFirstMountAnimation();
  const rows = data.map((d) => ({ ...d, label: formatMonth(d.month) }));
  return (
    <div>
      <div className="mb-3 flex gap-4 text-[13px] font-semibold text-muted-foreground">
        {Object.entries(monthlyConfig).map(([k, c]) => (
          <span key={k} className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full" style={{ background: c.color }} />
            {c.label}
          </span>
        ))}
      </div>
      <ChartContainer config={monthlyConfig} className="block aspect-auto h-[220px] w-full md:h-[260px]">
        <BarChart data={rows} margin={{ left: -20, right: 4, top: 4 }} barGap={2}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} interval="preserveStartEnd" fontSize={12} />
          <YAxis tickLine={false} axisLine={false} allowDecimals={false} fontSize={12} width={44} />
          <Tooltip
            cursor={{ fill: "var(--surface-2)" }}
            content={({ active, payload, label }) => (
              <ChartTip active={active} payload={payload} title={String(label)} />
            )}
          />
          <Bar dataKey="renewed" name="Renewed" stackId="a" fill="var(--color-renewed)" radius={[0, 0, 0, 0]} {...anim} />
          <Bar dataKey="issued" name="Newly issued" stackId="a" fill="var(--color-issued)" radius={[3, 3, 0, 0]} {...anim} />
        </BarChart>
      </ChartContainer>
    </div>
  );
}

/** One decimal under 10% so small zones stay distinguishable; "<0.1%" for slivers. */
function formatPct(v: number) {
  if (v > 0 && v < 0.1) return "<0.1%";
  return `${v.toFixed(v < 10 ? 1 : 0)}%`;
}

const zoneConfig = { total: { label: "Licences" } } satisfies ChartConfig;

export function ZoneChart({
  data,
}: {
  data: { zone: string; total: number; current: number; attention: number }[];
}) {
  const anim = useFirstMountAnimation();
  const sum = data.reduce((n, d) => n + d.total, 0);
  const rows = [...data]
    .sort((a, b) => b.total - a.total)
    .map((d) => ({ ...d, pct: sum ? (d.total / sum) * 100 : 0 }));
  return (
    <ChartContainer config={zoneConfig} className="block aspect-auto h-[260px] w-full md:h-[296px]">
      <BarChart data={rows} layout="vertical" margin={{ left: 0, right: 52, top: 0, bottom: 0 }}>
        <XAxis type="number" hide allowDecimals={false} />
        <YAxis
          type="category"
          dataKey="zone"
          tickLine={false}
          axisLine={false}
          width={96}
          fontSize={12}
          tick={{ fill: "var(--muted-foreground)", fontWeight: 600 }}
        />
        <Tooltip
          cursor={{ fill: "var(--surface-2)" }}
          content={({ active, payload }) => {
            const row = payload?.[0]?.payload as (typeof rows)[number] | undefined;
            if (!row) return null;
            return (
              <ChartTip
                active={active}
                title={row.zone}
                payload={[
                  { name: "Registered", value: row.total, color: ZONE_COLOR[row.zone] },
                  { name: "Current", value: row.current, color: "var(--band-valid)" },
                  { name: "Due ≤ 30 d or expired", value: row.attention, color: "var(--band-due30)" },
                ]}
              />
            );
          }}
        />
        <Bar dataKey="total" name="Licences" radius={[0, 4, 4, 0]} barSize={18} {...anim}>
          {rows.map((r) => (
            <Cell key={r.zone} fill={ZONE_COLOR[r.zone]} />
          ))}
          <LabelList
            dataKey="pct"
            position="right"
            offset={8}
            formatter={(v: unknown) => formatPct(Number(v))}
            fill="var(--foreground)"
            fontSize={12}
            fontWeight={700}
          />
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}
