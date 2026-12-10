"use client";
import Link from "next/link";
import { useLocale } from "next-intl";
import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { z } from "zod";
import { useTyped } from "@/lib/api/hooks";
import { Order } from "@/lib/api/types";
import { Money, StatusChip, fmtDate } from "@/components/ui/Bits";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/ui/States";
import { wilayaName } from "@/lib/ref/wilayas";

const OrderPage = z.object({ items: z.array(Order), total: z.number() });

export function OrderList({ api, href, empty, cta, ctaHref, showParcel }: {
  api: string; href: (o: Order) => string; empty: string; cta?: string; ctaHref?: string; showParcel?: boolean;
}) {
  const locale = useLocale();
  const q = useTyped(api, OrderPage, { refetchInterval: 20_000 });
  if (q.isPending) return <ListSkeleton />;
  if (q.isError) return <ErrorState onRetry={() => q.refetch()} />;
  if (q.data.items.length === 0) return <EmptyState text={empty} cta={cta} href={ctaHref} />;
  return (
    <ul className="flex flex-col border-t border-hairline">
      {q.data.items.map((o) => (
        <li key={o.id} className="border-b border-hairline-soft">
          <Link href={href(o)} className="flex items-center gap-3 py-3.5 hover:bg-paper">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="num text-sm font-bold">{showParcel && o.parcel ? o.parcel.trackingCode : o.number}</span>
                {showParcel && o.parcel ? <StatusChip kind="parcel" status={o.parcel.status} /> : <StatusChip kind="order" status={o.status} />}
              </div>
              <p className="truncate text-[15px] font-bold">{o.items.map((i) => `${i.name} × ${i.qty}`).join(", ")}</p>
              <p className="truncate text-sm text-muted">
                {(o.recipientName ? o.recipientName + " · " : "") + `${o.commune}, ${wilayaName(o.wilaya, locale)}`} · {fmtDate(o.createdAt, locale)}
              </p>
            </div>
            <Money da={o.codDa ?? o.goodsTotalDa} className="text-sm" />
            <ChevronRight size={18} className="flex-none text-faint rtl:rotate-180" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function ListScreen({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[26px] font-extrabold leading-[34px] tracking-[-0.5px] desk:text-[30px]">{title}</h1>
        {actions}
      </div>
      {children}
    </div>
  );
}
