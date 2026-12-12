import type { Metadata } from "next";
import { ActivityLog } from "@/components/licences/activity-log";

// The app shell renders these pages only after client-side sign-in, so
// they cannot be prerendered for instant-navigation validation.
export const instant = false;

export const metadata: Metadata = { title: "Activity" };

export default function ActivityPage() {
  return <ActivityLog />;
}
