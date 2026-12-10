"use client";
import { useTranslations } from "next-intl";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/Button";

export function BackLink({ href }: { href: string }) {
  const t = useTranslations("common");
  return (
    <Link href={href} className="inline-flex h-9 items-center gap-1.5 self-start text-sm font-bold text-muted hover:text-ink">
      <ArrowLeft size={18} strokeWidth={2.2} className="rtl:rotate-180" aria-hidden /> {t("back")}
    </Link>
  );
}

export function NotFound({ back }: { back: string }) {
  const t = useTranslations("common");
  return (
    <div className="flex max-w-[560px] flex-col items-start gap-4 py-6">
      <h1 className="text-[26px] font-extrabold tracking-[-0.5px]">{t("notFoundTitle")}</h1>
      <p className="text-[15px] text-muted">{t("notFoundBody")}</p>
      <ButtonLink href={back} variant="secondary">{t("back")}</ButtonLink>
    </div>
  );
}
