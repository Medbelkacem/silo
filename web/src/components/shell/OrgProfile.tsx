"use client";
import { useLocale, useTranslations } from "next-intl";
import { Chip } from "@/components/ui/Chip";
import { PageHeader } from "@/components/ui/States";
import { useSession } from "@/lib/api/hooks";
import { wilayaName } from "@/lib/ref/wilayas";

/** Organization public profile + verification status. Document upload: milestone 2. */
export function OrgProfile() {
  const t = useTranslations();
  const locale = useLocale();
  const org = useSession().data?.org;
  if (!org) return null;
  const roles = [org.isBuyer && "buyer", org.isSeller && "seller", org.isHost && "host", org.isCompany && "company"].filter(Boolean) as string[];
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("pages.s.profile.title")} />
      <dl className="flex flex-col border-t border-hairline">
        {[
          [t("auth.orgName"), org.name],
          [t("auth.orgWilaya"), wilayaName(org.wilaya, locale)],
        ].map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 border-b border-hairline-soft py-3.5">
            <dt className="text-sm text-muted">{k}</dt>
            <dd className="text-[15px] font-bold">{v}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-4 border-b border-hairline-soft py-3.5">
          <dt className="text-sm text-muted">{t("checklist.verify")}</dt>
          <dd><Chip tone={org.verification === "VERIFIED" ? "delivered" : org.verification === "PENDING" ? "pending" : org.verification === "REJECTED" ? "failed" : "neutral"}>{t(`checklist.status.${org.verification}`)}</Chip></dd>
        </div>
        <div className="flex flex-wrap justify-between gap-4 border-b border-hairline-soft py-3.5">
          <dt className="text-sm text-muted">{t("common.switchArea")}</dt>
          <dd className="flex flex-wrap gap-2">{roles.map((r) => <Chip key={r}>{t(`roles.${r}`)}</Chip>)}</dd>
        </div>
      </dl>
      <p className="text-[15px] text-muted">{t("checklist.verifyBody")}</p>
    </div>
  );
}
