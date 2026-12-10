"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import clsx from "clsx";
import { LogOut, Menu, Trash2 } from "lucide-react";
import { Logo, LogoMark } from "@/components/ui/Logo";
import { Sheet } from "@/components/ui/Sheet";
import { Select } from "@/components/ui/Field";
import { IconButton } from "@/components/ui/Button";
import { ListSkeleton } from "@/components/ui/States";
import { useSession, useLogout } from "@/lib/api/hooks";
import { NAV, areasOf, hasArea, type Area } from "@/lib/nav";
import { AreaGuard } from "./AreaGuard";
import { LocaleSwitch } from "./LocaleSwitch";

const MOCKING = process.env.NEXT_PUBLIC_API_MOCKING === "enabled";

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
  const qc = useQueryClient();

  useEffect(() => {
    if (session.data === null) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [session.data, pathname, router]);

  const items = NAV[area];
  const primary = items.filter((i) => i.primary);
  const secondary = items.filter((i) => !i.primary);
  const areas = areasOf(session.data);
  const org = session.data?.org;

  const clearMock = async () => {
    const { resetDb } = await import("@/mocks/db");
    resetDb();
    qc.clear();
    router.push("/");
  };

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
      {MOCKING ? (
        <button
          type="button"
          onClick={clearMock}
          className="flex h-11 items-center gap-2 rounded-[12px] px-3.5 text-sm font-bold text-muted hover:bg-sand"
        >
          <Trash2 size={20} strokeWidth={2.2} aria-hidden /> {t("common.devClearMock")}
        </button>
      ) : null}
      <button type="button" onClick={() => logout.mutate()} className="flex h-11 items-center gap-2 rounded-[12px] px-3.5 text-sm font-bold text-error hover:bg-sand">
        <LogOut size={20} strokeWidth={2.2} aria-hidden /> {t("common.signOut")}
      </button>
    </div>
  );

  return (
    <div className="flex min-h-dvh flex-col desk:flex-row">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-[232px] flex-none flex-col gap-1 border-e border-hairline px-4 py-6 desk:flex">
        <Link href="/" className="px-2.5 pb-2"><Logo size={36} /></Link>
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
            {MOCKING ? (
              <IconButton label={t("common.devClearMock")} className="bg-transparent" onClick={clearMock}><Trash2 size={18} strokeWidth={2.2} /></IconButton>
            ) : null}
            <IconButton label={t("common.signOut")} className="bg-transparent text-error" onClick={() => logout.mutate()}><LogOut size={18} strokeWidth={2.2} /></IconButton>
          </div>
        </div>
      </aside>

      {/* Phone top bar */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-hairline bg-white px-4 desk:hidden">
        <Link href="/" className="flex items-center gap-2" aria-label="Silo">
          <LogoMark size={28} />
          <span className="text-sm font-bold text-muted">{t(`areas.${area}`)}</span>
        </Link>
        <button type="button" onClick={() => setMoreOpen(true)} aria-label={t("common.menu")} className="inline-flex size-11 items-center justify-center rounded-full hover:bg-sand">
          <Menu size={22} strokeWidth={2.2} />
        </button>
      </header>

      <main className="mx-auto w-full max-w-[1180px] flex-1 px-4 pb-28 pt-5 desk:px-8 desk:pb-10 desk:pt-7">
        {session.isPending ? <ListSkeleton /> : session.data ? <AreaGuard area={area} session={session.data} allowed={hasArea(session.data, area)}>{children}</AreaGuard> : null}
      </main>

      {/* Phone bottom nav */}
      <nav aria-label={t("common.menu")} className="fixed inset-x-0 bottom-0 z-20 flex h-[72px] border-t border-hairline bg-white pb-[env(safe-area-inset-bottom)] desk:hidden">
        {primary.map((i) => {
          const active = isActive(pathname, i.href, area);
          return (
            <Link key={i.id} href={i.href} aria-current={active ? "page" : undefined} className={clsx("flex flex-1 flex-col items-center justify-center gap-1", active ? "text-ink" : "text-faint")}>
              <i.icon size={24} strokeWidth={2.2} aria-hidden />
              <span className={clsx("max-w-full truncate px-1 text-xs", active ? "font-extrabold" : "font-semibold")}>{t(`nav.${i.id}`)}</span>
            </Link>
          );
        })}
        {secondary.length ? (
          <button type="button" onClick={() => setMoreOpen(true)} className={clsx("flex flex-1 flex-col items-center justify-center gap-1", secondary.some((i) => isActive(pathname, i.href, area)) ? "text-ink" : "text-faint")}>
            <Menu size={24} strokeWidth={2.2} aria-hidden />
            <span className="text-xs font-semibold">{t("common.more")}</span>
          </button>
        ) : null}
      </nav>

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
