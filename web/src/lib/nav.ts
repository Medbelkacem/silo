import type { LucideIcon } from "lucide-react";
import {
  Banknote, Boxes, ClipboardList, FolderTree, Home, Package, ScanLine, ScrollText, Search, ShieldCheck, Store, Tag, Truck,
  Users, Warehouse,
} from "lucide-react";
import type { Session } from "@/lib/api/types";

export type Area = "b" | "s" | "h" | "c" | "k" | "a";
export type NavItem = { id: string; href: string; icon: LucideIcon; primary?: boolean };

export const AREA_ORDER: Area[] = ["b", "s", "h", "c", "k", "a"];

export const NAV: Record<Area, NavItem[]> = {
  b: [
    { id: "b.home", href: "/b", icon: Search, primary: true },
    { id: "b.orders", href: "/b/orders", icon: Package, primary: true },
    { id: "b.customers", href: "/b/customers", icon: Users, primary: true },
  ],
  s: [
    { id: "s.home", href: "/s", icon: Home, primary: true },
    { id: "s.products", href: "/s/products", icon: Boxes, primary: true },
    { id: "s.orders", href: "/s/orders", icon: Package, primary: true },
    { id: "s.profile", href: "/s/profile", icon: Store, primary: true },
  ],
  h: [
    { id: "h.home", href: "/h", icon: Home, primary: true },
    { id: "h.spaces", href: "/h/spaces", icon: Warehouse, primary: true },
    { id: "h.profile", href: "/h/profile", icon: Store, primary: true },
  ],
  c: [
    { id: "c.home", href: "/c", icon: Truck, primary: true },
    { id: "c.couriers", href: "/c/couriers", icon: Users, primary: true },
    { id: "c.tariffs", href: "/c/tariffs", icon: Tag, primary: true },
    { id: "c.cash", href: "/c/cash", icon: Banknote, primary: true },
    { id: "c.profile", href: "/c/profile", icon: Store },
  ],
  k: [
    { id: "k.home", href: "/k", icon: ClipboardList, primary: true },
    { id: "k.scan", href: "/k/scan", icon: ScanLine, primary: true },
    { id: "k.cash", href: "/k/cash", icon: Banknote, primary: true },
  ],
  a: [
    { id: "a.home", href: "/a", icon: ShieldCheck, primary: true },
    { id: "a.users", href: "/a/users", icon: Users, primary: true },
    { id: "a.audit", href: "/a/audit", icon: ScrollText, primary: true },
    { id: "a.categories", href: "/a/categories", icon: FolderTree, primary: true },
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
