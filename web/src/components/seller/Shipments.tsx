"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { Home, Plus, Store } from "lucide-react";
import clsx from "clsx";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { api } from "@/lib/api/client";
import { useAction, useTyped } from "@/lib/api/hooks";
import { Order, SellerProduct } from "@/lib/api/types";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Field";
import { ErrorText, Money, Notice } from "@/components/ui/Bits";
import { ListSkeleton, PageHeader } from "@/components/ui/States";
import { BackLink } from "@/components/shell/DetailPage";
import { ReliabilityBanner } from "./Reliability";
import { ListScreen, OrderList } from "@/components/orders/OrderList";
import { Segmented } from "@/components/ui/Segmented";
import { normalizePhone } from "@/lib/format";
import { WILAYAS, wilayaName } from "@/lib/ref/wilayas";

const Products = z.object({ items: z.array(SellerProduct) });
const Points = z.object({ items: z.array(z.object({ id: z.string(), name: z.string(), commune: z.string(), address: z.string(), hours: z.string() })) });
const Quote = z.object({ companies: z.array(z.object({
  companyId: z.string(), companyName: z.string(), feeDa: z.number(), delayDays: z.number(), locationId: z.string(),
  pickup: z.object({ wilaya: z.number(), commune: z.string(), name: z.string() }), distanceKm: z.number().nullable(),
})) });

export function ShipmentsList() {
  const t = useTranslations("shipments");
  const [tab, setTab] = useState<"open" | "all">("open");
  return (
    <ListScreen title={t("title")} actions={<ButtonLink href="/s/shipments/new" variant="strong"><Plus size={18} aria-hidden /> {t("new")}</ButtonLink>}>
      <Segmented label={t("title")} value={tab} onChange={setTab} options={[{ value: "open", label: t("open") }, { value: "all", label: t("all") }]} />
      <OrderList key={tab} api={`/seller/shipments${tab === "open" ? "?status=open" : ""}`} href={(o) => `/s/shipments/${o.id}`}
        empty={tab === "open" ? t("emptyOpen") : t("empty")} cta={t("new")} ctaHref="/s/shipments/new" showParcel />
    </ListScreen>
  );
}

