"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { ChevronRight, Plus, Trash2 } from "lucide-react";
import { z } from "zod";
import { ApiError } from "@/lib/api/client";
import { useAction, useSession, useTyped } from "@/lib/api/hooks";
import { SellerProduct } from "@/lib/api/types";
import { Button, ButtonLink, IconButton } from "@/components/ui/Button";
import { Field, Input, Select, Toggle } from "@/components/ui/Field";
import { DemoChip, ErrorText, Money, Notice, Rows, SectionTitle, StatusChip } from "@/components/ui/Bits";
import { EmptyState, ErrorState, ListSkeleton, PageHeader } from "@/components/ui/States";
import { BackLink, NotFound } from "@/components/shell/DetailPage";
import { CATEGORIES, label } from "@/lib/ref/reference";
import { WILAYAS, wilayaName } from "@/lib/ref/wilayas";

const ProductsPage = z.object({ items: z.array(SellerProduct), total: z.number() });
const Locations = z.object({ items: z.array(z.object({ id: z.string(), name: z.string(), wilaya: z.number(), commune: z.string(), address: z.string() })) });

export function ProductsList() {
  const t = useTranslations("sellerProducts");
  const locale = useLocale();
  const q = useTyped("/seller/products", ProductsPage);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} actions={<ButtonLink href="/s/products/new" variant="strong"><Plus size={18} aria-hidden /> {t("new")}</ButtonLink>} />
      {q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data.items.length === 0 ? (
        <EmptyState text={t("empty")} cta={t("new")} href="/s/products/new" />
      ) : (
        <ul className="flex flex-col border-t border-hairline">
          {q.data.items.map((p) => {
            const stock = p.stock.reduce((a, s) => a + s.stockQty, 0);
            const reserved = p.stock.reduce((a, s) => a + s.reservedQty, 0);
            return (
              <li key={p.id} className="border-b border-hairline-soft">
                <Link href={`/s/products/${p.id}`} className="flex items-center gap-3 py-3.5 hover:bg-paper">
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2"><StatusChip kind="product" status={p.status} />{p.isDemo ? <DemoChip /> : null}</div>
                    <p className="truncate text-[15px] font-bold">{p.name}</p>
                    <p className="text-sm text-muted"><span className="num">{p.sku}</span> · {label(CATEGORIES, p.categoryId, locale)}</p>
                  </div>
                  <div className="flex flex-col items-end">
                    <span className="num text-[15px] font-bold">{stock - reserved}</span>
                    <span className="text-xs text-muted">{reserved ? <><span className="num">{reserved}</span> {t("reserved")}</> : t("available")}</span>
                  </div>
                  <ChevronRight size={18} className="text-faint rtl:rotate-180" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function ProductDetailView({ id }: { id: string }) {
  const t = useTranslations("sellerProducts");
  const tc = useTranslations("common");
  const tp = useTranslations("product");
  const locale = useLocale();
  const q = useTyped(`/seller/products/${id}`, SellerProduct);
  const act = useAction();
  const [edit, setEdit] = useState<Record<string, string>>({});
  if (q.isPending) return <ListSkeleton rows={4} />;
  if (q.isError) return q.error instanceof ApiError && q.error.status === 404 ? <NotFound back="/s/products" /> : <ErrorState onRetry={() => q.refetch()} />;
  const p = q.data;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader back={<BackLink href="/s/products" />} title={p.name} actions={
        <div className="flex items-center gap-2">
          <StatusChip kind="product" status={p.status} />
          {p.status === "PUBLISHED"
            ? <Button size="sm" variant="secondary" disabled={act.isPending} onClick={() => act.mutate({ path: `/seller/products/${p.id}/status`, body: { status: "DRAFT" } })}>{t("unpublish")}</Button>
            : <Button size="sm" disabled={act.isPending} onClick={() => act.mutate({ path: `/seller/products/${p.id}/status`, body: { status: "PUBLISHED" } })}>{t("publish")}</Button>}
        </div>
      } />
      <ErrorText error={act.error} />
      <div className="grid gap-8 desk:grid-cols-2">
        <section>
          <SectionTitle>{t("stock")}</SectionTitle>
          <ul className="flex flex-col border-t border-hairline">
            {p.stock.map((s) => (
              <li key={s.locationId} className="flex flex-wrap items-end justify-between gap-3 border-b border-hairline-soft py-3">
                <div className="flex flex-col">
                  <span className="text-[15px] font-bold">{s.name}</span>
                  <span className="text-sm text-muted">{s.commune}, {wilayaName(s.wilaya, locale)} · <span className="num">{s.reservedQty}</span> {t("reserved")}</span>
                </div>
                <form className="flex items-center gap-2" onSubmit={(e) => {
                  e.preventDefault();
                  act.mutate({ path: `/seller/products/${p.id}/stock`, body: { locationId: s.locationId, stockQty: Number(edit[s.locationId] ?? s.stockQty) } });
                }}>
                  <Input aria-label={t("stockQty")} inputMode="numeric" className="num h-11 w-24" value={edit[s.locationId] ?? String(s.stockQty)}
                    onChange={(e) => setEdit({ ...edit, [s.locationId]: e.target.value.replace(/\D/g, "") })} />
                  <Button type="submit" size="sm" variant="strong" disabled={act.isPending || (edit[s.locationId] ?? String(s.stockQty)) === String(s.stockQty)}>{t("adjust")}</Button>
                </form>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <SectionTitle>{tp("tiers")}</SectionTitle>
          <ul className="flex flex-col border-t border-hairline">
            {p.tiers.map((x) => (
              <li key={x.minQty} className="flex justify-between border-b border-hairline-soft py-3"><span>{tp("fromQty", { n: x.minQty })} {p.unit}</span><Money da={x.unitPriceDa} /></li>
            ))}
          </ul>
        </section>
      </div>
      <Rows rows={[
        [tp("sku"), <span key="s" className="num">{p.sku}</span>],
        [t("category"), label(CATEGORIES, p.categoryId, locale)],
        [tp("minOrder"), <span key="m" className="num">{p.minOrderQty} {p.unit}</span>],
        [t("showExact"), p.showExactStock ? tc("yes") : tc("no")],
      ]} />
      {p.status === "PUBLISHED" ? <ButtonLink href={`/products/${p.id}`} variant="secondary" className="self-start">{t("publicPage")}</ButtonLink> : null}
    </div>
  );
}

type Tier = { minQty: string; unitPriceDa: string };

export function NewProductForm() {
  const t = useTranslations("sellerProducts");
  const tc = useTranslations("common");
  const tp = useTranslations("product");
  const ta = useTranslations("auth");
  const locale = useLocale();
  const router = useRouter();
  const org = useSession().data?.org;
  const locations = useTyped("/seller/locations", Locations);
  const act = useAction<{ id: string }>({ onSuccess: (p) => router.replace(`/s/products/${p.id}`) });
  const [f, setF] = useState({ name: "", sku: "", categoryId: "", description: "", brand: "", photoUrl: "", unit: "pièce", weightG: "", minOrderQty: "1", stockQty: "", showExact: false,
    locationId: "", locName: "Dépôt", locWilaya: String(org?.wilaya ?? ""), locCommune: "", locAddress: "" });
  const [tiers, setTiers] = useState<Tier[]>([{ minQty: "1", unitPriceDa: "" }]);
  const [touched, setTouched] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const locs = locations.data?.items ?? [];
  const locId = f.locationId || locs[0]?.id || "new";
  const newLoc = locId === "new";

  const errs = {
    name: f.name.trim().length < 2, sku: !f.sku.trim(), categoryId: !f.categoryId, stockQty: f.stockQty === "",
    tiers: tiers.some((x) => !x.minQty || x.unitPriceDa === ""),
    loc: newLoc && (!f.locWilaya || f.locCommune.trim().length < 2 || f.locAddress.trim().length < 4),
  };
  const show = (k: keyof typeof errs) => touched && errs[k];
  const num = (k: keyof typeof f, lbl: string) => (
    <Field label={lbl}>{(id) => <Input id={id} inputMode="numeric" className="num" value={f[k] as string} onChange={(e) => setF({ ...f, [k]: e.target.value.replace(/\D/g, "") })} />}</Field>
  );

  return (
    <div className="flex max-w-[720px] flex-col gap-6">
      <PageHeader back={<BackLink href="/s/products" />} title={t("new")} />
      {org && org.verification !== "VERIFIED" ? <Notice>{t("draftNote")}</Notice> : null}
      <form className="flex flex-col gap-5" noValidate onSubmit={(e) => {
        e.preventDefault();
        setTouched(true);
        if (Object.values(errs).some(Boolean)) return;
        const base = {
          name: f.name.trim(), sku: f.sku.trim(), categoryId: f.categoryId, description: f.description.trim(), brand: f.brand.trim(),
          photoUrl: f.photoUrl.trim() || null, unit: f.unit, weightG: Number(f.weightG || 0), minOrderQty: Number(f.minOrderQty || 1),
          showExactStock: f.showExact, stockQty: Number(f.stockQty), tiers: tiers.map((x) => ({ minQty: Number(x.minQty), unitPriceDa: Number(x.unitPriceDa) })),
        };
        const loc = !newLoc ? { locationId: locId }
          : { locationName: f.locName.trim() || "Dépôt", locationWilaya: Number(f.locWilaya), locationCommune: f.locCommune.trim(), locationAddress: f.locAddress.trim() };
        act.mutate({ path: "/seller/products", body: { ...base, ...loc } });
      }}>
        <Field label={t("name")} error={show("name") ? tc("required") : null}>{(id) => <Input id={id} value={f.name} onChange={set("name")} aria-invalid={show("name")} />}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="SKU" error={show("sku") ? tc("required") : null}>{(id) => <Input id={id} className="num uppercase" value={f.sku} onChange={set("sku")} aria-invalid={show("sku")} />}</Field>
          <Field label={t("category")} error={show("categoryId") ? tc("required") : null}>
            {(id) => (
              <Select id={id} value={f.categoryId} onChange={set("categoryId")} aria-invalid={show("categoryId")}>
                <option value="">{t("chooseCategory")}</option>
                {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{label(CATEGORIES, c.id, locale)}</option>)}
              </Select>
            )}
          </Field>
        </div>
        <Field label={`${t("description")} (${tc("optional")})`}>
          {(id) => <textarea id={id} rows={3} value={f.description} onChange={set("description")} className="w-full rounded-[12px] bg-sand px-4 py-3 text-base outline-none focus:bg-white focus:shadow-[inset_0_0_0_2px_#14211C]" />}
        </Field>
        <Field label={`${t("photo")} (${tc("optional")})`}>{(id) => <Input id={id} type="url" dir="ltr" className="text-start" placeholder="https://" value={f.photoUrl} onChange={set("photoUrl")} />}</Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label={t("unit")}>{(id) => <Input id={id} value={f.unit} onChange={set("unit")} />}</Field>
          {num("weightG", t("weightG"))}
          {num("minOrderQty", t("minOrderQty"))}
        </div>

        <fieldset className="flex flex-col gap-3">
          <legend className="pb-2 text-xs font-bold uppercase tracking-[.5px] text-muted">{tp("tiers")}</legend>
          {tiers.map((x, i) => (
            <div key={i} className="flex items-end gap-2">
              <Field label={t("tierQty")}>{(id) => <Input id={id} inputMode="numeric" className="num" value={x.minQty} onChange={(e) => setTiers(tiers.map((y, j) => j === i ? { ...y, minQty: e.target.value.replace(/\D/g, "") } : y))} />}</Field>
              <Field label={t("tierPrice")}>{(id) => <Input id={id} inputMode="numeric" className="num" value={x.unitPriceDa} onChange={(e) => setTiers(tiers.map((y, j) => j === i ? { ...y, unitPriceDa: e.target.value.replace(/\D/g, "") } : y))} aria-invalid={touched && x.unitPriceDa === ""} />}</Field>
              {tiers.length > 1 ? <IconButton label={tc("delete")} className="mb-1" onClick={() => setTiers(tiers.filter((_, j) => j !== i))}><Trash2 size={18} /></IconButton> : null}
            </div>
          ))}
          {tiers.length < 6 ? <Button size="sm" variant="secondary" className="self-start" onClick={() => setTiers([...tiers, { minQty: "", unitPriceDa: "" }])}><Plus size={16} aria-hidden /> {t("addTier")}</Button> : null}
        </fieldset>

        <fieldset className="flex flex-col gap-3">
          <legend className="pb-2 text-xs font-bold uppercase tracking-[.5px] text-muted">{t("stock")}</legend>
          <Field label={t("stockQty")} error={show("stockQty") ? tc("required") : null}>{(id) => <Input id={id} inputMode="numeric" className="num" value={f.stockQty} onChange={(e) => setF({ ...f, stockQty: e.target.value.replace(/\D/g, "") })} aria-invalid={show("stockQty")} />}</Field>
          <Field label={t("location")}>
            {(id) => (
              <Select id={id} value={locId} onChange={set("locationId")}>
                {locs.map((l) => <option key={l.id} value={l.id}>{l.name} · {l.commune}, {wilayaName(l.wilaya, locale)}</option>)}
                <option value="new">{t("newLocation")}</option>
              </Select>
            )}
          </Field>
          {newLoc ? (
            <>
              <Field label={t("locationName")}>{(id) => <Input id={id} value={f.locName} onChange={set("locName")} />}</Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={ta("orgWilaya")}>
                  {(id) => (
                    <Select id={id} value={f.locWilaya} onChange={set("locWilaya")} aria-invalid={show("loc") && !f.locWilaya}>
                      <option value="">—</option>
                      {WILAYAS.map((w) => <option key={w.code} value={w.code}>{String(w.code).padStart(2, "0")} · {locale === "ar" ? w.ar : w.fr}</option>)}
                    </Select>
                  )}
                </Field>
                <Field label={tp("commune")}>{(id) => <Input id={id} value={f.locCommune} onChange={set("locCommune")} aria-invalid={show("loc") && f.locCommune.trim().length < 2} />}</Field>
              </div>
              <Field label={t("locationAddress")} error={show("loc") ? tc("required") : null}>{(id) => <Input id={id} value={f.locAddress} onChange={set("locAddress")} aria-invalid={show("loc")} />}</Field>
            </>
          ) : null}
        </fieldset>
        <Toggle label={t("showExact")} checked={f.showExact} onChange={(v) => setF({ ...f, showExact: v })} />
        <ErrorText error={act.error} />
        <Button type="submit" size="lg" disabled={act.isPending}>{t("create")}</Button>
      </form>
    </div>
  );
}
