"use client";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { BadgeCheck, ImageOff, MapPin } from "lucide-react";
import clsx from "clsx";
import { useQuery } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api/client";
import { useAction, useSession, useTyped } from "@/lib/api/hooks";
import { Order, ProductDetail, Quote } from "@/lib/api/types";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Field, Input, Select } from "@/components/ui/Field";
import { DemoChip, ErrorText, Money, Rows, SectionTitle } from "@/components/ui/Bits";
import { ErrorState, ListSkeleton } from "@/components/ui/States";
import { NotFound } from "@/components/shell/DetailPage";
import { Stars } from "@/components/records/Records";
import { formatDA, normalizePhone } from "@/lib/format";
import { AVAILABILITY_BANDS, CATEGORIES, label } from "@/lib/ref/reference";
import { WILAYAS, wilayaName } from "@/lib/ref/wilayas";

const bandTone = { AVAILABLE: "delivered", LIMITED: "pending", OUT: "failed" } as const;

export function ProductView({ id }: { id: string }) {
  const t = useTranslations("product");
  const locale = useLocale();
  const q = useTyped(`/products/${encodeURIComponent(id)}`, ProductDetail);
  if (q.isPending) return <ListSkeleton rows={4} />;
  if (q.isError) return q.error instanceof ApiError && q.error.status === 404 ? <NotFound back="/search" /> : <ErrorState onRetry={() => q.refetch()} />;
  const p = q.data;
  return (
    <div className="grid gap-8 desk:grid-cols-[1fr_400px]">
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-4 md:flex-row">
          {p.photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.photo} alt={p.name} className="aspect-[4/3] w-full flex-none rounded-[24px] bg-sand object-cover md:aspect-square md:w-56 desk:w-64" />
          ) : (
            <span className="flex aspect-[3/1] w-full flex-none items-center justify-center rounded-[24px] bg-sand text-faint md:aspect-square md:w-56 desk:w-64"><ImageOff size={40} aria-hidden /></span>
          )}
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              <Chip>{label(CATEGORIES, p.categoryId, locale)}</Chip>
              {p.isDemo ? <DemoChip /> : null}
            </div>
            <h1 className="text-[28px] font-extrabold leading-[34px] tracking-[-0.5px]">{p.name}</h1>
            <p className="flex items-center gap-1.5 text-[15px] text-muted">
              {p.seller.name}
              {p.seller.verified ? <BadgeCheck size={18} className="text-green" aria-label="Vérifié" /> : null}
              {p.seller.rating?.average != null ? <span className="flex items-center gap-1"><Stars value={Math.round(p.seller.rating.average)} size={16} /><span className="num text-sm">{p.seller.rating.average} ({p.seller.rating.count})</span></span> : null}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Chip tone={bandTone[p.band]}>{p.exactStock != null ? <span className="num">{p.exactStock} {p.unit}</span> : label(AVAILABILITY_BANDS, p.band, locale)}</Chip>
              <span className="flex items-center gap-1 text-sm text-muted"><MapPin size={14} aria-hidden />{p.wilayas.map((w) => wilayaName(w, locale)).join(", ")}</span>
            </div>
          </div>
        </div>
        {p.description ? <p className="max-w-[65ch] text-[15px] leading-6">{p.description}</p> : null}
        <section>
          <SectionTitle>{t("tiers")}</SectionTitle>
          <ul className="flex flex-col border-t border-hairline">
            {p.tiers.map((tier) => (
              <li key={tier.minQty} className="flex justify-between border-b border-hairline-soft py-3">
                <span className="text-[15px]">{t("fromQty", { n: tier.minQty })} {p.unit}</span>
                <Money da={tier.unitPriceDa} />
              </li>
            ))}
          </ul>
        </section>
        <Rows rows={[
          [t("minOrder"), <span key="m" className="num">{p.minOrderQty} {p.unit}</span>],
          ...(p.contents ? [[t("contents"), p.contents] as [string, string]] : []),
          ...(p.weightG ? [[t("weight"), <span key="w" className="num">{(p.weightG / 1000).toLocaleString("fr-FR")} kg</span>] as [string, React.ReactNode]] : []),
          [t("sku"), <span key="s" className="num">{p.sku}</span>],
          [t("pickup"), p.locations.map((l) => `${l.commune}, ${wilayaName(l.wilaya, locale)}`).join(" · ")],
        ]} />
      </div>
      <OrderPanel p={p} />
    </div>
  );
}

