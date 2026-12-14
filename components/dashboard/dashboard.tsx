"use client";

import Link from "next/link";
import { useQuery } from "convex/react";
import { ArrowUpRight, FileStack, History } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { showLicenceNo, type Band } from "@/convex/lib/domain";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader, Stagger, Item } from "@/components/ldd/page";
import { SectionHeader } from "@/components/ldd/section-header";
import { StatusChip } from "@/components/ldd/status-chip";
import { EmptyState } from "@/components/ldd/empty-state";
import { CountUp } from "@/components/ldd/count-up";
import { Num } from "@/components/ldd/num";
import { useFlash } from "@/components/ldd/flash";
import { ZONE_COLOR } from "@/lib/bands";
import { formatDate, formatNumber, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Gauge } from "./gauge";
import { Sparkline } from "./sparkline";
import { HealthBar, MiniBandBar } from "./health-bar";
import { MonthlyChart, ZoneChart } from "./charts";
import { CategoryBreakdown, ScreensBreakdown } from "./breakdown";
import { CinemasByState, DataGaps } from "./cinemas";

type Overview = NonNullable<ReturnType<typeof useQuery<typeof api.dashboard.overview>>>;

function Panel({ className, children }: { className?: string; children: React.ReactNode }) {
  return <section className={cn("rounded-xl border bg-card p-4 md:p-6", className)}>{children}</section>;
}

function Tile({
  label,
  value,
  unit,
  footer,
  className,
  flashOn,
}: {
  label: string;
  value: number;
  unit?: string;
  footer: React.ReactNode;
  className?: string;
  flashOn: unknown;
}) {
  const flash = useFlash(flashOn);
  return (
    <div className={cn("flex snap-start flex-col justify-between rounded-xl border bg-card p-4 md:p-5", flash, className)}>
      <p className="micro">{label}</p>
      <p className="mt-3 text-[28px] leading-none font-extrabold tracking-[-0.02em] md:text-[32px]">
        <CountUp value={value} />
        {unit && <span className="ml-1 text-[14px] font-bold text-muted-foreground">{unit}</span>}
      </p>
      <div className="mt-4">{footer}</div>
    </div>
  );
}

function ComplianceTile({ data }: { data: Overview }) {
  const flash = useFlash(data.complianceRate);
  const active = data.inForce + data.bands.expired;
  return (
    <div
      className={cn(
        "flex w-[86vw] max-w-[420px] shrink-0 snap-start items-center gap-5 rounded-xl border bg-card p-4 md:w-auto md:max-w-none md:p-6",
        flash,
        "md:col-span-4 lg:col-span-2",
      )}
    >
      <Gauge value={data.complianceRate ?? 0} size={136}>
        <span className="text-[30px] leading-none font-extrabold tracking-[-0.02em]">
          {data.complianceRate === null ? (
            "–"
          ) : (
            <CountUp value={data.complianceRate * 100} format={(n) => n.toFixed(1)} />
          )}
          <span className="text-[14px] font-bold text-muted-foreground">%</span>
        </span>
        <span className="mt-1 text-[11px] font-bold text-muted-foreground">target 90%</span>
      </Gauge>
      <div className="min-w-0">
        <p className="micro">Compliance rate</p>
        <p className="mt-2 text-[15px] leading-snug">
          <span className="font-extrabold tabular-nums">{formatNumber(data.inForce)}</span>
          <span className="text-muted-foreground"> of </span>
          <span className="font-extrabold tabular-nums">{formatNumber(active)}</span>
          <span className="text-muted-foreground"> active licences are in force.</span>
        </p>
        {data.bands.expired > 0 && (
          <p className="mt-3">
            <StatusChip band="expired" className="mr-1" />
            <span className="text-[13px] font-semibold text-muted-foreground tabular-nums">
              {formatNumber(data.bands.expired)} lapsed
            </span>
          </p>
        )}
      </div>
    </div>
  );
}

const CINEMA_SHORT: Record<string, string> = {
  "Exhibitor premises": "Premises",
  "Sub-urban": "Sub-urban",
  "Drive-in cinema": "Drive-in",
  "Viewing centre": "Viewing",
};

