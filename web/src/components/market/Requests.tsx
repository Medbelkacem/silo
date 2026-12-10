"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { ChevronRight, Plus } from "lucide-react";
import clsx from "clsx";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { api, ApiError } from "@/lib/api/client";
import { useAction, useSession, useTyped } from "@/lib/api/hooks";
import { Quote, SellerProduct, SpaceDetail } from "@/lib/api/types";
import { OfferT, RequestT, list } from "@/lib/api/more";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Field, Input, Select } from "@/components/ui/Field";
import { ErrorText, Money, Notice, Rows, SectionTitle, fmtDate } from "@/components/ui/Bits";
import { EmptyState, ErrorState, ListSkeleton, PageHeader } from "@/components/ui/States";
import { BackLink, NotFound } from "@/components/shell/DetailPage";
import { CATEGORIES, SPACE_TYPES, label } from "@/lib/ref/reference";
import { WILAYAS, wilayaName } from "@/lib/ref/wilayas";
import { normalizePhone } from "@/lib/format";

const TONE: Record<string, "pending" | "delivered" | "failed" | "neutral" | "transit"> = {
  OPEN: "pending", MATCHED: "delivered", EXPIRED: "failed", CLOSED: "neutral",
  SENT: "pending", ACCEPTED: "delivered", DECLINED: "failed", WITHDRAWN: "neutral",
};

export function MarketChip({ status }: { status: string }) {
  const t = useTranslations("market.status");
  return <Chip tone={TONE[status] ?? "neutral"}>{t.has(status) ? t(status) : status}</Chip>;
}

function WilayaSelect({ value, onChange, id }: { value: string; onChange: (v: string) => void; id: string }) {
  const locale = useLocale();
  return (
    <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
      {WILAYAS.map((w) => <option key={w.code} value={w.code}>{String(w.code).padStart(2, "0")} · {locale === "ar" ? w.ar : w.fr}</option>)}
    </Select>
  );
}

/* ------------------------------------------------------------------ buyer */

