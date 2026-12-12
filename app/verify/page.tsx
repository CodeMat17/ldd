import type { Metadata } from "next";
import { Suspense } from "react";
import { VerifyScreen } from "@/components/verify/verify-screen";

export const metadata: Metadata = {
  title: "Check a licence",
  description: "Confirm that an NFVCB licence is in the register and whether it is valid.",
};

/** Public: no sign-in needed. It lives outside the (app) group, so the staff shell's sign-in redirect does not apply. */
export default function VerifyPage() {
  return (
    <Suspense>
      <VerifyScreen />
    </Suspense>
  );
}
