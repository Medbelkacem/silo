"use client";
import { useLocale, useTranslations } from "next-intl";
import { z } from "zod";
import { useAction, useTyped } from "@/lib/api/hooks";
import { Organization } from "@/lib/api/types";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { ErrorText, fmtDate } from "@/components/ui/Bits";
import { EmptyState, ErrorState, ListSkeleton, PageHeader } from "@/components/ui/States";
import { wilayaName } from "@/lib/ref/wilayas";
import { AdminStats } from "@/components/dashboard/Dashboards";

const Orgs = z.object({ items: z.array(Organization) });

export default function Verifications() {
  const t = useTranslations();
  const locale = useLocale();
  const q = useTyped("/admin/verifications", Orgs, { refetchInterval: 20_000 });
  const act = useAction();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("dash.adminTitle")} />
      <AdminStats />
      <h2 className="text-xs font-bold uppercase tracking-[.5px] text-muted">{t("pages.a.home.title")}</h2>
      <ErrorText error={act.error} />
      {q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data.items.length === 0 ? (
        <EmptyState text={t("admin.verifyEmpty")} cta={t("admin.audit")} href="/a/audit" />
      ) : (
        <ul className="flex flex-col border-t border-hairline">
          {q.data.items.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center gap-3 border-b border-hairline-soft py-3.5">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="text-[15px] font-bold">{o.name}</p>
                <p className="text-sm text-muted">{wilayaName(o.wilaya, locale)} · {fmtDate(o.createdAt, locale)}</p>
                <div className="flex flex-wrap gap-1.5">
                  {(["buyer", "seller", "host", "company"] as const).filter((r) => o[`is${r[0].toUpperCase()}${r.slice(1)}` as "isBuyer"]).map((r) => <Chip key={r}>{t(`roles.${r}`)}</Chip>)}
                </div>
              </div>
              <Button size="sm" disabled={act.isPending} onClick={() => act.mutate({ path: `/admin/orgs/${o.id}/verify` })}>{t("verify.verify")}</Button>
              <Button size="sm" variant="secondary" disabled={act.isPending} onClick={() => act.mutate({ path: `/admin/orgs/${o.id}/reject` })}>{t("verify.reject")}</Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
