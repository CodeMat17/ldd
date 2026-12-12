import type { Metadata } from "next";
import { ActivityLog } from "@/components/licences/activity-log";

export const metadata: Metadata = { title: "Activity" };

export default function ActivityPage() {
  return <ActivityLog />;
}
