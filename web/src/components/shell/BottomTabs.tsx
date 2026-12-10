"use client";
import Link from "next/link";
import clsx from "clsx";
import type { LucideIcon } from "lucide-react";

export type Tab = { key: string; label: string; icon: LucideIcon; active: boolean; href?: string; onClick?: () => void };

/** Bottom tab bar for phones and tablets (hidden from 1200px, where the sidebar takes over). */
export function BottomTabs({ tabs, label }: { tabs: Tab[]; label: string }) {
  return (
    <nav aria-label={label} className="fixed inset-x-0 bottom-0 z-30 border-t border-hairline bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur nav:hidden">
      <ul className="mx-auto flex h-[68px] max-w-[720px] items-stretch px-1 md:h-[72px]">
        {tabs.map((tab) => {
          const body = (
            <>
              <span className={clsx("flex h-8 w-14 items-center justify-center rounded-full transition-colors", tab.active ? "bg-sand text-ink" : "text-faint")}>
                <tab.icon size={22} strokeWidth={2.2} aria-hidden />
              </span>
              <span className={clsx("max-w-full truncate px-1 text-[11px] md:text-xs", tab.active ? "font-extrabold text-ink" : "font-semibold text-muted")}>{tab.label}</span>
            </>
          );
          const cls = "flex h-full w-full flex-col items-center justify-center gap-0.5 md:flex-row md:gap-2";
          return (
            <li key={tab.key} className="flex flex-1">
              {tab.href ? (
                <Link href={tab.href} aria-current={tab.active ? "page" : undefined} className={cls}>{body}</Link>
              ) : (
                <button type="button" onClick={tab.onClick} className={cls}>{body}</button>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
