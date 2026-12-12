"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { ConvexError } from "convex/values";
import { toast } from "sonner";
import { ArrowRight, Loader2, Save } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import type { ScreenChangeRow } from "@/convex/licences";
import { SCREEN_CHANGE_LABEL, screenChangeKind, type ScreenChangeKind } from "@/convex/lib/domain";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DatePicker } from "@/components/ldd/date-picker";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Optional, isWholeNumber } from "./particulars-fields";

export const KIND_CLASS: Record<ScreenChangeKind, string> = {
  upgrade: "band-bg-valid text-band-valid-fg",
  downgrade: "band-bg-due30 text-band-due30-fg",
  modification: "band-bg-pending text-band-pending-fg",
};

export function KindChip({ kind }: { kind: ScreenChangeKind }) {
  return (
    <span className={cn("inline-flex h-6 items-center rounded-full px-2.5 text-[12px] font-bold", KIND_CLASS[kind])}>
      {SCREEN_CHANGE_LABEL[kind]}
    </span>
  );
}

export type ScreenState = { screens: number; details?: string; seats?: number };

/**
 * Administrators record an upgrade, downgrade or modification of a business's screens,
 * or correct the latest one (pass `change`).
 */
export function ScreenChangeDialog({
  open,
  onOpenChange,
  licenceId,
  current,
  earliest,
  latest,
  change,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  licenceId: Id<"licences">;
  /** The state before this change. */
  current: ScreenState;
  /** The previous change's effective date: the new one cannot be earlier. */
  earliest?: number;
  /** The next change's effective date, when correcting an older change: the date cannot be later. */
  latest?: number;
  /** The change being corrected, rather than recording a new one. */
  change?: ScreenChangeRow;
}) {
  const record = useMutation(api.licences.recordScreenChange);
  const edit = useMutation(api.licences.editScreenChange);
  const after: ScreenState = change
    ? { screens: change.screens, details: change.screenDetails, seats: change.seats }
    : current;
  // Starts from the current state. The parent remounts this (new key) each time it opens.
  const [screens, setScreens] = useState(String(after.screens));
  const [seats, setSeats] = useState(after.seats === undefined ? "" : String(after.seats));
  const [details, setDetails] = useState(after.details ?? "");
  const [reason, setReason] = useState(change?.reason ?? "");
  const [effective, setEffective] = useState<Date | undefined>(() =>
    change ? new Date(change.effectiveAt) : new Date(new Date().setHours(0, 0, 0, 0)),
  );
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);

  const errors = {
    screens: isWholeNumber(screens) ? null : "Enter the new number of screens.",
    seats: seats.trim() && !isWholeNumber(seats) ? "Enter a whole number." : null,
    effective: !effective
      ? "Choose the effective date."
      : earliest !== undefined && effective.getTime() < earliest
        ? `Cannot be before the previous change (${formatDate(earliest)}).`
        : latest !== undefined && effective.getTime() > latest
          ? `Cannot be after the next change (${formatDate(latest)}).`
          : null,
  };
  const valid = Object.values(errors).every((e) => e === null);
  const kind = isWholeNumber(screens) ? screenChangeKind(current.screens, Number(screens)) : null;

  async function submit() {
    setTouched(true);
    if (!valid || !effective) return;
    setBusy(true);
    try {
      const values = {
        screens: Number(screens),
        seats: seats.trim() ? Number(seats) : undefined,
        screenDetails: details.trim() || undefined,
        reason: reason.trim() || undefined,
        effectiveAt: effective.getTime(),
      };
      if (change) await edit({ changeId: change._id, ...values });
      else await record({ id: licenceId, ...values });
      toast.success(change ? "Screen change corrected" : "Screen change recorded", {
        description: `${current.screens} → ${screens} screens`,
      });
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof ConvexError && typeof e.data === "string" ? e.data : "That did not work. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const err = (k: keyof typeof errors) =>
    touched && errors[k] ? (
      <p className="text-[13px] font-semibold text-band-due30-fg" role="alert">
        {errors[k]}
      </p>
    ) : null;

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !busy && onOpenChange(o)}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{change ? "Edit screen change" : "Record screen change"}</DialogTitle>
          <DialogDescription>
            {change
              ? "Correct this change. Later changes will now start from the corrected figures."
              : "Enter the screens after the upgrade or downgrade. The initial declaration is kept for inspection."}
          </DialogDescription>
        </DialogHeader>

        <form
          className="space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-surface-2 p-3 text-[14px] font-semibold tabular-nums">
            <span>
              {current.screens} screen{current.screens === 1 ? "" : "s"}
            </span>
            <ArrowRight className="size-4 text-muted-foreground" aria-label="to" />
            <span>{isWholeNumber(screens) ? `${screens} screen${screens.trim() === "1" ? "" : "s"}` : "?"}</span>
            {kind && <KindChip kind={kind} />}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="sc-screens">New number of screens</Label>
              <Input
                id="sc-screens"
                inputMode="numeric"
                value={screens}
                onChange={(e) => setScreens(e.target.value)}
                aria-invalid={(touched && !!errors.screens) || undefined}
              />
              {err("screens")}
            </div>
            <div className="space-y-2">
              <Label htmlFor="sc-seats">
                New total seats <Optional />
              </Label>
              <Input
                id="sc-seats"
                inputMode="numeric"
                value={seats}
                onChange={(e) => setSeats(e.target.value)}
                aria-invalid={(touched && !!errors.seats) || undefined}
              />
              {err("seats")}
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="sc-details">
              New screen details <Optional />
            </Label>
            <Textarea id="sc-details" value={details} onChange={(e) => setDetails(e.target.value)} rows={3} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="sc-effective">Effective date</Label>
            <DatePicker id="sc-effective" value={effective} onChange={setEffective} label="Effective date" />
            {err("effective")}
          </div>
          <div className="space-y-2">
            <Label htmlFor="sc-reason">
              Reason / note <Optional />
            </Label>
            <Textarea
              id="sc-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={2}
              placeholder="e.g. Added two halls; Screen 3 converted to an event hall"
            />
          </div>
          <button type="submit" hidden />
        </form>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : <Save />}
            {change ? "Save correction" : "Record change"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
