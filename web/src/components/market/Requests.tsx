"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { ChevronRight, Plus } from "lucide-react";
import { z } from "zod";
import { ApiError } from "@/lib/api/client";
import { useAction, useSession, useTyped } from "@/lib/api/hooks";
import { SpaceDetail } from "@/lib/api/types";
import { OfferT, RequestT, list } from "@/lib/api/more";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Field, Input, Select } from "@/components/ui/Field";
import { ErrorText, Money, Notice, Rows, SectionTitle, fmtDate } from "@/components/ui/Bits";
import { EmptyState, ErrorState, ListSkeleton, PageHeader } from "@/components/ui/States";
import { BackLink, NotFound } from "@/components/shell/DetailPage";
import { SPACE_TYPES, label } from "@/lib/ref/reference";
import { WILAYAS, wilayaName } from "@/lib/ref/wilayas";

const TONE: Record<string, "pending" | "delivered" | "failed" | "neutral"> = {
  OPEN: "pending", MATCHED: "delivered", EXPIRED: "failed", CLOSED: "neutral", SENT: "pending", ACCEPTED: "delivered", DECLINED: "failed", WITHDRAWN: "neutral",
};

export function MarketChip({ status }: { status: string }) {
  const t = useTranslations("market.status");
  return <Chip tone={TONE[status] ?? "neutral"}>{t.has(status) ? t(status) : status}</Chip>;
}

