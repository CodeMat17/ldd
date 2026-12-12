"use client";

import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ldd/empty-state";

export default function AppError({ error, reset }: { error: Error; reset: () => void }) {
  const message =
    (error as { data?: unknown }).data && typeof (error as { data?: unknown }).data === "string"
      ? ((error as { data?: string }).data as string)
      : "This page could not be loaded. Check your connection and try again.";
  return (
    <div className="rounded-xl border bg-card">
      <EmptyState icon={AlertTriangle} message={message} action={<Button onClick={reset}>Try again</Button>} />
    </div>
  );
}
