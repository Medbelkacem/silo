"use client";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Plus, Store } from "lucide-react";
import { z } from "zod";
import { api } from "@/lib/api/client";
import { useAction, useTyped } from "@/lib/api/hooks";
import { Order } from "@/lib/api/types";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Field, Input, Select } from "@/components/ui/Field";
import { ErrorText, Money, Notice, StatusChip, fmtDate } from "@/components/ui/Bits";
import { EmptyState, ErrorState, ListSkeleton, PageHeader } from "@/components/ui/States";
import { Segmented } from "@/components/ui/Segmented";
import { QrScanner } from "@/components/media/QrScanner";
import { useQueryClient } from "@tanstack/react-query";
import { COLLECTION_GAP_REASONS, label } from "@/lib/ref/reference";
import { WILAYAS, wilayaName } from "@/lib/ref/wilayas";

const Point = z.object({ id: z.string(), name: z.string(), wilaya: z.number(), commune: z.string(), address: z.string(), hours: z.string(), phone: z.string().nullable(), active: z.boolean() });
const Points = z.object({ items: z.array(Point) });
const Parcels = z.object({ items: z.array(Order), total: z.number() });
type Tab = "ready" | "incoming" | "done";

export function PickupCounter() {
  const t = useTranslations("pickup");
  const points = useTyped("/host/pickup-points", Points);
  const [tab, setTab] = useState<Tab>("ready");
  const q = useTyped(`/host/pickup/parcels?tab=${tab}`, Parcels, { refetchInterval: 20_000 });
  const qc = useQueryClient();
  const [code, setCode] = useState("");
  const [scanErr, setScanErr] = useState<unknown>(null);
  const [scanned, setScanned] = useState<string | null>(null);
  const receive = async (value: string) => {
    setScanErr(null); setScanned(null);
    try {
      const o = await api("/host/pickup/receive", { method: "POST", body: { trackingCode: value.trim().toUpperCase() }, schema: Order });
      setScanned(o.parcel!.trackingCode); setCode(""); setTab("ready");
      await qc.invalidateQueries();
    } catch (e) { setScanErr(e); }
  };
  if (points.data && points.data.items.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={t("title")} />
        <EmptyState text={t("noPoint")} cta={t("addPoint")} href="/h/pickup/points" icon={<Store size={20} aria-hidden />} />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} actions={<ButtonLink href="/h/pickup/points" variant="secondary">{t("myPoints")}</ButtonLink>} />
      <section className="grid gap-4 md:grid-cols-[360px_1fr] md:items-start">
        <QrScanner compact onCode={receive} />
        <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); receive(code); }}>
          <p className="text-[15px] font-bold">{t("receiveTitle")}</p>
          <p className="text-sm text-muted">{t("receiveBody")}</p>
          <Field label={t("typed")}>{(id) => <Input id={id} dir="ltr" className="num uppercase" placeholder="SLO-0000-0000" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />}</Field>
          <Button type="submit" variant="strong" disabled={code.trim().length < 6}>{t("receive")}</Button>
          {scanned ? <Notice tone="delivered">{t("received", { code: scanned })}</Notice> : null}
          <ErrorText error={scanErr} />
        </form>
      </section>
      <Segmented label={t("title")} value={tab} onChange={setTab} options={[
        { value: "ready", label: t("tabReady") }, { value: "incoming", label: t("tabIncoming") }, { value: "done", label: t("tabDone") },
      ]} />
      {q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data.items.length === 0 ? (
        <EmptyState text={{ ready: t("emptyReady"), incoming: t("emptyIncoming"), done: t("emptyDone") }[tab]} />
      ) : (
        <ul className="flex flex-col border-t border-hairline">
          {q.data.items.map((o) => <CounterRow key={o.id} o={o} />)}
        </ul>
      )}
    </div>
  );
}

