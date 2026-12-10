"use client";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { z } from "zod";
import { Check, Copy, Phone, Printer } from "lucide-react";
import clsx from "clsx";
import { ApiError } from "@/lib/api/client";
import { useAction, useTyped } from "@/lib/api/hooks";
import { Order } from "@/lib/api/types";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Field";
import { ErrorText, Money, Notice, Rows, SectionTitle, StatusChip, fmtDate } from "@/components/ui/Bits";
import { ErrorState, ListSkeleton, PageHeader } from "@/components/ui/States";
import { BackLink, NotFound } from "@/components/shell/DetailPage";
import { wilayaName } from "@/lib/ref/wilayas";
import { DisputeBox, RateBox } from "@/components/records/Records";
import { formatPhone } from "@/lib/format";

export type Viewer = "buyer" | "seller" | "company";

const STEPS = ["CREATED", "ASSIGNED", "PICKED_UP", "OUT_FOR_DELIVERY", "DELIVERED"];

export function Timeline({ status }: { status: string }) {
  const t = useTranslations("status.parcel");
  const idx = STEPS.indexOf(status);
  return (
    <ol className="flex flex-col gap-2.5">
      {STEPS.map((s, i) => {
        const done = idx >= i;
        const current = idx === i;
        return (
          <li key={s} className="flex items-center gap-2.5">
            <span className={clsx("size-2.5 flex-none rounded-full", current && s !== "DELIVERED" ? "bg-amber" : done ? "bg-green" : "bg-sand-strong")} />
            <span className={clsx("text-sm", current ? "font-bold" : done ? "" : "text-muted")}>{t(s)}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function QrLabel({ value, caption }: { value: string; caption: string }) {
  const [svg, setSvg] = useState("");
  useEffect(() => { QRCode.toString(value, { type: "svg", margin: 1, color: { dark: "#14211C", light: "#FFFFFF" } }).then(setSvg); }, [value]);
  return (
    <div className="flex items-center gap-4 rounded-[12px] border border-hairline p-3">
      <div className="size-28 flex-none [&>svg]:size-full" aria-label={value} role="img" dangerouslySetInnerHTML={{ __html: svg }} />
      <div className="flex flex-col gap-1">
        <p className="num text-lg font-bold">{value}</p>
        <p className="text-sm text-muted">{caption}</p>
      </div>
    </div>
  );
}

function CopyLink({ url }: { url: string }) {
  const t = useTranslations("common");
  const [done, setDone] = useState(false);
  return (
    <div className="flex items-center gap-2 rounded-[12px] bg-sand ps-4">
      <span className="num min-w-0 flex-1 truncate text-sm" dir="ltr">{url}</span>
      <Button size="sm" variant="ghost" onClick={() => navigator.clipboard.writeText(url).then(() => setDone(true))}>
        {done ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />} {done ? t("copied") : t("copy")}
      </Button>
    </div>
  );
}

export function OrderView({ viewer, api, back }: { viewer: Viewer; api: string; back: string }) {
  const t = useTranslations("orders");
  const tp = useTranslations("product");
  const tc = useTranslations("company");
  const locale = useLocale();
  const q = useTyped(api, Order, { refetchInterval: 15_000 });
  const act = useAction();
  const [reason, setReason] = useState("");
  const [courier, setCourier] = useState("");

  if (q.isPending) return <ListSkeleton rows={4} />;
  if (q.isError) return q.error instanceof ApiError && q.error.status === 404 ? <NotFound back={back} /> : <ErrorState onRetry={() => q.refetch()} />;
  const o = q.data;
  const p = o.parcel;
  const post = (path: string, body?: unknown) => act.mutate({ path, body });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader back={<BackLink href={back} />} title={`${t("number")} ${o.number}`} actions={<StatusChip kind="order" status={o.status} />} />
      {new URLSearchParams(typeof window !== "undefined" ? window.location.search : "").get("placed") ? <Notice tone="delivered">{tp("placed")}</Notice> : null}
      <div className="grid gap-8 desk:grid-cols-[1fr_340px]">
        <div className="flex flex-col gap-6">
          <section>
            <SectionTitle>{t("items")}</SectionTitle>
            <ul className="flex flex-col border-t border-hairline">
              {o.items.map((i) => (
                <li key={i.productId} className="flex justify-between gap-3 border-b border-hairline-soft py-3">
                  <span className="text-[15px] font-bold">{i.name} <span className="num font-medium text-muted">× {i.qty}</span></span>
                  <Money da={i.qty * i.unitPriceDa} />
                </li>
              ))}
            </ul>
          </section>
          <Rows rows={[
            [tp("goods"), <Money key="g" da={o.goodsTotalDa} />],
            [tp("fee"), <Money key="f" da={o.deliveryFeeDa} />],
            ...(o.resaleTotalDa != null ? [[tp("resale"), <Money key="r" da={o.resaleTotalDa} />] as [string, React.ReactNode], [tp("margin"), <Money key="m" da={o.resaleTotalDa - o.goodsTotalDa} />] as [string, React.ReactNode]] : []),
            ...(o.codDa != null ? [[tp("cod"), <Money key="c" da={o.codDa} />] as [string, React.ReactNode]] : []),
            [t("recipient"), o.recipientName ? (
              <span key="rc" className="flex flex-col items-end">
                <span>{o.recipientName}</span>
                {o.recipientPhone ? <a href={`tel:${o.recipientPhone}`} className="num text-sm text-green">{formatPhone(o.recipientPhone)}</a> : null}
                <span className="text-sm font-medium text-muted">{[o.address, o.commune, wilayaName(o.wilaya, locale)].filter(Boolean).join(", ")}</span>
                {o.landmark ? <span className="text-sm font-medium text-muted">{o.landmark}</span> : null}
              </span>
            ) : <span key="h" className="text-sm text-muted">{t("hiddenCustomer")} · {o.commune}, {wilayaName(o.wilaya, locale)}</span>],
            [t("pickup"), <span key="pk" className="flex flex-col items-end"><span>{o.pickup.name}</span><span className="text-sm font-medium text-muted">{[o.pickup.address, o.pickup.commune, wilayaName(o.pickup.wilaya, locale)].filter(Boolean).join(", ")}</span></span>],
            [t("company"), o.company.name],
            ...(viewer !== "seller" ? [[tp("seller"), o.seller.name] as [string, string]] : [["Acheteur", o.buyer.name] as [string, string]]),
            ...(p?.courier ? [[t("courier"), p.courier.name] as [string, string]] : []),
            ...(p?.collectedDa != null ? [[t("collected"), <span key="col" className="flex flex-col items-end"><Money da={p.collectedDa} />{p.collectionGapReason ? <span className="text-sm text-error">{t("gap")} · {p.collectionGapReason}</span> : null}</span>] as [string, React.ReactNode]] : []),
            ["Date", fmtDate(o.createdAt, locale)],
          ]} />
          {o.rejectReason ? <Notice>{o.rejectReason}</Notice> : null}
          {o.status === "COMPLETED" && viewer === "buyer" ? <RateBox orderId={o.id} targets={[o.seller, o.company]} /> : null}
          {o.status === "COMPLETED" && viewer === "seller" ? <RateBox orderId={o.id} targets={[o.buyer]} /> : null}
          {["CONFIRMED", "IN_DELIVERY", "COMPLETED", "RETURNED"].includes(o.status) ? <DisputeBox orderId={o.id} /> : null}
        </div>

        <aside className="flex flex-col gap-5 self-start">
          {p ? (
            <section className="flex flex-col gap-3 rounded-[24px] border border-hairline p-5">
              <div className="flex items-center justify-between gap-2"><span className="num font-bold">{p.trackingCode}</span><StatusChip kind="parcel" status={p.status} /></div>
              <Timeline status={p.status} />
              {p.failedAttempts ? <p className="text-sm font-bold text-error">{p.failedAttempts} / 3</p> : null}
              {viewer === "buyer" && p.trackingToken ? (
                <div className="flex flex-col gap-2 border-t border-hairline pt-3">
                  <p className="text-sm font-bold">{t("trackingLink")}</p>
                  <CopyLink url={`${typeof window !== "undefined" ? window.location.origin : ""}/track/${p.trackingToken}`} />
                </div>
              ) : null}
            </section>
          ) : null}

          {viewer === "seller" && p && ["CREATED", "ASSIGNED"].includes(p.status) ? (
            <section className="flex flex-col gap-3 print:fixed print:inset-0 print:bg-white print:p-8">
              <SectionTitle action={<Button size="sm" variant="secondary" onClick={() => window.print()}><Printer size={16} aria-hidden /> Imprimer</Button>}>{t("label")}</SectionTitle>
              <QrLabel value={p.trackingCode} caption={`${o.number} · ${o.commune}, ${wilayaName(o.wilaya, locale)}`} />
              <p className="text-sm text-muted">{t("labelHint")}</p>
            </section>
          ) : null}

          <ErrorText error={act.error} />

          {viewer === "seller" && o.status === "PLACED" ? (
            <div className="flex flex-col gap-3">
              <Button size="lg" block disabled={act.isPending} onClick={() => post(`/seller/orders/${o.id}/confirm`)}>{t("confirm")}</Button>
              <Field label={t("rejectReason")}>{(id) => <Input id={id} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
              <Button variant="secondary" disabled={act.isPending} onClick={() => post(`/seller/orders/${o.id}/reject`, { reason })}>{t("reject")}</Button>
            </div>
          ) : null}
          {viewer === "seller" && p?.status === "RETURN_IN_TRANSIT" ? (
            <Button variant="strong" size="lg" block disabled={act.isPending} onClick={() => post(`/seller/orders/${o.id}/return-received`)}>{t("returnReceived")}</Button>
          ) : null}
          {viewer === "buyer" && (o.status === "PLACED" || (o.status === "CONFIRMED" && (!p || ["CREATED", "ASSIGNED"].includes(p.status)))) ? (
            <Button variant="secondary" disabled={act.isPending} onClick={() => post(`/buyer/orders/${o.id}/cancel`)}>{t("cancel")}</Button>
          ) : null}
          {viewer === "company" && p ? <CompanyActions orderParcel={p} post={post} pending={act.isPending} courier={courier} setCourier={setCourier} /> : null}
          {viewer === "company" && o.events?.length ? (
            <section>
              <SectionTitle>{tc("events")}</SectionTitle>
              <ul className="flex flex-col border-t border-hairline">
                {o.events.map((e, i) => (
                  <li key={i} className="flex justify-between gap-3 border-b border-hairline-soft py-2 text-sm">
                    <span className="font-semibold">{e.action}</span><span className="num text-muted">{fmtDate(e.at, locale)}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {o.recipientPhone && viewer === "company" ? (
            <a href={`tel:${o.recipientPhone}`} className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-sand text-sm font-bold"><Phone size={18} aria-hidden /> {formatPhone(o.recipientPhone)}</a>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

const Couriers = z.object({ items: z.array(z.object({ id: z.string(), name: z.string(), email: z.string(), activeParcels: z.number() })) });

function CompanyActions({ orderParcel: p, post, pending, courier, setCourier }: {
  orderParcel: NonNullable<Order["parcel"]>; post: (path: string, body?: unknown) => void; pending: boolean; courier: string; setCourier: (v: string) => void;
}) {
  const t = useTranslations("company");
  const list = useTyped("/company/couriers", Couriers);
  const items = list.data?.items ?? [];
  return (
    <div className="flex flex-col gap-3">
      {["CREATED", "ASSIGNED"].includes(p.status) ? (
        items.length === 0 ? <p className="text-sm text-muted">{t("noCourier")}</p> : (
          <div className="flex flex-col gap-2">
            <Select aria-label={t("chooseCourier")} value={courier || p.courier?.id || ""} onChange={(e) => setCourier(e.target.value)}>
              <option value="">{t("chooseCourier")}</option>
              {items.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
            <Button disabled={pending || !(courier || p.courier?.id) || (courier || p.courier?.id) === p.courier?.id && p.status === "ASSIGNED"}
              onClick={() => post(`/company/parcels/${p.id}/assign`, { courierUserId: courier || p.courier?.id })}>{t("assign")}</Button>
          </div>
        )
      ) : null}
      {p.codeLocked ? <Button variant="strong" disabled={pending} onClick={() => post(`/company/parcels/${p.id}/unlock-code`)}>{t("unlock")}</Button> : null}
      {p.status === "DELIVERED" && !p.cashReceivedAt ? <Button disabled={pending} onClick={() => post(`/company/parcels/${p.id}/cash-received`)}>{t("cashReceived")}</Button> : null}
    </div>
  );
}
