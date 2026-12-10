"use client";
import { useLocale, useTranslations } from "next-intl";
import { z } from "zod";
import { useTyped } from "@/lib/api/hooks";
import { ListScreen } from "@/components/orders/OrderList";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/ui/States";
import { formatPhone } from "@/lib/format";
import { wilayaName } from "@/lib/ref/wilayas";

const Customers = z.object({ items: z.array(z.object({ id: z.string(), name: z.string(), phone: z.string(), wilaya: z.number(), commune: z.string(), address: z.string(), orders: z.number() })) });

export default function Page() {
  const t = useTranslations("customers");
  const ts = useTranslations("shipments");
  const locale = useLocale();
  const q = useTyped("/seller/customers", Customers);
  return (
    <ListScreen title={t("title")}>
      {q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data.items.length === 0 ? (
        <EmptyState text={t("empty")} cta={ts("new")} href="/s/shipments/new" />
      ) : (
        <ul className="flex flex-col border-t border-hairline">
          {q.data.items.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 border-b border-hairline-soft py-3.5">
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="text-[15px] font-bold">{c.name}</p>
                <p className="truncate text-sm text-muted">{c.address}, {c.commune}, {wilayaName(c.wilaya, locale)}</p>
              </div>
              <div className="flex flex-col items-end gap-0.5">
                <a href={`tel:${c.phone}`} className="num text-sm font-bold text-green">{formatPhone(c.phone)}</a>
                <span className="text-xs text-muted">{t("orders", { n: c.orders })}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </ListScreen>
  );
}
