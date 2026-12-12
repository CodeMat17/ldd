"use client";

import { motion, useReducedMotion } from "framer-motion";
import { EASE } from "@/lib/bands";

/** 270° radial gauge. `value` is 0–1. Sweeps in once on mount. */
export function Gauge({ value, size = 148, children }: { value: number; size?: number; children?: React.ReactNode }) {
  const reduce = useReducedMotion();
  const stroke = 12;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const arc = 0.75; // 270°
  const clamped = Math.max(0, Math.min(1, value));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="rotate-[135deg]" aria-hidden>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--surface-2)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${c * arc} ${c}`}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--primary)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${c * arc * clamped} ${c}`}
          initial={reduce ? { opacity: 0 } : { strokeDashoffset: c * arc * clamped }}
          animate={reduce ? { opacity: 1 } : { strokeDashoffset: 0 }}
          transition={{ duration: 0.6, ease: EASE }}
        />
        {/* gold tick at the 90% target */}
        <line
          x1={size / 2 + (r - stroke) * Math.cos(2 * Math.PI * arc * 0.9)}
          y1={size / 2 + (r - stroke) * Math.sin(2 * Math.PI * arc * 0.9)}
          x2={size / 2 + (r + stroke) * Math.cos(2 * Math.PI * arc * 0.9)}
          y2={size / 2 + (r + stroke) * Math.sin(2 * Math.PI * arc * 0.9)}
          stroke="var(--accent-gold)"
          strokeWidth={2}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}
