"use client";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Bell, Star, Trash2 } from "lucide-react";
import clsx from "clsx";
import { z } from "zod";
import { useAction, useSession, useTyped } from "@/lib/api/hooks";
import { DisputeT, LineT, list } from "@/lib/api/more";
import { Button, IconButton } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Field, Input } from "@/components/ui/Field";
import { ErrorText, Money, Notice, SectionTitle, fmtDate } from "@/components/ui/Bits";
import { EmptyState, ErrorState, ListSkeleton, PageHeader } from "@/components/ui/States";
import { Sheet } from "@/components/ui/Sheet";

/* ---------------------------------------------------------------- ratings */

const Mine = z.object({ given: z.array(z.object({ orderId: z.string().nullable(), bookingId: z.string().nullable(), toOrgId: z.string(), stars: z.number() })) });

export function Stars({ value, onChange, size = 22 }: { value: number; onChange?: (n: number) => void; size?: number }) {
  return (
    <span className="inline-flex gap-0.5" role={onChange ? "radiogroup" : "img"} aria-label={`${value}/5`}>
      {[1, 2, 3, 4, 5].map((n) => {
        const icon = <Star size={size} aria-hidden className={n <= value ? "fill-amber text-amber" : "text-sand-strong"} />;
        return onChange ? <button key={n} type="button" role="radio" aria-checked={n === value} aria-label={`${n}`} onClick={() => onChange(n)} className="p-0.5">{icon}</button> : <span key={n}>{icon}</span>;
      })}
    </span>
  );
}

export function RateBox({ orderId, bookingId, targets }: { orderId?: string; bookingId?: string; targets: { id: string; name: string }[] }) {
  const t = useTranslations("records");
  const mine = useTyped("/ratings/mine", Mine);
  const act = useAction();
  const [stars, setStars] = useState<Record<string, number>>({});
  const [comment, setComment] = useState("");
  const done = (id: string) => mine.data?.given.find((g) => g.toOrgId === id && (orderId ? g.orderId === orderId : g.bookingId === bookingId));
  return (
    <section className="flex flex-col gap-3 rounded-[24px] border border-hairline p-4">
      <SectionTitle>{t("rate")}</SectionTitle>
      {targets.map((o) => {
        const d = done(o.id);
        return (
          <div key={o.id} className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[15px] font-bold">{o.name}</span>
            {d ? <Stars value={d.stars} size={18} /> : (
              <span className="flex items-center gap-2">
                <Stars value={stars[o.id] ?? 0} onChange={(n) => setStars({ ...stars, [o.id]: n })} />
                <Button size="sm" disabled={!stars[o.id] || act.isPending}
                  onClick={() => act.mutate({ path: "/ratings", body: { orderId, bookingId, toOrgId: o.id, stars: stars[o.id], comment } })}>{t("send")}</Button>
              </span>
            )}
          </div>
        );
      })}
      {targets.some((o) => !done(o.id)) ? <Input aria-label={t("comment")} placeholder={t("comment")} value={comment} onChange={(e) => setComment(e.target.value)} /> : null}
      <ErrorText error={act.error} />
    </section>
  );
}

/* ---------------------------------------------------------------- disputes */

