import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  Hourglass,
  type LucideIcon,
} from "lucide-react";
import type { Band } from "@/convex/lib/domain";

export type BandMeta = {
  label: string;
  short: string;
  icon: LucideIcon;
  /** Tailwind classes */
  dot: string;
  fg: string;
  bg: string;
  fill: string;
};

export const BAND_META: Record<Band, BandMeta> = {
  valid: {
    label: "Valid",
    short: "Valid",
    icon: CheckCircle2,
    dot: "bg-band-valid",
    fg: "text-band-valid-fg",
    bg: "band-bg-valid",
    fill: "var(--band-valid)",
  },
  due90: {
    label: "Due in 61–90 days",
    short: "≤ 90 d",
    icon: Clock,
    dot: "bg-band-due90",
    fg: "text-band-due90-fg",
    bg: "band-bg-due90",
    fill: "var(--band-due90)",
  },
  due60: {
    label: "Due in 31–60 days",
    short: "≤ 60 d",
    icon: Clock,
    dot: "bg-band-due60",
    fg: "text-band-due60-fg",
    bg: "band-bg-due60",
    fill: "var(--band-due60)",
  },
  due30: {
    label: "Due within 30 days",
    short: "≤ 30 d",
    icon: AlertTriangle,
    dot: "bg-band-due30",
    fg: "text-band-due30-fg",
    bg: "band-bg-due30",
    fill: "var(--band-due30)",
  },
  expired: {
    label: "Expired",
    short: "Expired",
    icon: XCircle,
    dot: "bg-band-expired",
    fg: "text-band-expired-fg",
    bg: "band-bg-expired",
    fill: "var(--band-expired)",
  },
  pending: {
    label: "Pending approval",
    short: "Pending",
    icon: Hourglass,
    dot: "bg-band-pending",
    fg: "text-band-pending-fg",
    bg: "band-bg-pending",
    fill: "var(--band-pending)",
  },
};

/** Zones keep a fixed colour everywhere. FCT is always gold. */
export const ZONE_COLOR: Record<string, string> = {
  "North Central": "var(--chart-1)",
  FCT: "var(--chart-2)",
  "North East": "var(--chart-3)",
  "North West": "var(--chart-4)",
  "South East": "var(--chart-5)",
  "South South": "var(--chart-6)",
  "South West": "var(--chart-7)",
};

export const EASE = [0.22, 1, 0.36, 1] as const;
