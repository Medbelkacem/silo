"use client";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { z } from "zod";
import { useAction, useSession, useTyped } from "@/lib/api/hooks";
import { Order, SellerProduct, SpaceDetail } from "@/lib/api/types";
import { BookingT, TransferT, list } from "@/lib/api/more";
import { Button, ButtonLink, IconButton } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Field, Input, Select } from "@/components/ui/Field";
import { ErrorText, Money, Notice, SectionTitle, fmtDate } from "@/components/ui/Bits";
import { EmptyState, ErrorState, ListSkeleton, PageHeader } from "@/components/ui/States";
import { QrLabel } from "@/components/orders/OrderView";
import { RateBox, DisputeBox } from "@/components/records/Records";
import { SPACE_TYPES, label } from "@/lib/ref/reference";
import { wilayaName } from "@/lib/ref/wilayas";

const TONE: Record<string, "pending" | "delivered" | "failed" | "neutral" | "transit"> = {
  REQUESTED: "pending", ACCEPTED: "transit", ACTIVE: "delivered", DECLINED: "failed", CANCELLED: "failed", ENDED: "neutral",
  CREATED: "pending", IN_TRANSIT: "transit", RECEIVED: "delivered",
};

export function StorageChip({ status }: { status: string }) {
  const t = useTranslations("storage.status");
  return <Chip tone={TONE[status] ?? "neutral"}>{t.has(status) ? t(status) : status}</Chip>;
}

/* ---------------------------------------------------------------- booking form on the space page */

export function BookSpace({ space }: { space: SpaceDetail }) {
  const t = useTranslations("storage");
  const tc = useTranslations("common");
  const router = useRouter();
  const s = useSession();
  const org = s.data?.org;
  const act = useAction({ onSuccess: () => router.push(org?.isSeller ? "/s/bookings" : "/b/bookings") });
  const [tomorrow] = useState(() => new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [f, setF] = useState({ surface: "", pallets: "", start: tomorrow, months: String(space.minTermMonths), message: "" });
  if (s.isPending) return null;
  if (!s.data || !(org?.isBuyer || org?.isSeller)) {
    return (
      <aside className="flex flex-col gap-3 rounded-[24px] border border-hairline p-5">
        <h2 className="text-lg font-extrabold">{t("book")}</h2>
        <p className="text-sm text-muted">{t("loginToBook")}</p>
        <ButtonLink href={`/login?next=/spaces/${space.id}`} variant="strong">{tc("signIn")}</ButtonLink>
      </aside>
    );
  }
  const share = f.surface && space.surfaceM2 ? Math.min(1, Number(f.surface) / space.surfaceM2) : f.pallets && space.palletPositions ? Math.min(1, Number(f.pallets) / space.palletPositions) : 1;
  const monthly = Math.round(space.pricePerMonthDa * share);
  return (
    <form className="flex flex-col gap-4 rounded-[24px] border border-hairline p-5" onSubmit={(e) => {
      e.preventDefault();
      act.mutate({ path: "/merchant/bookings", body: { spaceId: space.id, surfaceM2: f.surface ? Number(f.surface) : null, pallets: f.pallets ? Number(f.pallets) : null,
        startDate: f.start, months: Number(f.months), message: f.message.trim() } });
    }}>
      <h2 className="text-lg font-extrabold">{t("book")}</h2>
      <div className="grid grid-cols-2 gap-3">
        {space.surfaceM2 ? <Field label={t("surface")}>{(id) => <Input id={id} inputMode="numeric" className="num" value={f.surface} onChange={(e) => setF({ ...f, surface: e.target.value.replace(/\D/g, ""), pallets: "" })} />}</Field> : null}
        {space.palletPositions ? <Field label={t("pallets")}>{(id) => <Input id={id} inputMode="numeric" className="num" value={f.pallets} onChange={(e) => setF({ ...f, pallets: e.target.value.replace(/\D/g, ""), surface: "" })} />}</Field> : null}
        <Field label={t("start")}>{(id) => <Input id={id} type="date" min={tomorrow} value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} />}</Field>
        <Field label={t("months")}>{(id) => <Input id={id} inputMode="numeric" className="num" value={f.months} onChange={(e) => setF({ ...f, months: e.target.value.replace(/\D/g, "") })} />}</Field>
      </div>
      <Field label={`${t("message")} (${tc("optional")})`}>{(id) => <Input id={id} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} />}</Field>
      <div className="flex h-11 items-center justify-between rounded-[12px] bg-sand px-4 text-sm">
        <span className="font-bold">{t("estimate")}</span><span><Money da={monthly} /> <span className="text-muted">{t("perMonth")}</span></span>
      </div>
      <ErrorText error={act.error} />
      <Button type="submit" size="lg" disabled={act.isPending || (!f.surface && !f.pallets) || !f.months}>{t("sendRequest")}</Button>
    </form>
  );
}