export function DisputeBox({ orderId, bookingId }: { orderId?: string; bookingId?: string }) {
  const t = useTranslations("records");
  const q = useTyped("/disputes", list(DisputeT));
  const act = useAction();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const existing = q.data?.items.find((d) => (orderId ? d.orderId === orderId : d.bookingId === bookingId));
  if (existing) {
    return <Notice tone={existing.status === "OPEN" ? "pending" : "delivered"}>{existing.status === "OPEN" ? t("disputeOpen") : `${t("disputeResolved")} : ${existing.resolution}`}</Notice>;
  }
  if (!open) return <Button size="sm" variant="ghost" className="self-start text-error" onClick={() => setOpen(true)}>{t("openDispute")}</Button>;
  return (
    <form className="flex flex-col gap-2 rounded-[12px] bg-paper p-3" onSubmit={(e) => { e.preventDefault(); act.mutate({ path: "/disputes", body: { orderId, bookingId, reason: reason.trim() } }); }}>
      <Field label={t("disputeReason")} hint={t("disputeHint")}>{(id) => <Input id={id} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
      <ErrorText error={act.error} />
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" onClick={() => setOpen(false)}>{t("cancel")}</Button>
        <Button type="submit" size="sm" variant="danger" disabled={act.isPending || reason.trim().length < 5}>{t("openDispute")}</Button>
      </div>
    </form>
  );
}

/* ---------------------------------------------------------------- settlements */

const Settle = z.object({ items: z.array(LineT), toReceiveDa: z.number(), toPayDa: z.number(), frozen: z.number() });

export function Settlements() {
  const t = useTranslations("records");
  const locale = useLocale();
  const org = useSession().data?.org;
  const q = useTyped("/settlements", Settle, { refetchInterval: 30_000 });
  const disputes = useTyped("/disputes", list(DisputeT));
  const act = useAction();
  const [tab, setTab] = useState<"DUE" | "PAID" | "ALL">("DUE");
  const items = (q.data?.items ?? []).filter((l) => tab === "ALL" || (tab === "DUE" ? l.status !== "PAID" : l.status === "PAID"));
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("settlements")} />
      <p className="text-sm text-muted">{t("settlementsBody")}</p>
      {q.data ? (
        <div className="grid grid-cols-2 border-t border-hairline md:grid-cols-3">
          {[[t("toReceive"), <Money key="r" da={q.data.toReceiveDa} className="text-green" />], [t("toPay"), <Money key="p" da={q.data.toPayDa} />], [t("frozen"), <span key="f" className="num">{q.data.frozen}</span>]].map(([l, v], i) => (
            <div key={i} className="flex flex-col border-b border-hairline py-3.5 pe-3"><p className="text-[22px] font-extrabold md:text-[26px]">{v}</p><p className="text-sm text-muted">{l}</p></div>
          ))}
        </div>
      ) : null}
      <div className="flex gap-2">
        {(["DUE", "PAID", "ALL"] as const).map((k) => (
          <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} className={clsx("h-9 rounded-full px-4 text-sm", tab === k ? "bg-ink font-bold text-white" : "bg-sand font-semibold")}>{t(`tab${k}`)}</button>
        ))}
      </div>
      <ErrorText error={act.error} />
      {q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : items.length === 0 ? (
        <EmptyState text={t("emptySettlements")} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-separate border-spacing-0 text-[15px]">
            <thead><tr>{[t("kind"), t("from"), t("to"), t("amount"), t("statusCol"), ""].map((h, i) => <th key={i} className="border-b border-hairline p-3 text-start text-xs font-bold uppercase tracking-[.5px] text-muted">{h}</th>)}</tr></thead>
            <tbody>
              {items.map((l) => {
                const incoming = l.party.id === org?.id && l.payer.id !== org?.id;
                return (
                  <tr key={l.id}>
                    <td className="border-b border-hairline-soft p-3"><span className="font-bold">{t(`kinds.${l.kind}`)}</span><p className="text-xs text-muted">{l.note}{l.dueDate ? ` · ${l.dueDate}` : ""}</p></td>
                    <td className="border-b border-hairline-soft p-3 text-sm">{l.payer.name}</td>
                    <td className="border-b border-hairline-soft p-3 text-sm">{l.party.name}</td>
                    <td className="border-b border-hairline-soft p-3"><Money da={l.amountDa} className={incoming ? "text-green" : undefined} /></td>
                    <td className="border-b border-hairline-soft p-3"><Chip tone={l.status === "PAID" ? "delivered" : l.status === "FROZEN" ? "failed" : "pending"}>{t(`status.${l.status}`)}</Chip>
                      {l.paidAt ? <p className="num text-xs text-muted">{fmtDate(l.paidAt, locale)}</p> : null}</td>
                    <td className="border-b border-hairline-soft p-2 text-end">
                      {l.status === "DUE" ? <Button size="sm" variant="secondary" disabled={act.isPending} onClick={() => act.mutate({ path: `/settlements/${l.id}/paid` })}>{t("markPaid")}</Button> : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {disputes.data?.items.length ? (
        <section>
          <SectionTitle>{t("disputes")}</SectionTitle>
          <ul className="flex flex-col border-t border-hairline">
            {disputes.data.items.map((d) => (
              <li key={d.id} className="flex flex-col gap-1 border-b border-hairline-soft py-3">
                <div className="flex flex-wrap items-center gap-2"><Chip tone={d.status === "OPEN" ? "failed" : "delivered"}>{t(`dispute.${d.status}`)}</Chip><span className="text-sm font-bold">{d.subject}</span></div>
                <p className="text-sm">{d.reason}</p>
                {d.resolution ? <p className="text-sm text-muted">{t("resolution")} : {d.resolution}</p> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

/* ---------------------------------------------------------------- notifications */

const Notes = z.object({ items: z.array(z.object({ id: z.string(), kind: z.string(), title: z.string(), link: z.string(), read: z.boolean(), createdAt: z.string() })), unread: z.number() });

function DeviceAlerts() {
  const t = useTranslations("records");
  const [perm, setPerm] = useState<string>(() => (typeof Notification === "undefined" ? "unsupported" : Notification.permission));
  if (perm === "unsupported") return null;
  if (perm === "granted") return <p className="pb-2 text-sm font-bold text-success">{t("deviceOn")}</p>;
  if (perm === "denied") return <p className="pb-2 text-sm text-muted">{t("deviceDenied")}</p>;
  return <Button size="sm" variant="secondary" className="mb-3" onClick={() => Notification.requestPermission().then(setPerm)}><Bell size={16} aria-hidden /> {t("deviceOptIn")}</Button>;
}

/** Shows new in-app notifications as device notifications (opt-in), through the service worker when available. */
function useDeviceAlerts(items: { id: string; title: string; link: string; read: boolean }[] | undefined) {
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!items) return;
    if (seen.current === null) { seen.current = new Set(items.map((n) => n.id)); return; }
    const fresh = items.filter((n) => !n.read && !seen.current!.has(n.id));
    fresh.forEach((n) => seen.current!.add(n.id));
    if (!fresh.length || typeof Notification === "undefined" || Notification.permission !== "granted") return;
    navigator.serviceWorker?.getRegistration().then((reg) => {
      for (const n of fresh.slice(0, 3)) {
        const opts = { body: "Silo", icon: "/icon-192.png", tag: n.id, data: { link: n.link } };
        if (reg) reg.showNotification(n.title, opts);
        else new Notification(n.title, opts);
      }
    });
  }, [items]);
}

export function NotificationsBell({ className }: { className?: string }) {
  const t = useTranslations("records");
  const locale = useLocale();
  const q = useTyped("/notifications", Notes, { refetchInterval: 30_000 });
  const read = useAction();
  const [open, setOpen] = useState(false);
  const unread = q.data?.unread ?? 0;
  useDeviceAlerts(q.data?.items);
  return (
    <>
      <button type="button" aria-label={`${t("notifications")}${unread ? ` (${unread})` : ""}`} onClick={() => { setOpen(true); if (unread) read.mutate({ path: "/notifications/read" }); }}
        className={clsx("relative inline-flex size-11 items-center justify-center rounded-full hover:bg-sand", className)}>
        <Bell size={22} strokeWidth={2.2} aria-hidden />
        {unread ? <span className="num absolute end-1.5 top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-error px-1 text-[11px] font-bold text-white">{unread > 9 ? "9+" : unread}</span> : null}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={t("notifications")}>
        <DeviceAlerts />
        {!q.data?.items.length ? <p className="py-6 text-sm text-muted">{t("noNotifications")}</p> : (
          <ul className="flex flex-col">
            {q.data.items.map((n) => {
              const body = <><p className={clsx("text-[15px]", n.read ? "font-medium" : "font-extrabold")}>{n.title}</p><p className="num text-xs text-muted">{fmtDate(n.createdAt, locale)}</p></>;
              return <li key={n.id} className="border-b border-hairline-soft">{n.link ? <Link href={n.link} onClick={() => setOpen(false)} className="flex flex-col gap-0.5 py-3 hover:bg-paper">{body}</Link> : <div className="flex flex-col gap-0.5 py-3">{body}</div>}</li>;
            })}
          </ul>
        )}
      </Sheet>
    </>
  );
}

/* ---------------------------------------------------------------- saved searches */

const Saved = z.object({ items: z.array(z.object({ id: z.string(), kind: z.string(), query: z.string(), filters: z.record(z.string(), z.string()), alert: z.boolean(), createdAt: z.string() })) });

export function SavedSearches() {
  const t = useTranslations("records");
  const ts = useTranslations("search");
  const q = useTyped("/saved-searches", Saved);
  const act = useAction();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("savedSearches")} />
      <p className="text-sm text-muted">{t("savedBody")}</p>
      {q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data.items.length === 0 ? (
        <EmptyState text={t("emptySaved")} cta={ts("submit")} href="/search" />
      ) : (
        <ul className="flex flex-col border-t border-hairline">
          {q.data.items.map((s) => {
            const params = new URLSearchParams({ tab: s.kind, ...(s.query ? { q: s.query } : {}), ...s.filters });
            return (
              <li key={s.id} className="flex items-center gap-3 border-b border-hairline-soft py-3">
                <Link href={`/search?${params}`} className="flex min-w-0 flex-1 flex-col hover:underline">
                  <span className="text-[15px] font-bold">« {s.query || "*"} »</span>
                  <span className="text-sm text-muted">{s.kind === "products" ? ts("products") : ts("spaces")}{Object.keys(s.filters).length ? ` · ${Object.entries(s.filters).map(([k, v]) => `${k}=${v}`).join(", ")}` : ""}</span>
                </Link>
                {s.alert ? <Chip tone="transit">{t("alertOn")}</Chip> : null}
                <IconButton label={t("delete")} className="bg-transparent" onClick={() => act.mutate({ path: `/saved-searches/${s.id}`, method: "DELETE" })}><Trash2 size={18} /></IconButton>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function SaveSearchButton({ kind, query, filters }: { kind: "products" | "spaces"; query: string; filters: Record<string, string> }) {
  const t = useTranslations("search");
  const s = useSession();
  const act = useAction();
  if (!s.data) return null;
  if (act.isSuccess) return <span className="text-sm font-bold text-success">{t("saved")}</span>;
  return <Button size="sm" variant="secondary" disabled={act.isPending} onClick={() => act.mutate({ path: "/saved-searches", body: { kind, query, filters, alert: true } })}><Bell size={16} aria-hidden /> {t("saveSearch")}</Button>;
}
