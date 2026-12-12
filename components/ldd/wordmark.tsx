import Image from "next/image";
import { cn } from "@/lib/utils";

/** NFVCB logo (public/logo.avif, 860×750) on a white tile so it reads in dark mode too. */
export function Mark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "relative inline-flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-md bg-white p-0.5",
        className,
      )}
    >
      <Image src="/logo.avif" alt="NFVCB logo" width={860} height={750} priority className="h-full w-full object-contain" />
    </span>
  );
}

export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <Mark className="size-9" />
      {!compact && (
        <div className="min-w-0 leading-tight">
          <p className="text-[11px] font-extrabold tracking-[0.14em] text-muted-foreground">NFVCB</p>
          <p className="truncate text-[13px] font-extrabold">Library &amp; Documentation</p>
        </div>
      )}
    </div>
  );
}
