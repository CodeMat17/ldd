import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function SectionHeader({
  eyebrow,
  title,
  href,
  linkLabel,
  action,
  className,
}: {
  eyebrow: string;
  title: string;
  href?: string;
  linkLabel?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-end justify-between gap-3 border-b pb-3", className)}>
      <div className="min-w-0">
        <p className="micro">{eyebrow}</p>
        <h2 className="mt-1 truncate text-[18px] font-bold tracking-[-0.01em] md:text-[20px]">{title}</h2>
      </div>
      {action}
      {href && (
        <Link
          href={href}
          className="group inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-1 text-[13px] font-bold text-primary md:min-h-0"
        >
          {linkLabel ?? "View all"}
          <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
        </Link>
      )}
    </div>
  );
}
