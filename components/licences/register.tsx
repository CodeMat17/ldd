"use client";

import { useDeferredValue, useEffect, useState } from "react";
import { useQuery } from "convex/react";
import { usePaginatedQuery } from "convex-helpers/react";
import { ChevronRight, FileSearch, Loader2, Plus } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import type { LicenceRow } from "@/convex/licences";
import { BANDS, isViewer, licenceLabel, showLicenceNo, type Band } from "@/convex/lib/domain";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader, Stagger, Item } from "@/components/ldd/page";
import { StatusChip } from "@/components/ldd/status-chip";
import { EmptyState } from "@/components/ldd/empty-state";
import { useFlash } from "@/components/ldd/flash";
import { ZONE_COLOR } from "@/lib/bands";
import { formatDate, formatNumber, relativeDays } from "@/lib/format";
import { cn } from "@/lib/utils";
import { EMPTY_FILTERS, FilterBar, type Filters } from "./filters";
import { LicenceDetail } from "./licence-detail";
import { NewLicence } from "./new-licence";
import { ExportMenu } from "./export-menu";

/** Licences per page of the register. */
const PAGE_SIZE = 50;

function ExpiryCell({ row }: { row: LicenceRow }) {
  if (row.status === "pending") return <span className="text-muted-foreground">Awaiting approval</span>;
  return (
    <span className="tabular-nums">
      {formatDate(row.expiresAt)}
      <span className="block text-[12px] font-semibold text-muted-foreground">{relativeDays(row.daysLeft)}</span>
    </span>
  );
}

function ZoneDot({ zone }: { zone: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="size-2 shrink-0 rounded-full" style={{ background: ZONE_COLOR[zone] }} aria-hidden />
      {zone}
    </span>
  );
}

function DesktopRow({ row, onOpen }: { row: LicenceRow; onOpen: () => void }) {
  const flash = useFlash(row.updatedAt + row.status);
  return (
    <TableRow
      className={cn("cursor-pointer", flash)}
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onOpen())}
    >
      <TableCell className="max-w-[280px] py-3">
        <span className="block truncate font-bold">{row.holder}</span>
        <span className="block text-[12px] font-semibold text-muted-foreground tabular-nums">{showLicenceNo(row.licenceNo)}</span>
      </TableCell>
      <TableCell>{licenceLabel(row)}</TableCell>
      <TableCell>
        <ZoneDot zone={row.zone} />
        <span className="block text-[12px] font-semibold text-muted-foreground">{row.state}</span>
      </TableCell>
      <TableCell>
        <ExpiryCell row={row} />
      </TableCell>
      <TableCell className="text-right">
        <StatusChip band={row.band} daysLeft={row.daysLeft} />
      </TableCell>
    </TableRow>
  );
}

function MobileCard({ row, onOpen }: { row: LicenceRow; onOpen: () => void }) {
  const flash = useFlash(row.updatedAt + row.status);
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className={cn("flex w-full items-start gap-3 rounded-xl border bg-card p-4 text-left active:bg-surface-2", flash)}
      >
        <span aria-hidden className="mt-1 h-10 w-1 shrink-0 rounded-full" style={{ background: ZONE_COLOR[row.zone] }} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-bold">{row.holder}</span>
          <span className="block truncate text-[13px] font-semibold text-muted-foreground tabular-nums">
            {showLicenceNo(row.licenceNo)} · {licenceLabel(row)}
          </span>
          <span className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[13px] text-muted-foreground">
            <StatusChip band={row.band} daysLeft={row.daysLeft} />
            {row.status === "active" && <span className="tabular-nums">{formatDate(row.expiresAt)}</span>}
          </span>
        </span>
        <ChevronRight className="mt-1 size-4 shrink-0 text-muted-foreground" />
      </button>
    </li>
  );
}

function ListSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading licences">
      <ul className="space-y-2 md:hidden">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-[92px] rounded-xl" />
        ))}
      </ul>
      <div className="hidden space-y-px overflow-hidden rounded-xl border md:block">
        <Skeleton className="h-10 rounded-none" />
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-14 rounded-none opacity-70" />
        ))}
      </div>
    </div>
  );
}

