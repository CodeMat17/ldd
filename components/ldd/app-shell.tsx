"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useConvexAuth, useQuery } from "convex/react";
import { useAuthActions } from "@convex-dev/auth/react";
import { motion } from "framer-motion";
import { LogOut, PanelLeftClose, PanelLeftOpen, ChevronsUpDown, Clock, KeyRound, Users, Download } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { isSuperAdmin, isViewer, roleLabel } from "@/convex/lib/domain";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { EASE } from "@/lib/bands";
import { ADMIN_NAV, isActive, navFor } from "./nav";
import { Wordmark } from "./wordmark";
import { ThemeToggle } from "./theme-toggle";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ResponsiveOverlay } from "./responsive-overlay";
import { ChangePasswordForm } from "./change-password";
import { Mark } from "./wordmark";
import { InstallBanner, useInstallApp } from "./install-app";

const COLLAPSE_KEY = "ldd.sidebar.collapsed";

function initials(name?: string) {
  if (!name) return "LD";
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

function UserMenu({ compact }: { compact?: boolean }) {
  const me = useQuery(api.users.me);
  const { signOut } = useAuthActions();
  const router = useRouter();
  const [changing, setChanging] = useState(false);
  const installApp = useInstallApp();
  return (
    <>
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "flex min-h-11 items-center gap-2.5 rounded-lg text-left transition-colors hover:bg-surface-2",
          compact ? "size-11 justify-center" : "w-full px-2 py-2",
        )}
        aria-label="Account menu"
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-[12px] font-extrabold text-primary-foreground">
          {initials(me?.name)}
        </span>
        {!compact && (
          <>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-[13px] font-bold">{me?.name ?? "…"}</span>
              <span className="block truncate text-[12px] text-muted-foreground">{roleLabel(me)}</span>
            </span>
            <ChevronsUpDown className="size-4 text-muted-foreground" />
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" side={compact ? "bottom" : "top"} className="min-w-52">
        <DropdownMenuGroup>
        <DropdownMenuLabel>
          <span className="block text-[13px] font-bold text-foreground">{me?.name ?? "Signed in"}</span>
          <span className="text-[12px]">{roleLabel(me)}</span>
          {isViewer(me) && me?.accessExpiresAt !== undefined && (
            <span className="mt-1.5 flex items-center gap-1.5 text-[12px] tabular-nums">
              <Clock className="size-3.5" aria-hidden /> Access until {formatDateTime(me.accessExpiresAt)}
            </span>
          )}
        </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {me?.role === "admin" && (
          <DropdownMenuItem onClick={() => router.push("/staff")}>
            <Users /> Staff accounts
          </DropdownMenuItem>
        )}
        {/* A viewer keeps the password they were given; there is nothing to change. */}
        {!isViewer(me) && (
          <>
            <DropdownMenuItem onClick={() => setChanging(true)}>
              <KeyRound /> Change password
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        {installApp.available && (
          <>
            <DropdownMenuItem onClick={() => void installApp.install()}>
              <Download /> Install app
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem
          onClick={async () => {
            await signOut();
            router.replace("/sign-in");
          }}
        >
          <LogOut /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    <ResponsiveOverlay open={changing} onOpenChange={setChanging} eyebrow="Your account" title="Change password">
      <ChangePasswordForm id="menu-change-password" onDone={() => setChanging(false)} />
    </ResponsiveOverlay>
    {installApp.steps}
    </>
  );
}

function Sidebar({
  collapsed,
  onToggle,
  isAdmin,
  isSuper,
  viewer,
}: {
  collapsed: boolean;
  onToggle: () => void;
  isAdmin: boolean;
  isSuper: boolean;
  viewer: boolean;
}) {
  const pathname = usePathname();
  const main = navFor(isSuper, viewer);
  return (
    <aside
      className={cn(
        "sticky top-0 hidden h-dvh shrink-0 flex-col border-r bg-surface transition-[width] duration-200 ease-out-premium md:flex",
        collapsed ? "w-[76px]" : "w-[256px]",
      )}
    >
      <div className={cn("flex h-16 items-center border-b", collapsed ? "justify-center" : "px-5")}>
        <Wordmark compact={collapsed} />
      </div>
      <nav className="flex-1 space-y-1 p-3" aria-label="Main">
        {[...main, ...(isAdmin ? ADMIN_NAV : [])].map((item, i) => {
          const active = isActive(pathname, item.href);
          const link = (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex h-10 items-center gap-3 rounded-lg text-[14px] font-bold transition-colors",
                collapsed ? "justify-center" : "px-3",
                active
                  ? "bg-accent text-foreground"
                  : "text-muted-foreground hover:bg-surface-2 hover:text-foreground",
              )}
            >
              {active && (
                <span aria-hidden className="absolute top-2 bottom-2 -left-3 w-[3px] rounded-r-full bg-gold" />
              )}
              <item.icon className={cn("size-[18px]", active && "text-primary")} />
              {!collapsed && item.label}
            </Link>
          );
          const node = collapsed ? (
            <Tooltip key={item.href}>
              <TooltipTrigger render={link} />
              <TooltipContent side="right">{item.label}</TooltipContent>
            </Tooltip>
          ) : (
            link
          );
          return i === main.length ? (
            <div key={item.href} className="mt-4 border-t pt-4">
              {!collapsed && <p className="micro mb-2 px-3">Administration</p>}
              {node}
            </div>
          ) : (
            node
          );
        })}
      </nav>
      <div className={cn("space-y-1 border-t p-3", collapsed && "flex flex-col items-center")}>
        <UserMenu compact={collapsed} />
        <button
          type="button"
          onClick={onToggle}
          className={cn(
            "flex h-9 items-center gap-2 rounded-lg text-[13px] font-bold text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground",
            collapsed ? "w-9 justify-center" : "w-full px-3",
          )}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
          {!collapsed && "Collapse"}
        </button>
      </div>
    </aside>
  );
}

function BottomTabs({ isSuper, viewer }: { isSuper: boolean; viewer: boolean }) {
  const pathname = usePathname();
  const items = navFor(isSuper, viewer);
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm md:hidden"
    >
      <ul className={cn("grid", items.length === 5 ? "grid-cols-5" : items.length === 4 ? "grid-cols-4" : "grid-cols-3")}>
        {items.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <li key={item.href} className="relative">
              {active && (
                <motion.span
                  layoutId="tab-indicator"
                  transition={{ duration: 0.25, ease: EASE }}
                  className="absolute inset-x-4 top-0 h-[3px] rounded-b-full bg-gold"
                />
              )}
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-bold",
                  active ? "text-foreground" : "text-muted-foreground",
                )}
              >
                <item.icon className={cn("size-5", active && "text-primary")} />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function TopBar() {
  const [today, setToday] = useState<string>("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- client-only date avoids hydration mismatch
    setToday(
      new Date().toLocaleDateString("en-NG", { weekday: "long", day: "numeric", month: "short", year: "numeric" }),
    );
  }, []);
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b bg-background/90 px-4 backdrop-blur-sm md:px-6 lg:px-8">
      <div className="md:hidden">
        <Wordmark />
      </div>
      <p className="hidden text-[13px] font-semibold text-muted-foreground tabular-nums md:block">{today}</p>
      <div className="ml-auto flex items-center gap-1">
        <ThemeToggle />
        <div className="md:hidden">
          <UserMenu compact />
        </div>
      </div>
    </header>
  );
}

function FirstPasswordScreen({ name }: { name?: string }) {
  const { signOut } = useAuthActions();
  const router = useRouter();
  return (
    <div className="relative z-10 flex min-h-dvh flex-col">
      <div className="flex items-center justify-between p-3 md:px-6">
        <Mark />
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <button
            type="button"
            onClick={async () => {
              await signOut();
              router.replace("/sign-in");
            }}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-[13px] font-bold text-muted-foreground hover:bg-surface-2 hover:text-foreground"
          >
            <LogOut className="size-4" /> Sign out
          </button>
        </div>
      </div>
      <div className="flex flex-1 items-start justify-center px-4 pt-6 pb-12 md:items-center md:pt-0">
        <div className="w-full max-w-[400px]">
          <p className="micro">First sign-in</p>
          <h1 className="mt-1.5 text-[22px] font-extrabold tracking-[-0.02em] md:text-[28px]">Choose your password</h1>
          <p className="mt-1 text-[15px] text-muted-foreground">
            {name ? `Welcome, ${name.split(" ")[0]}. ` : ""}You signed in with a temporary password. Replace it with
            one only you know to continue.
          </p>
          <div className="mt-8">
            <ChangePasswordForm id="first-password" currentLabel="Temporary password" submitLabel="Save and continue" />
          </div>
        </div>
      </div>
    </div>
  );
}

function ShellSkeleton() {
  return (
    <div className="flex min-h-dvh">
      <div className="hidden w-[248px] border-r bg-surface md:block" />
      <div className="flex-1 space-y-6 p-4 md:p-8">
        <Skeleton className="h-8 w-56" />
        <div className="grid gap-4 md:grid-cols-4">
          <Skeleton className="h-40 md:col-span-2" />
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
        </div>
        <Skeleton className="h-24" />
        <Skeleton className="h-72" />
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const router = useRouter();
  const { signOut } = useAuthActions();
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restore persisted preference
    setCollapsed(localStorage.getItem(COLLAPSE_KEY) === "1");
  }, []);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace("/sign-in");
  }, [isLoading, isAuthenticated, router]);

  // A deactivated account is signed out at once, even mid-session.
  useEffect(() => {
    if (me?.disabled) {
      void signOut().then(() => router.replace("/sign-in"));
    }
  }, [me?.disabled, signOut, router]);

  // A viewer is signed out when their 24-hour access ends, even mid-session. If an administrator
  // extends it meanwhile, `me` updates and the timer restarts with the new time.
  const viewerUntil = isViewer(me) ? (me?.accessExpiresAt ?? 0) : null;
  useEffect(() => {
    if (viewerUntil === null) return;
    const end = () =>
      void signOut().then(() => {
        toast.info("Your 24-hour access has ended", { description: "Ask the LDD Director for more time." });
        router.replace("/sign-in");
      });
    const ms = viewerUntil - Date.now();
    if (ms <= 0) {
      end();
      return;
    }
    // setTimeout cannot wait longer than ~24.8 days; access windows are 24 hours.
    const t = setTimeout(end, Math.min(ms, 2 ** 31 - 1));
    return () => clearTimeout(t);
  }, [viewerUntil, signOut, router]);

  const viewer = isViewer(me);
  if (isLoading || !isAuthenticated || me === undefined || me?.disabled) return <ShellSkeleton />;
  if (me?.mustChangePassword) return <FirstPasswordScreen name={me.name} />;

  return (
    <div className="relative z-10 flex min-h-dvh">
      <Sidebar
        collapsed={collapsed}
        isAdmin={me?.role === "admin"}
        isSuper={isSuperAdmin(me)}
        viewer={viewer}
        onToggle={() =>
          setCollapsed((c) => {
            localStorage.setItem(COLLAPSE_KEY, c ? "0" : "1");
            return !c;
          })
        }
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 pt-5 pb-28 md:px-6 md:pt-8 md:pb-12 lg:px-8">
          <InstallBanner />
          {children}
        </main>
      </div>
      <BottomTabs isSuper={isSuperAdmin(me)} viewer={viewer} />
    </div>
  );
}
