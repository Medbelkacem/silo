"use client";
import { useTranslations } from "next-intl";
import { ListScreen, OrderList } from "@/components/orders/OrderList";

export default function Page() {
  const t = useTranslations();
  return (
    <ListScreen title={t("pages.b.orders.title")}>
      <OrderList api="/buyer/orders" href={(o) => `/b/orders/${o.id}`} empty={t("orders.emptyBuyer")} cta={t("orders.searchCta")} ctaHref="/search" />
    </ListScreen>
  );
}
