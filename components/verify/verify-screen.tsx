"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { motion } from "framer-motion";
import { Ban, CheckCircle2, Clock, Hourglass, Loader2, Search, SearchX, XCircle, type LucideIcon } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { hasScreens, licenceLabel, licenceNoError, normalizeLicenceNo, type Band } from "@/convex/lib/domain";
import { cn } from "@/lib/utils";
import { BAND_META, EASE } from "@/lib/bands";
import { formatDate, formatNumber, relativeDays } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Mark } from "@/components/ldd/wordmark";
import { ThemeToggle } from "@/components/ldd/theme-toggle";

type Verdict = { title: string; detail: string; icon: LucideIcon; tone: string };

function verdictOf(band: Band | null, expiresAt: number, daysLeft: number): Verdict {
  const on = formatDate(expiresAt);
  switch (band) {
    case null:
      return {
        title: "Revoked",
        detail: "This licence has been revoked. It is not valid.",
        icon: Ban,
        tone: "band-bg-due30 text-band-due30-fg",
      };
    case "pending":
      return {
        title: "Not yet in force",
        detail: "This licence is awaiting approval. It is not valid until approved.",
        icon: Hourglass,
        tone: "band-bg-pending text-band-pending-fg",
      };
    case "expired":
      return {
        title: "Expired",
        detail: `This licence expired on ${on} (${relativeDays(daysLeft)}). It is not valid until renewed.`,
        icon: XCircle,
        tone: "band-bg-expired text-band-expired-fg",
      };
    case "valid":
      return {
        title: "Valid",
        detail: `This licence is in force until ${on}.`,
        icon: CheckCircle2,
        tone: "band-bg-valid text-band-valid-fg",
      };
    default:
      return {
        title: "Valid, due for renewal",
        detail: `This licence is in force until ${on}, ${relativeDays(daysLeft)}.`,
        icon: Clock,
        tone: cn(BAND_META[band].bg, BAND_META[band].fg),
      };
  }
}

function Field({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={cn("min-w-0", wide && "sm:col-span-2")}>
      <dt className="micro">{label}</dt>
      <dd className="mt-1 text-[15px] font-semibold break-words">{children}</dd>
    </div>
  );
}

const dash = (v: string | number | undefined) =>
  v === undefined || v === "" ? <span className="text-muted-foreground">Not recorded</span> : typeof v === "number" ? formatNumber(v) : v;

function Result({ licenceNo }: { licenceNo: string }) {
  const r = useQuery(api.verify.byNumber, { licenceNo });

  if (r === undefined) {
    return (
      <div className="flex items-center gap-2 py-10 text-[14px] text-muted-foreground" role="status">
        <Loader2 className="size-4 animate-spin" /> Checking the register…
      </div>
    );
  }

  if (r === null) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: EASE }}
        className="rounded-xl border bg-card p-5 md:p-6"
        role="status"
      >
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full band-bg-due30 text-band-due30-fg">
            <SearchX className="size-5" aria-hidden />
          </span>
          <div>
            <p className="text-[17px] font-extrabold">No licence found</p>
            <p className="mt-1 text-[14px] text-muted-foreground">
              <span className="font-bold text-foreground tabular-nums">{licenceNo}</span> is not in the NFVCB licence
              register. Check the number and try again. If it is correct, the business may not be licensed.
            </p>
          </div>
        </div>
      </motion.div>
    );
  }

  const verdict = verdictOf(r.band, r.expiresAt, r.daysLeft);
  const Icon = verdict.icon;
  const screens = hasScreens(r.category);

  return (
    <motion.article
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: EASE }}
      className="overflow-hidden rounded-xl border bg-card"
      aria-live="polite"
    >
      <div className={cn("flex items-start gap-3 px-5 py-4 md:px-6", verdict.tone)}>
        <Icon className="mt-0.5 size-6 shrink-0" aria-hidden />
        <div>
          <p className="text-[18px] font-extrabold">{verdict.title}</p>
          <p className="text-[14px] font-semibold opacity-90">{verdict.detail}</p>
        </div>
      </div>

      <div className="px-5 py-5 md:px-6">
        <p className="micro">Licence holder</p>
        <h2 className="mt-1 text-[22px] leading-tight font-extrabold tracking-[-0.01em]">{r.holder}</h2>
        <p className="mt-1 text-[14px] font-semibold text-muted-foreground tabular-nums">{r.licenceNo}</p>

        <dl className="mt-6 grid gap-x-6 gap-y-5 sm:grid-cols-2">
          <Field label="Licence">{licenceLabel(r)}</Field>
          <Field label="Location">
            {r.state}, {r.zone}
          </Field>
          <Field label="Address" wide>
            {r.address}
          </Field>
          <Field label="Issued">{formatDate(r.issuedAt)}</Field>
          <Field label="Expires">{formatDate(r.expiresAt)}</Field>
        </dl>

        {screens && (
          <>
            <div className="my-6 h-px bg-border" />
            <p className="micro">Screens and seats</p>
            <dl className="mt-4 grid gap-x-6 gap-y-5 sm:grid-cols-2">
              <Field label="Number of screens">{dash(r.screens)}</Field>
              <Field label="Total seats">{dash(r.seats)}</Field>
              {r.chain && <Field label="Chain">{r.chain}</Field>}
              <Field label="Screen details" wide>
                {dash(r.screenDetails)}
              </Field>
            </dl>
          </>
        )}
      </div>
    </motion.article>
  );
}

