import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function EmptyState({
  icon: Icon,
  message,
  action,
  className,
}: {
  icon: LucideIcon;
  message: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center gap-4 px-6 py-12 text-center", className)}>
      <span className="flex size-12 items-center justify-center rounded-xl bg-surface-2 text-muted-foreground">
        <Icon className="size-5" aria-hidden />
      </span>
      <p className="max-w-xs text-[15px] text-muted-foreground">{message}</p>
      {action}
    </div>
  );
}
