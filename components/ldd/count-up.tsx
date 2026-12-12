"use client";

import { useEffect, useRef, useState } from "react";
import { animate, useReducedMotion } from "framer-motion";

/** Counts up once on first mount (600 ms ease-out); later updates snap. */
export function CountUp({
  value,
  format = (n) => Math.round(n).toLocaleString("en-NG"),
}: {
  value: number;
  format?: (n: number) => string;
}) {
  const reduce = useReducedMotion();
  const done = useRef(false);
  const [display, setDisplay] = useState(reduce ? value : 0);

  useEffect(() => {
    if (done.current || reduce) {
      setDisplay(value);
      return;
    }
    done.current = true;
    const controls = animate(0, value, {
      duration: 0.6,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: setDisplay,
    });
    return () => controls.stop();
  }, [value, reduce]);

  return <span className="tabular-nums">{format(display)}</span>;
}
