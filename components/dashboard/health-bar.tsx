"use client";

import { motion, useReducedMotion } from "framer-motion";
import { BANDS, type Band } from "@/convex/lib/domain";
import { BAND_META, EASE } from "@/lib/bands";
import { formatNumber, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

/** The signature element: one full-width segmented bar of licence health. */
export function HealthBar({ bands }: { bands: Record<Band, number> }) {
  const reduce = useReducedMotion();
  const total = BANDS.reduce((s, b) => s + bands[b], 0);
  const segments = BANDS.filter((b) => bands[b] > 0);

  return (
    <div>
      <div
        className="flex h-4 w-full gap-[3px] overflow-hidden rounded-full bg-surface-2 md:h-5"
        role="img"
        aria-label={BANDS.map((b) => `${BAND_META[b].label}: ${bands[b]}`).join(", ")}
      >
        {segments.map((b, i) => (
          <motion.div
            key={b}
            className={cn("h-full first:rounded-l-full last:rounded-r-full", BAND_META[b].dot)}
            initial={reduce ? { opacity: 0 } : { flexGrow: 0.0001 }}
            animate={reduce ? { opacity: 1 } : { flexGrow: bands[b] }}
            style={{ flexBasis: 0, flexGrow: reduce ? bands[b] : undefined, minWidth: 4 }}
            transition={{ duration: 0.6, ease: EASE, delay: i * 0.04 }}
          />
        ))}
      </div>
      <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-6">
        {BANDS.map((b) => {
          const meta = BAND_META[b];
          const Icon = meta.icon;
          return (
            <li key={b} className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span aria-hidden className={cn("size-2 shrink-0 rounded-full", meta.dot)} />
                <span className="truncate text-[13px] font-semibold text-muted-foreground">{meta.label}</span>
              </div>
              <div className="mt-0.5 flex items-baseline gap-1.5 pl-3.5">
                <span className="text-[18px] font-extrabold tabular-nums">{formatNumber(bands[b])}</span>
                <span className={cn("inline-flex items-center gap-0.5 text-[12px] font-bold tabular-nums", meta.fg)}>
                  <Icon className="size-3" aria-hidden />
                  {total ? formatPercent(bands[b] / total) : "–"}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Tiny version for KPI tiles. */
export function MiniBandBar({ bands }: { bands: Record<Band, number> }) {
  const total = BANDS.reduce((s, b) => s + bands[b], 0) || 1;
  return (
    <div className="flex h-1.5 w-full gap-px overflow-hidden rounded-full bg-surface-2" aria-hidden>
      {BANDS.filter((b) => bands[b] > 0).map((b) => (
        <div key={b} className={BAND_META[b].dot} style={{ width: `${(bands[b] / total) * 100}%` }} />
      ))}
    </div>
  );
}