/* ---------------------------------------------------------------- bookings lists */

function BookingRow({ b, actions, viewer }: { b: BookingT; actions?: React.ReactNode; viewer: "merchant" | "host" }) {
  const t = useTranslations("storage");
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  return (
    <li className="flex flex-col gap-2 border-b border-hairline-soft py-3.5">
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap gap-2"><StorageChip status={b.status} /><Chip>{label(SPACE_TYPES, b.space.type, locale)}</Chip></div>
          <p className="text-[15px] font-bold">{viewer === "host" ? b.merchant.name : b.space.title}</p>
          <p className="text-sm text-muted">
            {viewer === "host" ? b.space.title : b.space.host} · {b.surfaceM2 ? `${b.surfaceM2} m²` : `${b.pallets} pal.`} · {b.startDate} → {b.endDate}
          </p>
          <p className="text-sm text-muted">{b.space.address ?? `${b.space.commune}, ${wilayaName(b.space.wilaya, locale)}`}</p>
          {b.message ? <p className="text-sm">« {b.message} »</p> : null}
        </div>
        <div className="flex flex-col items-end"><Money da={b.priceDa} /><span className="text-xs text-muted">{t("perMonth")} · <span className="num">{b.months}</span> {t("monthsShort")}</span></div>
      </div>
      <div className="flex flex-wrap gap-2">
        {actions}
        {b.agreement ? <Button size="sm" variant="ghost" onClick={() => setOpen(!open)}>{t("agreement")}</Button> : null}
      </div>
      {open && b.agreement ? <p className="rounded-[12px] bg-paper p-3 text-sm leading-6">{b.agreement}</p> : null}
      {b.status === "ENDED" ? <RateBox bookingId={b.id} targets={[viewer === "merchant" ? { id: b.space.hostId, name: b.space.host } : b.merchant]} /> : null}
      {["ACCEPTED", "ACTIVE", "ENDED"].includes(b.status) ? <DisputeBox bookingId={b.id} /> : null}
    </li>
  );
}

export function MerchantBookings({ area }: { area: "b" | "s" }) {
  const t = useTranslations("storage");
  const q = useTyped("/merchant/bookings", list(BookingT));
  const act = useAction();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("myBookings")} actions={<ButtonLink href="/search?tab=spaces" variant="strong">{t("findSpace")}</ButtonLink>} />
      <ErrorText error={act.error} />
      {q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data.items.length === 0 ? (
        <EmptyState text={t("emptyBookings")} cta={t("findSpace")} href="/search?tab=spaces" />
      ) : (
        <ul className="flex flex-col border-t border-hairline">
          {q.data.items.map((b) => (
            <BookingRow key={b.id} b={b} viewer="merchant" actions={<>
              {["REQUESTED", "ACCEPTED", "ACTIVE"].includes(b.status) ? <Button size="sm" variant="secondary" disabled={act.isPending} onClick={() => act.mutate({ path: `/merchant/bookings/${b.id}/cancel` })}>{t("cancel")}</Button> : null}
              {area === "s" && ["ACCEPTED", "ACTIVE"].includes(b.status) ? <ButtonLink size="sm" href={`/s/transfers?booking=${b.id}`}>{t("sendStock")}</ButtonLink> : null}
            </>} />
          ))}
        </ul>
      )}
    </div>
  );
}

