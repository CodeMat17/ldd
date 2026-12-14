"use client";

import { useQuery } from "convex/react";
import { usePaginatedQuery } from "convex-helpers/react";
import { History, Loader2, Lock } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { isSuperAdmin, showLicenceNo } from "@/convex/lib/domain";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader, Stagger, Item } from "@/components/ldd/page";
import { EmptyState } from "@/components/ldd/empty-state";
import { ZONE_COLOR } from "@/lib/bands";
import { formatDateTime, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ActorLabel } from "@/components/ldd/actor";

const PAGE_SIZE = 50;

const KIND: Record<string, { label: string; cls: string }> = {
  issued: { label: "Issued", cls: "band-bg-valid text-band-valid-fg" },
  approved: { label: "Approved", cls: "band-bg-valid text-band-valid-fg" },
  renewed: { label: "Renewed", cls: "band-bg-valid text-band-valid-fg" },
  submitted: { label: "Submitted", cls: "band-bg-pending text-band-pending-fg" },
  revoked: { label: "Revoked", cls: "band-bg-expired text-band-expired-fg" },
  reinstated: { label: "Revocation undone", cls: "band-bg-valid text-band-valid-fg" },
  renewalUndone: { label: "Renewal undone", cls: "band-bg-expired text-band-expired-fg" },
  updated: { label: "Updated", cls: "bg-muted text-muted-foreground" },
  screensChanged: { label: "Screens changed", cls: "band-bg-pending text-band-pending-fg" },
  screenChangeEdited: { label: "Screen change corrected", cls: "bg-muted text-muted-foreground" },
  screenChangeDeleted: { label: "Screen change deleted", cls: "band-bg-expired text-band-expired-fg" },
};

function Kind({ kind }: { kind: string }) {
  const k = KIND[kind];
  return (
    <span className={cn("inline-flex h-6 items-center rounded-full px-2.5 text-[12px] font-bold", k.cls)}>{k.label}</span>
  );
}

/** What changed, for updates and screen changes (old → new values are kept for the audit trail). */
function Details({ fields }: { fields?: string[] }) {
  if (!fields?.length) return null;
  return (
    <ul className="mt-1.5 space-y-0.5 text-[12px] font-semibold text-muted-foreground">
      {fields.map((f, i) => (
        <li key={i} className="wrap-break-word">
          {f}
        </li>
      ))}
    </ul>
  );
}

export function ActivityLog() {
  const me = useQuery(api.users.me);
  const isSuper = isSuperAdmin(me);
  // The audit trail is for super admins only; the server refuses everyone else.
  const { results: rows, status, loadMore } = usePaginatedQuery(api.licences.activity, isSuper ? {} : "skip", {
    initialNumItems: PAGE_SIZE,
  });
  const loading = status === "LoadingFirstPage";
  const hasMore = status === "CanLoadMore" || status === "LoadingMore";
  if (me !== undefined && !isSuper) {
    return (
      <div className="rounded-xl border bg-card">
        <EmptyState icon={Lock} message="The audit trail is open to super admins only." />
      </div>
    );
  }
  return (
    <Stagger className="space-y-5 md:space-y-6">
      <Item index={0}>
        <PageHeader
          eyebrow="Audit trail"
          title="Activity"
          description="Every submission, approval, renewal and revocation, newest first."
        />
      </Item>
      <Item index={1}>
        {loading ? (
          <div className="space-y-2" aria-busy="true">
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="h-16 rounded-xl" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="rounded-xl border bg-card">
            <EmptyState icon={History} message="No activity has been recorded yet." />
          </div>
        ) : (
          <>
            <ol className="space-y-2 md:hidden">
              {rows.map((a) => (
                <li key={a._id} className="rounded-xl border bg-card p-4">
                  <div className="flex items-start justify-between gap-3">
                    <p className="min-w-0 truncate text-[15px] font-bold">{a.holder}</p>
                    <Kind kind={a.kind} />
                  </div>
                  <p className="mt-1 text-[13px] font-semibold text-muted-foreground tabular-nums">
                    {showLicenceNo(a.licenceNo)} · {a.zone}
                  </p>
                  <Details fields={a.undoneAt !== undefined ? [...(a.fields ?? []), `Undone ${formatDateTime(a.undoneAt)}`] : a.fields} />
                  <p className="mt-1 text-[12px] font-semibold text-muted-foreground tabular-nums">
                    <ActorLabel {...a} /> · {timeAgo(a.at)} · {formatDateTime(a.at)}
                  </p>
                </li>
              ))}
            </ol>
            <div className="hidden overflow-hidden rounded-xl border bg-card md:block">
              <Table>
                <TableHeader className="bg-surface-2">
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="micro">When</TableHead>
                    <TableHead className="micro">Action</TableHead>
                    <TableHead className="micro">Licence</TableHead>
                    <TableHead className="micro">Zone</TableHead>
                    <TableHead className="micro">By</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((a) => (
                    <TableRow key={a._id}>
                      <TableCell className="tabular-nums">
                        {formatDateTime(a.at)}
                        <span className="block text-[12px] font-semibold text-muted-foreground">{timeAgo(a.at)}</span>
                      </TableCell>
                      <TableCell className="max-w-85 whitespace-normal">
                        <Kind kind={a.kind} />
                        <Details fields={a.undoneAt !== undefined ? [...(a.fields ?? []), `Undone ${formatDateTime(a.undoneAt)}`] : a.fields} />
                      </TableCell>
                      <TableCell className="max-w-[280px]">
                        <span className="block truncate font-bold">{a.holder}</span>
                        <span className="block text-[12px] font-semibold text-muted-foreground tabular-nums">{showLicenceNo(a.licenceNo)}</span>
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="size-2 rounded-full" style={{ background: ZONE_COLOR[a.zone] }} aria-hidden />
                          {a.zone}
                        </span>
                      </TableCell>
                      <TableCell>
                        <ActorLabel {...a} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {hasMore && (
              <div className="mt-4 flex justify-center">
                <Button variant="outline" onClick={() => loadMore(PAGE_SIZE)} disabled={status === "LoadingMore"}>
                  {status === "LoadingMore" && <Loader2 className="animate-spin" />}
                  {status === "LoadingMore" ? "Loading…" : "Load more"}
                </Button>
              </div>
            )}
          </>
        )}
      </Item>
    </Stagger>
  );
}
