"use client";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { AlertTriangle, Plus } from "lucide-react";
import clsx from "clsx";
import { z } from "zod";
import { useSession, useTyped } from "@/lib/api/hooks";
import { ButtonLink } from "@/components/ui/Button";
import { Money, SectionTitle } from "@/components/ui/Bits";
import { ErrorState } from "@/components/ui/States";
import { SearchBar } from "@/components/search/SearchBar";
import { OrderList } from "@/components/orders/OrderList";
import { Checklist } from "@/components/shell/Checklist";
import { VerificationBox } from "@/components/shell/OrgProfile";

type Stat = { label: string; value: ReactNode; href?: string; tone?: "green" | "amber" | "error" };

/** Flat stat strip from the design canvas: big numbers on hairlines. 2 columns on phones, 3 on tablets, one row on desktop. */
export function StatStrip({ stats }: { stats: Stat[] }) {
  return (
    <div className="grid grid-cols-2 border-t border-hairline md:grid-cols-3 nav:grid-cols-6">
      {stats.map((s, i) => {
        const inner = (
          <>
            <p className={clsx("num truncate text-[22px] font-extrabold leading-[30px] md:text-[26px] md:leading-[34px]", s.tone === "green" && "text-green", s.tone === "amber" && "text-[#B5701A]", s.tone === "error" && "text-error")}>{s.value}</p>
            <p className="text-[13px] leading-5 text-muted md:text-sm">{s.label}</p>
          </>
        );
        const cls = "flex min-w-0 flex-col justify-center border-b border-hairline py-3.5 pe-3";
        return s.href ? <Link key={i} href={s.href} className={clsx(cls, "hover:bg-paper")}>{inner}</Link> : <div key={i} className={cls}>{inner}</div>;
      })}
    </div>
  );
}

function StripSkeleton({ n }: { n: number }) {
  return (
    <div className="grid grid-cols-2 gap-4 border-y border-hairline py-4 md:grid-cols-3 nav:grid-cols-6">
      {Array.from({ length: n }, (_, i) => <div key={i} className="flex flex-1 flex-col gap-2"><div className="skeleton h-8 w-20" /><div className="skeleton h-3 w-28" /></div>)}
    </div>
  );
}

function Header({ title, actions }: { title: string; actions?: ReactNode }) {
  const org = useSession().data?.org;
  const t = useTranslations("dash");
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1">
        <p className="text-sm font-bold text-muted">{org?.name ?? ""}</p>
        <h1 className="text-[26px] font-extrabold leading-[34px] tracking-[-0.5px] desk:text-[30px]">{title || t("title")}</h1>
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

function Alert({ children, href, cta }: { children: ReactNode; href: string; cta: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] bg-chip-pending-bg px-4 py-3">
      <p className="flex items-center gap-2 text-sm font-bold text-chip-pending-fg"><AlertTriangle size={18} aria-hidden />{children}</p>
      <ButtonLink href={href} size="sm" variant="strong">{cta}</ButtonLink>
    </div>
  );
}

const N = z.number();
const SellerD = z.object({ inDelivery: N, deliveredToday: N, deliveredMonth: N, returnsPending: N, toReceiveDa: N, toPayDa: N, products: N,
  unitsOwn: N, unitsWarehouse: N, activeBookings: N, transfersPending: N, offersToReview: N,
  lowStock: z.array(z.object({ id: z.string(), name: z.string(), unit: z.string(), available: N })) });
const HostD = z.object({ published: N, drafts: N, surfaceM2: N, pallets: N, listedMonthlyDa: N, bookingsToReview: N, activeBookings: N, transfersIncoming: N, usedM2: N, feesDueDa: N, incomingRequests: N, toPrepare: N, pickupReady: N, pickupIncoming: N });
const CompanyD = z.object({ toAssign: N, inProgress: N, deliveredToday: N, returns: N, cashPendingDa: N, feesMonthDa: N, tariffs: N, lockedCodes: N });
export const CourierD = z.object({ offers: N, toPickUp: N, toDeliver: N, deliveredTotal: N, deliveredToday: N, earningsMonthDa: N, cashToHandDa: N });
const AdminD = z.object({ users: N, orgs: N, pending: N, products: N, spaces: N, ordersMonth: N, deliveredMonth: N, gmvMonthDa: N, openDisputes: N, openRequests: N, activeBookings: N });

