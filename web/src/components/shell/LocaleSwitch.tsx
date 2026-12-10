"use client";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Languages } from "lucide-react";
import clsx from "clsx";
import { LOCALE_COOKIE } from "@/i18n/config";

export function LocaleSwitch({ label = "always", className }: { label?: "always" | "desktop" | "never"; className?: string }) {
  const locale = useLocale();
  const t = useTranslations("common");
  const router = useRouter();
  const [pending, start] = useTransition();
  const next = locale === "ar" ? "fr" : "ar";
  return (
    <button
      type="button"
      disabled={pending}
      lang={next}
      aria-label={`${t("language")} : ${t("switchTo")}`}
      onClick={() => {
        document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
        start(() => router.refresh());
      }}
      className={clsx("inline-flex h-11 items-center gap-2 rounded-full px-3 text-sm font-bold text-ink hover:bg-sand", className)}
    >
      <Languages size={20} strokeWidth={2.2} aria-hidden />
      {label === "never" ? null : <span className={label === "desktop" ? "hidden desk:inline" : undefined}>{t("switchTo")}</span>}
    </button>
  );
}
