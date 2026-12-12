import { cn } from "@/lib/utils";
import { BAND_META } from "@/lib/bands";
import type { Band } from "@/convex/lib/domain";

function chipText(band: Band | null, daysLeft?: number) {
  if (band === null) return "Revoked";
  if (band === "pending") return "Pending";
  if (band === "expired") {
    return daysLeft !== undefined ? `Expired ${-daysLeft} d ago` : "Expired";
  }
  if (band === "valid") return "Valid";
  return daysLeft !== undefined ? (daysLeft === 0 ? "Due today" : `Due in ${daysLeft} d`) : BAND_META[band].label;
}

/** Dot + label (+ days left). Tinted, borderless. */
export function StatusChip({
  band,
  daysLeft,
  className,
  withIcon = false,
}: {
  band: Band | null;
  daysLeft?: number;
  className?: string;
  withIcon?: boolean;
}) {
  const meta = band ? BAND_META[band] : null;
  const Icon = meta?.icon;
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-bold whitespace-nowrap tabular-nums",
        meta ? [meta.bg, meta.fg] : "bg-surface-2 text-muted-foreground line-through",
        className,
      )}
    >
      {withIcon && Icon ? (
        <Icon className="size-3.5" aria-hidden />
      ) : (
        <span aria-hidden className={cn("size-1.5 rounded-full", meta?.dot ?? "bg-muted-foreground")} />
      )}
      {chipText(band, daysLeft)}
    </span>
  );
}
