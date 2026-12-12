import { format, formatDistanceToNowStrict } from "date-fns";

const nf = new Intl.NumberFormat("en-NG");
const compact = new Intl.NumberFormat("en-NG", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const pct = new Intl.NumberFormat("en-NG", {
  style: "percent",
  maximumFractionDigits: 1,
});

export const formatNumber = (n: number) => nf.format(n);
export const formatPercent = (n: number) => pct.format(n);

/** Abbreviates from 10,000 up. Pair with a tooltip showing `formatNumber`. */
export const abbreviate = (n: number) => (Math.abs(n) >= 10_000 ? compact.format(n) : nf.format(n));

/** "12 Mar 2027" */
export const formatDate = (t: number | Date) => format(t, "d MMM yyyy");
export const formatMonth = (t: number | Date) => format(t, "MMM");
export const formatDateTime = (t: number | Date) => format(t, "d MMM yyyy, HH:mm");

export function relativeDays(days: number) {
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days === -1) return "yesterday";
  return days > 0 ? `in ${days} days` : `${-days} days ago`;
}

export const timeAgo = (t: number) => formatDistanceToNowStrict(t, { addSuffix: true });
