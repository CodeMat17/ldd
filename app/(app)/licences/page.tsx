import type { Metadata } from "next";
import { LicenceRegister } from "@/components/licences/register";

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
