import { formatNumber } from "@/lib/format";

type Entry = { name?: string | number; value?: unknown; color?: string; payload?: Record<string, unknown> };

/** Surface card, tabular numbers, band/series dot. */
export function ChartTip({
  active,
  payload,
  title,
}: {
  active?: boolean;
  payload?: readonly Entry[];
  title?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-40 rounded-lg border bg-surface px-3 py-2.5 text-[13px] shadow-sm">
      {title && <p className="mb-1.5 font-bold">{title}</p>}
      <ul className="space-y-1">
        {payload.map((p) => (
          <li key={String(p.name)} className="flex items-center gap-2">
            <span className="size-2 rounded-full" style={{ background: p.color }} aria-hidden />
            <span className="text-muted-foreground">{p.name}</span>
            <span className="ml-auto pl-3 font-bold tabular-nums">{formatNumber(Number(p.value ?? 0))}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
