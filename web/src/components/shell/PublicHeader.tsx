"use client";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Logo } from "@/components/ui/Logo";
import { ButtonLink } from "@/components/ui/Button";
import { useSession } from "@/lib/api/hooks";
import { homeFor } from "@/lib/nav";
import { LocaleSwitch } from "./LocaleSwitch";

export function PublicHeader() {
  const t = useTranslations("common");
  const session = useSession();
  return (
    <header className="border-b border-hairline bg-white">
      <div className="mx-auto flex h-16 max-w-[1180px] items-center justify-between gap-3 px-4 md:px-6 nav:px-8">
        <Link href="/" aria-label="Silo"><Logo size={32} /></Link>
        <div className="flex items-center gap-1 desk:gap-2">
          <LocaleSwitch label="desktop" />
          {session.data ? (
            <span className="hidden md:block"><ButtonLink href={homeFor(session.data)} variant="strong" size="sm">{session.data.org?.name ?? t("continue")}</ButtonLink></span>
          ) : (
            <>
              <span className="hidden md:block"><ButtonLink href="/login" variant="ghost" size="sm">{t("signIn")}</ButtonLink></span>
              <span className="hidden md:block"><ButtonLink href="/signup" variant="strong" size="sm">{t("signUp")}</ButtonLink></span>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
