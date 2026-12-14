"use client";

import { ZONES, type Zone } from "@/convex/lib/domain";
import { CountUp } from "@/components/ldd/count-up";
import { Num } from "@/components/ldd/num";
import { useFlash } from "@/components/ldd/flash";
import { ZONE_COLOR } from "@/lib/bands";
import { formatNumber, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

const ZONE_SHORT: Record<Zone, string> = {
  "North Central": "NC",
  FCT: "FCT",
  "North East": "NE",
  "North West": "NW",
  "South East": "SE",
  "South South": "SS",
  "South West": "SW",
};

type Row = { category: string; zones: number[] };

const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);

/** One thin bar split by zone, in the fixed zone colours. */
function ZoneSpread({ zones }: { zones: number[] }) {
  const total = sum(zones);
  return (
    <div
      className="flex h-1.5 w-full gap-px overflow-hidden rounded-full bg-surface-2"
      role="img"
      aria-label={ZONES.map((z, i) => `${z}: ${zones[i]}`).join(", ")}
    >
      {total > 0 &&
        ZONES.map((z, i) =>
          zones[i] > 0 ? (
            <div key={z} style={{ width: `${(zones[i] / total) * 100}%`, background: ZONE_COLOR[z] }} />
          ) : null,
        )}
    </div>
  );
}

function CategoryTile({ row, of }: { row: Row; of: number }) {
  const total = sum(row.zones);
  const flash = useFlash(total);
  // The zone holding the most, to name under the figure.
  const top = row.zones.reduce((best, n, i) => (n > row.zones[best] ? i : best), 0);
  return (
    <div className={cn("flex min-w-0 flex-col rounded-lg border bg-background/40 p-3 md:p-4", flash)}>
      <p className="truncate text-[13px] font-bold text-muted-foreground">{row.category}</p>
      <p className="mt-2 flex items-baseline gap-1.5">
        <span className="text-[24px] leading-none font-extrabold tracking-[-0.02em]">
          <CountUp value={total} />
        </span>
        <span className="text-[12px] font-bold text-muted-foreground tabular-nums">
          {of ? formatPercent(total / of) : "–"}
        </span>
      </p>
      <div className="mt-3">
        <ZoneSpread zones={row.zones} />
      </div>
      <p className="mt-2 truncate text-[12px] font-semibold text-muted-foreground">
        {total === 0 ? "None registered" : `Most in ${ZONES[top]} (${formatNumber(row.zones[top])})`}
      </p>
    </div>
  );
}

export function ZoneLegend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-[12px] font-semibold text-muted-foreground">
      {ZONES.map((z) => (
        <li key={z} className="inline-flex items-center gap-1.5">
          <span aria-hidden className="size-2 rounded-full" style={{ background: ZONE_COLOR[z] }} />
          {z}
        </li>
      ))}
    </ul>
  );
}

/**
 * Categories down, zones across, with totals both ways. Cells are tinted by size so the
 * concentrations stand out; zeros are dashes.
 */
