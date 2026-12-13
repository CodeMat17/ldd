"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import type { FunctionReturnType } from "convex/server";
import { startOfDay } from "date-fns";
import { toast } from "sonner";
import {
  ArrowLeftRight,
  Trash2,
  Ban,
  CalendarClock,
  CheckCircle2,
  Loader2,
  Lock,
  Pencil,
  RefreshCw,
  Undo2,
  Save,
} from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import type { ScreenChangeRow } from "@/convex/licences";
import {
  DECLARED_SCREENS,
  LICENCE_TERM_MS,
  REGISTRATION_LABEL,
  TYPES_BY_CATEGORY,
  hasScreens,
  isSuperAdmin,
  isViewer,
  licenceCodePrefix,
  licencePrefix,
  showLicenceNo,
  splitLicenceNo,
} from "@/convex/lib/domain";
import { LicenceNoField, licenceNoPartsError, type LicenceNoParts } from "./licence-no-field";
import { KindChip, ScreenChangeDialog } from "./screen-change";
import {
  ParticularsFields,
  particularsArgs,
  particularsErrors,
  particularsFromLicence,
  type ParticularsForm,
} from "./particulars-fields";
import {
  RegistrationFields,
  registrationErrors,
  registrationFromLicence,
  type RegistrationForm,
} from "./registration-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ResponsiveOverlay } from "@/components/ldd/responsive-overlay";
import { StatusChip } from "@/components/ldd/status-chip";
import { DatePicker } from "@/components/ldd/date-picker";
import { ZONE_COLOR } from "@/lib/bands";
import { formatDate, formatDateTime, relativeDays } from "@/lib/format";
import { ActorLabel } from "@/components/ldd/actor";

function errorText(e: unknown) {
  return e instanceof ConvexError && typeof e.data === "string" ? e.data : "That did not work. Try again.";
}

const VERB: Record<string, string> = {
  issued: "Issued",
  renewed: "Renewed",
  submitted: "Submitted for approval",
  approved: "Approved",
  revoked: "Revoked",
  reinstated: "Revocation undone",
  renewalUndone: "Renewal undone",
  updated: "Particulars updated",
  screensChanged: "Screens changed",
  screenChangeEdited: "Screen change corrected",
  screenChangeDeleted: "Screen change deleted",
};

/** "3 → 5" when the value changed, else just the value. */
function fromTo(a: number | undefined, b: number | undefined) {
  if (a === b) return dash(b);
  return `${dash(a)} → ${dash(b)}`;
}

function ScreenColumn({
  title,
  screens,
  seats,
  details,
}: {
  title: string;
  screens?: number;
  seats?: number;
  details?: string;
}) {
  return (
    <div className="min-w-0 space-y-4 rounded-xl bg-surface-2 p-4">
      <p className="text-[14px] font-bold">{title}</p>
      <dl className="space-y-4">
        <Field label="Number of screens">{dash(screens)}</Field>
        <Field label="Total seats">{dash(seats)}</Field>
        <Field label="Screen details">{dash(details)}</Field>
      </dl>
    </div>
  );
}