function RequestRows({ items, href }: { items: RequestT[]; href: (r: RequestT) => string }) {
  const t = useTranslations("market");
  const locale = useLocale();
  return (
    <ul className="flex flex-col border-t border-hairline">
      {items.map((r) => (
        <li key={r.id} className="border-b border-hairline-soft">
          <Link href={href(r)} className="flex items-center gap-3 py-3.5 hover:bg-paper">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <MarketChip status={r.status} />
              <p className="truncate text-[15px] font-bold">{r.title}</p>
              <p className="text-sm text-muted">{r.buyer.name} · {wilayaName(r.wilaya, locale)}{r.surfaceM2 ? ` · ${r.surfaceM2} m²` : ""} · {fmtDate(r.createdAt, locale)}</p>
            </div>
            <span className="flex flex-col items-end text-sm"><span className="num font-bold">{r.offerCount}</span><span className="text-xs text-muted">{t("offersShort")}</span></span>
            <ChevronRight size={18} className="text-faint rtl:rotate-180" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function RequestFacts({ r }: { r: RequestT }) {
  const t = useTranslations("market");
  const locale = useLocale();
  return (
    <Rows rows={[
      ...(r.surfaceM2 ? [[t("surface"), <span key="s" className="num">{r.surfaceM2} m²</span>] as [string, React.ReactNode]] : []),
      ...(r.spaceType ? [[t("spaceType"), label(SPACE_TYPES, r.spaceType, locale)] as [string, string]] : []),
      ...(r.budgetDa != null ? [[t("budget"), <Money key="b" da={r.budgetDa} />] as [string, React.ReactNode]] : []),
      [t("wilaya"), wilayaName(r.wilaya, locale)],
      ...(r.neededBy ? [[t("startDate"), r.neededBy] as [string, string]] : []),
      ...(r.description ? [[t("details"), r.description] as [string, string]] : []),
    ]} />
  );
}

/* ------------------------------------------------------------------ seller */

export function SellerRequests() {
  const t = useTranslations("market");
  const q = useTyped("/merchant/requests", list(RequestT));
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("myRequests")} actions={<ButtonLink href="/s/requests/new" variant="strong"><Plus size={18} aria-hidden /> {t("newRequest")}</ButtonLink>} />
      {q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data.items.length === 0 ? (
        <EmptyState text={t("emptySeller")} cta={t("newRequest")} href="/s/requests/new" />
      ) : <RequestRows items={q.data.items} href={(r) => `/s/requests/${r.id}`} />}
    </div>
  );
}

export function NewSpaceRequest() {
  const t = useTranslations("market");
  const tc = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  const org = useSession().data?.org;
  const act = useAction<RequestT>({ onSuccess: (r) => router.replace(`/s/requests/${r.id}`) });
  const preset = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
  const [f, setF] = useState({ title: preset?.get("q") ?? "", description: "", wilaya: preset?.get("wilaya") ?? String(org?.wilaya ?? 16), start: "", surface: "", type: preset?.get("type") ?? "", budget: "" });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const digits = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value.replace(/\D/g, "") });
  return (
    <div className="flex max-w-[720px] flex-col gap-6">
      <PageHeader back={<BackLink href="/s/requests" />} title={t("newRequest")} />
      <p className="text-[15px] text-muted">{t("newRequestBody")}</p>
      <form className="flex flex-col gap-4" onSubmit={(e) => {
        e.preventDefault();
        act.mutate({ path: "/merchant/requests", body: {
          title: f.title.trim(), description: f.description.trim(), wilaya: Number(f.wilaya), neededBy: f.start || null,
          surfaceM2: f.surface ? Number(f.surface) : null, spaceType: f.type || null, budgetDa: f.budget ? Number(f.budget) : null,
        } });
      }}>
        <Field label={t("titleField")}>{(id) => <Input id={id} value={f.title} onChange={set("title")} placeholder={t("titlePh")} />}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("surface")}>{(id) => <Input id={id} inputMode="numeric" className="num" value={f.surface} onChange={digits("surface")} />}</Field>
          <Field label={t("spaceType")}>{(id) => <Select id={id} value={f.type} onChange={set("type")}><option value="">—</option>{SPACE_TYPES.map((s) => <option key={s.id} value={s.id}>{label(SPACE_TYPES, s.id, locale)}</option>)}</Select>}</Field>
          <Field label={t("wilaya")}>{(id) => <Select id={id} value={f.wilaya} onChange={set("wilaya")}>{WILAYAS.map((w) => <option key={w.code} value={w.code}>{String(w.code).padStart(2, "0")} · {locale === "ar" ? w.ar : w.fr}</option>)}</Select>}</Field>
          <Field label={t("startDate")}>{(id) => <Input id={id} type="date" value={f.start} onChange={set("start")} />}</Field>
        </div>
        <Field label={t("budget")}>{(id) => <Input id={id} inputMode="numeric" className="num" value={f.budget} onChange={digits("budget")} />}</Field>
        <Field label={`${t("details")} (${tc("optional")})`}>
          {(id) => <textarea id={id} rows={3} value={f.description} onChange={set("description")} className="w-full rounded-[12px] bg-sand px-4 py-3 text-base outline-none focus:bg-white focus:shadow-[inset_0_0_0_2px_#14211C]" />}
        </Field>
        <ErrorText error={act.error} />
        <Button type="submit" size="lg" disabled={act.isPending || f.title.trim().length < 3}>{t("publish")}</Button>
      </form>
    </div>
  );
}