export function ZoneMatrix({ rows, unit, caption }: { rows: Row[]; unit: string; caption: string }) {
  const colTotals = ZONES.map((_, i) => sum(rows.map((r) => r.zones[i])));
  const grand = sum(colTotals);
  const max = Math.max(1, ...rows.flatMap((r) => r.zones));
  const th = "px-2 py-2 text-right text-[12px] font-bold text-muted-foreground whitespace-nowrap";
  return (
    <div className="edge-fade -mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
      <table className="w-full min-w-155 border-separate border-spacing-0 text-[13px] tabular-nums">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col" className={cn(th, "sticky left-0 z-10 bg-card text-left")}>
              Category
            </th>
            {ZONES.map((z) => (
              <th key={z} scope="col" className={th} title={z}>
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden className="size-2 rounded-full" style={{ background: ZONE_COLOR[z] }} />
                  <abbr title={z} className="no-underline xl:hidden">
                    {ZONE_SHORT[z]}
                  </abbr>
                  <span className="hidden xl:inline">{z}</span>
                </span>
              </th>
            ))}
            <th scope="col" className={cn(th, "text-foreground")}>
              Total
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.category}>
              <th
                scope="row"
                className="sticky left-0 z-10 border-t bg-card px-2 py-2 text-left font-bold whitespace-nowrap"
              >
                {r.category}
              </th>
              {r.zones.map((n, i) => (
                <td key={ZONES[i]} className="border-t p-0.5 text-right">
                  <span
                    className={cn("block rounded-md px-1.5 py-1.5 font-semibold", n === 0 && "text-muted-foreground/60")}
                    style={
                      n > 0
                        ? { background: `color-mix(in oklch, var(--primary) ${Math.round(6 + (n / max) * 30)}%, transparent)` }
                        : undefined
                    }
                  >
                    {n === 0 ? "–" : <Num value={n} />}
                  </span>
                </td>
              ))}
              <td className="border-t px-2 py-2 text-right font-extrabold">
                <Num value={sum(r.zones)} />
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" className="sticky left-0 z-10 border-t-2 bg-card px-2 py-2 text-left font-extrabold">
              Total {unit}
            </th>
            {colTotals.map((n, i) => (
              <td key={ZONES[i]} className="border-t-2 px-2 py-2 text-right font-extrabold">
                <Num value={n} />
                <span className="block text-[11px] font-semibold text-muted-foreground">
                  {grand ? formatPercent(n / grand) : "–"}
                </span>
              </td>
            ))}
            <td className="border-t-2 px-2 py-2 text-right text-[15px] font-extrabold">
              <Num value={grand} />
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export function CategoryBreakdown({ rows }: { rows: Row[] }) {
  const all = sum(rows.map((r) => sum(r.zones)));
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {rows.map((r) => (
          <CategoryTile key={r.category} row={r} of={all} />
        ))}
      </div>
      <ZoneLegend />
      <ZoneMatrix rows={rows} unit="licences" caption="Registered licences by category and zone" />
    </div>
  );
}

function Stat({
  label,
  value,
  note,
  decimals = 0,
}: {
  label: string;
  value: number;
  note?: React.ReactNode;
  decimals?: number;
}) {
  const flash = useFlash(value);
  return (
    <div className={cn("min-w-0 rounded-lg border bg-background/40 p-3 md:p-4", flash)}>
      <p className="micro">{label}</p>
      <p className="mt-2 text-[24px] leading-none font-extrabold tracking-[-0.02em] md:text-[28px]">
        <CountUp
          value={value}
          format={(n) => n.toLocaleString("en-NG", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}
        />
      </p>
      {note &&<p className="mt-2 text-[12px] font-semibold text-muted-foreground">{note}</p>}
    </div>
  );
}

export function ScreensBreakdown({
  screens,
}: {
  screens: {
    total: number;
    seats: number;
    premises: number;
    premisesWithoutScreens: number;
    byCategory: Row[];
  };
}) {
  const reporting = screens.premises - screens.premisesWithoutScreens;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Screens" value={screens.total} note="In force now, after any upgrades or downgrades" />
        <Stat label="Seats" value={screens.seats} note="Where seating is on record" />
        <Stat
          label="Premises"
          value={screens.premises}
          note={`${formatNumber(reporting)} with screen figures on record`}
        />
        <Stat
          label="Screens per premises"
          value={reporting ? screens.total / reporting : 0}
          decimals={1}
          note="Average, premises with figures only"
        />
      </div>
      {screens.premisesWithoutScreens > 0 && (
        <p className="rounded-lg bg-surface-2 px-3 py-2 text-[13px] font-semibold text-muted-foreground">
          {formatNumber(screens.premisesWithoutScreens)} premises have no number of screens recorded, so the totals
          below leave them out.
        </p>
      )}
      <ZoneMatrix rows={screens.byCategory} unit="screens" caption="Screens by category and zone" />
    </div>
  );
}