function ScreenChanges({
  rows,
  onEdit,
  onDelete,
}: {
  rows: ScreenChangeRow[];
  /** Given to administrators, who can edit or delete any change. */
  onEdit?: (c: ScreenChangeRow) => void;
  onDelete?: (c: ScreenChangeRow) => void;
}) {
  return (
    <div>
      <p className="micro border-b pb-2">Screen changes</p>
      <ol className="divide-y">
        {rows.map((c) => (
          <li key={c._id} className="space-y-1.5 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-[14px] font-bold tabular-nums">
                <KindChip kind={c.kind} />
                {formatDate(c.effectiveAt)}
              </span>
              <span className="text-[12px] font-semibold text-muted-foreground">{c.actor}</span>
            </div>
            <p className="text-[14px] font-semibold tabular-nums">
              Screens {fromTo(c.fromScreens, c.screens)} · Seats {fromTo(c.fromSeats, c.seats)}
            </p>
            {c.screenDetails !== c.fromScreenDetails && c.screenDetails && (
              <p className="text-[13px] whitespace-pre-line text-muted-foreground">{c.screenDetails}</p>
            )}
            {c.reason && <p className="text-[13px] whitespace-pre-line">Reason: {c.reason}</p>}
            {onEdit && onDelete && (
              <div className="flex gap-2 pt-1">
                <Button size="sm" variant="outline" onClick={() => onEdit(c)}>
                  <Pencil /> Edit
                </Button>
                <Button size="sm" variant="outline" className="text-destructive" onClick={() => onDelete(c)}>
                  <Trash2 /> Delete
                </Button>
              </div>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

function Field({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "col-span-2 min-w-0" : "min-w-0"}>
      <dt className="micro">{label}</dt>
      <dd className="mt-1 text-[15px] font-semibold break-words whitespace-pre-line">{children}</dd>
    </div>
  );
}

const dash = (v: string | number | undefined) => (v === undefined ? "—" : v.toLocaleString());

/**
 * Date limits for the screen-change dialog. Rows are newest first.
 * A new change cannot be before the latest one; a corrected change must stay between its neighbours.
 */
function changeDateLimits(rows: ScreenChangeRow[], editing?: ScreenChangeRow) {
  if (!editing) return { earliest: rows[0]?.effectiveAt };
  const i = rows.findIndex((r) => r._id === editing._id);
  return { earliest: rows[i + 1]?.effectiveAt, latest: rows[i - 1]?.effectiveAt };
}

type Confirm = "renew" | "undoRenewal" | "revoke" | "reinstate" | "approve" | "deleteChange" | null;

type RenewalRow = NonNullable<NonNullable<FunctionReturnType<typeof api.licences.get>>["renewals"]>[number];

const CONFIRM_LABEL: Record<Exclude<Confirm, null>, string> = {
  renew: "Mark as renewed",
  undoRenewal: "Undo renewal",
  revoke: "Revoke licence",
  reinstate: "Undo revocation",
  approve: "Approve licence",
  deleteChange: "Delete screen change",
};

/** Must match the minimum in convex/licences.ts revoke. */
const MIN_REASON = 5;

/** The new expiry date, worked out as the server does it. */
function renewalExpiry(expiresAt: number, start: Date | undefined) {
  const now = Date.now();
  if (expiresAt >= now) return expiresAt + LICENCE_TERM_MS;
  return Math.max(start?.getTime() ?? now, expiresAt) + LICENCE_TERM_MS;
}

export function LicenceDetail({
  id,
  onOpenChange,
}: {
  id: Id<"licences"> | null;
  onOpenChange: (open: boolean) => void;
}) {
  const data = useQuery(api.licences.get, id ? { id } : "skip");
  const me = useQuery(api.users.me);
  const renew = useMutation(api.licences.renew);
  const revoke = useMutation(api.licences.revoke);
  const reinstate = useMutation(api.licences.reinstate);
  const undoRenewal = useMutation(api.licences.undoRenewal);
  const [undoTarget, setUndoTarget] = useState<RenewalRow | null>(null);
  /** When the open confirmation was opened: "today" for its date limits. */
  const [openedAt, setOpenedAt] = useState(0);
  const approve = useMutation(api.licences.approve);
  const update = useMutation(api.licences.update);
  const deleteChange = useMutation(api.licences.deleteScreenChange);
  /** The change being edited in the dialog; undefined records a new one. */
  const [editChange, setEditChange] = useState<ScreenChangeRow | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = useState<ScreenChangeRow | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [busy, setBusy] = useState(false);
  const [startsAt, setStartsAt] = useState<Date | undefined>(undefined);
  const [paymentRef, setPaymentRef] = useState("");
  const [reason, setReason] = useState("");
  const [reasonTouched, setReasonTouched] = useState(false);
  const [note, setNote] = useState("");
  /** The registration and particulars being edited, or null when viewing. */
  const [editing, setEditing] = useState<{
    registration: RegistrationForm;
    number: LicenceNoParts;
    /** Set once the year or serial is changed; until then the recorded number is kept as it is. */
    numberEdited: boolean;
    particulars: ParticularsForm;
  } | null>(null);
  const [editTouched, setEditTouched] = useState(false);
  /** Bumped on each open so the screen-change form starts fresh. 0 = closed. */
  const [changeKey, setChangeKey] = useState(0);
  const [changeOpen, setChangeOpen] = useState(false);

  const l = data?.licence;
  const isAdmin = me?.role === "admin";
  const isSuper = isSuperAdmin(me);
  const declared = l ? DECLARED_SCREENS.filter((k) => l[k] !== undefined) : [];
  // Anyone can fill in a missing number; only a super admin can change a recorded one.
  const canEditNo = isSuper || (l !== undefined && l.licenceNo === undefined);
  // NFVCB and the code come from the category and type; staff enter the year and serial.
  // Until the year or serial is touched, the recorded number is shown and kept as it is.
  const editCat = editing?.registration.category;
  const editType = editing?.registration.licenceType ?? undefined;
  const recordedCode = l?.licenceNo && splitLicenceNo(l.licenceNo) ? l.licenceNo.split("/").slice(0, 2).join("/") + "/" : null;
  const codePrefix =
    editing && !editing.numberEdited && recordedCode
      ? recordedCode
      : editCat
        ? licenceCodePrefix(editCat, editType)
        : "NFVCB/…/";
  // A blank serial keeps the recorded number, or leaves the licence without one.
  const enteredNo =
    editing?.numberEdited && editCat && editing.number.serial.trim()
      ? licencePrefix(editCat, editType, editing.number.year) + editing.number.serial.trim()
      : undefined;
  const noChanged = enteredNo !== undefined && enteredNo !== l?.licenceNo;
  const noError = editing?.numberEdited && canEditNo ? licenceNoPartsError(editing.number) : null;
  const editErrors = editing
    ? {
        ...registrationErrors(editing.registration, declared.length > 0),
        ...particularsErrors(editing.particulars, declared),
        ...(noError ? { licenceNo: noError } : {}),
      }
    : {};
  const lockDeclaration = !isAdmin && declared.length > 0;
  const changed = l?.currentScreens !== undefined;

  function close(open: boolean) {
    if (!open) {
      setEditing(null);
      setEditTouched(false);
    }
    onOpenChange(open);
  }

  async function save() {
    if (!l || !editing) return;
    setEditTouched(true);
    if (Object.keys(editErrors).length > 0) return;
    setBusy(true);
    try {
      const { holder, category, licenceType, state } = editing.registration;
      if (!category) return;
      const args = particularsArgs(editing.particulars);
      if (lockDeclaration) {
        // Send the recorded declaration back unchanged.
        args.originalScreens = l.originalScreens;
        args.originalScreenDetails = l.originalScreenDetails;
        args.originalSeats = l.originalSeats;
      }
      await update({
        id: l._id,
        holder,
        category,
        licenceType: licenceType ?? undefined,
        state,
        // Only a changed number is sent, and only by those who may edit it.
        number:
          canEditNo && noChanged
            ? { year: Number(editing.number.year), serial: editing.number.serial.trim() }
            : undefined,
        ...args,
      });
      toast.success("Details saved", { description: holder.trim() });
      setEditing(null);
      setEditTouched(false);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function run(kind: Exclude<Confirm, null>) {
    if (!l) return;
    setBusy(true);
    try {
      if (kind === "renew") {
        const exp = await renew({
          id: l._id,
          paymentRef: paymentRef.trim() || undefined,
          startsAt: l.daysLeft < 0 ? startsAt?.getTime() : undefined,
        });
        toast.success("Licence renewed", { description: `${l.holder} now runs to ${formatDate(exp)}.` });
      } else if (kind === "undoRenewal") {
        if (!undoTarget) return;
        const exp = await undoRenewal({ renewalId: undoTarget._id });
        toast.success("Renewal undone", { description: `${l.holder} expires on ${formatDate(exp)} again.` });
      } else if (kind === "reinstate") {
        const status = await reinstate({ id: l._id, note: note.trim() || undefined });
        toast.success("Revocation undone", {
          description: status === "pending" ? `${l.holder} is awaiting approval again.` : `${l.holder} is active again.`,
        });
      } else if (kind === "deleteChange") {
        if (deleteTarget) await deleteChange({ changeId: deleteTarget._id });
        toast.success("Screen change deleted", { description: l.holder });
      } else if (kind === "revoke") {
        setReasonTouched(true);
        if (reason.trim().length < MIN_REASON) return;
        await revoke({ id: l._id, reason });
        toast.success("Licence revoked", { description: l.holder });
      } else {
        await approve({ id: l._id, startsAt: startsAt?.getTime() });
        toast.success("Licence approved", { description: `${l.holder} · ${showLicenceNo(l.licenceNo)}` });
      }
      setConfirm(null);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  function ask(kind: Exclude<Confirm, null>) {
    setPaymentRef("");
    setReason("");
    setReasonTouched(false);
    setNote("");
    setStartsAt(new Date());
    setOpenedAt(Date.now());
    setConfirm(kind);
  }

  const footer = editing ? (
    <>
      <Button
        variant="outline"
        onClick={() => {
          setEditing(null);
          setEditTouched(false);
        }}
        disabled={busy}
      >
        Cancel
      </Button>
      <Button className="flex-1 md:flex-none" onClick={save} disabled={busy}>
        {busy ? <Loader2 className="animate-spin" /> : <Save />}
        Save details
      </Button>
    </>
  ) : l && isViewer(me) ? undefined : l ? (
    <>
      <Button variant="outline" className="flex-auto" onClick={() =>
          setEditing({
            registration: registrationFromLicence(l),
            // A recorded number fills in its own year and serial; otherwise the year of issue.
            number: splitLicenceNo(l.licenceNo) ?? { year: String(new Date(l.issuedAt).getFullYear()), serial: "" },
            numberEdited: false,
            particulars: particularsFromLicence(l),
          })
        }
      >
        <Pencil /> Edit details
      </Button>
      {l.status === "revoked" && isAdmin && (
        <Button className="flex-auto" onClick={() => ask("reinstate")}>
          <Undo2 /> Undo revocation
        </Button>
      )}
      {l.status !== "revoked" && (
      <>
        {isAdmin && (
          <Button variant="outline" className="flex-auto text-destructive" onClick={() => ask("revoke")}>
            <Ban /> Revoke
          </Button>
        )}
        {/* Renewal is marked by an administrator once the fee has been paid. */}
        {l.status === "active" && isAdmin && (
          <Button className="flex-auto" onClick={() => ask("renew")}>
            <RefreshCw /> Mark as renewed
          </Button>
        )}
        {l.status === "pending" && isAdmin && (
          <Button
            className="flex-auto"
            onClick={() => ask("approve")}
          >
            <CheckCircle2 /> Approve
          </Button>
        )}
      </>
      )}
    </>
  ) : undefined;

  return (
    <>
      <ResponsiveOverlay
        open={id !== null}
        onOpenChange={(o) => !busy && close(o)}
        eyebrow={editing ? `Edit details · ${l ? showLicenceNo(l.licenceNo) : ""}` : (l ? showLicenceNo(l.licenceNo) : "Licence")}
        title={l?.holder ?? (data === null ? "Licence not found" : "Loading…")}
        footer={footer}
      >
        {editing && l ? (
          <form
            className="space-y-5"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="licence-no">
                Licence number
                {!canEditNo && <Lock className="size-3.5 text-muted-foreground" aria-label="Locked" />}
              </Label>
              {canEditNo ? (
                <LicenceNoField
                  id="licence-no"
                  codePrefix={codePrefix}
                  value={editing.number}
                  onChange={(number) => setEditing({ ...editing, number, numberEdited: true })}
                  invalid={editTouched && !!noError}
                  describedBy="licence-no-hint"
                />
              ) : (
                <Input id="licence-no" value={showLicenceNo(l.licenceNo)} disabled className="tabular-nums" />
              )}
              {editTouched && noError ? (
                <p className="text-[13px] font-semibold text-band-due30-fg" role="alert">
                  {noError}
                </p>
              ) : (
                <p id="licence-no-hint" className="text-[13px] text-muted-foreground">
                  {l.licenceNo === undefined
                    ? "No number is recorded yet. NFVCB and the code follow from the category and type, and the year is the year of issue: change it if needed. Enter the serial when it is known, or leave it blank."
                    : isSuper
                      ? "Changing the year or serial also sets the code from the current category and type. Each licence number must be unique, and the change is recorded in the audit trail."
                      : "Only a super admin can change the licence number."}
                </p>
              )}
            </div>
            <RegistrationFields
              value={editing.registration}
              onChange={(registration) => setEditing({ ...editing, registration })}
              errors={editErrors}
              showErrors={editTouched}
              lockClassification={!isAdmin}
              classificationNote={
                isAdmin
                  ? "Changing the category or type does not change the licence number."
                  : "Only an administrator can change the category or licence type."
              }
            />
            <ParticularsFields
              value={editing.particulars}
              onChange={(particulars) => setEditing({ ...editing, particulars })}
              category={editing.registration.category}
              errors={editErrors}
              showErrors={editTouched}
              lockDeclaration={lockDeclaration}
              hasChanges={changed}
            />
            <button type="submit" hidden />
          </form>
        ) : data === undefined ? (
          <div className="space-y-4">
            <Skeleton className="h-6 w-32 rounded-full" />
            <Skeleton className="h-20" />
            <Skeleton className="h-40" />
          </div>
        ) : l ? (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-2">
              <StatusChip band={l.band} daysLeft={l.daysLeft} withIcon />
              {l.status === "active" && (
                <span className="text-[13px] font-semibold text-muted-foreground tabular-nums">
                  {l.daysLeft >= 0 ? "Expires" : "Expired"} {relativeDays(l.daysLeft)} · {formatDate(l.expiresAt)}
                </span>
              )}
            </div>

            {l.status === "revoked" && (
              <section className="space-y-1.5 rounded-xl border border-dashed p-4" aria-label="Revocation">
                <p className="micro flex items-center gap-1.5">
                  <Ban className="size-3.5" aria-hidden /> Revoked
                </p>
                {l.revocation ? (
                  <>
                    <p className="text-[15px] font-semibold whitespace-pre-line">{l.revocation.reason}</p>
                    <p className="text-[13px] font-semibold text-muted-foreground tabular-nums">
                      {l.revocation.by} · {formatDateTime(l.revocation.at)}
                    </p>
                  </>
                ) : (
                  <p className="text-[14px] text-muted-foreground">No reason was recorded for this revocation.</p>
                )}
              </section>
            )}

            <section className="space-y-3">
              <p className="micro">Registration</p>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-5 rounded-xl bg-surface-2 p-4">
                <Field label={REGISTRATION_LABEL.holder} wide>
                  {l.holder}
                </Field>
                <Field label="Licence number" wide>
                  {l.licenceNo ? (
                    <span className="tabular-nums">{l.licenceNo}</span>
                  ) : (
                    <span className="text-muted-foreground">Not recorded yet</span>
                  )}
                </Field>
                <Field label={REGISTRATION_LABEL.category}>{l.category}</Field>
                {TYPES_BY_CATEGORY[l.category].length > 0 && (
                  <Field label={REGISTRATION_LABEL.licenceType}>{dash(l.licenceType)}</Field>
                )}
                <Field label={REGISTRATION_LABEL.state}>{l.state}</Field>
                <Field label="Zone">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full" style={{ background: ZONE_COLOR[l.zone] }} aria-hidden />
                    {l.zone}
                  </span>
                </Field>
                <Field label="Address" wide>
                  {l.address}
                </Field>
                {l.status !== "pending" && (
                  <>
                    <Field label="Issued">{formatDate(l.issuedAt)}</Field>
                    <Field label="Expires">{formatDate(l.expiresAt)}</Field>
                  </>
                )}
              </dl>
            </section>

            <section className="space-y-3">
              <p className="micro">Contact details</p>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-5 rounded-xl bg-surface-2 p-4">
                <Field label="Contact person" wide>
                  {l.contactPerson ? (
                    <>
                      {l.contactPerson}
                      {l.contactRole && (
                        <span className="font-normal text-muted-foreground"> · {l.contactRole}</span>
                      )}
                    </>
                  ) : (
                    dash(l.contactRole)
                  )}
                </Field>
                <Field label="Phone number">{dash(l.phone)}</Field>
                <Field label="Email">
                  {l.email ? (
                    <a href={`mailto:${l.email}`} className="underline underline-offset-2">
                      {l.email}
                    </a>
                  ) : (
                    "—"
                  )}
                </Field>
              </dl>
            </section>

            {hasScreens(l.category) && (
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="micro">Screens and seats</p>
                  {isAdmin && l.originalScreens !== undefined && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditChange(undefined);
                        setChangeKey((k) => k + 1);
                        setChangeOpen(true);
                      }}
                    >
                      <ArrowLeftRight /> Record screen change
                    </Button>
                  )}
                </div>
                <dl className="rounded-xl bg-surface-2 p-4">
                  <Field label="Chain">{dash(l.chain)}</Field>
                </dl>
                {changed ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <ScreenColumn
                      title="Initial (as declared)"
                      screens={l.originalScreens}
                      seats={l.originalSeats}
                      details={l.originalScreenDetails}
                    />
                    <ScreenColumn
                      title={
                        data.screenChanges[0] ? `Current (since ${formatDate(data.screenChanges[0].effectiveAt)})` : "Current"
                      }
                      screens={l.currentScreens}
                      seats={l.currentSeats}
                      details={l.currentScreenDetails}
                    />
                  </div>
                ) : (
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-5 rounded-xl bg-surface-2 p-4">
                    <Field label="Number of screens">{dash(l.originalScreens)}</Field>
                    <Field label="Total seats">{dash(l.originalSeats)}</Field>
                    <Field label="Screen details" wide>
                      {dash(l.originalScreenDetails)}
                    </Field>
                  </dl>
                )}
                {data.screenChanges.length > 0 && (
                  <ScreenChanges
                    rows={data.screenChanges}
                    onEdit={
                      isAdmin
                        ? (c) => {
                            setEditChange(c);
                            setChangeKey((k) => k + 1);
                            setChangeOpen(true);
                          }
                        : undefined
                    }
                    onDelete={
                      isAdmin
                        ? (c) => {
                            setDeleteTarget(c);
                            setConfirm("deleteChange");
                          }
                        : undefined
                    }
                  />
                )}
              </section>
            )}

            <dl className="rounded-xl bg-surface-2 p-4">
              <Field label="Remarks">{dash(l.remarks)}</Field>
            </dl>

            {/* Renewals and payment references: administrators only (the server sends null to staff). */}
            {data.renewals && data.renewals.length > 0 && (
              <section>
                <p className="micro border-b pb-2">Renewals</p>
                <ol className="divide-y">
                  {data.renewals.map((r) => (
                    <li key={r._id} className="space-y-1 py-3">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="text-[14px] font-bold tabular-nums">
                          {formatDate(r.startsAt)} → {formatDate(r.expiresAt)}
                        </span>
                        <span className="text-[12px] font-semibold text-muted-foreground tabular-nums">
                          {r.actor} · {formatDateTime(r.at)}
                        </span>
                      </div>
                      <p className="text-[13px] font-semibold text-muted-foreground">
                        Payment ref:{" "}
                        {r.paymentRef ? (
                          <span className="text-foreground tabular-nums">{r.paymentRef}</span>
                        ) : (
                          "not recorded"
                        )}
                      </p>
                      {r.canUndo && (
                        <div className="pt-1">
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-destructive"
                            onClick={() => {
                              setUndoTarget(r);
                              setOpenedAt(Date.now());
                              setConfirm("undoRenewal");
                            }}
                          >
                            <Undo2 /> Undo renewal
                          </Button>
                        </div>
                      )}
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {/* The audit trail: super admins only (the server sends null to everyone else). */}
            {data.history && (
            <div>
              <p className="micro border-b pb-2">History</p>
              {data.history.length === 0 ? (
                <p className="py-4 text-[14px] text-muted-foreground">No recorded activity.</p>
              ) : (
                <ol className="divide-y">
                  {data.history.map((h) => (
                    <li key={h._id} className="flex items-baseline justify-between gap-3 py-2.5">
                      <span className="min-w-0 text-[14px] font-bold">
                        {VERB[h.kind]}
                        {h.undoneAt !== undefined && (
                          <span className="font-semibold text-muted-foreground"> · undone {formatDate(h.undoneAt)}</span>
                        )}
                        {h.fields && h.fields.length > 0 && (
                          <span className="block text-[12px] font-semibold text-muted-foreground">
                            {h.fields.join(", ")}
                          </span>
                        )}
                      </span>
                      <span className="text-right text-[12px] font-semibold text-muted-foreground tabular-nums">
                        <ActorLabel {...h} /> · {formatDateTime(h.at)}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
            )}
          </div>
        ) : (
          <p className="text-muted-foreground">This licence may have been removed.</p>
        )}
      </ResponsiveOverlay>

      {l && l.originalScreens !== undefined && changeKey > 0 && (
        <ScreenChangeDialog
          key={changeKey}
          open={changeOpen}
          onOpenChange={setChangeOpen}
          licenceId={l._id}
          current={
            editChange
              ? { screens: editChange.fromScreens, details: editChange.fromScreenDetails, seats: editChange.fromSeats }
              : changed
                ? { screens: l.currentScreens!, details: l.currentScreenDetails, seats: l.currentSeats }
                : { screens: l.originalScreens, details: l.originalScreenDetails, seats: l.originalSeats }
          }
          {...changeDateLimits(data?.screenChanges ?? [], editChange)}
          change={editChange}
        />
      )}

      <AlertDialog open={confirm !== null} onOpenChange={(o) => !o && !busy && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {CONFIRM_LABEL[confirm ?? "approve"]}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "renew" && l && (
                <>
                  Confirm that the renewal fee has been paid. {l.holder} will be renewed for one year, to{" "}
                  <strong className="text-foreground tabular-nums">{formatDate(renewalExpiry(l.expiresAt, startsAt))}</strong>.
                  {l.daysLeft < 0 && <> It expired on {formatDate(l.expiresAt)}, so the new year runs from the start date.</>}
                </>
              )}
              {confirm === "revoke" && l && (
                <>
                  {l.holder} ({showLicenceNo(l.licenceNo)}) will be marked as revoked and removed from the health figures.
                  An administrator can undo this later.
                </>
              )}
              {confirm === "undoRenewal" && l && undoTarget && (
                <>
                  The renewal marked by {undoTarget.actor} on {formatDate(undoTarget.at)} will be removed, and{" "}
                  {l.holder}&apos;s expiry date goes back to{" "}
                  <strong className="text-foreground tabular-nums">{formatDate(undoTarget.previousExpiresAt)}</strong>.
                  {undoTarget.previousExpiresAt < openedAt && " It will show as expired again."} This is recorded in the
                  activity log.
                </>
              )}
              {confirm === "reinstate" && l && (
                <>
                  {l.holder} ({showLicenceNo(l.licenceNo)}) goes back to the status it had before it was revoked. Its dates
                  stay as they were{l.daysLeft < 0 ? `, so it will show as expired since ${formatDate(l.expiresAt)}` : ""}.
                </>
              )}
              {confirm === "approve" && l && <>The licence runs for one year from the start date.</>}
              {confirm === "deleteChange" && deleteTarget && data && (
                <>
                  The {formatDate(deleteTarget.effectiveAt)} change ({deleteTarget.fromScreens} → {deleteTarget.screens}{" "}
                  screens) will be deleted.{" "}
                  {data.screenChanges.length === 1
                    ? "No changes will remain, so the business goes back to its declared screens."
                    : data.screenChanges[0]._id === deleteTarget._id
                      ? "The current screens go back to the previous change."
                      : "The change after it will then start from the one before it."}{" "}
                  {isSuper
                    ? "The deleted figures are kept in the audit trail."
                    : "The deleted figures stay on record for super admins."}
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {confirm === "approve" && (
            <div className="space-y-2">
              <Label htmlFor="starts">
                <CalendarClock className="size-4" /> Start date
              </Label>
              <DatePicker id="starts" value={startsAt} onChange={setStartsAt} label="Start date" />
            </div>
          )}
          {confirm === "renew" && l && (
            <div className="space-y-4">
              {l.daysLeft < 0 && (
                <div className="space-y-2">
                  <Label htmlFor="renew-start">
                    <CalendarClock className="size-4" /> Renewal starts
                  </Label>
                  <DatePicker
                    id="renew-start"
                    value={startsAt}
                    onChange={setStartsAt}
                    label="Renewal starts"
                    min={startOfDay(l.expiresAt)}
                    max={startOfDay(openedAt)}
                  />
                  <p className="text-[13px] text-muted-foreground">
                    Usually the date the fee was paid: between {formatDate(l.expiresAt)}, when it expired, and today.
                  </p>
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="payment-ref">Payment receipt or reference (optional)</Label>
                <Input
                  id="payment-ref"
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  placeholder="e.g. Remita RRR or receipt no."
                  autoComplete="off"
                  maxLength={100}
                />
              </div>
            </div>
          )}
          {confirm === "revoke" && (
            <div className="space-y-2">
              <Label htmlFor="revoke-reason">Reason for revoking</Label>
              <Textarea
                id="revoke-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                onBlur={() => setReasonTouched(true)}
                rows={3}
                aria-invalid={reasonTouched && reason.trim().length < MIN_REASON}
                placeholder="e.g. Premises closed; licence surrendered by the holder"
              />
              {reasonTouched && reason.trim().length < MIN_REASON && (
                <p className="text-[13px] font-semibold text-band-due30-fg" role="alert">
                  Give the reason for revoking this licence.
                </p>
              )}
            </div>
          )}
          {confirm === "reinstate" && (
            <div className="space-y-2">
              <Label htmlFor="reinstate-note">Note (optional)</Label>
              <Textarea
                id="reinstate-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
                placeholder="e.g. Revoked in error"
              />
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant={confirm === "revoke" || confirm === "deleteChange" || confirm === "undoRenewal" ? "destructive" : "default"}
              disabled={busy}
              onClick={() => confirm && run(confirm)}
            >
              {busy && <Loader2 className="animate-spin" />}
              {CONFIRM_LABEL[confirm ?? "approve"]}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
