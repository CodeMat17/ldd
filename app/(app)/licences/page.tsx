import type { Metadata } from "next";
import { LicenceRegister } from "@/components/licences/register";

// The app shell renders these pages only after client-side sign-in, so
// they cannot be prerendered for instant-navigation validation.
export const instant = false;

export const metadata: Metadata = { title: "Licences" };

export default function LicencesPage() {
  return (
    <LicenceRegister
      eyebrow="Register"
      title="Licences"
      description="Every distribution, exhibition, rental and sales licence on record."
      emptyMessage="No licences have been recorded yet."
      canCreate
    />
  );
}
