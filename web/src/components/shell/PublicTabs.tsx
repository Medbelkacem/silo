"use client";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { Home, LayoutDashboard, LogIn, Search, UserPlus } from "lucide-react";
import { useSession } from "@/lib/api/hooks";
import { homeFor } from "@/lib/nav";
import { BottomTabs } from "./BottomTabs";

export function PublicTabs() {
  const t = useTranslations("common");
  const ts = useTranslations("search");
  const td = useTranslations("dash");
  const path = usePathname();
  const s = useSession().data;
  const tabs = [
    { key: "home", href: "/", icon: Home, label: t("home"), active: path === "/" },
    { key: "search", href: "/search", icon: Search, label: ts("submit"), active: path.startsWith("/search") || path.startsWith("/products") || path.startsWith("/spaces") },
    ...(s
      ? [{ key: "space", href: homeFor(s), icon: LayoutDashboard, label: td("title"), active: false }]
      : [
          { key: "login", href: "/login", icon: LogIn, label: t("signIn"), active: path === "/login" },
          { key: "signup", href: "/signup", icon: UserPlus, label: t("signUp"), active: path === "/signup" },
        ]),
  ];
  return <BottomTabs tabs={tabs} label={t("menu")} />;
}
