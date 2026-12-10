import type { LucideIcon } from "lucide-react";
import {
  ArrowLeftRight, Banknote, MessageSquare, Bookmark, Boxes, CalendarCheck, ClipboardList, Flag, FolderTree, Home, Inbox, Megaphone, Package, Scale,
  ScanLine, ScrollText, Send, ShieldCheck, Store, Tag, Truck, Users, Wallet, Warehouse,
} from "lucide-react";
import type { Session } from "@/lib/api/types";

export type Area = "b" | "s" | "h" | "c" | "k" | "a";
export type NavItem = { id: string; href: string; icon: LucideIcon; primary?: boolean };

export const AREA_ORDER: Area[] = ["b", "s", "h", "c", "k", "a"];

export const NAV: Record<Area, NavItem[]> = {
  b: [
    { id: "b.home", href: "/b", icon: Home, primary: true },
    { id: "b.orders", href: "/b/orders", icon: Package, primary: true },
    { id: "b.requests", href: "/b/requests", icon: Megaphone, primary: true },
    { id: "b.bookings", href: "/b/bookings", icon: Warehouse, primary: true },
    { id: "b.customers", href: "/b/customers", icon: Users },
    { id: "b.saved", href: "/b/saved", icon: Bookmark },
    { id: "b.settlements", href: "/b/settlements", icon: Wallet },
  ],
  s: [
    { id: "s.home", href: "/s", icon: Home, primary: true },
    { id: "s.products", href: "/s/products", icon: Boxes, primary: true },
    { id: "s.orders", href: "/s/orders", icon: Package, primary: true },
    { id: "s.requests", href: "/s/requests", icon: Inbox, primary: true },
    { id: "s.offers", href: "/s/offers", icon: Send },
    { id: "s.bookings", href: "/s/bookings", icon: Warehouse },
    { id: "s.transfers", href: "/s/transfers", icon: ArrowLeftRight },
    { id: "s.settlements", href: "/s/settlements", icon: Wallet },
    { id: "s.profile", href: "/s/profile", icon: Store },
  ],
  h: [
    { id: "h.home", href: "/h", icon: Home, primary: true },
    { id: "h.spaces", href: "/h/spaces", icon: Warehouse, primary: true },
    { id: "h.bookings", href: "/h/bookings", icon: CalendarCheck, primary: true },
    { id: "h.transfers", href: "/h/transfers", icon: ArrowLeftRight, primary: true },
    { id: "h.orders", href: "/h/orders", icon: ClipboardList },
    { id: "h.requests", href: "/h/requests", icon: Inbox },
    { id: "h.offers", href: "/h/offers", icon: Send },
    { id: "h.settlements", href: "/h/settlements", icon: Wallet },
    { id: "h.profile", href: "/h/profile", icon: Store },
  ],
  c: [
    { id: "c.home", href: "/c", icon: Truck, primary: true },
    { id: "c.couriers", href: "/c/couriers", icon: Users, primary: true },
    { id: "c.tariffs", href: "/c/tariffs", icon: Tag, primary: true },
    { id: "c.cash", href: "/c/cash", icon: Banknote, primary: true },
    { id: "c.settlements", href: "/c/settlements", icon: Wallet },
    { id: "c.profile", href: "/c/profile", icon: Store },
  ],
  k: [
    { id: "k.home", href: "/k", icon: ClipboardList, primary: true },
    { id: "k.scan", href: "/k/scan", icon: ScanLine, primary: true },
    { id: "k.cash", href: "/k/cash", icon: Banknote, primary: true },
  ],
  a: [
    { id: "a.home", href: "/a", icon: ShieldCheck, primary: true },
    { id: "a.listings", href: "/a/listings", icon: Flag, primary: true },
    { id: "a.disputes", href: "/a/disputes", icon: Scale, primary: true },
    { id: "a.users", href: "/a/users", icon: Users, primary: true },
    { id: "a.categories", href: "/a/categories", icon: FolderTree },
    { id: "a.audit", href: "/a/audit", icon: ScrollText },
    { id: "a.sms", href: "/a/sms", icon: MessageSquare },
  ],
};

/** Which role flag an area needs. */
export const AREA_ROLE: Record<Area, "buyer" | "seller" | "host" | "company" | "courier" | "admin"> = {
  b: "buyer", s: "seller", h: "host", c: "company", k: "courier", a: "admin",
};

export function hasArea(session: Session | null | undefined, area: Area): boolean {
  if (!session) return false;
  const o = session.org;
  switch (area) {
    case "b": return !!o?.isBuyer;
    case "s": return !!o?.isSeller;
    case "h": return !!o?.isHost;
    case "c": return !!o?.isCompany;
    case "k": return session.user.isCourier;
    case "a": return session.user.isAdmin;
  }
}

export function areasOf(session: Session | null | undefined): Area[] {
  return AREA_ORDER.filter((a) => hasArea(session, a));
}

export function homeFor(session: Session | null | undefined): string {
  if (!session) return "/login";
  const first = areasOf(session)[0];
  return first ? `/${first}` : "/k";
}

/** Lists rendered by the generic list page: API path and the CTA target. */
export const LISTS: Record<string, { api: string; cta?: string }> = {
  "a.users": { api: "/admin/users", cta: "/a/audit" },
};