export function NewShipmentForm() {
  const t = useTranslations("shipments");
  const tc = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  const sp = useSearchParams();
  const products = useTyped("/seller/products", Products);
  const items = (products.data?.items ?? []).map((p) => ({ ...p, available: p.stock.reduce((a, s) => a + s.stockQty - s.reservedQty, 0) }))
    .filter((p) => p.available > 0);
  const [f, setF] = useState({ product: sp.get("product") ?? "", qty: "1", name: "", phone: "", wilaya: "16", commune: "", address: "", landmark: "", price: "", company: "", point: "" });
  const [dest, setDest] = useState<"HOME" | "POINT">("HOME");
  const points = useTyped(dest === "POINT" ? `/pickup-points?wilaya=${f.wilaya}` : null, Points);
  const pointList = points.data?.items ?? [];
  const point = pointList.find((p) => p.id === f.point) ?? pointList[0];
  const [touched, setTouched] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const digits = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value.replace(/\D/g, "") });
  const product = items.find((p) => p.id === f.product) ?? items[0];
  const qty = Number(f.qty) || 0;
  const quote = useQuery({
    queryKey: ["ship-quote", product?.id, qty, f.wilaya],
    queryFn: () => api("/seller/shipments/quote", { query: { productId: product!.id, qty, wilaya: f.wilaya }, schema: Quote }),
    enabled: !!product && qty > 0,
  });
  const companies = useMemo(() => quote.data?.companies ?? [], [quote.data]);
  const chosen = companies.find((c) => c.companyId === f.company) ?? companies[0];
  const act = useAction<Order>({ onSuccess: (o) => router.push(`/s/shipments/${o.id}?created=1`) });
  const phone = normalizePhone(f.phone);
  const price = f.price === "" ? null : Number(f.price);
  const errs = {
    qty: !product || qty < 1 || qty > (product?.available ?? 0), name: f.name.trim().length < 2, phone: !phone,
    commune: dest === "HOME" && f.commune.trim().length < 2, address: dest === "HOME" && f.address.trim().length < 4,
    point: dest === "POINT" && !point, price: price == null, company: !chosen,
  };
  const show = (k: keyof typeof errs) => touched && errs[k];

  if (products.isPending) return <ListSkeleton rows={4} />;
  return (
    <div className="flex max-w-[760px] flex-col gap-6">
      <PageHeader back={<BackLink href="/s/shipments" />} title={t("new")} />
      {items.length === 0 ? (
        <Notice tone="transit">{t("noStock")}</Notice>
      ) : (
        <form className="flex flex-col gap-5" noValidate onSubmit={(e) => {
          e.preventDefault();
          setTouched(true);
          if (Object.values(errs).some(Boolean)) return;
          act.mutate({ path: "/seller/shipments", body: {
            productId: product!.id, qty, companyOrgId: chosen!.companyId, recipientName: f.name.trim(), recipientPhone: phone,
            wilaya: Number(f.wilaya), priceDa: price,
            ...(dest === "POINT" ? { pickupPointId: point!.id } : { commune: f.commune.trim(), address: f.address.trim(), landmark: f.landmark.trim() }),
          } });
        }}>
          <fieldset className="flex flex-col gap-3">
            <legend className="pb-2 text-xs font-bold uppercase tracking-[.5px] text-muted">{t("whatTitle")}</legend>
            <div className="grid gap-3 md:grid-cols-[1fr_140px]">
              <Field label={t("product")}>
                {(id) => <Select id={id} value={product?.id ?? ""} onChange={set("product")}>{items.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.available} {p.unit}</option>)}</Select>}
              </Field>
              <Field label={tc("qty")} error={show("qty") ? t("qtyError", { n: product?.available ?? 0 }) : null}>
                {(id) => <Input id={id} inputMode="numeric" className="num" value={f.qty} onChange={digits("qty")} aria-invalid={show("qty")} />}
              </Field>
            </div>
          </fieldset>
          <fieldset className="flex flex-col gap-3">
            <legend className="pb-2 text-xs font-bold uppercase tracking-[.5px] text-muted">{t("whoTitle")}</legend>
            <div className="grid gap-3 md:grid-cols-2">
              <Field label={t("customerName")} error={show("name") ? tc("required") : null}>{(id) => <Input id={id} autoComplete="name" value={f.name} onChange={set("name")} aria-invalid={show("name")} />}</Field>
              <Field label={t("customerPhone")} error={show("phone") ? t("phoneError") : null}>{(id) => <Input id={id} type="tel" inputMode="tel" dir="ltr" className="num text-start" placeholder="0555 12 34 56" value={f.phone} onChange={set("phone")} aria-invalid={show("phone")} />}</Field>
            </div>
            <ReliabilityBanner phone={phone} />
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t("destination")}>
              {(["HOME", "POINT"] as const).map((d) => (
                <button key={d} type="button" role="radio" aria-checked={dest === d} onClick={() => setDest(d)}
                  className={clsx("flex h-11 items-center justify-center gap-2 rounded-full text-sm", dest === d ? "bg-ink font-bold text-white" : "bg-sand font-semibold")}>
                  {d === "HOME" ? <Home size={16} aria-hidden /> : <Store size={16} aria-hidden />}{d === "HOME" ? t("toHome") : t("toPoint")}
                </button>
              ))}
            </div>
            <Field label={t("wilaya")}>{(id) => <Select id={id} value={f.wilaya} onChange={(e) => setF({ ...f, wilaya: e.target.value, point: "" })}>{WILAYAS.map((w) => <option key={w.code} value={w.code}>{String(w.code).padStart(2, "0")} · {locale === "ar" ? w.ar : w.fr}</option>)}</Select>}</Field>
            {dest === "HOME" ? (
              <>
                <Field label={t("commune")} error={show("commune") ? tc("required") : null}>{(id) => <Input id={id} value={f.commune} onChange={set("commune")} aria-invalid={show("commune")} />}</Field>
                <Field label={t("address")} error={show("address") ? tc("required") : null}>{(id) => <Input id={id} autoComplete="street-address" value={f.address} onChange={set("address")} aria-invalid={show("address")} />}</Field>
                <Field label={`${t("landmark")} (${tc("optional")})`}>{(id) => <Input id={id} value={f.landmark} onChange={set("landmark")} />}</Field>
              </>
            ) : points.isPending ? <ListSkeleton rows={1} /> : pointList.length === 0 ? (
              <p className="text-sm text-muted">{t("noPoint")}</p>
            ) : (
              <ul className="flex flex-col gap-2" role="radiogroup" aria-label={t("toPoint")}>
                {pointList.map((p) => (
                  <li key={p.id}>
                    <button type="button" role="radio" aria-checked={point?.id === p.id} onClick={() => setF({ ...f, point: p.id })}
                      className={clsx("flex w-full flex-col items-start gap-0.5 rounded-[12px] px-4 py-3 text-start", point?.id === p.id ? "bg-white shadow-[inset_0_0_0_2px_#14211C]" : "bg-sand")}>
                      <span className="text-sm font-bold">{p.name}</span>
                      <span className="text-xs text-muted">{p.address}, {p.commune}{p.hours ? ` · ${p.hours}` : ""}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </fieldset>
          <fieldset className="flex flex-col gap-3">
            <legend className="pb-2 text-xs font-bold uppercase tracking-[.5px] text-muted">{t("howTitle")}</legend>
            <Field label={t("price")} hint={t("priceHint")} error={show("price") ? tc("required") : null}>
              {(id) => <Input id={id} inputMode="numeric" className="num" value={f.price} onChange={digits("price")} aria-invalid={show("price")} />}
            </Field>
            <div className="flex flex-col gap-2">
              <p className="text-sm font-bold">{t("company")}</p>
              {quote.isFetching && !quote.data ? <ListSkeleton rows={1} /> : companies.length === 0 ? <p className="text-sm text-muted">{t("noCompany")}</p> : (
                <ul className="flex flex-col gap-2">
                  {companies.map((c) => (
                    <li key={c.companyId}>
                      <button type="button" aria-pressed={chosen?.companyId === c.companyId} onClick={() => setF({ ...f, company: c.companyId })}
                        className={clsx("flex w-full items-center justify-between gap-3 rounded-[12px] px-4 py-3 text-start", chosen?.companyId === c.companyId ? "bg-white shadow-[inset_0_0_0_2px_#14211C]" : "bg-sand")}>
                        <span className="flex flex-col">
                          <span className="text-sm font-bold">{c.companyName}</span>
                          <span className="text-xs text-muted">{t("leavesFrom", { place: `${c.pickup.name}, ${wilayaName(c.pickup.wilaya, locale)}` })}{c.distanceKm != null ? <> · <span className="num">{Math.round(c.distanceKm)} km</span></> : null} · {tc("days", { n: c.delayDays })}</span>
                        </span>
                        <Money da={c.feeDa} className="text-sm" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {chosen && price != null ? (
              <div className="flex h-12 items-center justify-between rounded-[12px] bg-chip-pending-bg px-4">
                <span className="font-bold text-chip-pending-fg">{t("cod")}</span><Money da={price + chosen.feeDa} className="text-lg" />
              </div>
            ) : null}
          </fieldset>
          <ErrorText error={act.error} />
          <Button type="submit" size="lg" disabled={act.isPending}>{t("create")}</Button>
        </form>
      )}
    </div>
  );
}
