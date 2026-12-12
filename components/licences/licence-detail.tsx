"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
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
  licenceNoError,
  normalizeLicenceNo,
  showLicenceNo,
} from "@/convex/lib/domain";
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

function errorText(e: unknown) {
  return e instanceof ConvexError && typeof e.data === "string" ? e.data : "That did not work. Try again.";
}

const VERB: Record<string, string> = {
  issued: "Issued",
  renewed: "Renewed",
  submitted: "Submitted for approval",
  approved: "Approved",
  revoked: "Revoked",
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

type Confirm = "renew" | "revoke" | "approve" | "deleteChange" | null;

const CONFIRM_LABEL: Record<Exclude<Confirm, null>, string> = {
  renew: "Renew licence",
  revoke: "Revoke licence",
  approve: "Approve licence",
  deleteChange: "Delete screen change",
};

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
  const approve = useMutation(api.licences.approve);
  const update = useMutation(api.licences.update);
  const deleteChange = useMutation(api.licences.deleteScreenChange);
  /** The change being edited in the dialog; undefined records a new one. */
  const [editChange, setEditChange] = useState<ScreenChangeRow | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = useState<ScreenChangeRow | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [busy, setBusy] = useState(false);
  const [startsAt, setStartsAt] = useState<Date | undefined>(undefined);
  /** The registration and particulars being edited, or null when viewing. */
  const [editing, setEditing] = useState<{
    registration: RegistrationForm;
    licenceNo: string;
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
  const enteredNo = editing ? normalizeLicenceNo(editing.licenceNo) : "";
  // Checked only when changed, so older numbers in another format can still be saved as they are.
  // Left blank on a licence without a number, it stays without one.
  const noError =
    editing && canEditNo && l && enteredNo !== (l.licenceNo ?? "")
      ? enteredNo === "" && l.licenceNo !== undefined
        ? "A recorded licence number cannot be removed, only corrected."
        : enteredNo === ""
          ? null
          : licenceNoError(editing.licenceNo)
      : null;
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
        // Only those who may edit the number send it; everyone else keeps the recorded one.
        licenceNo: canEditNo ? enteredNo : undefined,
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
        const exp = await renew({ id: l._id });
        toast.success("Licence renewed", { description: `${l.holder} now runs to ${formatDate(exp)}.` });
      } else if (kind === "deleteChange") {
        if (deleteTarget) await deleteChange({ changeId: deleteTarget._id });
        toast.success("Screen change deleted", { description: l.holder });
      } else if (kind === "revoke") {
        await revoke({ id: l._id });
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

  const [renewTo, setRenewTo] = useState(0);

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
  ) : l ? (
    <>
      <Button variant="outline" className="flex-auto" onClick={() =>
          setEditing({
            registration: registrationFromLicence(l),
            licenceNo: l.licenceNo ?? "",
            particulars: particularsFromLicence(l),
          })
        }
      >
        <Pencil /> Edit details
      </Button>
      {l.status !== "revoked" && (
      <>
        {isAdmin && (
          <Button variant="outline" className="flex-auto text-destructive" onClick={() => setConfirm("revoke")}>
            <Ban /> Revoke
          </Button>
        )}
        {l.status === "active" && (
          <Button
            className="flex-auto"
            onClick={() => {
              setRenewTo(Math.max(Date.now(), l.expiresAt) + LICENCE_TERM_MS);
              setConfirm("renew");
            }}
          >
            <RefreshCw /> Renew licence
          </Button>
        )}
        {l.status === "pending" && isAdmin && (
          <Button
            className="flex-auto"
            onClick={() => {
              setStartsAt(new Date());
              setConfirm("approve");
            }}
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
              <Input
                id="licence-no"
                value={editing.licenceNo}
                onChange={(e) => setEditing({ ...editing, licenceNo: e.target.value.toUpperCase() })}
                disabled={!canEditNo}
                placeholder="NFVCB/CODE/YEAR/000000"
                autoComplete="off"
                spellCheck={false}
                className="tabular-nums"
                aria-invalid={(editTouched && !!noError) || undefined}
              />
              {editTouched && noError ? (
                <p className="text-[13px] font-semibold text-band-due30-fg" role="alert">
                  {noError}
                </p>
              ) : (
                <p className="text-[13px] text-muted-foreground">
                  {l.licenceNo === undefined
                    ? "No number is recorded yet. Enter it when it is known, or leave it blank."
                    : isSuper
                      ? "Each licence number must be unique. The change is recorded in the audit trail."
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
                        {h.fields && h.fields.length > 0 && (
                          <span className="block text-[12px] font-semibold text-muted-foreground">
                            {h.fields.join(", ")}
                          </span>
                        )}
                      </span>
                      <span className="text-right text-[12px] font-semibold text-muted-foreground tabular-nums">
                        {h.actor} · {formatDateTime(h.at)}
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
                  {l.holder} will be renewed for one year, to <strong className="text-foreground">{formatDate(renewTo)}</strong>.
                </>
              )}
              {confirm === "revoke" && l && (
                <>
                  {l.holder} ({showLicenceNo(l.licenceNo)}) will be marked as revoked and removed from the health figures.{" "}
                  {isSuper ? "This is recorded in the audit trail." : "This is recorded, and super admins can review it."}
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
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant={confirm === "revoke" || confirm === "deleteChange" ? "destructive" : "default"}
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
