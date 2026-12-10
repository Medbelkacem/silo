"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Camera, ChevronRight, MapPin, Phone, ScanLine } from "lucide-react";
import { z } from "zod";
import { api, ApiError } from "@/lib/api/client";
import { useAction, useTyped } from "@/lib/api/hooks";
import { useQueryClient } from "@tanstack/react-query";
import { courierAction, findCachedMission, useCourierQuery } from "@/lib/offline";
import { SyncBadge } from "./SyncBadge";
import { Offer, Order } from "@/lib/api/types";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Field";
import { Segmented } from "@/components/ui/Segmented";
import { ErrorText, Money, Notice, Rows, StatusChip } from "@/components/ui/Bits";
import { EmptyState, ErrorState, ListSkeleton, PageHeader } from "@/components/ui/States";
import { BackLink, NotFound } from "@/components/shell/DetailPage";
import { Timeline } from "@/components/orders/OrderView";
import { CourierStats } from "@/components/dashboard/Dashboards";
import { COLLECTION_GAP_REASONS, FAILURE_REASONS, label } from "@/lib/ref/reference";
import { formatPhone } from "@/lib/format";
import { WILAYAS, wilayaName } from "@/lib/ref/wilayas";

const Missions = z.object({ items: z.array(Order), total: z.number() });
const CourierCash = z.object({ items: z.array(z.object({ id: z.string(), trackingCode: z.string(), collectedDa: z.number().nullable(), codDa: z.number(), company: z.string() })), sumDa: z.number() });
type Tab = "offers" | "take" | "deliver" | "returns";
const Offers = z.object({ items: z.array(Offer), total: z.number() });

