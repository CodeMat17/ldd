import type { Metadata } from "next";
import { StaffAdmin } from "@/components/staff/staff-admin";

// The app shell renders these pages only after client-side sign-in, so
// they cannot be prerendered for instant-navigation validation.
export const instant = false;

export const metadata: Metadata = { title: "Staff accounts" };

export default function StaffPage() {
  return <StaffAdmin />;
}
