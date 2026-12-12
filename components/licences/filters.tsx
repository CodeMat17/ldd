"use client";

import { useState } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { BANDS, CATEGORIES, ZONES, type Band, type Category, type Zone } from "@/convex/lib/domain";
import { BAND_META } from "@/lib/bands";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { cn } from "@/lib/utils";

export type Filters = {
  search: string;
  zone: Zone | "all";
  category: Category | "all";
  bands: Band[];
  /** Include revoked licences (alone: only revoked ones). */
  revoked: boolean;
};

export const EMPTY_FILTERS: Filters = { search: "", zone: "all", category: "all", bands: [], revoked: false };

const zoneItems = { all: "All zones", ...Object.fromEntries(ZONES.map((z) => [z, z])) };
const categoryItems = { all: "All categories", ...Object.fromEntries(CATEGORIES.map((c) => [c, c])) };

function ZoneSelect({ value, onChange, id }: { value: Filters["zone"]; onChange: (v: Filters["zone"]) => void; id?: string }) {
  return (
    <Select items={zoneItems} value={value} onValueChange={(v) => onChange((v ?? "all") as Filters["zone"])}>
      <SelectTrigger id={id} className="w-full md:w-44" aria-label="Zone">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {Object.entries(zoneItems).map(([v, l]) => (
          <SelectItem key={v} value={v} className="min-h-11 md:min-h-8">
            {l}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function CategorySelect({
  value,
  onChange,
  id,
}: {
  value: Filters["category"];
  onChange: (v: Filters["category"]) => void;
  id?: string;
}) {
  return (
    <Select items={categoryItems} value={value} onValueChange={(v) => onChange((v ?? "all") as Filters["category"])}>
      <SelectTrigger id={id} className="w-full md:w-44" aria-label="Category">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {Object.entries(categoryItems).map(([v, l]) => (
          <SelectItem key={v} value={v} className="min-h-11 md:min-h-8">
            {l}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function BandToggles({
  value,
  onChange,
  allowed,
  revoked,
  onRevokedChange,
}: {
  value: Band[];
  onChange: (v: Band[]) => void;
  allowed: readonly Band[];
  revoked: boolean;
  /** Omit to hide the Revoked toggle. */
  onRevokedChange?: (on: boolean) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Status">
      {onRevokedChange && (
        <button
          type="button"
          aria-pressed={revoked}
          onClick={() => onRevokedChange(!revoked)}
          className={cn(
            "order-last inline-flex h-10 items-center gap-1.5 rounded-full border px-3 text-[13px] font-bold transition-colors md:h-8",
            revoked
              ? "border-transparent bg-surface-2 text-foreground line-through decoration-muted-foreground"
              : "bg-surface text-muted-foreground hover:text-foreground",
          )}
        >
          <span aria-hidden className="size-1.5 rounded-full bg-muted-foreground" />
          Revoked
        </button>
      )}
      {allowed.map((b) => {
        const on = value.includes(b);
        const meta = BAND_META[b];
        return (
          <button
            key={b}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== b) : [...value, b])}
            className={cn(
              "inline-flex h-10 items-center gap-1.5 rounded-full border px-3 text-[13px] font-bold transition-colors md:h-8",
              on ? [meta.bg, meta.fg, "border-transparent"] : "bg-surface text-muted-foreground hover:text-foreground",
            )}
          >
            <span aria-hidden className={cn("size-1.5 rounded-full", meta.dot)} />
            {b === "valid" ? "Valid" : b === "pending" ? "Pending" : b === "expired" ? "Expired" : meta.short}
          </button>
        );
      })}
    </div>
  );
}

export function FilterBar({
  filters,
  onChange,
  allowedBands = BANDS,
  allowRevoked = false,
}: {
  filters: Filters;
  onChange: (f: Filters) => void;
  allowedBands?: readonly Band[];
  /** Offer a Revoked toggle (revoked licences are hidden otherwise). */
  allowRevoked?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const activeCount =
    (filters.zone !== "all" ? 1 : 0) +
    (filters.category !== "all" ? 1 : 0) +
    (filters.bands.length || filters.revoked ? 1 : 0);
  const showBands = allowedBands.length > 1;
  const toggles = (
    <BandToggles
      value={filters.bands}
      allowed={allowedBands}
      onChange={(bands) => onChange({ ...filters, bands })}
      revoked={filters.revoked}
      onRevokedChange={allowRevoked ? (revoked) => onChange({ ...filters, revoked }) : undefined}
    />
  );

  const search = (
    <div className="relative flex-1 md:max-w-sm">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        value={filters.search}
        onChange={(e) => onChange({ ...filters, search: e.target.value })}
        placeholder="Search holder or licence no."
        aria-label="Search licences"
        className="pl-9"
      />
    </div>
  );

  return (
    <div className="space-y-3">
      {/* Mobile: search + filters drawer */}
      <div className="flex gap-2 md:hidden">
        {search}
        <Button variant="outline" size="icon" onClick={() => setOpen(true)} aria-label="Filters" className="relative">
          <SlidersHorizontal />
          {activeCount > 0 && (
            <span className="absolute -top-1 -right-1 flex size-5 items-center justify-center rounded-full bg-primary text-[11px] font-extrabold text-primary-foreground">
              {activeCount}
            </span>
          )}
        </Button>
        <Drawer open={open} onOpenChange={setOpen}>
          <DrawerContent>
            <DrawerHeader className="text-left!">
              <DrawerTitle className="text-[18px] font-bold">Filters</DrawerTitle>
            </DrawerHeader>
            <div className="space-y-5 px-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="f-zone">Zone</Label>
                <ZoneSelect id="f-zone" value={filters.zone} onChange={(zone) => onChange({ ...filters, zone })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="f-cat">Category</Label>
                <CategorySelect id="f-cat" value={filters.category} onChange={(category) => onChange({ ...filters, category })} />
              </div>
              {showBands && (
                <div className="space-y-2">
                  <p className="micro">Status</p>
                  {toggles}
                </div>
              )}
            </div>
            <div className="flex gap-2 border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <Button variant="outline" className="flex-1" onClick={() => onChange({ ...EMPTY_FILTERS, search: filters.search })}>
                Clear
              </Button>
              <Button className="flex-1" onClick={() => setOpen(false)}>
                Show results
              </Button>
            </div>
          </DrawerContent>
        </Drawer>
      </div>

      {/* Desktop: inline */}
      <div className="hidden flex-wrap items-center gap-2 md:flex">
        {search}
        <ZoneSelect value={filters.zone} onChange={(zone) => onChange({ ...filters, zone })} />
        <CategorySelect value={filters.category} onChange={(category) => onChange({ ...filters, category })} />
        {activeCount > 0 && (
          <Button variant="ghost" onClick={() => onChange({ ...EMPTY_FILTERS, search: filters.search })}>
            <X /> Clear filters
          </Button>
        )}
      </div>
      {showBands && (
        <div className="hidden md:block">
          {toggles}
        </div>
      )}
    </div>
  );
}
