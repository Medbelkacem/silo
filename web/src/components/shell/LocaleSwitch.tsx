"use client";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Languages } from "lucide-react";
import clsx from "clsx";
import { LOCALES, LOCALE_COOKIE, LOCALE_NAMES, type Locale } from "@/i18n/config";

/** Language menu (Français / العربية / English). The choice is kept in a cookie and the page re-renders server-side. */
export function LocaleSwitch({ label = "always", className }: { label?: "always" | "desktop" | "never"; className?: string }) {
  const locale = useLocale() as Locale;
  const t = useTranslations("common");
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <label className={clsx("relative inline-flex h-11 items-center gap-2 rounded-full px-3 text-sm font-bold text-ink hover:bg-sand", pending && "opacity-60", className)}>
      <Languages size={20} strokeWidth={2.2} aria-hidden />
      {label === "never" ? null : <span className={label === "desktop" ? "hidden desk:inline" : undefined} lang={locale}>{LOCALE_NAMES[locale]}</span>}
      <select
        aria-label={t("language")}
        value={locale}
        disabled={pending}
        onChange={(e) => {
          document.cookie = `${LOCALE_COOKIE}=${e.target.value}; path=/; max-age=31536000; samesite=lax`;
          start(() => router.refresh());
        }}
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        {LOCALES.map((l) => <option key={l} value={l} lang={l}>{LOCALE_NAMES[l]}</option>)}
      </select>
    </label>
  );
}