function KpiStrip({ data }: { data: Overview }) {
  const due90 = data.bands.due30 + data.bands.due60 + data.bands.due90;
  const issued12 = data.monthly.reduce((s, m) => s + m.issued, 0);
  return (
    <div className="edge-fade -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-4 md:gap-4 md:overflow-visible md:px-0 lg:grid-cols-6">
      <ComplianceTile data={data} />
      <Tile
        className="w-[64vw] max-w-[260px] shrink-0 md:w-auto md:max-w-none"
        label="Registered"
        value={data.totalRegistered}
        flashOn={data.totalRegistered}
        footer={
          <div className="space-y-2">
            <MiniBandBar bands={data.bands} />
            <p className="text-[12px] font-semibold text-muted-foreground tabular-nums">
              Includes pending{data.revoked > 0 ? ` · ${formatNumber(data.revoked)} revoked not counted` : ", excludes revoked"}
            </p>
          </div>
        }
      />
      <Tile
        className="w-[64vw] max-w-[260px] shrink-0 md:w-auto md:max-w-none"
        label="Cinemas"
        value={data.cinemas.total}
        flashOn={data.cinemas.total}
        footer={
          <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-[12px] font-semibold text-muted-foreground">
            {data.cinemas.byCategory.map((c) => (
              <li key={c.category} className="flex justify-between gap-2" title={c.category}>
                <span className="truncate">{CINEMA_SHORT[c.category] ?? c.category}</span>
                <span className="font-extrabold text-foreground tabular-nums">{formatNumber(c.count)}</span>
              </li>
            ))}
          </ul>
        }
      />
      <Tile
        className="w-[64vw] max-w-[260px] shrink-0 md:w-auto md:max-w-none"
        label="Due within 90 days"
        value={due90}
        flashOn={due90}
        footer={
          <div className="space-y-1">
            <Sparkline data={data.expiringByMonth} color="var(--band-due60)" className="h-9 w-full" label="Expiries per month, next 12 months" />
            <p className="text-[12px] font-semibold text-muted-foreground">Expiries, next 12 months</p>
          </div>
        }
      />
      <Tile
        className="w-[64vw] max-w-[260px] shrink-0 md:w-auto md:max-w-none"
        label="Awaiting approval"
        value={data.bands.pending}
        flashOn={data.bands.pending}
        footer={
          <div className="space-y-1">
            <Sparkline data={data.monthly.map((m) => m.issued)} color="var(--band-pending)" className="h-9 w-full" label="Licences issued per month, last 12 months" />
            <p className="text-[12px] font-semibold text-muted-foreground tabular-nums">
              {formatNumber(issued12)} issued in 12 months
            </p>
          </div>
        }
      />
    </div>
  );
}

function UpcomingList({ rows }: { rows: Overview["upcoming"] }) {
  if (rows.length === 0) {
    return <EmptyState icon={FileStack} message="Nothing expires in the next 90 days." />;
  }
  return (
    <ul className="divide-y">
      {rows.map((r) => (
        <UpcomingRow key={r._id} row={r} />
      ))}
    </ul>
  );
}

function UpcomingRow({ row }: { row: Overview["upcoming"][number] }) {
  const flash = useFlash(row.expiresAt);
  return (
    <li className={cn("flex items-center gap-3 py-3", flash)}>
      <span aria-hidden className="h-9 w-1 shrink-0 rounded-full" style={{ background: ZONE_COLOR[row.zone] }} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-bold">{row.holder}</p>
        <p className="truncate text-[13px] text-muted-foreground tabular-nums">
          {showLicenceNo(row.licenceNo)} · {formatDate(row.expiresAt)}
        </p>
      </div>
      <StatusChip band={row.band as Band} daysLeft={row.daysLeft} />
    </li>
  );
}

const ACTIVITY_VERB: Record<string, string> = {
  issued: "issued",
  renewed: "renewed",
  submitted: "submitted for approval",
  approved: "approved",
  revoked: "revoked",
  reinstated: "revocation undone",
  renewalUndone: "renewal undone",
  updated: "particulars updated",
  screensChanged: "screens changed",
  screenChangeEdited: "screen change corrected",
  screenChangeDeleted: "screen change deleted",
};

function RecentActivity({ rows }: { rows: NonNullable<Overview["latest"]> }) {
  if (rows.length === 0) {
    return <EmptyState icon={History} message="No activity recorded in the last 12 months." />;
  }
  return (
    <ol className="divide-y">
      {rows.map((a) => (
        <li key={a._id} className="py-3">
          <p className="text-[14px] leading-snug">
            <span className="font-bold">{a.holder}</span>{" "}
            <span className="text-muted-foreground">{ACTIVITY_VERB[a.kind]}</span>
          </p>
          <p className="mt-0.5 text-[12px] font-semibold text-muted-foreground tabular-nums">
            {a.actor} · {timeAgo(a.at)} · {formatDate(a.at)}
          </p>
        </li>
      ))}
    </ol>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard">
      <div className="space-y-2">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-8 w-64" />
      </div>
      <div className="flex gap-3 overflow-hidden md:grid md:grid-cols-4 lg:grid-cols-6 md:gap-4">
        <Skeleton className="h-[170px] w-[86vw] shrink-0 rounded-xl md:col-span-4 md:w-auto lg:col-span-2" />
        <Skeleton className="h-[170px] w-[64vw] shrink-0 rounded-xl md:w-auto" />
        <Skeleton className="hidden h-[170px] rounded-xl md:block" />
        <Skeleton className="hidden h-[170px] rounded-xl md:block" />
        <Skeleton className="hidden h-[170px] rounded-xl md:block" />
      </div>
      <Skeleton className="h-36 rounded-xl" />
      <div className="grid gap-4 lg:grid-cols-3">
        <Skeleton className="h-80 rounded-xl lg:col-span-2" />
        <Skeleton className="h-80 rounded-xl" />
      </div>
    </div>
  );
}

