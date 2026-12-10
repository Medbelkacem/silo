"use client";
import { useTranslations } from "next-intl";
import { ListScreen, OrderList } from "@/components/orders/OrderList";

export default function Page() {
  const t = useTranslations();
  return (
    <ListScreen title={t("pages.s.orders.title")}>
      <OrderList api="/seller/orders" href={(o) => `/s/orders/${o.id}`} empty={t("orders.emptySeller")} cta={t("orders.productsCta")} ctaHref="/s/products" />
    </ListScreen>
  );
}
