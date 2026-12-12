"use client";

import { motion, useReducedMotion } from "framer-motion";
import { EASE } from "@/lib/bands";

export function Sparkline({
  data,
  color = "var(--primary)",
  className,
  label,
}: {
  data: number[];
  color?: string;
  className?: string;
  label: string;
}) {
  const reduce = useReducedMotion();
  const w = 120;
  const h = 36;
  const max = Math.max(1, ...data);
  const step = data.length > 1 ? w / (data.length - 1) : w;
  const pts = data.map((d, i) => [i * step, h - 3 - (d / max) * (h - 6)] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = `${line} L${w},${h} L0,${h} Z`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={className} preserveAspectRatio="none" role="img" aria-label={label}>
      <path d={area} fill={color} opacity={0.1} />
      <motion.path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth={1.75}
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        initial={reduce ? { opacity: 0 } : { pathLength: 0 }}
        animate={reduce ? { opacity: 1 } : { pathLength: 1 }}
        transition={{ duration: 0.6, ease: EASE }}
      />
    </svg>
  );
}
