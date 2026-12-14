"use client";

import { CircleCheck, MapPin } from "lucide-react";
import { STATES_BY_ZONE, ZONES, type Zone } from "@/convex/lib/domain";
import { EmptyState } from "@/components/ldd/empty-state";
import { Num } from "@/components/ldd/num";
import { useFlash } from "@/components/ldd/flash";
import { ZONE_COLOR } from "@/lib/bands";
import { formatNumber, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

const TOP_STATES = 10;
const STATE_COUNT = ZONES.reduce((n, z) => n + STATES_BY_ZONE[z].length, 0);

type StateRow = { state: string; zone: Zone; count: number };

function StateBar({ row, max, of }: { row: StateRow; max: number; of: number }) {
  const flash = useFlash(row.count);
  return (
    <li className={cn("grid grid-cols-[minmax(0,8rem)_1fr_auto] items-center gap-3 py-1.5", flash)}>
      <span className="flex min-w-0 items-center gap-1.5 text-[13px] font-bold">
        <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: ZONE_COLOR[row.zone] }} />
        <span className="truncate" title={`${row.state} (${row.zone})`}>
          {row.state}
        </span>
      </span>
      <span className="h-2 overflow-hidden rounded-full bg-surface-2">
        <span
          className="block h-full rounded-full"
          style={{ width: `${(row.count / max) * 100}%`, background: ZONE_COLOR[row.zone] }}
        />
      </span>
      <span className="w-20 text-right text-[13px] font-extrabold tabular-nums">
        <Num value={row.count} />
        <span className="ml-1.5 text-[11px] font-semibold text-muted-foreground">{formatPercent(row.count / of)}</span>
      </span>
    </li>
  );
}

/** States ranked by number of cinemas, bars coloured by zone. */
export function CinemasByState({ rows, total }: { rows: StateRow[]; total: number }) {
  if (total === 0) return <EmptyState icon={MapPin} message="No cinemas have been recorded yet." />;
  const shown = rows.slice(0, TOP_STATES);
  const rest = rows.slice(TOP_STATES);
  const restCount = rest.reduce((s, r) => s + r.count, 0);
  const max = Math.max(1, ...shown.map((r) => r.count));
  return (
    <div>
      <ol aria-label="Cinemas per state, most first">
        {shown.map((r) => (
          <StateBar key={r.state} row={r} max={max} of={total} />
        ))}
      </ol>
      <p className="mt-3 text-[12px] font-semibold text-muted-foreground">
        {formatNumber(rows.length)} of {STATE_COUNT} states have a cinema on record
        {rest.length > 0 &&
          `; ${formatNumber(rest.length)} more ${rest.length === 1 ? "state holds" : "states hold"} ${formatNumber(restCount)}`}
        .
      </p>
    </div>
  );
}

type Gaps = { noLicenceNo: number; noContact: number; noAddress: number; noScreens: number };

const GAP_ROWS: { key: keyof Gaps; label: string; hint: string }[] = [
  { key: "noLicenceNo", label: "No licence number", hint: "Number not yet recorded" },
  { key: "noContact", label: "No phone or email", hint: "No way to reach the holder" },
  { key: "noScreens", label: "No screen figures", hint: "Left out of the screen totals" },
  { key: "noAddress", label: "No address", hint: "Premises cannot be located" },
];

/** Records missing details, so staff know what to fill in. */
export function DataGaps({ gaps, of }: { gaps: Gaps; of: number }) {
  const rows = GAP_ROWS.filter((r) => r.key !== "noAddress" || gaps.noAddress > 0);
  const clean = rows.every((r) => gaps[r.key] === 0);
  if (clean) return <EmptyState icon={CircleCheck} message="Every record has its licence number, contact and screen figures." />;
  return (
    <ul className="divide-y">
      {rows.map((r) => {
        const n = gaps[r.key];
        return (
          <li key={r.key} className="flex items-center gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-bold">{r.label}</p>
              <p className="truncate text-[12px] font-semibold text-muted-foreground">{r.hint}</p>
            </div>
            {n === 0 ? (
              <span className="inline-flex items-center gap-1 text-[13px] font-bold text-muted-foreground">
                <CircleCheck className="size-3.5" aria-hidden /> None
              </span>
            ) : (
              <span className="text-right">
                <span className="block text-[18px] leading-none font-extrabold tabular-nums">
                  <Num value={n} />
                </span>
                <span className="text-[11px] font-semibold text-muted-foreground tabular-nums">
                  {of ? `${formatPercent(n / of)} of records` : ""}
                </span>
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