export function SellerRequestDetail({ id }: { id: string }) {
  const t = useTranslations("market");
  const tc = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  const q = useTyped(`/merchant/requests/${id}`, RequestT, { refetchInterval: 20_000 });
  const act = useAction();
  const accept = useAction({ onSuccess: () => router.push("/s/bookings") });
  const [accepting, setAccepting] = useState<string | null>(null);
  const [f, setF] = useState({ start: "", months: "3" });
  if (q.isPending) return <ListSkeleton rows={4} />;
  if (q.isError) return q.error instanceof ApiError && q.error.status === 404 ? <NotFound back="/s/requests" /> : <ErrorState onRetry={() => q.refetch()} />;
  const r = q.data;
  const offers = r.offers ?? [];
  const open = r.status === "OPEN" || r.status === "MATCHED";
  const best = offers.filter((o) => o.status === "SENT").sort((a, b) => a.unitPriceDa - b.unitPriceDa)[0];
  return (
    <div className="flex flex-col gap-6">
      <PageHeader back={<BackLink href="/s/requests" />} title={r.title} actions={<div className="flex items-center gap-2"><MarketChip status={r.status} />
        {open ? <Button size="sm" variant="secondary" disabled={act.isPending} onClick={() => act.mutate({ path: `/merchant/requests/${r.id}/close` })}>{t("close")}</Button> : null}</div>} />
      <RequestFacts r={r} />
      <Notice tone="transit">{t("matched", { n: r.matchedCount })}</Notice>
      <ErrorText error={act.error ?? accept.error} />
      <section>
        <SectionTitle>{t("offersCompare", { n: offers.length })}</SectionTitle>
        {offers.length === 0 ? <p className="border-t border-hairline py-4 text-sm text-muted">{t("noOffersYet")}</p> : (
          <ul className="flex flex-col border-t border-hairline">
            {offers.map((o) => (
              <li key={o.id} className={`flex flex-col gap-2 border-b border-hairline-soft py-3.5 ${o.id === best?.id ? "bg-paper" : ""}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2"><MarketChip status={o.status} />{o.id === best?.id ? <Chip tone="delivered">{t("best")}</Chip> : null}</div>
                    {o.space ? <Link className="text-[15px] font-bold text-green underline" href={`/spaces/${o.space.id}`}>{o.space.title}</Link> : null}
                    <p className="text-sm text-muted">{o.seller.name}{o.space ? ` · ${o.space.commune}, ${wilayaName(o.space.wilaya, locale)}` : ""}{o.space?.surfaceM2 ? ` · ${o.space.surfaceM2} m²` : ""}</p>
                    {o.message ? <p className="text-sm">« {o.message} »</p> : null}
                  </div>
                  <span><Money da={o.unitPriceDa} /> <span className="text-xs text-muted">{t("perMonth")}</span></span>
                </div>
                {o.status === "SENT" && open ? (
                  accepting === o.id ? (
                    <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); accept.mutate({ path: `/merchant/offers/${o.id}/accept`, body: { startDate: f.start, months: Number(f.months) } }); }}>
                      <Field label={t("startDate")}>{(fid) => <Input id={fid} type="date" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} />}</Field>
                      <Field label={t("months")}>{(fid) => <Input id={fid} inputMode="numeric" className="num w-24" value={f.months} onChange={(e) => setF({ ...f, months: e.target.value.replace(/\D/g, "") })} />}</Field>
                      <Button type="submit" disabled={accept.isPending || !f.start || !f.months}>{t("book")}</Button>
                      <Button variant="ghost" onClick={() => setAccepting(null)}>{tc("cancel")}</Button>
                    </form>
                  ) : (
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => setAccepting(o.id)}>{t("accept")}</Button>
                      <Button size="sm" variant="secondary" disabled={act.isPending} onClick={() => act.mutate({ path: `/merchant/offers/${o.id}/decline` })}>{t("decline")}</Button>
                    </div>
                  )
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ warehouse owner */

const SpacesList = z.object({ items: z.array(SpaceDetail) });

export function HostRequests() {
  const t = useTranslations("market");
  const q = useTyped("/provider/requests", list(RequestT), { refetchInterval: 30_000 });
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("incoming")} />
      {q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data.items.length === 0 ? (
        <EmptyState text={t("emptyHost")} cta={t("addSpace")} href="/h/spaces/new" />
      ) : <RequestRows items={q.data.items} href={(r) => `/h/requests/${r.id}`} />}
    </div>
  );
}

export function HostRequestDetail({ id }: { id: string }) {
  const t = useTranslations("market");
  const tc = useTranslations("common");
  const router = useRouter();
  const q = useTyped(`/provider/requests/${id}`, RequestT);
  const spaces = useTyped("/host/spaces", SpacesList);
  const act = useAction();
  const mute = useAction({ onSuccess: () => router.push("/h/requests") });
  const [f, setF] = useState({ space: "", price: "", message: "" });
  if (q.isPending) return <ListSkeleton rows={4} />;
  if (q.isError) return q.error instanceof ApiError && q.error.status === 404 ? <NotFound back="/h/requests" /> : <ErrorState onRetry={() => q.refetch()} />;
  const r = q.data;
  const mine = r.offers ?? [];
  const options = (spaces.data?.items ?? []).filter((s) => s.status === "PUBLISHED");
  const space = f.space || options[0]?.id || "";
  const open = r.status === "OPEN" || r.status === "MATCHED";
  return (
    <div className="flex flex-col gap-6">
      <PageHeader back={<BackLink href="/h/requests" />} title={r.title} actions={<div className="flex items-center gap-2"><MarketChip status={r.status} />
        <Button size="sm" variant="secondary" disabled={mute.isPending} onClick={() => mute.mutate({ path: `/provider/requests/${r.id}/mute` })}>{t("mute")}</Button></div>} />
      <p className="text-sm text-muted">{r.buyer.name}</p>
      <RequestFacts r={r} />
      {mine.length ? (
        <section>
          <SectionTitle>{t("myOffers")}</SectionTitle>
          <ul className="flex flex-col border-t border-hairline">
            {mine.map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-3 border-b border-hairline-soft py-3">
                <span className="text-[15px] font-bold">{o.space?.title}</span>
                <span className="flex items-center gap-2"><Money da={o.unitPriceDa} /><MarketChip status={o.status} /></span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {open ? (
        <form className="flex max-w-[640px] flex-col gap-4 rounded-[24px] border border-hairline p-5" onSubmit={(e) => {
          e.preventDefault();
          act.mutate({ path: `/provider/requests/${r.id}/offers`, body: { spaceId: space, unitPriceDa: Number(f.price), message: f.message.trim() } },
            { onSuccess: () => setF({ space: "", price: "", message: "" }) });
        }}>
          <h2 className="text-lg font-extrabold">{t("makeOffer")}</h2>
          {options.length === 0 ? <p className="text-sm text-muted">{t("needSpace")}</p> : (
            <>
              <Field label={t("space")}>{(fid) => <Select id={fid} value={space} onChange={(e) => setF({ ...f, space: e.target.value })}>{options.map((o) => <option key={o.id} value={o.id}>{o.title}</option>)}</Select>}</Field>
              <Field label={t("pricePerMonth")}>{(fid) => <Input id={fid} inputMode="numeric" className="num" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value.replace(/\D/g, "") })} />}</Field>
              <Field label={`${t("message")} (${tc("optional")})`}>{(fid) => <Input id={fid} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} />}</Field>
              <ErrorText error={act.error} />
              <Button type="submit" variant="strong" disabled={act.isPending || !f.price || !space}>{t("sendOffer")}</Button>
            </>
          )}
        </form>
      ) : null}
    </div>
  );
}

export function HostOffers() {
  const t = useTranslations("market");
  const q = useTyped("/provider/offers", list(OfferT));
  const act = useAction();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("myOffers")} />
      <ErrorText error={act.error} />
      {q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data.items.length === 0 ? (
        <EmptyState text={t("emptyOffers")} cta={t("incoming")} href="/h/requests" />
      ) : (
        <ul className="flex flex-col border-t border-hairline">
          {q.data.items.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center gap-3 border-b border-hairline-soft py-3.5">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <MarketChip status={o.status} />
                <p className="truncate text-[15px] font-bold">{o.request?.title}</p>
                <p className="text-sm text-muted">{o.request?.buyer} · {o.space?.title}</p>
              </div>
              <Money da={o.unitPriceDa} />
              {o.status === "SENT" ? <Button size="sm" variant="secondary" disabled={act.isPending} onClick={() => act.mutate({ path: `/provider/offers/${o.id}/withdraw` })}>{t("withdraw")}</Button> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
