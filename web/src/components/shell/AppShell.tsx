"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import clsx from "clsx";
import { LogOut, Menu } from "lucide-react";
import { Logo, LogoMark } from "@/components/ui/Logo";
import { Sheet } from "@/components/ui/Sheet";
import { Select } from "@/components/ui/Field";
import { IconButton } from "@/components/ui/Button";
import { ListSkeleton } from "@/components/ui/States";
import { useSession, useLogout } from "@/lib/api/hooks";
import { NAV, areasOf, hasArea, type Area } from "@/lib/nav";
import { AreaGuard } from "./AreaGuard";
import { BottomTabs } from "./BottomTabs";
import { NotificationsBell } from "@/components/records/Records";
import { LocaleSwitch } from "./LocaleSwitch";

function isActive(pathname: string, href: string, area: Area) {
  return href === `/${area}` ? pathname === href : pathname === href || pathname.startsWith(href + "/");
}

export function AppShell({ area, children }: { area: Area; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const session = useSession();
  const t = useTranslations();
  const [moreOpen, setMoreOpen] = useState(false);
  const logout = useLogout();

  useEffect(() => {
    if (session.data === null) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [session.data, pathname, router]);

  const items = NAV[area];
  const primary = items.filter((i) => i.primary);
  const secondary = items.filter((i) => !i.primary);
  const areas = areasOf(session.data);
  const org = session.data?.org;

  const accountMenu = (
    <div className="flex flex-col gap-1">
      {areas.length > 1 ? (
        <div className="flex flex-col gap-1 border-b border-hairline pb-3">
          <p className="px-3.5 pb-1 text-xs font-bold uppercase tracking-[.5px] text-muted">{t("common.switchArea")}</p>
          {areas.map((a) => (
            <Link key={a} href={`/${a}`} onClick={() => setMoreOpen(false)} className={clsx("flex h-11 items-center rounded-[12px] px-3.5 text-[15px]", a === area ? "bg-sand font-extrabold" : "font-semibold text-muted hover:bg-sand")}>
              {t(`areas.${a}`)}
            </Link>
          ))}
        </div>
      ) : null}
      <LocaleSwitch className="justify-start rounded-[12px] px-3.5" />
      <button type="button" onClick={() => logout.mutate()} className="flex h-11 items-center gap-2 rounded-[12px] px-3.5 text-sm font-bold text-error hover:bg-sand">
        <LogOut size={20} strokeWidth={2.2} aria-hidden /> {t("common.signOut")}
      </button>
    </div>
  );

  return (
    <div className="flex min-h-dvh flex-col nav:flex-row">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-[232px] flex-none flex-col gap-1 border-e border-hairline px-4 py-6 nav:flex">
        <div className="flex items-center justify-between pb-2 ps-2.5"><Link href="/"><Logo size={36} /></Link>{session.data ? <NotificationsBell /> : null}</div>
        {areas.length > 1 ? (
          <div className="px-1 pb-4">
            <label htmlFor="area-switch" className="sr-only">{t("common.switchArea")}</label>
            <Select id="area-switch" value={area} onChange={(e) => router.push(`/${e.target.value}`)} className="h-11 text-sm font-bold">
              {areas.map((a) => <option key={a} value={a}>{t(`areas.${a}`)}</option>)}
            </Select>
          </div>
        ) : (
          <p className="px-3.5 pb-4 text-xs font-bold uppercase tracking-[.5px] text-muted">{t(`areas.${area}`)}</p>
        )}
        <nav className="flex flex-col gap-1" aria-label={t("common.menu")}>
          {items.map((i) => {
            const active = isActive(pathname, i.href, area);
            return (
              <Link key={i.id} href={i.href} aria-current={active ? "page" : undefined} className={clsx("flex h-11 items-center gap-3 rounded-[12px] px-3.5 text-[15px]", active ? "bg-sand font-extrabold text-ink" : "font-semibold text-muted hover:bg-sand")}>
                <i.icon size={20} strokeWidth={2.2} aria-hidden />
                {t(`nav.${i.id}`)}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto flex flex-col gap-2 border-t border-hairline pt-3">
          {org ? (
            <div className="flex items-center gap-2.5 px-2.5">
              <span className="flex size-9 flex-none items-center justify-center rounded-full bg-green text-[13px] font-extrabold text-paper">{initials(org.name)}</span>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold">{org.name}</p>
                <p className="truncate text-xs text-muted">{t(`checklist.status.${org.verification}`)}</p>
              </div>
            </div>
          ) : null}
          <div className="flex items-center gap-1">
            <LocaleSwitch className="flex-1 justify-start" />
            <IconButton label={t("common.signOut")} className="bg-transparent text-error" onClick={() => logout.mutate()}><LogOut size={18} strokeWidth={2.2} /></IconButton>
          </div>
        </div>
      </aside>

      {/* Phone top bar */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-hairline bg-white/95 px-4 backdrop-blur md:px-6 nav:hidden">
        <Link href="/" className="flex items-center gap-2" aria-label="Silo">
          <LogoMark size={28} />
          <span className="text-sm font-bold text-muted">{t(`areas.${area}`)}</span>
        </Link>
        <div className="flex items-center">
          {session.data ? <NotificationsBell /> : null}
          <button type="button" onClick={() => setMoreOpen(true)} aria-label={t("common.menu")} className="inline-flex size-11 items-center justify-center rounded-full hover:bg-sand">
            <Menu size={22} strokeWidth={2.2} />
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1180px] flex-1 px-4 pb-[calc(96px+env(safe-area-inset-bottom))] pt-5 md:px-6 md:pt-6 nav:px-8 nav:pb-10 nav:pt-7">
        {session.isPending ? <ListSkeleton /> : session.data ? <AreaGuard area={area} session={session.data} allowed={hasArea(session.data, area)}>{children}</AreaGuard> : null}
      </main>

      {/* Bottom tab bar: phones and tablets */}
      <BottomTabs
        label={t("common.menu")}
        tabs={[
          ...primary.map((i) => ({ key: i.id, href: i.href, icon: i.icon, label: t(`nav.${i.id}`), active: isActive(pathname, i.href, area) })),
          ...(secondary.length ? [{ key: "more", icon: Menu, label: t("common.more"), active: secondary.some((i) => isActive(pathname, i.href, area)), onClick: () => setMoreOpen(true) }] : []),
        ]}
      />

      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title={t(`areas.${area}`)}>
        <div className="flex flex-col gap-3">
          {secondary.length ? (
            <nav className="flex flex-col gap-1 border-b border-hairline pb-3">
              {secondary.map((i) => (
                <Link key={i.id} href={i.href} onClick={() => setMoreOpen(false)} className={clsx("flex h-11 items-center gap-3 rounded-[12px] px-3.5 text-[15px]", isActive(pathname, i.href, area) ? "bg-sand font-extrabold" : "font-semibold text-muted hover:bg-sand")}>
                  <i.icon size={20} strokeWidth={2.2} aria-hidden />
                  {t(`nav.${i.id}`)}
                </Link>
              ))}
            </nav>
          ) : null}
          {accountMenu}
        </div>
      </Sheet>
    </div>
  );
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
}
