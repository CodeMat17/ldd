"use client";

import { useState } from "react";
import { Check, Copy, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";

/** Shows a freshly issued temporary password once, with copy. */
export function TempPasswordCard({
  name,
  username,
  tempPassword,
  expiresAt,
  viewer = false,
}: {
  name: string;
  username: string | null;
  tempPassword: string;
  expiresAt: number;
  /** A read-only viewer keeps this password; the account's access ends at expiresAt instead. */
  viewer?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    await navigator.clipboard.writeText(`Username: ${username ?? ""}\n${viewer ? "Password" : "Temporary password"}: ${tempPassword}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <div className="space-y-4">
      <p className="text-[15px]">
        Give these details to <strong>{name}</strong> in person or by phone.{" "}
        {viewer
          ? "They sign in with this password as it is, with no change asked for, and see the register read-only. When the 24 hours are up and they need more time, give them 24 more hours from the Staff accounts page."
          : "They will be asked to choose their own password when they first sign in."}
      </p>
      <dl className="space-y-3 rounded-xl bg-surface-2 p-4">
        <div>
          <dt className="micro">Username</dt>
          <dd className="mt-1 font-mono text-[17px] font-semibold">{username}</dd>
        </div>
        <div>
          <dt className="micro">{viewer ? "Password" : "Temporary password"}</dt>
          <dd className="mt-1 font-mono text-[22px] font-semibold tracking-wide select-all">{tempPassword}</dd>
        </div>
        <div>
          <dt className="micro">{viewer ? "Access until" : "Valid until"}</dt>
          <dd className="mt-1 text-[15px] font-semibold tabular-nums">{formatDateTime(expiresAt)} (24 hours)</dd>
        </div>
      </dl>
      <Button variant="outline" className="w-full" onClick={copy}>
        {copied ? <Check /> : <Copy />}
        {copied ? "Copied" : "Copy username and password"}
      </Button>
      <p className="flex gap-2 rounded-lg band-bg-due90 px-3 py-2.5 text-[13px] font-semibold text-band-due90-fg">
        <TriangleAlert className="mt-0.5 size-4 shrink-0" />
        This password is shown only once. If it is lost, generate a new one.
      </p>
    </div>
  );
}