export function BuyerRequests() {
  const t = useTranslations("market");
  const q = useTyped("/buyer/requests", list(RequestT));
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("myRequests")} actions={<ButtonLink href="/b/requests/new" variant="strong"><Plus size={18} aria-hidden /> {t("newRequest")}</ButtonLink>} />
      {q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data.items.length === 0 ? (
        <EmptyState text={t("emptyBuyer")} cta={t("newRequest")} href="/b/requests/new" />
      ) : <RequestRows items={q.data.items} href={(r) => `/b/requests/${r.id}`} />}
    </div>
  );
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
              <div className="flex flex-wrap items-center gap-2"><MarketChip status={r.status} /><Chip>{r.kind === "PRODUCT" ? t("product") : t("space")}</Chip></div>
              <p className="truncate text-[15px] font-bold">{r.title}</p>
              <p className="text-sm text-muted">{r.buyer.name} · {wilayaName(r.wilaya, locale)} · {fmtDate(r.createdAt, locale)}</p>
            </div>
            <span className="flex flex-col items-end text-sm"><span className="num font-bold">{r.offerCount}</span><span className="text-xs text-muted">{t("offersShort")}</span></span>
            <ChevronRight size={18} className="text-faint rtl:rotate-180" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function NewRequestForm() {
  const t = useTranslations("market");
  const tc = useTranslations("common");
  const locale = useLocale();
  const sp = useSearchParams();
  const router = useRouter();
  const org = useSession().data?.org;
  const act = useAction<RequestT>({ onSuccess: (r) => router.replace(`/b/requests/${r.id}`) });
  const [kind, setKind] = useState<"PRODUCT" | "SPACE">(sp.get("kind") === "space" ? "SPACE" : "PRODUCT");
  const [f, setF] = useState({
    title: sp.get("q") ?? "", description: "", categoryId: sp.get("category") ?? "", qty: "", target: "",
    wilaya: sp.get("wilaya") ?? String(org?.wilaya ?? 16), neededBy: "", surface: "", spaceType: "", budget: "",
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const digits = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value.replace(/\D/g, "") });
  const n = (v: string) => (v ? Number(v) : null);
  return (
    <div className="flex max-w-[720px] flex-col gap-6">
      <PageHeader back={<BackLink href="/b/requests" />} title={t("newRequest")} />
      <p className="text-[15px] text-muted">{t("newRequestBody")}</p>
      <form className="flex flex-col gap-4" onSubmit={(e) => {
        e.preventDefault();
        act.mutate({ path: "/buyer/requests", body: {
          kind, title: f.title.trim(), description: f.description.trim(), wilaya: Number(f.wilaya), neededBy: f.neededBy || null,
          ...(kind === "PRODUCT"
            ? { categoryId: f.categoryId || null, qty: n(f.qty), targetPriceDa: n(f.target) }
            : { surfaceM2: n(f.surface), spaceType: f.spaceType || null, budgetDa: n(f.budget) }),
        } });
      }}>
        <div className="grid grid-cols-2 gap-2">
          {(["PRODUCT", "SPACE"] as const).map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}
              className={clsx("h-11 rounded-full text-sm", kind === k ? "bg-ink font-bold text-white" : "bg-sand font-semibold")}>{k === "PRODUCT" ? t("product") : t("space")}</button>
          ))}
        </div>
        <Field label={t("titleField")}>{(id) => <Input id={id} value={f.title} onChange={set("title")} placeholder={kind === "PRODUCT" ? t("titlePhProduct") : t("titlePhSpace")} />}</Field>
        {kind === "PRODUCT" ? (
          <>
            <Field label={t("category")}>
              {(id) => <Select id={id} value={f.categoryId} onChange={set("categoryId")}><option value="">—</option>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{label(CATEGORIES, c.id, locale)}</option>)}</Select>}
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={tc("qty")}>{(id) => <Input id={id} inputMode="numeric" className="num" value={f.qty} onChange={digits("qty")} />}</Field>
              <Field label={t("targetPrice")}>{(id) => <Input id={id} inputMode="numeric" className="num" value={f.target} onChange={digits("target")} />}</Field>
            </div>
          </>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("surface")}>{(id) => <Input id={id} inputMode="numeric" className="num" value={f.surface} onChange={digits("surface")} />}</Field>
              <Field label={t("spaceType")}>
                {(id) => <Select id={id} value={f.spaceType} onChange={set("spaceType")}><option value="">—</option>{SPACE_TYPES.map((s) => <option key={s.id} value={s.id}>{label(SPACE_TYPES, s.id, locale)}</option>)}</Select>}
              </Field>
            </div>
            <Field label={t("budget")}>{(id) => <Input id={id} inputMode="numeric" className="num" value={f.budget} onChange={digits("budget")} />}</Field>
          </>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("wilaya")}>{(id) => <WilayaSelect id={id} value={f.wilaya} onChange={(v) => setF({ ...f, wilaya: v })} />}</Field>
          <Field label={kind === "PRODUCT" ? t("neededBy") : t("startDate")}>{(id) => <Input id={id} type="date" value={f.neededBy} onChange={set("neededBy")} />}</Field>
        </div>
        <Field label={`${t("details")} (${tc("optional")})`}>
          {(id) => <textarea id={id} rows={3} value={f.description} onChange={set("description")} className="w-full rounded-[12px] bg-sand px-4 py-3 text-base outline-none focus:bg-white focus:shadow-[inset_0_0_0_2px_#14211C]" />}
        </Field>
        <ErrorText error={act.error} />
        <Button type="submit" size="lg" disabled={act.isPending || f.title.trim().length < 3}>{t("publish")}</Button>
      </form>
    </div>
  );
}

