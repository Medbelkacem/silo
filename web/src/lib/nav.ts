import type { LucideIcon } from "lucide-react";
import {
  ArrowLeftRight, Banknote, Bookmark, Boxes, ClipboardList, FolderTree, Flag, Home, Inbox, Megaphone,
  Package, Scale, ScanLine, ScrollText, Search, Send, ShieldCheck, ShoppingCart, Store, Tag, Truck,
  Users, Wallet, Warehouse,
} from "lucide-react";
import type { Session } from "@/lib/api/types";

export type Area = "b" | "s" | "h" | "c" | "k" | "a";
export type NavItem = { id: string; href: string; icon: LucideIcon; primary?: boolean };

export const AREA_ORDER: Area[] = ["b", "s", "h", "c", "k", "a"];

export const NAV: Record<Area, NavItem[]> = {
  b: [
    { id: "b.home", href: "/b", icon: Search, primary: true },
    { id: "b.requests", href: "/b/requests", icon: Megaphone, primary: true },
    { id: "b.orders", href: "/b/orders", icon: Package, primary: true },
    { id: "b.cart", href: "/b/cart", icon: ShoppingCart, primary: true },
    { id: "b.saved", href: "/b/saved", icon: Bookmark },
    { id: "b.bookings", href: "/b/bookings", icon: Warehouse },
    { id: "b.transfers", href: "/b/transfers", icon: ArrowLeftRight },
    { id: "b.customers", href: "/b/customers", icon: Users },
    { id: "b.settlements", href: "/b/settlements", icon: Wallet },
  ],
  s: [
    { id: "s.home", href: "/s", icon: Home, primary: true },
    { id: "s.products", href: "/s/products", icon: Boxes, primary: true },
    { id: "s.orders", href: "/s/orders", icon: Package, primary: true },
    { id: "s.requests", href: "/s/requests", icon: Inbox, primary: true },
    { id: "s.offers", href: "/s/offers", icon: Send },
    { id: "s.settlements", href: "/s/settlements", icon: Wallet },
    { id: "s.profile", href: "/s/profile", icon: Store },
  ],
  h: [
    { id: "h.home", href: "/h", icon: Home, primary: true },
    { id: "h.spaces", href: "/h/spaces", icon: Warehouse, primary: true },
    { id: "h.bookings", href: "/h/bookings", icon: Inbox, primary: true },
    { id: "h.transfers", href: "/h/transfers", icon: ArrowLeftRight, primary: true },
    { id: "h.orders", href: "/h/orders", icon: ClipboardList },
    { id: "h.settlements", href: "/h/settlements", icon: Wallet },
  ],
  c: [
    { id: "c.home", href: "/c", icon: Truck, primary: true },
    { id: "c.couriers", href: "/c/couriers", icon: Users, primary: true },
    { id: "c.tariffs", href: "/c/tariffs", icon: Tag, primary: true },
    { id: "c.cash", href: "/c/cash", icon: Banknote, primary: true },
    { id: "c.settlements", href: "/c/settlements", icon: Wallet },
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
    case "k": return session.memberships.some((m) => m.role === "COURIER");
    case "a": return session.user.isAdmin;
  }
}

export function areasOf(session: Session | null | undefined): Area[] {
  return AREA_ORDER.filter((a) => hasArea(session, a));
}

export function homeFor(session: Session | null | undefined): string {
  if (!session) return "/login";
  const first = areasOf(session)[0];
  if (first) return `/${first}`;
  // Courier without a company yet: their area explains how to get linked.
  return session.user.name ? "/k" : "/signup";
}

/** Lists rendered by the generic list page: API path and the CTA target. */
export const LISTS: Record<string, { api: string; cta?: string }> = {
  "b.saved": { api: "/buyer/saved-searches", cta: "/search" },
  "b.cart": { api: "/buyer/cart", cta: "/search" },
  "b.requests": { api: "/buyer/requests", cta: "/b/requests/new" },
  "b.orders": { api: "/buyer/orders", cta: "/search" },
  "b.bookings": { api: "/buyer/bookings", cta: "/search?tab=spaces" },
  "b.transfers": { api: "/buyer/transfers", cta: "/b/bookings" },
  "b.customers": { api: "/buyer/customers", cta: "/search" },
  "b.settlements": { api: "/buyer/settlements", cta: "/b/orders" },
  "s.products": { api: "/seller/products", cta: "/s/products/new" },
  "s.requests": { api: "/seller/incoming-requests", cta: "/s/products/new" },
  "s.offers": { api: "/seller/offers", cta: "/s/requests" },
  "s.orders": { api: "/seller/orders", cta: "/s/products" },
  "s.settlements": { api: "/seller/settlements", cta: "/s/orders" },
  "h.spaces": { api: "/host/spaces", cta: "/h/spaces/new" },
  "h.bookings": { api: "/host/booking-requests", cta: "/h/spaces" },
  "h.transfers": { api: "/host/incoming-transfers", cta: "/h/bookings" },
  "h.orders": { api: "/host/preparation", cta: "/h/transfers" },
  "h.settlements": { api: "/host/settlements", cta: "/h/bookings" },
  "c.home": { api: "/company/parcels", cta: "/c/tariffs" },
  "c.couriers": { api: "/company/couriers" },
  "c.tariffs": { api: "/company/tariffs" },
  "c.cash": { api: "/company/cash", cta: "/c" },
  "c.settlements": { api: "/company/settlements", cta: "/c" },
  "k.cash": { api: "/courier/cash", cta: "/k" },
  "a.home": { api: "/admin/verifications", cta: "/a/users" },
  "a.listings": { api: "/admin/listings", cta: "/a/audit" },
  "a.disputes": { api: "/admin/disputes", cta: "/a/audit" },
  "a.users": { api: "/admin/users", cta: "/a/audit" },
  "a.audit": { api: "/admin/audit", cta: "/a" },
};