export function Dashboard() {
  const data = useQuery(api.dashboard.overview);
  if (data === undefined) return <DashboardSkeleton />;

  const header = (
    <PageHeader
      eyebrow="Overview"
      title="Licence registry"
      description={`Figures as at ${formatDate(data.generatedAt)}. Updates live.`}
      actions={
        <Button nativeButton={false} render={<Link href="/renewals" />} variant="outline" className="w-full md:w-auto">
          Renewals queue <ArrowUpRight />
        </Button>
      }
    />
  );

  if (data.totalRegistered === 0) {
    return (
      <div className="space-y-6">
        {header}
        <Panel>
          <EmptyState
            icon={FileStack}
            message="No licences have been recorded yet."
            action={<Button nativeButton={false} render={<Link href="/licences" />}>Record a licence</Button>}
          />
        </Panel>
      </div>
    );
  }

  return (
    <Stagger className="space-y-6 md:space-y-8">
      <Item index={0}>{header}</Item>

      <Item index={1}>
        <KpiStrip data={data} />
      </Item>

      <Item index={2}>
        <Panel>
          <SectionHeader eyebrow="Licence health" title="Where every licence stands" href="/licences" linkLabel="Open register" />
          <div className="mt-5">
            <HealthBar bands={data.bands} />
          </div>
        </Panel>
      </Item>

      <Item index={3}>
        <Panel>
          <SectionHeader eyebrow="Categories" title="Licences by category and zone" href="/licences" linkLabel="Open register" />
          <div className="mt-5">
            <CategoryBreakdown rows={data.categories} />
          </div>
        </Panel>
      </Item>

      <Item index={4}>
        <Panel>
          <SectionHeader eyebrow="Screens" title="Screens by category and zone" />
          <div className="mt-5">
            <ScreensBreakdown screens={data.screens} />
          </div>
        </Panel>
      </Item>

      <div className="grid gap-4 md:gap-6 lg:grid-cols-5">
        <Item index={5} className="min-w-0 lg:col-span-3">
          <Panel className="h-full">
            <SectionHeader eyebrow="Cinemas" title="Cinemas by state" />
            <div className="mt-4">
              <CinemasByState rows={data.cinemas.byState} total={data.cinemas.total} />
            </div>
          </Panel>
        </Item>
        <Item index={6} className="min-w-0 lg:col-span-2">
          <Panel className="h-full">
            <SectionHeader eyebrow="Data quality" title="Records missing details" href="/licences" linkLabel="Open register" />
            <DataGaps gaps={data.gaps} of={data.totalRegistered} />
          </Panel>
        </Item>
      </div>

      <div className="grid gap-4 md:gap-6 lg:grid-cols-5">
        <Item index={7} className="min-w-0 lg:col-span-3">
          <Panel className="h-full">
            <SectionHeader eyebrow="Throughput" title="Renewals and new licences" />
            <div className="mt-5">
              <MonthlyChart data={data.monthly} />
            </div>
          </Panel>
        </Item>
        <Item index={8} className="min-w-0 lg:col-span-2">
          <Panel className="h-full">
            <SectionHeader eyebrow="Coverage" title="Licences by zone" />
            <div className="mt-5">
              <ZoneChart data={data.zones} />
            </div>
          </Panel>
        </Item>
      </div>

      <div className="grid gap-4 md:gap-6 lg:grid-cols-5">
        <Item index={9} className={cn("min-w-0", data.latest ? "lg:col-span-3" : "lg:col-span-5")}>
          <Panel className="h-full">
            <SectionHeader
              eyebrow="Next 90 days"
              title="Expiring soon"
              href="/renewals"
              linkLabel={`All ${formatNumber(data.bands.due30 + data.bands.due60 + data.bands.due90)}`}
            />
            <UpcomingList rows={data.upcoming} />
          </Panel>
        </Item>
        {/* The audit trail: super admins only (the server sends null to everyone else). */}
        {data.latest && (
          <Item index={10} className="min-w-0 lg:col-span-2">
            <Panel className="h-full">
              <SectionHeader eyebrow="Audit trail" title="Recent activity" href="/activity" />
              <RecentActivity rows={data.latest} />
            </Panel>
          </Item>
        )}
      </div>

      <p className="text-center text-[12px] font-semibold text-muted-foreground">
        <Num value={data.totalRegistered} /> licences on record
      </p>
    </Stagger>
  );
}
