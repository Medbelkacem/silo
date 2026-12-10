"use client";
import { useLocale, useTranslations } from "next-intl";
import { Chip } from "@/components/ui/Chip";
import { Button } from "@/components/ui/Button";
import { ErrorText, Notice, Rows } from "@/components/ui/Bits";
import { PageHeader } from "@/components/ui/States";
import { useAction, useSession } from "@/lib/api/hooks";
import { wilayaName } from "@/lib/ref/wilayas";

export function VerificationBox() {
  const t = useTranslations("verify");
  const org = useSession().data?.org;
  const act = useAction();
  if (!org || org.verification === "VERIFIED") return null;
  if (org.verification === "PENDING") return <Notice tone="transit">{t("requested")}</Notice>;
  return (
    <div className="flex flex-col items-start gap-3">
      <Notice>{t("unverifiedNote")}</Notice>
      <ErrorText error={act.error} />
      <Button variant="strong" disabled={act.isPending} onClick={() => act.mutate({ path: "/orgs/current/verification-request" })}>{t("request")}</Button>
    </div>
  );
}

/** Organization profile + verification status and request. */
export function OrgProfile() {
  const t = useTranslations();
  const locale = useLocale();
  const s = useSession().data;
  const org = s?.org;
  if (!org) return null;
  const roles = [org.isBuyer && "buyer", org.isSeller && "seller", org.isHost && "host", org.isCompany && "company"].filter(Boolean) as string[];
  const tone = org.verification === "VERIFIED" ? "delivered" : org.verification === "PENDING" ? "pending" : org.verification === "REJECTED" ? "failed" : "neutral";
  return (
    <div className="flex max-w-[720px] flex-col gap-6">
      <PageHeader title={org.name} actions={<Chip tone={tone}>{t(`checklist.status.${org.verification}`)}</Chip>} />
      <Rows rows={[
        [t("auth.orgWilaya"), wilayaName(org.wilaya, locale)],
        [t("admin.roles"), <span key="r" className="flex flex-wrap justify-end gap-2">{roles.map((r) => <Chip key={r}>{t(`roles.${r}`)}</Chip>)}</span>],
        [t("auth.yourName"), s.user.name],
        [t("auth.email"), <span key="e" dir="ltr">{s.user.email}</span>],
      ]} />
      <VerificationBox />
    </div>
  );
}
