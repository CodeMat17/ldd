"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { toast } from "sonner";
import {
  Clock,
  Crown,
  Eye,
  History,
  KeyRound,
  Loader2,
  MoreHorizontal,
  ShieldCheck,
  ServerCog,
  ShieldOff,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  Users,
} from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { isSuperAdmin, isSystemAdmin } from "@/convex/lib/domain";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { PageHeader, Stagger, Item } from "@/components/ldd/page";
import { EmptyState } from "@/components/ldd/empty-state";
import { ResponsiveOverlay } from "@/components/ldd/responsive-overlay";
import { TempPasswordCard } from "@/components/ldd/temp-password";
import { formatDate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

type Role = "admin" | "staff" | "viewer";
type Row = NonNullable<ReturnType<typeof useQuery<typeof api.users.listStaff>>>[number];
type Issued = { name: string; username: string | null; tempPassword: string; expiresAt: number; viewer?: boolean };

const roleItems = { staff: "Staff", admin: "Administrator", viewer: "Viewer (read-only)" };

const ROLE_HELP: Record<Role, string> = {
  staff: "Staff record and renew licences. They choose their own password at first sign-in.",
  admin: "Administrators also approve, revoke and manage accounts. They choose their own password at first sign-in.",
  viewer:
    "For the Executive Director and other occasional visitors: the dashboard and the register, read-only. No password change is asked for. Access lasts 24 hours; give more time from this page when asked.",
};

function errorText(e: unknown, fallback: string) {
  return e instanceof ConvexError && typeof e.data === "string" ? e.data : fallback;
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

function RoleChip({ role, superAdmin, systemAdmin }: { role: Role; superAdmin?: boolean; systemAdmin?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-[12px] font-bold",
        systemAdmin
          ? "bg-foreground text-background"
          : superAdmin
            ? "bg-primary text-primary-foreground"
            : role === "admin"
              ? "bg-accent text-primary"
              : role === "viewer"
                ? "border border-gold/60 bg-surface-2 text-foreground"
                : "bg-surface-2 text-muted-foreground",
      )}
    >
      {systemAdmin ? (
        <ServerCog className="size-3.5" aria-hidden />
      ) : superAdmin ? (
        <Crown className="size-3.5" aria-hidden />
      ) : role === "viewer" ? (
        <Eye className="size-3.5" aria-hidden />
      ) : (
        role === "admin" && <ShieldCheck className="size-3.5" aria-hidden />
      )}
      {systemAdmin
        ? "System admin"
        : superAdmin
          ? "Super admin"
          : role === "admin"
            ? "Administrator"
            : role === "viewer"
              ? "Viewer"
              : "Staff"}
    </span>
  );
}

function AccountChip({ row }: { row: Row }) {
  if (row.disabled) {
    return <span className="inline-flex h-6 items-center rounded-full band-bg-expired px-2.5 text-[12px] font-bold text-band-expired-fg">Deactivated</span>;
  }
  if (row.role === "viewer") {
    return row.accessEnded ? (
      <span className="inline-flex h-6 items-center gap-1.5 rounded-full band-bg-expired px-2.5 text-[12px] font-bold text-band-expired-fg">
        <span className="size-1.5 rounded-full bg-band-expired" aria-hidden />
        Access ended
      </span>
    ) : (
      <span className="inline-flex h-6 items-center gap-1.5 rounded-full band-bg-valid px-2.5 text-[12px] font-bold text-band-valid-fg">
        <span className="size-1.5 rounded-full bg-band-valid" aria-hidden />
        Access open
      </span>
    );
  }
  if (row.passwordState === "temporary") {
    return (
      <span className="inline-flex h-6 items-center gap-1.5 rounded-full band-bg-pending px-2.5 text-[12px] font-bold text-band-pending-fg tabular-nums">
        <span className="size-1.5 rounded-full bg-band-pending" aria-hidden />
        Awaiting first sign-in
      </span>
    );
  }
  if (row.passwordState === "expired") {
    return (
      <span className="inline-flex h-6 items-center gap-1.5 rounded-full band-bg-due30 px-2.5 text-[12px] font-bold text-band-due30-fg">
        <span className="size-1.5 rounded-full bg-band-due30" aria-hidden />
        Temporary password expired
      </span>
    );
  }
  return (
    <span className="inline-flex h-6 items-center gap-1.5 rounded-full band-bg-valid px-2.5 text-[12px] font-bold text-band-valid-fg">
      <span className="size-1.5 rounded-full bg-band-valid" aria-hidden />
      Active
    </span>
  );
}

