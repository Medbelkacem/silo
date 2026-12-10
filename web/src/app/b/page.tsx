"use client";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { SearchBar } from "@/components/search/SearchBar";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/ui/States";
import { useList } from "@/lib/api/hooks";

function Section({ title, api, href, emptyId }: { title: string; api: string; href: string; emptyId: string }) {
  const t = useTranslations(`pages.${emptyId}`);
  const q = useList(api);
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-bold uppercase tracking-[.5px] text-muted">{title}</h2>
        {q.data?.items.length ? <Link href={href} className="text-sm font-bold text-green">{q.data.total}</Link> : null}
      </div>
      {q.isPending ? <ListSkeleton rows={2} /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data.items.length === 0 ? (
        <EmptyState text={t("empty")} cta={t("cta")} href={emptyId === "b.requests" ? "/b/requests/new" : emptyId === "b.bookings" ? "/search?tab=spaces" : "/search"} />
      ) : (
        <Link href={href} className="border-y border-hairline py-4 text-[15px] font-bold">{q.data.total}</Link>
      )}
    </section>
  );
}

export default function BuyerHome() {
  const t = useTranslations("buyerHome");
  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-col gap-4">
        <h1 className="text-[26px] font-extrabold leading-[34px] tracking-[-0.5px] desk:text-[30px]">{t("title")}</h1>
        <SearchBar />
      </div>
      <div className="grid gap-10 desk:grid-cols-3 desk:gap-8">
        <Section title={t("openRequests")} api="/buyer/requests" href="/b/requests" emptyId="b.requests" />
        <Section title={t("recentOrders")} api="/buyer/orders" href="/b/orders" emptyId="b.orders" />
        <Section title={t("activeBookings")} api="/buyer/bookings" href="/b/bookings" emptyId="b.bookings" />
      </div>
    </div>
  );
}
