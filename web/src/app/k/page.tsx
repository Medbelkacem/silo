"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { CloudCheck } from "lucide-react";
import { Segmented } from "@/components/ui/Segmented";
import { EmptyState, ErrorState, ListSkeleton, PageHeader } from "@/components/ui/States";
import { useList } from "@/lib/api/hooks";

type Tab = "take" | "deliver" | "returns";

export default function Missions() {
  const t = useTranslations("courier");
  const tn = useTranslations("nav");
  const [tab, setTab] = useState<Tab>("take");
  const q = useList(`/courier/missions?tab=${tab}`);
  const empty = { take: t("emptyTake"), deliver: t("emptyDeliver"), returns: t("emptyReturns") }[tab];
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title={tn("k.home")} actions={<span className="flex items-center gap-1.5 text-sm font-bold text-success"><CloudCheck size={18} aria-hidden />{t("syncOk")}</span>} />
      <Segmented label={tn("k.home")} value={tab} onChange={setTab} options={[
        { value: "take", label: t("tabTake") },
        { value: "deliver", label: t("tabDeliver") },
        { value: "returns", label: t("tabReturns") },
      ]} />
      {q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data.items.length === 0 ? (
        <EmptyState text={empty} cta={tab === "deliver" ? t("scanTitle") : undefined} href={tab === "deliver" ? "/k/scan" : undefined} />
      ) : null}
    </div>
  );
}
