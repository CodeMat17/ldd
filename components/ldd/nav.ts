import {
  LayoutDashboard,
  FileStack,
  CalendarClock,
  ClipboardCheck,
  History,
  Users,
  type LucideIcon,
} from "lucide-react";

/** superOnly: shown to super admins only (the audit trail). */
export type NavItem = { href: string; label: string; icon: LucideIcon; superOnly?: boolean };

export const NAV: NavItem[] = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/licences", label: "Licences", icon: FileStack },
  { href: "/renewals", label: "Renewals", icon: CalendarClock },
  { href: "/approvals", label: "Approvals", icon: ClipboardCheck },
  { href: "/activity", label: "Activity", icon: History, superOnly: true },
];

/** The main items this user may see. */
export function navFor(isSuper: boolean) {
  return NAV.filter((item) => isSuper || !item.superOnly);
}

/** Desktop sidebar only; on mobile these live in the account menu. */
export const ADMIN_NAV: NavItem[] = [{ href: "/staff", label: "Staff accounts", icon: Users }];

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}