/** Reads ?no= so a link (or a QR code on a certificate) can open a check directly. */
export function VerifyScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const fromUrl = params.get("no") ?? "";

  const [value, setValue] = useState(fromUrl);
  const [error, setError] = useState<string | null>(null);
  const checked = fromUrl && !licenceNoError(fromUrl) ? normalizeLicenceNo(fromUrl) : null;

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const no = normalizeLicenceNo(value);
    const err = licenceNoError(no);
    setError(err);
    if (err) return;
    setValue(no);
    router.replace(`${pathname}?no=${encodeURIComponent(no)}`, { scroll: false });
  }

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="border-b">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3 md:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <Mark className="size-9" />
            <div className="min-w-0 leading-tight">
              <p className="text-[11px] font-extrabold tracking-[0.14em] text-muted-foreground">NFVCB</p>
              <p className="truncate text-[13px] font-extrabold">Licence check</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <Link
              href="/sign-in"
              className="rounded-lg px-3 py-2 text-[13px] font-bold text-muted-foreground hover:bg-surface-2 hover:text-foreground"
            >
              Staff sign-in
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 md:px-6 md:py-14">
        <p className="micro">National Film and Video Censors Board</p>
        <h1 className="mt-1.5 text-[26px] leading-tight font-extrabold tracking-[-0.02em] md:text-[34px]">
          Check a licence
        </h1>
        <p className="mt-2 max-w-xl text-[15px] text-muted-foreground">
          Enter the licence number exactly as it appears on the certificate to confirm it is in the NFVCB register and
          see whether it is valid.
        </p>

        <form onSubmit={onSubmit} className="mt-8" noValidate>
          <Label htmlFor="licenceNo">Licence number</Label>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <Input
              id="licenceNo"
              name="licenceNo"
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                setError(null);
              }}
              placeholder="NFVCB/SUB/2025/000004"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "licenceNo-error" : undefined}
              className="h-11 flex-1 text-[15px] uppercase tabular-nums placeholder:normal-case"
            />
            <Button type="submit" size="lg" className="h-11" disabled={!value.trim()}>
              <Search /> Check licence
            </Button>
          </div>
          {error && (
            <p id="licenceNo-error" role="alert" className="mt-2 text-[13px] font-semibold text-band-due30-fg">
              {error}
            </p>
          )}
        </form>

        <div className="mt-8">{checked && <Result key={checked} licenceNo={checked} />}</div>
      </main>

      <footer className="border-t">
        <p className="mx-auto max-w-3xl px-4 py-4 text-[12px] text-muted-foreground md:px-6">
          Licence &amp; Documentation Department, NFVCB. Contact the department if a licence shown here does not match
          the certificate you were given.
        </p>
      </footer>
    </div>
  );
}
