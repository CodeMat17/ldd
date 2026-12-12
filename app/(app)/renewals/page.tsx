import type { Metadata } from "next";
import { LicenceRegister } from "@/components/licences/register";

// The app shell renders these pages only after client-side sign-in, so
// they cannot be prerendered for instant-navigation validation.
export const instant = false;

export const metadata: Metadata = { title: "Renewals" };

export default function RenewalsPage() {
  return (
    <LicenceRegister
      eyebrow="Renewals queue"
      title="Due and lapsed licences"
      description="Licences expiring within 90 days, and those already expired. Most overdue first."
      allowedBands={["due30", "due60", "due90", "expired"]}
      emptyMessage="Nothing is due for renewal in the next 90 days."
    />
  );
}