export function LicenceRegister({
  eyebrow,
  title,
  description,
  allowedBands = BANDS,
  emptyMessage,
  canCreate: allowCreate = false,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  /** Bands this view is limited to. Users can narrow further within them. */
  allowedBands?: readonly Band[];
  emptyMessage: string;
  canCreate?: boolean;
}) {
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [openId, setOpenId] = useState<Id<"licences"> | null>(null);
  const [creating, setCreating] = useState(false);
  const search = useDeferredValue(filters.search);

  const limited = allowedBands.length < BANDS.length;
  const bands = filters.bands.length ? filters.bands : limited ? [...allowedBands] : undefined;

  const args = {
    search: search.trim() || undefined,
    zone: filters.zone === "all" ? undefined : filters.zone,
    category: filters.category === "all" ? undefined : filters.category,
    bands,
    revoked: !limited && filters.revoked ? true : undefined,
  };
  const { results, status, loadMore } = usePaginatedQuery(api.licences.list, args, { initialNumItems: PAGE_SIZE });
  // A page can stop early, even empty, when a sparse filter hits the per-page read limit.
  // Keep going until there is something to show or nothing left.
  useEffect(() => {
    if (status === "CanLoadMore" && results.length === 0) loadMore(PAGE_SIZE);
  }, [status, results.length, loadMore]);
  const loadingFirst = status === "LoadingFirstPage" || (status === "CanLoadMore" && results.length === 0);
  const hasMore = status === "CanLoadMore" || status === "LoadingMore";
  const me = useQuery(api.users.me);
  // Read-only viewers never see the way to record a licence.
  const canCreate = allowCreate && me != null && !isViewer(me);

  const filtered =
    filters.search || filters.zone !== "all" || filters.category !== "all" || filters.bands.length > 0 || filters.revoked;

  return (
    <Stagger className="space-y-5 md:space-y-6">
      <Item index={0}>
        <PageHeader
          eyebrow={eyebrow}
          title={title}
          description={description}
          actions={
            canCreate && (
              <Button onClick={() => setCreating(true)} className="hidden md:inline-flex">
                <Plus /> Record a licence
              </Button>
            )
          }
        />
      </Item>

      <Item index={1}>
        <FilterBar filters={filters} onChange={setFilters} allowedBands={allowedBands} allowRevoked={!limited} />
      </Item>

      <Item index={2}>
        {loadingFirst ? (
          <ListSkeleton />
        ) : results.length === 0 ? (
          <div className="rounded-xl border bg-card">
            <EmptyState
              icon={FileSearch}
              message={filtered ? "No licences match these filters." : emptyMessage}
              action={
                filtered ? (
                  <Button variant="outline" onClick={() => setFilters(EMPTY_FILTERS)}>
                    Clear filters
                  </Button>
                ) : canCreate ? (
                  <Button onClick={() => setCreating(true)}>
                    <Plus /> Record a licence
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <>
            <div className="mb-3 flex items-center justify-between gap-3">
              <p className="text-[13px] font-semibold text-muted-foreground tabular-nums">
                {hasMore ? "Showing " : ""}
                {formatNumber(results.length)} {results.length === 1 ? "licence" : "licences"}
              </p>
              {me?.role === "admin" && <ExportMenu args={args} fileStem={`NFVCB ${eyebrow.toLowerCase()}`} />}
            </div>
            <ul className="space-y-2 md:hidden">
              {results.map((r) => (
                <MobileCard key={r._id} row={r} onOpen={() => setOpenId(r._id)} />
              ))}
            </ul>
            <div className="hidden overflow-hidden rounded-xl border bg-card md:block">
              <Table>
                <TableHeader className="bg-surface-2">
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="micro">Holder</TableHead>
                    <TableHead className="micro">Category</TableHead>
                    <TableHead className="micro">Zone</TableHead>
                    <TableHead className="micro">Expires</TableHead>
                    <TableHead className="micro text-right">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {results.map((r) => (
                    <DesktopRow key={r._id} row={r} onOpen={() => setOpenId(r._id)} />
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

      {canCreate && (
        <>
          {/* Mobile primary action, above the tab bar */}
          <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t bg-background/95 px-4 py-3 backdrop-blur-sm md:hidden">
            <Button className="w-full" onClick={() => setCreating(true)}>
              <Plus /> Record a licence
            </Button>
          </div>
          <div className="h-16 md:hidden" aria-hidden />
          <NewLicence open={creating} onOpenChange={setCreating} />
        </>
      )}

      <LicenceDetail id={openId} onOpenChange={(o) => !o && setOpenId(null)} />
    </Stagger>
  );
}
