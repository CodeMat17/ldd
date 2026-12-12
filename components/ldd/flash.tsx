"use client";

import { useState } from "react";

/**
 * Returns a class that briefly tints the background when `value` changes
 * after first render (live Convex updates). Empty on first render.
 */
export function useFlash(value: unknown) {
  const key = JSON.stringify(value);
  const [prev, setPrev] = useState(key);
  const [n, setN] = useState(0);
  if (key !== prev) {
    setPrev(key);
    setN((x) => x + 1);
  }
  return n === 0 ? "" : n % 2 ? "flash-a" : "flash-b";
}
