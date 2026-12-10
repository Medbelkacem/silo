"use client";
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ButtonLink } from "@/components/ui/Button";
import type { Session } from "@/lib/api/types";
import { homeFor, type Area } from "@/lib/nav";

export function AreaGuard({ area, session, allowed, children }: { area: Area; session: Session; allowed: boolean; children: ReactNode }) {
  const t = useTranslations();
  if (allowed) return <>{children}</>;

  const box = (title: string, body: ReactNode, action?: ReactNode) => (
    <div className="flex max-w-[560px] flex-col items-start gap-4 py-6">
      <h1 className="text-[26px] font-extrabold leading-[34px] tracking-[-0.5px]">{title}</h1>
      <p className="text-[15px] leading-6 text-muted">{body}</p>
      {action}
    </div>
  );

  if (area === "a") return box(t("common.notFoundTitle"), t("guard.adminOnly"), <ButtonLink href="/" variant="secondary">{t("common.home")}</ButtonLink>);
  return box(t("guard.wrongAreaTitle"), t("guard.wrongAreaBody"), <ButtonLink href={homeFor(session)}>{t("guard.goHome")}</ButtonLink>);
}