export function MissionsScreen() {
  const t = useTranslations("courier");
  const tn = useTranslations("nav");
  const locale = useLocale();
  const [tab, setTab] = useState<Tab>("offers");
  const tc = useTranslations("common");
  const q = useCourierQuery(tab === "offers" ? null : `/courier/missions?tab=${tab}`, Missions);
  const empty = { offers: "", take: t("emptyTake"), deliver: t("emptyDeliver"), returns: t("emptyReturns") }[tab];
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title={tn("k.home")} actions={<div className="flex flex-wrap items-center gap-2"><SyncBadge /><ButtonLink href="/k/scan" variant="strong"><ScanLine size={18} aria-hidden /> {t("scanTitle")}</ButtonLink></div>} />
      {q.data?._offline ? <Notice>{tc("offline")}</Notice> : null}
      <CourierStats />
      <Segmented label={tn("k.home")} value={tab} onChange={setTab} options={[
        { value: "offers", label: t("tabOffers") }, { value: "take", label: t("tabTake") }, { value: "deliver", label: t("tabDeliver") }, { value: "returns", label: t("tabReturns") },
      ]} />
      {tab === "offers" ? <OffersBoard onClaimed={() => setTab("take")} /> : q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data.items.length === 0 ? (
        <EmptyState text={empty} cta={tab === "take" ? t("tabOffers") : t("scanTitle")} onClick={tab === "take" ? () => setTab("offers") : undefined} href={tab === "take" ? undefined : "/k/scan"} />
      ) : (
        <ul className="flex flex-col border-t border-hairline">
          {q.data.items.map((o, i) => (
            <li key={o.id} className="border-b border-hairline-soft">
              <Link href={`/k/missions/${o.parcel!.id}`} className="flex items-center gap-3 py-3.5 hover:bg-paper">
                <span className="num flex size-8 flex-none items-center justify-center rounded-full bg-ink text-sm font-extrabold text-white">{i + 1}</span>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <p className="text-[15px] font-extrabold">{o.recipientName}</p>
                  <p className="truncate text-sm text-muted">{tab === "take" ? `${o.pickup.name}, ${o.pickup.commune}` : `${o.address}, ${o.commune}, ${wilayaName(o.wilaya, locale)}`}</p>
                  <StatusChip kind="parcel" status={o.parcel!.status} />
                </div>
                <Money da={o.parcel!.codAmountDa} className="text-sm" />
                <ChevronRight size={18} className="text-faint rtl:rotate-180" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function OffersBoard({ onClaimed }: { onClaimed: () => void }) {
  const t = useTranslations("courier");
  const tk = useTranslations("courierApp");
  const tc = useTranslations("search");
  const locale = useLocale();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const qs = new URLSearchParams({ ...(from ? { wilaya: from } : {}), ...(to ? { to } : {}) }).toString();
  const q = useTyped(`/courier/offers${qs ? `?${qs}` : ""}`, Offers, { refetchInterval: 10_000 });
  const act = useAction({ onSuccess: onClaimed });
  const wsel = (value: string, set: (v: string) => void, lbl: string) => (
    <Select aria-label={lbl} wrapperClassName="flex-1" className="h-11 text-sm" value={value} onChange={(e) => set(e.target.value)}>
      <option value="">{lbl} · {tc("anyWilaya")}</option>
      {WILAYAS.map((w) => <option key={w.code} value={w.code}>{String(w.code).padStart(2, "0")} · {locale === "ar" ? w.ar : w.fr}</option>)}
    </Select>
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">{wsel(from, setFrom, t("pickupFrom"))}{wsel(to, setTo, t("dropoffTo"))}</div>
      <ErrorText error={act.error} />
      {q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data.items.length === 0 ? (
        <EmptyState text={t("emptyOffers")} />
      ) : (
        <ul className="flex flex-col border-t border-hairline">
          {q.data.items.map((o) => (
            <li key={o.parcelId} className="flex flex-col gap-3 border-b border-hairline-soft py-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-1">
                  <p className="flex flex-wrap items-center gap-1.5 text-[15px] font-extrabold">
                    <MapPin size={16} aria-hidden className="text-green" />{o.pickup.commune}, {wilayaName(o.pickup.wilaya, locale)}
                    <span className="text-muted rtl:rotate-180">→</span>{o.dropoff.commune}, {wilayaName(o.dropoff.wilaya, locale)}
                  </p>
                  <p className="truncate text-sm text-muted">{o.items.map((i) => `${i.name} × ${i.qty}`).join(", ")}</p>
                  <p className="text-xs text-muted">{o.company} · {tk("toCollect")} <Money da={o.codDa} className="text-ink" /></p>
                </div>
                <div className="flex flex-none flex-col items-end">
                  <span className="text-xs text-muted">{t("gain")}</span>
                  <Money da={o.feeDa} className="text-lg text-green" />
                </div>
              </div>
              <Button variant="strong" disabled={act.isPending} onClick={() => act.mutate({ path: `/courier/offers/${o.parcelId}/claim` })}>{t("claim")}</Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function MissionScreen({ id }: { id: string }) {
  const t = useTranslations("courierApp");
  const to = useTranslations("orders");
  const locale = useLocale();
  const tq = useTranslations("offline");
  const tc = useTranslations("common");
  const q = useCourierQuery(`/courier/missions/${id}`, Order);
  const qc = useQueryClient();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const [queued, setQueued] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [collected, setCollected] = useState<string | null>(null);
  const [gap, setGap] = useState("");
  const [failReason, setFailReason] = useState("ABSENT");
  const [mode, setMode] = useState<"deliver" | "fail">("deliver");
  if (q.isPending) return <ListSkeleton rows={4} />;
  if (q.isError) return q.error instanceof ApiError && q.error.status === 404 ? <NotFound back="/k" /> : <ErrorState onRetry={() => q.refetch()} />;
  const o = q.data;
  const p = o.parcel!;
  const amount = collected ?? String(p.codAmountDa);
  const differs = Number(amount) !== p.codAmountDa;
  const addr = `${o.address ?? ""}, ${o.commune}, ${wilayaName(o.wilaya, "fr")}`;
  const post = async (path: string, body: unknown, label: string) => {
    setBusy(true); setErr(null); setQueued(null);
    try {
      const r = await courierAction(path, body ?? {}, label);
      if (r.queued) setQueued(label);
      await qc.invalidateQueries();
    } catch (e) {
      setErr(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader back={<BackLink href="/k" />} title={o.recipientName ?? ""} actions={<div className="flex items-center gap-2"><SyncBadge /><StatusChip kind="parcel" status={p.status} /></div>} />
      {q.data._offline ? <Notice>{tc("offline")}</Notice> : null}
      {queued ? <Notice tone="transit">{tq("queued", { label: queued })}</Notice> : null}
      <div className="flex gap-2">
        {o.recipientPhone ? <a href={`tel:${o.recipientPhone}`} className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-sand text-sm font-bold"><Phone size={18} aria-hidden /> {t("call")}</a> : null}
        <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addr)}`} target="_blank" rel="noreferrer" className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-sand text-sm font-bold"><MapPin size={18} aria-hidden /> {t("map")}</a>
      </div>
      <div className="flex h-12 items-center justify-between rounded-[12px] bg-chip-pending-bg px-4">
        <span className="font-bold text-chip-pending-fg">{t("toCollect")}</span><Money da={p.codAmountDa} className="text-lg" />
      </div>
      <Rows rows={[
        [to("recipient"), <span key="r" className="flex flex-col items-end"><span>{o.recipientName}</span>{o.recipientPhone ? <span className="num text-sm text-muted">{formatPhone(o.recipientPhone)}</span> : null}<span className="text-sm font-medium text-muted">{addr}</span>{o.landmark ? <span className="text-sm font-medium text-muted">{o.landmark}</span> : null}</span>],
        [to("pickup"), <span key="p" className="flex flex-col items-end"><span>{o.pickup.name}</span><span className="text-sm font-medium text-muted">{[o.pickup.address, o.pickup.commune].filter(Boolean).join(", ")}</span></span>],
        [to("items"), o.items.map((i) => `${i.name} × ${i.qty}`).join(", ")],
        ["N°", <span key="n" className="num">{p.trackingCode}</span>],
        ...(p.failedAttempts ? [["", <span key="a" className="text-error">{t("attempt", { n: p.failedAttempts + 1 })}</span>] as [string, React.ReactNode]] : []),
      ]} />
      <Timeline status={p.status} pickup={!!o.pickupPoint} />
      <ErrorText error={err} />

      {p.status === "ASSIGNED" ? (
        <div className="flex flex-col gap-2">
          <ButtonLink href="/k/scan" variant="strong" size="lg" block><ScanLine size={20} aria-hidden /> {t("pickUp")}</ButtonLink>
          <Button variant="secondary" disabled={busy} onClick={() => api(`/courier/missions/${p.id}/release`, { method: "POST" }).then(() => router.push("/k")).catch(setErr)}>{t("release")}</Button>
        </div>
      ) : null}
      {p.status === "PICKED_UP" || p.status === "DELIVERY_FAILED" ? (
        <Button size="lg" block disabled={busy} onClick={() => post(`/courier/missions/${p.id}/start`, {}, `${t("start")} · ${p.trackingCode}`)}>{p.status === "PICKED_UP" ? t("start") : t("retry")}</Button>
      ) : null}
      {p.status === "RETURN_IN_TRANSIT" ? <Notice>{t("returnNote")}</Notice> : null}
      {p.status === "DELIVERED" ? <Notice tone="delivered">{t("delivered")}</Notice> : null}

      {p.status === "OUT_FOR_DELIVERY" && o.pickupPoint ? (
        <Notice tone="transit">{t("dropAtPoint", { name: o.pickupPoint.name, address: o.pickupPoint.address })}</Notice>
      ) : null}
      {p.status === "AT_PICKUP_POINT" ? <Notice tone="delivered">{t("droppedAtPoint")}</Notice> : null}
      {p.status === "OUT_FOR_DELIVERY" && !o.pickupPoint ? (
        <section className="flex flex-col gap-4 rounded-t-[24px] border-t border-hairline pt-4">
          <Segmented label="" value={mode} onChange={setMode} options={[{ value: "deliver", label: t("deliver") }, { value: "fail", label: t("fail") }]} />
          {mode === "deliver" ? (
            <form className="flex flex-col gap-4" onSubmit={(e) => {
              e.preventDefault();
              post(`/courier/missions/${p.id}/deliver`, { code, collectedDa: Number(amount), gapReason: differs ? gap || null : null }, `${t("deliver")} · ${p.trackingCode}`);
            }}>
              {p.codeLocked ? <Notice>{t("codeLocked")}</Notice> : null}
              <Field label={t("code")}>
                {(id) => <Input id={id} inputMode="numeric" autoComplete="off" maxLength={4} dir="ltr" className="num h-16 text-center text-3xl font-bold tracking-[.6em]" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 4))} />}
              </Field>
              <Field label={t("collected")}>
                {(id) => <Input id={id} inputMode="numeric" className="num" value={amount} onChange={(e) => setCollected(e.target.value.replace(/\D/g, ""))} />}
              </Field>
              {differs ? (
                <Field label={t("gapReason")}>
                  {(id) => <Select id={id} value={gap} onChange={(e) => setGap(e.target.value)}><option value="">—</option>{COLLECTION_GAP_REASONS.map((r) => <option key={r.id} value={r.id}>{label(COLLECTION_GAP_REASONS, r.id, locale)}</option>)}</Select>}
                </Field>
              ) : null}
              <Button type="submit" size="lg" block disabled={busy || code.length !== 4 || (differs && !gap)}>{t("deliver")}</Button>
            </form>
          ) : (
            <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); post(`/courier/missions/${p.id}/fail`, { reason: failReason }, `${t("fail")} · ${p.trackingCode}`); }}>
              <Field label={t("failReason")}>
                {(id) => <Select id={id} value={failReason} onChange={(e) => setFailReason(e.target.value)}>{FAILURE_REASONS.map((r) => <option key={r.id} value={r.id}>{label(FAILURE_REASONS, r.id, locale)}</option>)}</Select>}
              </Field>
              <p className="text-sm text-muted">{t("attempt", { n: p.failedAttempts + 1 })}</p>
              <Button type="submit" variant="danger" size="lg" block disabled={busy}>{t("fail")}</Button>
            </form>
          )}
        </section>
      ) : null}
    </div>
  );
}

export function ScanScreen() {
  const t = useTranslations("courier");
  const tq = useTranslations("offline");
  const tk = useTranslations("courierApp");
  const router = useRouter();
  const [code, setCode] = useState("");
  const [err, setErr] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [camera, setCamera] = useState<"off" | "on" | "error">("off");
  const scannerRef = useRef<{ stop: () => Promise<void> } | null>(null);

  const submit = async (value: string) => {
    if (busy) return;
    setBusy(true);
    setErr(null);
    try {
      const code = value.trim().toUpperCase();
      const r = await courierAction<{ parcel: { id: string } }>("/courier/scan", { trackingCode: code }, `${tk("pickUp")} · ${code}`);
      await scannerRef.current?.stop().catch(() => undefined);
      const pid = r.queued ? await findCachedMission(code) : r.data.parcel.id;
      if (pid) router.push(`/k/missions/${pid}`);
      else { setErr(new Error(tq("queuedUnknown"))); setBusy(false); }
    } catch (e) {
      setErr(e);
      setBusy(false);
    }
  };

  useEffect(() => {
    if (camera !== "on") return;
    let stopped = false;
    import("html5-qrcode").then(({ Html5Qrcode }) => {
      if (stopped) return;
      const s = new Html5Qrcode("qr-reader");
      scannerRef.current = { stop: () => s.stop() };
      s.start({ facingMode: "environment" }, { fps: 10, qrbox: 240 }, (text) => { setCode(text); submit(text); }, () => undefined)
        .catch(() => setCamera("error"));
    });
    return () => { stopped = true; scannerRef.current?.stop().catch(() => undefined); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader back={<BackLink href="/k" />} title={t("scanTitle")} />
      <div className="relative flex aspect-square w-full max-w-[420px] items-center justify-center overflow-hidden rounded-[24px] bg-ink text-paper">
        <div id="qr-reader" className="absolute inset-0 [&_video]:h-full [&_video]:w-full [&_video]:object-cover" />
        {camera !== "on" ? (
          <div className="relative flex flex-col items-center gap-4 p-6 text-center">
            <ScanLine size={56} strokeWidth={1.6} aria-hidden />
            {camera === "error" ? <p className="text-sm">{tk("cameraError")}</p> : null}
            <Button variant="secondary" onClick={() => setCamera("on")}><Camera size={18} aria-hidden /> {tk("camera")}</Button>
          </div>
        ) : null}
      </div>
      <form className="flex max-w-[420px] flex-col gap-3" onSubmit={(e) => { e.preventDefault(); submit(code); }}>
        <Field label={t("scanTyped")}>
          {(id) => <Input id={id} dir="ltr" className="num uppercase" placeholder={t("scanPlaceholder")} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />}
        </Field>
        <ErrorText error={err} />
        <Button type="submit" variant="strong" size="lg" disabled={busy || code.trim().length < 6}>{t("scanTitle")}</Button>
      </form>
    </div>
  );
}

export function CourierCashScreen() {
  const t = useTranslations("courierApp");
  const q = useTyped("/courier/cash", CourierCash, { refetchInterval: 20_000 });
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("cashTitle")} />
      {q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data.items.length === 0 ? (
        <EmptyState text={t("emptyCash")} cta={t("goTo")} href="/k" />
      ) : (
        <>
          <div className="flex h-14 items-center justify-between rounded-[12px] bg-chip-pending-bg px-4">
            <span className="font-bold text-chip-pending-fg">{t("cashBody")}</span><Money da={q.data.sumDa} className="text-lg" />
          </div>
          <ul className="flex flex-col border-t border-hairline">
            {q.data.items.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 border-b border-hairline-soft py-3">
                <span className="flex flex-col"><span className="num text-sm font-bold">{p.trackingCode}</span><span className="text-xs text-muted">{p.company}</span></span>
                <Money da={p.collectedDa} />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