export function BuyerRequestDetail({ id }: { id: string }) {
  const t = useTranslations("market");
  const locale = useLocale();
  const q = useTyped(`/buyer/requests/${id}`, RequestT, { refetchInterval: 20_000 });
  const act = useAction();
  const [accepting, setAccepting] = useState<string | null>(null);
  if (q.isPending) return <ListSkeleton rows={4} />;
  if (q.isError) return q.error instanceof ApiError && q.error.status === 404 ? <NotFound back="/b/requests" /> : <ErrorState onRetry={() => q.refetch()} />;
  const r = q.data;
  const offers = r.offers ?? [];
  const open = r.status === "OPEN" || r.status === "MATCHED";
  const best = offers.filter((o) => o.status === "SENT").sort((a, b) => a.unitPriceDa - b.unitPriceDa)[0];
  return (
    <div className="flex flex-col gap-6">
      <PageHeader back={<BackLink href="/b/requests" />} title={r.title} actions={<div className="flex items-center gap-2"><MarketChip status={r.status} />
        {open ? <Button size="sm" variant="secondary" disabled={act.isPending} onClick={() => act.mutate({ path: `/buyer/requests/${r.id}/close` })}>{t("close")}</Button> : null}</div>} />
      <RequestFacts r={r} />
      <Notice tone="transit">{t("matched", { n: r.matchedCount })}</Notice>
      <ErrorText error={act.error} />
      <section>
        <SectionTitle>{t("offersCompare", { n: offers.length })}</SectionTitle>
        {offers.length === 0 ? <p className="border-t border-hairline py-4 text-sm text-muted">{t("noOffersYet")}</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-separate border-spacing-0 text-[15px]">
              <thead><tr>{[t("from"), r.kind === "PRODUCT" ? t("product") : t("space"), t("unitPrice"), r.kind === "PRODUCT" ? t("total") : "", t("statusCol"), ""].map((h, i) =>
                <th key={i} className="border-b border-hairline p-3 text-start text-xs font-bold uppercase tracking-[.5px] text-muted">{h}</th>)}</tr></thead>
              <tbody>
                {offers.map((o) => (
                  <tr key={o.id} className={o.id === best?.id ? "bg-paper" : undefined}>
                    <td className="border-b border-hairline-soft p-3"><span className="font-bold">{o.seller.name}</span><br /><span className="text-xs text-muted">{wilayaName(o.seller.wilaya, locale)}</span></td>
                    <td className="border-b border-hairline-soft p-3">{o.product ? <Link className="text-green underline" href={`/products/${o.product.id}`}>{o.product.name}</Link>
                      : o.space ? <Link className="text-green underline" href={`/spaces/${o.space.id}`}>{o.space.title}</Link> : null}
                      {o.message ? <p className="text-xs text-muted">{o.message}</p> : null}</td>
                    <td className="border-b border-hairline-soft p-3"><Money da={o.unitPriceDa} />{r.kind === "SPACE" ? <span className="text-xs text-muted"> {t("perMonth")}</span> : null}{o.id === best?.id ? <p className="text-xs font-bold text-green">{t("best")}</p> : null}</td>
                    <td className="border-b border-hairline-soft p-3">{r.kind === "PRODUCT" ? <><Money da={o.totalDa} /><p className="num text-xs text-muted">× {o.qty}</p></> : null}</td>
                    <td className="border-b border-hairline-soft p-3"><MarketChip status={o.status} /></td>
                    <td className="border-b border-hairline-soft p-2 text-end">
                      {o.status === "SENT" && open ? (
                        <div className="flex justify-end gap-2">
                          <Button size="sm" onClick={() => setAccepting(o.id)}>{t("accept")}</Button>
                          <Button size="sm" variant="secondary" disabled={act.isPending} onClick={() => act.mutate({ path: `/buyer/offers/${o.id}/decline` })}>{t("decline")}</Button>
                        </div>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {accepting ? <AcceptOffer offer={offers.find((o) => o.id === accepting)!} request={r} onCancel={() => setAccepting(null)} /> : null}
    </div>
  );
}

function RequestFacts({ r }: { r: RequestT }) {
  const t = useTranslations("market");
  const tc = useTranslations("common");
  const locale = useLocale();
  return (
    <Rows rows={[
      [t("kind"), r.kind === "PRODUCT" ? t("product") : t("space")],
      ...(r.categoryId ? [[t("category"), label(CATEGORIES, r.categoryId, locale)] as [string, string]] : []),
      ...(r.qty ? [[tc("qty"), <span key="q" className="num">{r.qty}</span>] as [string, React.ReactNode]] : []),
      ...(r.targetPriceDa != null ? [[t("targetPrice"), <Money key="t" da={r.targetPriceDa} />] as [string, React.ReactNode]] : []),
      ...(r.surfaceM2 ? [[t("surface"), <span key="s" className="num">{r.surfaceM2} m²</span>] as [string, React.ReactNode]] : []),
      ...(r.spaceType ? [[t("spaceType"), label(SPACE_TYPES, r.spaceType, locale)] as [string, string]] : []),
      ...(r.budgetDa != null ? [[t("budget"), <Money key="b" da={r.budgetDa} />] as [string, React.ReactNode]] : []),
      [t("wilaya"), wilayaName(r.wilaya, locale)],
      ...(r.neededBy ? [[t("neededBy"), r.neededBy] as [string, string]] : []),
      ...(r.description ? [[t("details"), r.description] as [string, string]] : []),
    ]} />
  );
}

function AcceptOffer({ offer, request, onCancel }: { offer: OfferT; request: RequestT; onCancel: () => void }) {
  const t = useTranslations("market");
  const tp = useTranslations("product");
  const tc = useTranslations("common");
  const router = useRouter();
  const org = useSession().data?.org;
  const [f, setF] = useState({ dest: "ME" as "ME" | "CUSTOMER", name: "", phone: "", wilaya: String(request.wilaya || org?.wilaya || 16), commune: "", address: "", resale: "", company: "", start: request.neededBy ?? "", months: "1" });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const qty = offer.qty ?? request.qty ?? 1;
  const quote = useQuery({
    queryKey: ["quote-offer", offer.product?.id, qty, f.wilaya],
    queryFn: () => api("/delivery/quote", { query: { productId: offer.product!.id, qty, wilaya: f.wilaya }, schema: Quote }),
    enabled: !!offer.product,
  });
  const companies = useMemo(() => quote.data?.companies ?? [], [quote.data]);
  const chosen = companies.find((c) => c.companyId === f.company) ?? companies[0];
  const act = useAction<{ id?: string; bookingId?: string }>({ onSuccess: (r) => router.push(r.id ? `/b/orders/${r.id}?placed=1` : "/b/bookings") });

  if (offer.space) {
    return (
      <section className="flex max-w-[560px] flex-col gap-4 rounded-[24px] border border-hairline p-5">
        <h2 className="text-lg font-extrabold">{t("acceptSpaceTitle", { title: offer.space.title })}</h2>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("startDate")}>{(id) => <Input id={id} type="date" value={f.start} onChange={set("start")} />}</Field>
          <Field label={t("months")}>{(id) => <Input id={id} inputMode="numeric" className="num" value={f.months} onChange={(e) => setF({ ...f, months: e.target.value.replace(/\D/g, "") })} />}</Field>
        </div>
        <ErrorText error={act.error} />
        <div className="flex gap-2">
          <Button variant="secondary" onClick={onCancel}>{tc("cancel")}</Button>
          <Button disabled={act.isPending || !f.start || !f.months} onClick={() => act.mutate({ path: `/buyer/offers/${offer.id}/accept-space`, body: { startDate: f.start, months: Number(f.months) } })}>{t("accept")}</Button>
        </div>
      </section>
    );
  }
  const phone = normalizePhone(f.phone);
  const valid = f.name.trim().length >= 2 && phone && f.commune.trim().length >= 2 && f.address.trim().length >= 4 && chosen && (f.dest === "ME" || f.resale);
  return (
    <section className="flex max-w-[640px] flex-col gap-4 rounded-[24px] border border-hairline p-5">
      <h2 className="text-lg font-extrabold">{t("acceptProductTitle", { name: offer.product?.name ?? "", qty })}</h2>
      <div className="grid grid-cols-2 gap-2">
        {(["ME", "CUSTOMER"] as const).map((d) => (
          <button key={d} type="button" aria-pressed={f.dest === d} onClick={() => setF({ ...f, dest: d })}
            className={clsx("h-11 rounded-full text-sm", f.dest === d ? "bg-ink font-bold text-white" : "bg-sand font-semibold")}>{d === "ME" ? tp("toMe") : tp("toCustomer")}</button>
        ))}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label={tp("recipient")}>{(id) => <Input id={id} value={f.name} onChange={set("name")} />}</Field>
        <Field label={tp("recipientPhone")}>{(id) => <Input id={id} type="tel" dir="ltr" className="num text-start" value={f.phone} onChange={set("phone")} />}</Field>
        <Field label={tp("deliveryWilaya")}>{(id) => <WilayaSelect id={id} value={f.wilaya} onChange={(v) => setF({ ...f, wilaya: v })} />}</Field>
        <Field label={tp("commune")}>{(id) => <Input id={id} value={f.commune} onChange={set("commune")} />}</Field>
      </div>
      <Field label={tp("address")}>{(id) => <Input id={id} value={f.address} onChange={set("address")} />}</Field>
      {f.dest === "CUSTOMER" ? <Field label={tp("resale")}>{(id) => <Input id={id} inputMode="numeric" className="num" value={f.resale} onChange={(e) => setF({ ...f, resale: e.target.value.replace(/\D/g, "") })} />}</Field> : null}
      <Field label={tp("company")}>
        {(id) => companies.length === 0 ? <p className="text-sm text-muted">{tp("noCompany")}</p> : (
          <Select id={id} value={chosen?.companyId ?? ""} onChange={set("company")}>
            {companies.map((c) => <option key={c.companyId} value={c.companyId}>{c.companyName} · {c.feeDa} DA</option>)}
          </Select>
        )}
      </Field>
      <ErrorText error={act.error} />
      <div className="flex gap-2">
        <Button variant="secondary" onClick={onCancel}>{tc("cancel")}</Button>
        <Button disabled={act.isPending || !valid} onClick={() => act.mutate({ path: `/buyer/offers/${offer.id}/accept-product`, body: {
          companyOrgId: chosen!.companyId, destination: f.dest, recipientName: f.name.trim(), recipientPhone: phone, wilaya: Number(f.wilaya),
          commune: f.commune.trim(), address: f.address.trim(), ...(f.dest === "CUSTOMER" ? { resaleTotalDa: Number(f.resale) } : {}),
        } })}>{tp("place")}</Button>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ provider (seller / host) */

const SpacesList = z.object({ items: z.array(SpaceDetail) });
const ProductsList = z.object({ items: z.array(SellerProduct) });

export function IncomingRequests({ area }: { area: "s" | "h" }) {
  const t = useTranslations("market");
  const q = useTyped("/provider/requests", list(RequestT), { refetchInterval: 30_000 });
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("incoming")} />
      {q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data.items.length === 0 ? (
        <EmptyState text={area === "s" ? t("emptySeller") : t("emptyHost")} cta={area === "s" ? t("addProduct") : t("addSpace")} href={area === "s" ? "/s/products/new" : "/h/spaces/new"} />
      ) : <RequestRows items={q.data.items} href={(r) => `/${area}/requests/${r.id}`} />}
    </div>
  );
}

export function IncomingRequestDetail({ id, area }: { id: string; area: "s" | "h" }) {
  const t = useTranslations("market");
  const tc = useTranslations("common");
  const router = useRouter();
  const q = useTyped(`/provider/requests/${id}`, RequestT);
  const isProduct = q.data?.kind === "PRODUCT";
  const products = useTyped(q.data && isProduct ? "/seller/products" : null, ProductsList);
  const spaces = useTyped(q.data && !isProduct ? "/host/spaces" : null, SpacesList);
  const act = useAction();
  const mute = useAction({ onSuccess: () => router.push(`/${area}/requests`) });
  const [f, setF] = useState({ item: "", price: "", qty: "", message: "" });
  if (q.isPending) return <ListSkeleton rows={4} />;
  if (q.isError) return q.error instanceof ApiError && q.error.status === 404 ? <NotFound back={`/${area}/requests`} /> : <ErrorState onRetry={() => q.refetch()} />;
  const r = q.data;
  const mine = r.offers ?? [];
  const options = isProduct
    ? (products.data?.items ?? []).filter((p) => p.status === "PUBLISHED").map((p) => ({ id: p.id, label: p.name }))
    : (spaces.data?.items ?? []).filter((s) => s.status === "PUBLISHED").map((s) => ({ id: s.id, label: s.title }));
  const item = f.item || options[0]?.id || "";
  const open = r.status === "OPEN" || r.status === "MATCHED";
  return (
    <div className="flex flex-col gap-6">
      <PageHeader back={<BackLink href={`/${area}/requests`} />} title={r.title} actions={<div className="flex items-center gap-2"><MarketChip status={r.status} />
        <Button size="sm" variant="secondary" disabled={mute.isPending} onClick={() => mute.mutate({ path: `/provider/requests/${r.id}/mute` })}>{t("mute")}</Button></div>} />
      <p className="text-sm text-muted">{r.buyer.name}</p>
      <RequestFacts r={r} />
      {mine.length ? (
        <section>
          <SectionTitle>{t("myOffers")}</SectionTitle>
          <ul className="flex flex-col border-t border-hairline">
            {mine.map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-3 border-b border-hairline-soft py-3">
                <span className="text-[15px] font-bold">{o.product?.name ?? o.space?.title}</span>
                <span className="flex items-center gap-2"><Money da={o.unitPriceDa} /><MarketChip status={o.status} /></span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {open ? (
        <form className="flex max-w-[640px] flex-col gap-4 rounded-[24px] border border-hairline p-5" onSubmit={(e) => {
          e.preventDefault();
          act.mutate({ path: `/provider/requests/${r.id}/offers`, body: {
            ...(isProduct ? { productId: item, qty: f.qty ? Number(f.qty) : r.qty } : { spaceId: item }),
            unitPriceDa: Number(f.price), message: f.message.trim(),
          } }, { onSuccess: () => setF({ item: "", price: "", qty: "", message: "" }) });
        }}>
          <h2 className="text-lg font-extrabold">{t("makeOffer")}</h2>
          {options.length === 0 ? <p className="text-sm text-muted">{isProduct ? t("needProduct") : t("needSpace")}</p> : (
            <>
              <Field label={isProduct ? t("product") : t("space")}>
                {(id) => <Select id={id} value={item} onChange={(e) => setF({ ...f, item: e.target.value })}>{options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</Select>}
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={isProduct ? t("unitPrice") : t("pricePerMonth")}>{(id) => <Input id={id} inputMode="numeric" className="num" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value.replace(/\D/g, "") })} />}</Field>
                {isProduct ? <Field label={tc("qty")}>{(id) => <Input id={id} inputMode="numeric" className="num" placeholder={String(r.qty ?? "")} value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value.replace(/\D/g, "") })} />}</Field> : null}
              </div>
              <Field label={`${t("message")} (${tc("optional")})`}>{(id) => <Input id={id} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} />}</Field>
              <ErrorText error={act.error} />
              <Button type="submit" variant="strong" disabled={act.isPending || !f.price || !item}>{t("sendOffer")}</Button>
            </>
          )}
        </form>
      ) : null}
    </div>
  );
}

export function MyOffers() {
  const t = useTranslations("market");
  const q = useTyped("/provider/offers", list(OfferT));
  const act = useAction();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("myOffers")} />
      <ErrorText error={act.error} />
      {q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data.items.length === 0 ? (
        <EmptyState text={t("emptyOffers")} />
      ) : (
        <ul className="flex flex-col border-t border-hairline">
          {q.data.items.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center gap-3 border-b border-hairline-soft py-3.5">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <MarketChip status={o.status} />
                <p className="truncate text-[15px] font-bold">{o.request?.title}</p>
                <p className="text-sm text-muted">{o.request?.buyer} · {o.product?.name ?? o.space?.title}</p>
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
