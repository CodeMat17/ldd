import type { Metadata } from "next";
import { StaffAdmin } from "@/components/staff/staff-admin";

export const metadata: Metadata = { title: "Staff accounts" };

export default function StaffPage() {
  return <StaffAdmin />;
}
