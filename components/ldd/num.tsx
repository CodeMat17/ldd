"use client";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { abbreviate, formatNumber } from "@/lib/format";

/** en-NG number; abbreviated from 10,000 with the full value in a tooltip. */
export function Num({ value, className }: { value: number; className?: string }) {
  const short = abbreviate(value);
  const full = formatNumber(value);
  if (short === full) return <span className={`tabular-nums ${className ?? ""}`}>{full}</span>;
  return (
    <Tooltip>
      <TooltipTrigger render={<span className={`tabular-nums ${className ?? ""}`} />}>{short}</TooltipTrigger>
      <TooltipContent>{full}</TooltipContent>
    </Tooltip>
  );
}
