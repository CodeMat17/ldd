import type { Metadata } from "next";
import { LicenceRegister } from "@/components/licences/register";

export const metadata: Metadata = { title: "Approvals" };

export default function ApprovalsPage() {
  return (
    <LicenceRegister
      eyebrow="Approvals"
      title="Awaiting approval"
      description="New applications submitted by staff. An administrator approves each one."
      allowedBands={["pending"]}
      emptyMessage="No applications are waiting for approval."
    />
  );
}