type Action = { kind: "reset" | "extend" | "role" | "super" | "disable" | "enable" | "delete"; row: Row } | null;

function RowMenu({
  row,
  onAction,
  meSuper,
  meSystem,
}: {
  row: Row;
  onAction: (a: NonNullable<Action>) => void;
  /** The signed-in user is a super admin (or a system administrator). */
  meSuper: boolean;
  /** The signed-in user is a system administrator. */
  meSystem: boolean;
}) {
  if (row.isMe) return <span className="text-[12px] font-semibold text-muted-foreground">You</span>;
  // Only a system administrator can change a system administrator's account,
  // and only a super admin can change a super admin's.
  if (row.systemAdmin && !meSystem) return null;
  if (row.superAdmin && !meSuper) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="icon" aria-label={`Actions for ${row.name} (${row.username})`} />}
      >
        <MoreHorizontal />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-60">
        {!row.disabled && row.role === "viewer" && (
          <DropdownMenuItem onClick={() => onAction({ kind: "extend", row })}>
            <Clock /> Give 24 more hours
          </DropdownMenuItem>
        )}
        {!row.disabled && (
          <DropdownMenuItem onClick={() => onAction({ kind: "reset", row })}>
            <KeyRound /> {row.role === "viewer" ? "New password (24 hours)" : "Generate 24-hour password"}
          </DropdownMenuItem>
        )}
        {!row.disabled && !row.superAdmin && row.role !== "viewer" && (
          <DropdownMenuItem onClick={() => onAction({ kind: "role", row })}>
            {row.role === "admin" ? <ShieldOff /> : <ShieldCheck />}
            {row.role === "admin" ? "Change to staff" : "Make administrator"}
          </DropdownMenuItem>
        )}
        {meSystem && !row.disabled && !row.systemAdmin && row.role === "admin" && (
          <DropdownMenuItem onClick={() => onAction({ kind: "super", row })}>
            <Crown />
            {row.superAdmin ? "Remove super admin" : "Make super admin"}
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        {row.disabled ? (
          <DropdownMenuItem onClick={() => onAction({ kind: "enable", row })}>
            <UserCheck /> Reactivate account
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem variant="destructive" onClick={() => onAction({ kind: "disable", row })}>
            <UserX /> Deactivate account
          </DropdownMenuItem>
        )}
        {/* Deleting is for system administrators, and only once the account is deactivated. */}
        {meSystem && row.disabled && !row.systemAdmin && (
          <DropdownMenuItem variant="destructive" onClick={() => onAction({ kind: "delete", row })}>
            <Trash2 /> Delete account
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function NewStaff({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const createStaff = useMutation(api.users.createStaff);
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [role, setRole] = useState<Role>("staff");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [issued, setIssued] = useState<Issued | null>(null);

  function close(o: boolean) {
    if (busy) return;
    onOpenChange(o);
    if (!o) {
      setName("");
      setUsername("");
      setRole("staff");
      setError(null);
      setIssued(null);
    }
  }

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    setError(null);
    if (name.trim().length < 2) return setError("Enter the staff member's full name.");
    if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(username.trim().toLowerCase())) {
      return setError("Usernames are 3–32 characters: lower-case letters, digits, dots, hyphens or underscores.");
    }
    setBusy(true);
    try {
      const res = await createStaff({ name, username, role });
      setIssued(res);
    } catch (err) {
      setError(errorText(err, "Could not create the account. Try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ResponsiveOverlay
      open={open}
      onOpenChange={close}
      eyebrow="Staff accounts"
      title={issued ? "Account created" : "Add a staff member"}
      description={issued ? undefined : "A password valid for 24 hours is generated for them."}
      footer={
        issued ? (
          <Button className="flex-1 md:flex-none" onClick={() => close(false)}>
            Done
          </Button>
        ) : (
          <>
            <Button variant="outline" className="hidden md:inline-flex" onClick={() => close(false)} disabled={busy}>
              Cancel
            </Button>
            <Button className="flex-1 md:flex-none" onClick={() => submit()} disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : <UserPlus />}
              Create account
            </Button>
          </>
        )
      }
    >
      {issued ? (
        <TempPasswordCard {...issued} />
      ) : (
        <form onSubmit={submit} className="space-y-5" noValidate>
          <div className="space-y-2">
            <Label htmlFor="staff-name">Full name</Label>
            <Input id="staff-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="staff-username">Username</Label>
            <Input
              id="staff-username"
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase())}
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
              placeholder="e.g. a.bello"
            />
            <p className="text-[13px] text-muted-foreground">Lower-case letters, digits, dots, hyphens or underscores.</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="staff-role">Role</Label>
            <Select items={roleItems} value={role} onValueChange={(v) => v && setRole(v as Role)}>
              <SelectTrigger id="staff-role" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="staff" className="min-h-11 md:min-h-8">
                  Staff
                </SelectItem>
                <SelectItem value="admin" className="min-h-11 md:min-h-8">
                  Administrator
                </SelectItem>
                <SelectItem value="viewer" className="min-h-11 md:min-h-8">
                  Viewer (read-only)
                </SelectItem>
              </SelectContent>
            </Select>
            <p className="text-[13px] text-muted-foreground">{ROLE_HELP[role]}</p>
          </div>
          {error && (
            <p role="alert" className="rounded-lg band-bg-due30 px-3 py-2.5 text-[13px] font-semibold text-band-due30-fg">
              {error}
            </p>
          )}
          <button type="submit" hidden />
        </form>
      )}
    </ResponsiveOverlay>
  );
}

function ActionDialog({ action, onClose }: { action: Action; onClose: () => void }) {
  const resetPassword = useMutation(api.users.resetPassword);
  const extendAccess = useMutation(api.users.extendAccess);
  const setRole = useMutation(api.users.setRole);
  const setSuperAdmin = useMutation(api.users.setSuperAdmin);
  const setDisabled = useMutation(api.users.setDisabled);
  const deleteStaff = useMutation(api.users.deleteStaff);
  const isSuper = isSuperAdmin(useQuery(api.users.me));
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState<Issued | null>(null);
  const [confirm, setConfirm] = useState("");

  const row = action?.row;
  const kind = action?.kind;
  // Deleting asks for the username to be typed again (a missing username needs nothing typed).
  const confirmed = kind !== "delete" || !row?.username || confirm.trim().toLowerCase() === row.username.toLowerCase();

  async function run() {
    if (!row || !kind || !confirmed) return;
    setBusy(true);
    try {
      if (kind === "reset") {
        setIssued(await resetPassword({ userId: row._id as Id<"users"> }));
        return;
      }
      if (kind === "extend") {
        const { expiresAt } = await extendAccess({ userId: row._id as Id<"users"> });
        toast.success("Access extended", {
          description: `${row.name} can sign in with the same password until ${formatDateTime(expiresAt)}.`,
        });
      } else if (kind === "role") {
        const role = row.role === "admin" ? "staff" : "admin";
        await setRole({ userId: row._id as Id<"users">, role });
        toast.success(role === "admin" ? "Now an administrator" : "Now a staff member", { description: row.name });
      } else if (kind === "super") {
        await setSuperAdmin({ userId: row._id as Id<"users">, superAdmin: !row.superAdmin });
        toast.success(row.superAdmin ? "No longer a super admin" : "Now a super admin", { description: row.name });
      } else if (kind === "delete") {
        await deleteStaff({ userId: row._id as Id<"users">, confirmUsername: confirm });
        toast.success("Account deleted", { description: `${row.name}. Their past activity stays on record.` });
      } else {
        await setDisabled({ userId: row._id as Id<"users">, disabled: kind === "disable" });
        toast.success(kind === "disable" ? "Account deactivated" : "Account reactivated", { description: row.name });
      }
      setConfirm("");
      onClose();
    } catch (e) {
      toast.error(errorText(e, "That did not work. Try again."));
    } finally {
      setBusy(false);
    }
  }

  function close() {
    if (busy) return;
    setIssued(null);
    setConfirm("");
    onClose();
  }

  const copy = row
    ? {
        reset:
          row.role === "viewer"
            ? {
                title: "New password (24 hours)",
                body: `${row.name}'s current password stops working immediately. The new one works straight away for 24 hours, with no change asked for. To give more time without a new password, use “Give 24 more hours” instead.`,
                cta: "Generate password",
              }
            : {
                title: "Generate 24-hour password",
                body: `${row.name}'s current password stops working immediately. They must choose a new one when they sign in.`,
                cta: "Generate password",
              },
        extend: {
          title: "Give 24 more hours",
          body: `${row.name} will be able to sign in with their current password for the next 24 hours, read-only. After that, access ends again until more time is given.`,
          cta: "Give 24 hours",
        },
        role: {
          title: row.role === "admin" ? "Change to staff" : "Make administrator",
          body:
            row.role === "admin"
              ? `${row.name} will no longer be able to approve or revoke licences or manage accounts.`
              : `${row.name} will be able to approve and revoke licences and manage staff accounts.`,
          cta: row.role === "admin" ? "Change to staff" : "Make administrator",
        },
        super: {
          title: row.superAdmin ? "Remove super admin" : "Make super admin",
          body: row.superAdmin
            ? `${row.name} stays an administrator but can no longer change licence numbers, create accounts or see the audit trail.`
            : `${row.name} will be able to change licence numbers, create accounts and see the audit trail.`,
          cta: row.superAdmin ? "Remove super admin" : "Make super admin",
        },
        disable: {
          title: "Deactivate account",
          body: `${row.name} will be signed out and cannot sign in again until the account is reactivated. ${
            isSuper ? "Their past activity stays in the audit trail." : "Their past activity stays on record for super admins."
          }`,
          cta: "Deactivate account",
        },
        enable: {
          title: "Reactivate account",
          body: `${row.name} will be able to sign in again with their existing password.`,
          cta: "Reactivate account",
        },
        delete: {
          title: "Delete account",
          body: `${row.name}'s account will be removed for good and cannot be restored. Their username will be freed for reuse. Everything they did stays on record: licence activity, renewals and screen changes keep their name and account, and the staff log keeps their username.`,
          cta: "Delete account",
        },
      }[kind!]
    : null;

  return (
    <AlertDialog open={action !== null} onOpenChange={(o) => !o && close()}>
      <AlertDialogContent>
        {issued ? (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>{issued.viewer ? "New password" : "New temporary password"}</AlertDialogTitle>
            </AlertDialogHeader>
            <TempPasswordCard {...issued} />
            <AlertDialogFooter>
              <AlertDialogAction onClick={close}>Done</AlertDialogAction>
            </AlertDialogFooter>
          </>
        ) : (
          copy && (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>{copy.title}</AlertDialogTitle>
                <AlertDialogDescription>{copy.body}</AlertDialogDescription>
              </AlertDialogHeader>
              {kind === "delete" && row?.username && (
                <div className="space-y-2">
                  <Label htmlFor="confirm-delete">
                    Type <span className="font-mono">{row.username}</span> to confirm
                  </Label>
                  <Input
                    id="confirm-delete"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && confirmed && !busy && run()}
                    autoCapitalize="none"
                    autoComplete="off"
                    spellCheck={false}
                    disabled={busy}
                  />
                </div>
              )}
              <AlertDialogFooter>
                <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  variant={kind === "disable" || kind === "delete" ? "destructive" : "default"}
                  disabled={busy || !confirmed}
                  onClick={run}
                >
                  {busy && <Loader2 className="animate-spin" />}
                  {copy.cta}
                </AlertDialogAction>
              </AlertDialogFooter>
            </>
          )
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}

const CHANGE_LABEL: Record<string, string> = {
  created: "Account created",
  roleChanged: "Role changed",
  superAdminGranted: "Made super admin",
  superAdminRemoved: "Super admin removed",
  systemAdminGranted: "Made system admin",
  systemAdminRemoved: "System admin removed",
  passwordReset: "24-hour password issued",
  accessExtended: "Access extended",
  deactivated: "Deactivated",
  reactivated: "Reactivated",
  deleted: "Deleted",
};

/** The staff log: who changed which account, and when. Super admins only, like the licence audit trail. */
function StaffChanges() {
  const rows = useQuery(api.users.listStaffChanges, { limit: 30 });
  return (
    <section className="rounded-xl border bg-card p-4 md:p-5" aria-labelledby="staff-changes">
      <h2 id="staff-changes" className="flex items-center gap-2 text-[15px] font-bold">
        <History className="size-4 text-muted-foreground" aria-hidden /> Recent account changes
      </h2>
      {rows === undefined ? (
        <div className="mt-3 space-y-2" aria-busy="true">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-10 rounded-lg" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <p className="py-4 text-[14px] text-muted-foreground">No account changes recorded yet.</p>
      ) : (
        <ol className="mt-2 divide-y">
          {rows.map((c) => (
            <li key={c._id} className="flex flex-col gap-0.5 py-2.5 md:flex-row md:items-baseline md:justify-between md:gap-3">
              <span className="min-w-0 text-[14px]">
                <span className={cn("font-bold", c.kind === "deleted" && "text-band-expired-fg")}>{CHANGE_LABEL[c.kind]}</span>
                <span className="text-muted-foreground"> · </span>
                <span className="font-semibold">{c.subjectName}</span>
                {c.subjectUsername && <span className="font-mono text-[12px] text-muted-foreground"> ({c.subjectUsername})</span>}
                {c.detail && <span className="block text-[12px] font-semibold text-muted-foreground">{c.detail}</span>}
              </span>
              <span className="shrink-0 text-[12px] font-semibold text-muted-foreground tabular-nums md:text-right">
                {c.actor} · {formatDateTime(c.at)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function PasswordNote({ row }: { row: Row }) {
  if (row.role === "viewer" && !row.disabled && row.accessExpiresAt) {
    return <>{row.accessEnded ? "Access ended" : "Access until"} {formatDateTime(row.accessExpiresAt)}</>;
  }
  if (row.passwordState === "temporary" && row.tempPasswordExpiresAt) {
    return <>Temporary password valid until {formatDateTime(row.tempPasswordExpiresAt)}</>;
  }
  return <>Added {formatDate(row.createdAt)}</>;
}

export function StaffAdmin() {
  const me = useQuery(api.users.me);
  const isAdmin = me?.role === "admin";
  const meSuper = isSuperAdmin(me);
  const meSystem = isSystemAdmin(me);
  const rows = useQuery(api.users.listStaff, isAdmin ? {} : "skip");
  const [creating, setCreating] = useState(false);
  const [action, setAction] = useState<Action>(null);

  if (me && !isAdmin) {
    return (
      <div className="rounded-xl border bg-card">
        <EmptyState icon={ShieldOff} message="Only administrators can manage staff accounts." />
      </div>
    );
  }

  return (
    <Stagger className="space-y-5 md:space-y-6">
      <Item index={0}>
        <PageHeader
          eyebrow="Administration"
          title="Staff accounts"
          description={
            meSuper
              ? "Create accounts, issue temporary passwords and control who can sign in."
              : "Issue temporary passwords and control who can sign in. Only a super admin can create accounts."
          }
          actions={
            meSuper && (
              <Button onClick={() => setCreating(true)} className="hidden md:inline-flex">
                <UserPlus /> Add a staff member
              </Button>
            )
          }
        />
      </Item>

      <Item index={1}>
        {rows === undefined ? (
          <div className="space-y-2" aria-busy="true" aria-label="Loading staff accounts">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-20 rounded-xl" />
            ))}
          </div>
        ) : rows.length <= 1 ? (
          <div className="rounded-xl border bg-card">
            <EmptyState
              icon={Users}
              message={
                meSuper
                  ? "You are the only account so far. Add colleagues so they can sign in."
                  : "You are the only account so far. A super admin can add colleagues."
              }
              action={
                meSuper && (
                  <Button onClick={() => setCreating(true)}>
                    <UserPlus /> Add a staff member
                  </Button>
                )
              }
            />
          </div>
        ) : (
          <>
            <ul className="space-y-2 md:hidden">
              {rows.map((r) => (
                <li key={r._id} className={cn("rounded-xl border bg-card p-4", r.disabled && "opacity-70")}>
                  <div className="flex items-start gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[13px] font-extrabold">
                      {initials(r.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-bold">{r.name}</p>
                      <p className="truncate font-mono text-[13px] text-muted-foreground">{r.username}</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <RoleChip role={r.role} superAdmin={r.superAdmin} systemAdmin={r.systemAdmin} />
                        <AccountChip row={r} />
                      </div>
                      <p className="mt-2 text-[12px] font-semibold text-muted-foreground tabular-nums">
                        <PasswordNote row={r} />
                      </p>
                    </div>
                    <RowMenu row={r} onAction={setAction} meSuper={meSuper} meSystem={meSystem} />
                  </div>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-hidden rounded-xl border bg-card md:block">
              <Table>
                <TableHeader className="bg-surface-2">
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="micro">Name</TableHead>
                    <TableHead className="micro">Role</TableHead>
                    <TableHead className="micro">Account</TableHead>
                    <TableHead className="micro">Details</TableHead>
                    <TableHead className="w-14" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={r._id} className={cn(r.disabled && "opacity-70")}>
                      <TableCell className="py-3">
                        <div className="flex items-center gap-3">
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[12px] font-extrabold">
                            {initials(r.name)}
                          </span>
                          <div className="min-w-0">
                            <span className="block truncate font-bold">{r.name}</span>
                            <span className="block font-mono text-[12px] text-muted-foreground">{r.username}</span>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <RoleChip role={r.role} superAdmin={r.superAdmin} systemAdmin={r.systemAdmin} />
                      </TableCell>
                      <TableCell>
                        <AccountChip row={r} />
                      </TableCell>
                      <TableCell className="text-[13px] font-semibold text-muted-foreground tabular-nums">
                        <PasswordNote row={r} />
                      </TableCell>
                      <TableCell className="text-right">
                        <RowMenu row={r} onAction={setAction} meSuper={meSuper} meSystem={meSystem} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </Item>

      {meSuper && (
        <Item index={2}>
          <StaffChanges />
        </Item>
      )}

      {meSuper && (
        <>
          {/* Mobile primary action, above the tab bar */}
          <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t bg-background/95 px-4 py-3 backdrop-blur-sm md:hidden">
            <Button className="w-full" onClick={() => setCreating(true)}>
              <UserPlus /> Add a staff member
            </Button>
          </div>
          <div className="h-16 md:hidden" aria-hidden />
          <NewStaff open={creating} onOpenChange={setCreating} />
        </>
      )}
      <ActionDialog action={action} onClose={() => setAction(null)} />
    </Stagger>
  );
}
