"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { ListScreen, OrderList } from "@/components/orders/OrderList";
import { Segmented } from "@/components/ui/Segmented";
import { CompanyStats } from "@/components/dashboard/Dashboards";

export default function Dispatch() {
  const t = useTranslations("company");
  const [tab, setTab] = useState<"open" | "all">("open");
  return (
    <ListScreen title={t("dispatch")}>
      <CompanyStats />
      <Segmented label={t("dispatch")} value={tab} onChange={setTab} options={[{ value: "open", label: t("open") }, { value: "all", label: t("all") }]} />
      <OrderList key={tab} api={`/company/parcels${tab === "open" ? "?status=open" : ""}`} showParcel href={(o) => `/c/parcels/${o.parcel?.id}`}
        empty={t("emptyDispatch")} cta={t("tariffsCta")} ctaHref="/c/tariffs" />
    </ListScreen>
  );
}