function CounterRow({ o }: { o: z.infer<typeof Order> }) {
  const t = useTranslations("pickup");
  const tk = useTranslations("courierApp");
  const locale = useLocale();
  const p = o.parcel!;
  const act = useAction();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [amount, setAmount] = useState<string | null>(null);
  const [gap, setGap] = useState("");
  const value = amount ?? String(p.codAmountDa);
  const differs = Number(value) !== p.codAmountDa;
  return (
    <li className="flex flex-col gap-2 border-b border-hairline-soft py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2"><span className="num text-sm font-bold">{p.trackingCode}</span><StatusChip kind="parcel" status={p.status} /></div>
          <p className="text-[15px] font-bold">{o.recipientName}</p>
          <p className="text-sm text-muted">{o.items.map((i) => `${i.name} × ${i.qty}`).join(", ")} · {o.pickupPoint?.name} · {fmtDate(o.createdAt, locale)}</p>
        </div>
        <span className="flex flex-col items-end"><span className="text-xs text-muted">{tk("toCollect")}</span><Money da={p.codAmountDa} /></span>
      </div>
      {p.status === "AT_PICKUP_POINT" ? (
        open ? (
          <form className="flex flex-col gap-3 rounded-[12px] bg-paper p-3" onSubmit={(e) => {
            e.preventDefault();
            act.mutate({ path: `/host/pickup/${p.id}/handover`, body: { code, collectedDa: Number(value), gapReason: differs ? gap || null : null } });
          }}>
            <div className="grid gap-3 md:grid-cols-2">
              <Field label={tk("code")}>{(id) => <Input id={id} inputMode="numeric" maxLength={4} dir="ltr" className="num text-center text-2xl font-bold tracking-[.5em]" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 4))} />}</Field>
              <Field label={tk("collected")}>{(id) => <Input id={id} inputMode="numeric" className="num" value={value} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} />}</Field>
            </div>
            {differs ? <Field label={tk("gapReason")}>{(id) => <Select id={id} value={gap} onChange={(e) => setGap(e.target.value)}><option value="">—</option>{COLLECTION_GAP_REASONS.map((r) => <option key={r.id} value={r.id}>{label(COLLECTION_GAP_REASONS, r.id, locale)}</option>)}</Select>}</Field> : null}
            <ErrorText error={act.error} />
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={act.isPending || code.length !== 4 || (differs && !gap)}>{t("handover")}</Button>
              <Button variant="ghost" onClick={() => setOpen(false)}>{t("cancel")}</Button>
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setOpen(true)}>{t("handover")}</Button>
            <Button size="sm" variant="secondary" disabled={act.isPending} onClick={() => act.mutate({ path: `/host/pickup/${p.id}/return` })}>{t("notCollected")}</Button>
          </div>
        )
      ) : null}
      {p.status === "DELIVERED" && p.collectedDa != null ? <p className="text-sm text-success">{t("handedOver")} · <Money da={p.collectedDa} /></p> : null}
      <ErrorText error={!open ? act.error : null} />
    </li>
  );
}

export function PickupPoints() {
  const t = useTranslations("pickup");
  const tc = useTranslations("common");
  const locale = useLocale();
  const q = useTyped("/host/pickup-points", Points);
  const act = useAction();
  const [f, setF] = useState({ name: "", wilaya: "16", commune: "", address: "", hours: "", phone: "" });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const valid = f.name.trim().length >= 2 && f.commune.trim().length >= 2 && f.address.trim().length >= 4;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("myPoints")} actions={<ButtonLink href="/h/pickup" variant="secondary">{t("title")}</ButtonLink>} />
      <p className="max-w-[65ch] text-[15px] text-muted">{t("pointsBody")}</p>
      {q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data.items.length ? (
        <ul className="flex flex-col border-t border-hairline">
          {q.data.items.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 border-b border-hairline-soft py-3.5">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex items-center gap-2"><span className="text-[15px] font-bold">{p.name}</span><Chip tone={p.active ? "delivered" : "neutral"}>{p.active ? t("open") : t("closed")}</Chip></div>
                <p className="text-sm text-muted">{p.address}, {p.commune}, {wilayaName(p.wilaya, locale)}{p.hours ? ` · ${p.hours}` : ""}</p>
              </div>
              <Button size="sm" variant="secondary" disabled={act.isPending} onClick={() => act.mutate({ path: `/host/pickup-points/${p.id}/toggle` })}>{p.active ? t("close") : t("reopen")}</Button>
            </li>
          ))}
        </ul>
      ) : null}
      <form className="flex max-w-[720px] flex-col gap-3 rounded-[24px] border border-hairline p-5" onSubmit={(e) => {
        e.preventDefault();
        act.mutate({ path: "/host/pickup-points", body: { ...f, wilaya: Number(f.wilaya), phone: f.phone.replace(/\D/g, "") } }, { onSuccess: () => setF({ ...f, name: "", commune: "", address: "", hours: "", phone: "" }) });
      }}>
        <h2 className="flex items-center gap-2 text-lg font-extrabold"><Plus size={18} aria-hidden />{t("addPoint")}</h2>
        <Field label={t("name")}>{(id) => <Input id={id} value={f.name} onChange={set("name")} placeholder={t("namePh")} />}</Field>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label={t("wilaya")}>{(id) => <Select id={id} value={f.wilaya} onChange={set("wilaya")}>{WILAYAS.map((w) => <option key={w.code} value={w.code}>{String(w.code).padStart(2, "0")} · {locale === "ar" ? w.ar : w.fr}</option>)}</Select>}</Field>
          <Field label={t("commune")}>{(id) => <Input id={id} value={f.commune} onChange={set("commune")} />}</Field>
        </div>
        <Field label={t("address")} hint={t("addressHint")}>{(id) => <Input id={id} value={f.address} onChange={set("address")} />}</Field>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label={`${t("hours")} (${tc("optional")})`}>{(id) => <Input id={id} value={f.hours} onChange={set("hours")} placeholder={t("hoursPh")} />}</Field>
          <Field label={`${t("phone")} (${tc("optional")})`}>{(id) => <Input id={id} type="tel" dir="ltr" className="num text-start" value={f.phone} onChange={set("phone")} />}</Field>
        </div>
        <ErrorText error={act.error} />
        <Button type="submit" variant="strong" className="self-start" disabled={act.isPending || !valid}>{t("create")}</Button>
      </form>
      <p className="text-sm text-muted">{t("verifyNote")} <Link href="/h/profile" className="font-bold text-green">{tc("open")}</Link></p>
    </div>
  );
}