const money = (n: number) => <Money da={n} className="font-extrabold" />;

export function SellerDashboard() {
  const t = useTranslations("dash");
  const ts = useTranslations("shipments");
  const q = useTyped("/dashboard/seller", SellerD, { refetchInterval: 30_000 });
  const d = q.data;
  return (
    <div className="flex flex-col gap-8">
      <Header title={t("sellerTitle")} actions={<ButtonLink href="/s/shipments/new" variant="strong"><Plus size={18} aria-hidden /> {ts("new")}</ButtonLink>} />
      {q.isPending ? <StripSkeleton n={6} /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : (
        <>
          <StatStrip stats={[
            { label: t("inDelivery"), value: d!.inDelivery, href: "/s/shipments" },
            { label: t("deliveredToday"), value: d!.deliveredToday, tone: "green" },
            { label: t("deliveredMonth"), value: d!.deliveredMonth },
            { label: t("toReceive"), value: money(d!.toReceiveDa), tone: "green", href: "/s/settlements" },
            { label: t("unitsOwn"), value: d!.unitsOwn, href: "/s/products" },
            { label: t("unitsWarehouse"), value: d!.unitsWarehouse, href: "/s/bookings" },
          ]} />
          {d!.returnsPending ? <Alert href="/s/shipments" cta={t("open")}>{t("returnsAlert", { n: d!.returnsPending })}</Alert> : null}
          {d!.offersToReview ? <Alert href="/s/requests" cta={t("open")}>{t("offersAlert", { n: d!.offersToReview })}</Alert> : null}
          {d!.products === 0 ? <Checklist kind="seller" embedded /> : null}
        </>
      )}
      <div className="grid gap-8 desk:grid-cols-[1fr_320px]">
        <section>
          <SectionTitle action={<Link href="/s/shipments" className="text-sm font-bold text-green">{t("seeAll")}</Link>}>{t("recentShipments")}</SectionTitle>
          <OrderList api="/seller/shipments?status=open" href={(o) => `/s/shipments/${o.id}`} empty={ts("emptyOpen")} cta={ts("new")} ctaHref="/s/shipments/new" showParcel />
        </section>
        <section>
          <SectionTitle>{t("lowStock")}</SectionTitle>
          {d?.lowStock.length ? (
            <ul className="flex flex-col border-t border-hairline">
              {d.lowStock.map((p) => (
                <li key={p.id} className="border-b border-hairline-soft">
                  <Link href={`/s/products/${p.id}`} className="flex justify-between gap-3 py-3 hover:bg-paper">
                    <span className="min-w-0 truncate text-[15px] font-bold">{p.name}</span>
                    <span className={clsx("num flex-none text-sm font-bold", p.available <= 0 ? "text-error" : "text-[#B5701A]")}>{p.available} {p.unit}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="border-t border-hairline py-4 text-sm text-muted">{t("stockOk")}</p>}
          <div className="mt-6 flex flex-col gap-2">
            <SectionTitle>{t("whereToStore")}</SectionTitle>
            <SearchBar size="md" />
          </div>
        </section>
      </div>
    </div>
  );
}

export function HostDashboard() {
  const t = useTranslations("dash");
  const q = useTyped("/dashboard/host", HostD, { refetchInterval: 30_000 });
  return (
    <div className="flex flex-col gap-8">
      <Header title={t("hostTitle")} actions={<ButtonLink href="/h/spaces/new" variant="strong"><Plus size={18} aria-hidden /> {t("addSpace")}</ButtonLink>} />
      {q.isPending ? <StripSkeleton n={4} /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : (
        <StatStrip stats={[
          { label: t("spacesPublished"), value: q.data.published, href: "/h/spaces" },
          { label: t("drafts"), value: q.data.drafts, href: "/h/spaces" },
          { label: t("surface"), value: <>{q.data.surfaceM2} m²</> },
          { label: t("pallets"), value: q.data.pallets },
          { label: t("bookingsToReview"), value: q.data.bookingsToReview, tone: q.data.bookingsToReview ? "amber" : undefined, href: "/h/bookings" },
          { label: t("activeBookings"), value: q.data.activeBookings, href: "/h/bookings" },
          { label: t("usedM2"), value: <>{q.data.usedM2} m²</> },
          { label: t("transfersIncoming"), value: q.data.transfersIncoming, tone: q.data.transfersIncoming ? "amber" : undefined, href: "/h/transfers" },
          { label: t("pickupReady"), value: q.data.pickupReady, tone: q.data.pickupReady ? "amber" : undefined, href: "/h/pickup" },
          { label: t("pickupIncoming"), value: q.data.pickupIncoming, href: "/h/pickup" },
          { label: t("toPrepare"), value: q.data.toPrepare, tone: q.data.toPrepare ? "amber" : undefined, href: "/h/orders" },
          { label: t("feesDue"), value: money(q.data.feesDueDa), href: "/h/settlements" },
        ]} />
      )}
      {q.data?.incomingRequests ? <Alert href="/h/requests" cta={t("open")}>{t("requestsAlert", { n: q.data.incomingRequests })}</Alert> : null}
      {q.data && q.data.published === 0 ? <Checklist kind="host" embedded /> : <VerificationBox />}
    </div>
  );
}

export function CompanyStats() {
  const t = useTranslations("dash");
  const q = useTyped("/dashboard/company", CompanyD, { refetchInterval: 20_000 });
  if (q.isPending) return <StripSkeleton n={6} />;
  if (q.isError) return <ErrorState onRetry={() => q.refetch()} />;
  const d = q.data;
  return (
    <div className="flex flex-col gap-4">
      <StatStrip stats={[
        { label: t("toAssign"), value: d.toAssign, tone: d.toAssign ? "amber" : undefined },
        { label: t("inProgress"), value: d.inProgress },
        { label: t("deliveredToday"), value: d.deliveredToday, tone: "green" },
        { label: t("returns"), value: d.returns, tone: d.returns ? "error" : undefined },
        { label: t("cashPending"), value: money(d.cashPendingDa), href: "/c/cash" },
        { label: t("feesMonth"), value: money(d.feesMonthDa) },
      ]} />
      {d.tariffs === 0 ? <Alert href="/c/tariffs" cta={t("setTariffs")}>{t("noTariffs")}</Alert> : null}
      {d.lockedCodes ? <Alert href="/c" cta={t("open")}>{t("lockedCodes", { n: d.lockedCodes })}</Alert> : null}
    </div>
  );
}

export function CourierStats() {
  const t = useTranslations("dash");
  const q = useTyped("/dashboard/courier", CourierD, { refetchInterval: 15_000 });
  if (q.isPending) return <StripSkeleton n={6} />;
  if (q.isError) return <ErrorState onRetry={() => q.refetch()} />;
  const d = q.data;
  return (
    <StatStrip stats={[
      { label: t("offers"), value: d.offers, tone: d.offers ? "amber" : undefined },
      { label: t("toPickUp"), value: d.toPickUp },
      { label: t("toDeliver"), value: d.toDeliver },
      { label: t("deliveredToday"), value: d.deliveredToday, tone: "green" },
      { label: t("earningsMonth"), value: money(d.earningsMonthDa), tone: "green" },
      { label: t("cashToHand"), value: money(d.cashToHandDa), href: "/k/cash" },
    ]} />
  );
}

export function AdminStats() {
  const t = useTranslations("dash");
  const q = useTyped("/dashboard/admin", AdminD, { refetchInterval: 30_000 });
  if (q.isPending) return <StripSkeleton n={6} />;
  if (q.isError) return <ErrorState onRetry={() => q.refetch()} />;
  const d = q.data;
  return (
    <StatStrip stats={[
      { label: t("pendingVerif"), value: d.pending, tone: d.pending ? "amber" : undefined },
      { label: t("users"), value: d.users, href: "/a/users" },
      { label: t("orgs"), value: d.orgs },
      { label: t("listings"), value: d.products + d.spaces },
      { label: t("ordersMonth"), value: d.ordersMonth },
      { label: t("gmvMonth"), value: money(d.gmvMonthDa), tone: "green" },
      { label: t("openDisputes"), value: d.openDisputes, tone: d.openDisputes ? "error" : undefined, href: "/a/disputes" },
      { label: t("openRequestsAll"), value: d.openRequests },
      { label: t("activeBookings"), value: d.activeBookings },
    ]} />
  );
}