const Occ = z.object({ surfaceM2: z.number().nullable(), pallets: z.number().nullable(), usedM2: z.number(), usedPallets: z.number() });

function Occupancy({ space }: { space: SpaceDetail }) {
  const t = useTranslations("storage");
  const q = useTyped(`/host/spaces/${space.id}/occupancy`, Occ);
  if (!q.data) return null;
  const total = q.data.surfaceM2 ?? q.data.pallets ?? 0;
  const used = q.data.surfaceM2 ? q.data.usedM2 : q.data.usedPallets;
  const pct = total ? Math.min(100, Math.round((used / total) * 100)) : 0;
  return (
    <li className="flex flex-col gap-1.5 border-b border-hairline-soft py-3">
      <div className="flex justify-between gap-3 text-sm"><span className="font-bold">{space.title}</span>
        <span className="num text-muted">{used} / {total} {q.data.surfaceM2 ? "m²" : "pal."} · {pct}%</span></div>
      <div className="h-2 overflow-hidden rounded-full bg-sand" role="meter" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={t("occupancy")}>
        <div className="h-full rounded-full bg-green" style={{ width: `${pct}%` }} />
      </div>
    </li>
  );
}

export function HostBookings() {
  const t = useTranslations("storage");
  const q = useTyped("/host/bookings", list(BookingT), { refetchInterval: 30_000 });
  const spaces = useTyped("/host/spaces", z.object({ items: z.array(SpaceDetail) }));
  const act = useAction();
  const post = (path: string) => act.mutate({ path });
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("bookingRequests")} />
      {spaces.data?.items.length ? (
        <section><SectionTitle>{t("occupancy")}</SectionTitle><ul className="flex flex-col border-t border-hairline">{spaces.data.items.filter((s) => s.status === "PUBLISHED").map((s) => <Occupancy key={s.id} space={s} />)}</ul></section>
      ) : null}
      <ErrorText error={act.error} />
      {q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data.items.length === 0 ? (
        <EmptyState text={t("emptyHostBookings")} cta={t("mySpaces")} href="/h/spaces" />
      ) : (
        <ul className="flex flex-col border-t border-hairline">
          {q.data.items.map((b) => (
            <BookingRow key={b.id} b={b} viewer="host" actions={<>
              {b.status === "REQUESTED" ? <>
                <Button size="sm" disabled={act.isPending} onClick={() => post(`/host/bookings/${b.id}/accept`)}>{t("accept")}</Button>
                <Button size="sm" variant="secondary" disabled={act.isPending} onClick={() => post(`/host/bookings/${b.id}/decline`)}>{t("decline")}</Button>
              </> : null}
              {b.status === "ACTIVE" ? <Button size="sm" variant="secondary" disabled={act.isPending} onClick={() => post(`/host/bookings/${b.id}/end`)}>{t("end")}</Button> : null}
            </>} />
          ))}
        </ul>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- transfers */

const Locations = z.object({ items: z.array(z.object({ id: z.string(), name: z.string(), wilaya: z.number(), commune: z.string() })) });

function TransferRow({ tr, children }: { tr: TransferT; children?: React.ReactNode }) {
  const t = useTranslations("storage");
  const locale = useLocale();
  return (
    <li className="flex flex-col gap-2 border-b border-hairline-soft py-3.5">
      <div className="flex flex-wrap items-center gap-2"><span className="num text-sm font-bold">{tr.reference}</span><StorageChip status={tr.status} /><span className="text-sm text-muted">{fmtDate(tr.createdAt, locale)}</span></div>
      <p className="text-sm text-muted">{tr.merchant} · {tr.from.commune} → {tr.space.title} ({tr.space.commune})</p>
      <ul className="flex flex-col gap-1">
        {tr.items.map((i) => (
          <li key={i.productId} className="flex justify-between gap-3 text-[15px]">
            <span className="font-semibold">{i.name}</span>
            <span className="num">{i.qtySent}{i.qtyReceived != null ? <span className={i.qtyReceived !== i.qtySent ? "text-error" : "text-success"}> → {i.qtyReceived}</span> : null}</span>
          </li>
        ))}
      </ul>
      {tr.items.some((i) => i.qtyReceived != null && i.qtyReceived !== i.qtySent) ? <p className="text-sm font-bold text-error">{t("differences")}</p> : null}
      {children}
    </li>
  );
}

export function MerchantTransfers() {
  const t = useTranslations("storage");
  const tc = useTranslations("common");
  const locale = useLocale();
  const preset = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("booking") ?? "" : "";
  const q = useTyped("/merchant/transfers", list(TransferT));
  const bookings = useTyped("/merchant/bookings", list(BookingT));
  const locations = useTyped("/seller/locations", Locations);
  const products = useTyped("/seller/products", z.object({ items: z.array(SellerProduct) }));
  const act = useAction();
  const ready = (bookings.data?.items ?? []).filter((b) => ["ACCEPTED", "ACTIVE"].includes(b.status));
  const [booking, setBooking] = useState(preset);
  const [from, setFrom] = useState("");
  const [rows, setRows] = useState<{ productId: string; qty: string }[]>([{ productId: "", qty: "" }]);
  const b = ready.find((x) => x.id === (booking || ready[0]?.id));
  const srcs = (locations.data?.items ?? []).filter((l) => l.id !== b?.locationId);
  const src = from || srcs[0]?.id || "";
  const prods = products.data?.items ?? [];
  const valid = b && src && rows.every((r) => (r.productId || prods[0]) && Number(r.qty) > 0);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("transfers")} />
      {ready.length === 0 ? <Notice tone="transit">{t("needBooking")}</Notice> : (
        <form className="flex max-w-[720px] flex-col gap-4 rounded-[24px] border border-hairline p-5" onSubmit={(e) => {
          e.preventDefault();
          act.mutate({ path: "/merchant/transfers", body: { bookingId: b!.id, fromLocationId: src,
            items: rows.map((r) => ({ productId: r.productId || prods[0].id, qty: Number(r.qty) })) } }, { onSuccess: () => setRows([{ productId: "", qty: "" }]) });
        }}>
          <h2 className="text-lg font-extrabold">{t("newTransfer")}</h2>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label={t("toSpace")}>{(id) => <Select id={id} value={b?.id ?? ""} onChange={(e) => setBooking(e.target.value)}>{ready.map((x) => <option key={x.id} value={x.id}>{x.space.title}</option>)}</Select>}</Field>
            <Field label={t("fromLocation")}>{(id) => <Select id={id} value={src} onChange={(e) => setFrom(e.target.value)}>{srcs.map((l) => <option key={l.id} value={l.id}>{l.name} · {wilayaName(l.wilaya, locale)}</option>)}</Select>}</Field>
          </div>
          {rows.map((r, i) => (
            <div key={i} className="flex items-end gap-2">
              <Field label={t("productCol")}>{(id) => <Select id={id} value={r.productId || prods[0]?.id || ""} onChange={(e) => setRows(rows.map((x, j) => j === i ? { ...x, productId: e.target.value } : x))}>{prods.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>}</Field>
              <Field label={tc("qty")}>{(id) => <Input id={id} inputMode="numeric" className="num w-28" value={r.qty} onChange={(e) => setRows(rows.map((x, j) => j === i ? { ...x, qty: e.target.value.replace(/\D/g, "") } : x))} />}</Field>
              {rows.length > 1 ? <IconButton label={tc("delete")} className="mb-1" onClick={() => setRows(rows.filter((_, j) => j !== i))}><Trash2 size={18} /></IconButton> : null}
            </div>
          ))}
          <Button size="sm" variant="secondary" className="self-start" onClick={() => setRows([...rows, { productId: "", qty: "" }])}><Plus size={16} aria-hidden /> {t("addLine")}</Button>
          <ErrorText error={act.error} />
          <Button type="submit" variant="strong" disabled={act.isPending || !valid}>{t("createTransfer")}</Button>
        </form>
      )}
      {q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data.items.length === 0 ? (
        <EmptyState text={t("emptyTransfers")} cta={t("findSpace")} href="/search?tab=spaces" />
      ) : (
        <ul className="flex flex-col border-t border-hairline">
          {q.data.items.map((tr) => (
            <TransferRow key={tr.id} tr={tr}>
              <div className="flex gap-2">
                {tr.status === "CREATED" ? <Button size="sm" disabled={act.isPending} onClick={() => act.mutate({ path: `/merchant/transfers/${tr.id}/ship` })}>{t("ship")}</Button> : null}
                {["CREATED", "IN_TRANSIT"].includes(tr.status) ? <Button size="sm" variant="secondary" disabled={act.isPending} onClick={() => act.mutate({ path: `/merchant/transfers/${tr.id}/cancel` })}>{t("cancel")}</Button> : null}
              </div>
            </TransferRow>
          ))}
        </ul>
      )}
    </div>
  );
}

export function HostTransfers() {
  const t = useTranslations("storage");
  const q = useTyped("/host/transfers", list(TransferT), { refetchInterval: 30_000 });
  const act = useAction();
  const [got, setGot] = useState<Record<string, string>>({});
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("arrivals")} />
      <ErrorText error={act.error} />
      {q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data.items.length === 0 ? (
        <EmptyState text={t("emptyArrivals")} cta={t("bookingRequests")} href="/h/bookings" />
      ) : (
        <ul className="flex flex-col border-t border-hairline">
          {q.data.items.map((tr) => (
            <TransferRow key={tr.id} tr={tr}>
              {tr.status === "IN_TRANSIT" || tr.status === "CREATED" ? (
                <form className="flex flex-col gap-2 rounded-[12px] bg-paper p-3" onSubmit={(e) => {
                  e.preventDefault();
                  act.mutate({ path: `/host/transfers/${tr.id}/receive`, body: { items: tr.items.map((i) => ({ productId: i.productId, qtyReceived: Number(got[`${tr.id}:${i.productId}`] ?? i.qtySent) })) } });
                }}>
                  <p className="text-sm font-bold">{t("scanIn")}</p>
                  {tr.items.map((i) => (
                    <label key={i.productId} className="flex items-center justify-between gap-3 text-sm">
                      <span>{i.name}</span>
                      <Input aria-label={`${t("received")} ${i.name}`} inputMode="numeric" className="num h-10 w-24" value={got[`${tr.id}:${i.productId}`] ?? String(i.qtySent)}
                        onChange={(e) => setGot({ ...got, [`${tr.id}:${i.productId}`]: e.target.value.replace(/\D/g, "") })} />
                    </label>
                  ))}
                  <Button type="submit" size="sm" variant="strong" className="self-start" disabled={act.isPending || tr.status !== "IN_TRANSIT"}>{tr.status === "IN_TRANSIT" ? t("confirmReceipt") : t("waitingShip")}</Button>
                </form>
              ) : null}
            </TransferRow>
          ))}
        </ul>
      )}
    </div>
  );
}

export function HostOrders() {
  const t = useTranslations("storage");
  const tp = useTranslations("orders");
  const locale = useLocale();
  const q = useTyped("/host/orders", z.object({ items: z.array(Order) }), { refetchInterval: 30_000 });
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("prepare")} />
      <p className="text-sm text-muted">{t("prepareBody")}</p>
      {q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data.items.length === 0 ? (
        <EmptyState text={t("emptyPrepare")} cta={t("arrivals")} href="/h/transfers" />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {q.data.items.map((o) => (
            <li key={o.id} className="flex flex-col gap-2 rounded-[24px] border border-hairline p-4">
              <p className="text-[15px] font-bold">{o.items.map((i) => `${i.name} × ${i.qty}`).join(", ")}</p>
              <p className="text-sm text-muted">{o.seller.name} · {o.commune}, {wilayaName(o.wilaya, locale)} · {o.parcel?.status ? tp("company") + " " + o.company.name : ""}</p>
              {o.parcel ? <QrLabel value={o.parcel.trackingCode} caption={`${o.number} · ${o.pickup.name}`} /> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