function OrderPanel({ p }: { p: ProductDetail }) {
  const t = useTranslations("product");
  const tc = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  const session = useSession();
  const org = session.data?.org;
  const [qty, setQty] = useState(p.minOrderQty);
  const [dest, setDest] = useState<"ME" | "CUSTOMER">("ME");
  const [wilayaSel, setWilaya] = useState<number | null>(null);
  const wilaya = wilayaSel ?? org?.wilaya ?? 16;
  const [company, setCompany] = useState("");
  const [f, setF] = useState({ name: session.data?.user.name ?? "", phone: "", commune: "", address: "", landmark: "", resale: "" });
  const [touched, setTouched] = useState(false);

  const quote = useQuery({
    queryKey: ["quote", p.id, qty, wilaya],
    queryFn: () => api("/delivery/quote", { query: { productId: p.id, qty, wilaya }, schema: Quote }),
    enabled: qty >= p.minOrderQty,
  });
  const companies = useMemo(() => quote.data?.companies ?? [], [quote.data]);
  const chosen = companies.find((c) => c.companyId === company) ?? companies[0];

  const place = useAction<Order>({ onSuccess: (o) => router.push(`/b/orders/${o.id}?placed=1`) });
  const goods = quote.data?.goodsTotalDa ?? null;
  const resale = f.resale ? Number(f.resale) : null;
  const cod = chosen && goods != null ? (dest === "CUSTOMER" ? (resale ?? 0) : goods) + chosen.feeDa : null;
  const phoneOk = !!normalizePhone(f.phone);
  const valid = qty >= p.minOrderQty && f.name.trim().length >= 2 && phoneOk && f.commune.trim().length >= 2 && f.address.trim().length >= 4 && !!chosen && (dest === "ME" || resale != null);

  const box = "flex flex-col gap-4 rounded-[24px] border border-hairline p-5 desk:sticky desk:top-6 self-start w-full";
  if (session.isPending) return <div className={box}><ListSkeleton rows={2} /></div>;
  if (!session.data || !org?.isBuyer) {
    return (
      <aside className={box}>
        <h2 className="text-xl font-extrabold">{t("orderTitle")}</h2>
        <p className="text-[15px] text-muted">{t("loginToOrder")}</p>
        <ButtonLink href={`/login?next=/products/${p.id}`} variant="strong">{tc("signIn")}</ButtonLink>
      </aside>
    );
  }
  if (org.id === p.seller.id) return <aside className={box}><p className="text-[15px] text-muted">{t("ownProduct")}</p></aside>;
  if (p.band === "OUT") return <aside className={box}><p className="text-[15px] font-bold">{t("outOfStock")}</p></aside>;

  const txt = (k: keyof typeof f, lbl: string, extra: Partial<React.ComponentProps<typeof Input>> = {}, err?: boolean) => (
    <Field label={lbl} error={touched && err ? tc("required") : null}>
      {(id) => <Input id={id} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} aria-invalid={touched && err} {...extra} />}
    </Field>
  );

  return (
    <aside className={box}>
      <h2 className="text-xl font-extrabold">{t("orderTitle")}</h2>
      <Field label={`${tc("qty")} (${p.unit})`} error={qty < p.minOrderQty ? t("belowMin", { n: p.minOrderQty }) : null}>
        {(id) => <Input id={id} type="number" inputMode="numeric" min={p.minOrderQty} className="num" value={qty} onChange={(e) => setQty(Math.max(0, Number(e.target.value) || 0))} />}
      </Field>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-bold">{t("destination")}</legend>
        <div className="grid grid-cols-2 gap-2">
          {(["ME", "CUSTOMER"] as const).map((d) => (
            <button key={d} type="button" aria-pressed={dest === d} onClick={() => setDest(d)}
              className={clsx("h-11 rounded-full text-sm", dest === d ? "bg-ink font-bold text-white" : "bg-sand font-semibold")}>
              {d === "ME" ? t("toMe") : t("toCustomer")}
            </button>
          ))}
        </div>
      </fieldset>
      {txt("name", t("recipient"), { autoComplete: "name" }, f.name.trim().length < 2)}
      {txt("phone", t("recipientPhone"), { type: "tel", inputMode: "tel", dir: "ltr", className: "num text-start", placeholder: "0555 12 34 56" }, !phoneOk)}
      <Field label={t("deliveryWilaya")}>
        {(id) => (
          <Select id={id} value={wilaya} onChange={(e) => setWilaya(Number(e.target.value))}>
            {WILAYAS.map((w) => <option key={w.code} value={w.code}>{String(w.code).padStart(2, "0")} · {locale === "ar" ? w.ar : w.fr}</option>)}
          </Select>
        )}
      </Field>
      {txt("commune", t("commune"), {}, f.commune.trim().length < 2)}
      {txt("address", t("address"), { autoComplete: "street-address" }, f.address.trim().length < 4)}
      {txt("landmark", `${t("landmark")} (${tc("optional")})`)}
      {dest === "CUSTOMER" ? (
        <Field label={t("resale")} hint={t("resaleHint")} error={touched && resale == null ? tc("required") : null}>
          {(id) => <Input id={id} inputMode="numeric" className="num" value={f.resale} onChange={(e) => setF({ ...f, resale: e.target.value.replace(/\D/g, "") })} />}
        </Field>
      ) : null}

      <div className="flex flex-col gap-2">
        <p className="text-sm font-bold">{t("company")}</p>
        {quote.isFetching && !quote.data ? <ListSkeleton rows={1} /> : companies.length === 0 ? (
          <p className="text-sm text-muted">{t("noCompany")}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {companies.map((c) => (
              <li key={c.companyId}>
                <button type="button" aria-pressed={chosen?.companyId === c.companyId} onClick={() => setCompany(c.companyId)}
                  className={clsx("flex w-full items-center justify-between gap-3 rounded-[12px] px-4 py-3 text-start", chosen?.companyId === c.companyId ? "bg-white shadow-[inset_0_0_0_2px_#14211C]" : "bg-sand")}>
                  <span className="flex flex-col">
                    <span className="text-sm font-bold">{c.companyName}</span>
                    <span className="text-xs text-muted">{t("shipsFrom", { place: `${c.pickup.commune}, ${wilayaName(c.pickup.wilaya, locale)}` })}{c.distanceKm != null ? <> · <span className="num">{Math.round(c.distanceKm)} km</span></> : null} · {t("delay", { n: tc("days", { n: c.delayDays }) })}</span>
                  </span>
                  <Money da={c.feeDa} className="text-sm" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {goods != null && chosen ? (
        <dl className="flex flex-col gap-1.5 border-t border-hairline pt-3 text-sm">
          <div className="flex justify-between"><dt className="text-muted">{t("goods")} · <span className="num">{qty} × {formatDA(quote.data!.unitPriceDa!)}</span></dt><dd><Money da={goods} /></dd></div>
          <div className="flex justify-between"><dt className="text-muted">{t("fee")}</dt><dd><Money da={chosen.feeDa} /></dd></div>
          {dest === "CUSTOMER" && resale != null ? <div className="flex justify-between"><dt className="text-muted">{t("margin")}</dt><dd><Money da={resale - goods} /></dd></div> : null}
          <div className="mt-1 flex h-11 items-center justify-between rounded-[12px] bg-chip-pending-bg px-3.5">
            <dt className="font-bold text-chip-pending-fg">{t("cod")}</dt><dd><Money da={cod} className="text-base" /></dd>
          </div>
        </dl>
      ) : null}
      <ErrorText error={place.error} />
      <Button size="lg" block disabled={place.isPending || (touched && !valid)} onClick={() => {
        setTouched(true);
        if (!valid || !chosen) return;
        place.mutate({ path: "/buyer/orders", body: {
          productId: p.id, qty, companyOrgId: chosen.companyId, destination: dest, recipientName: f.name.trim(),
          recipientPhone: normalizePhone(f.phone), wilaya, commune: f.commune.trim(), address: f.address.trim(), landmark: f.landmark.trim(),
          ...(dest === "CUSTOMER" ? { resaleTotalDa: resale } : {}),
        } });
      }}>{t("place")}</Button>
    </aside>
  );
}
