"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { ChevronRight, Plus, Truck } from "lucide-react";
import { z } from "zod";
import { ApiError } from "@/lib/api/client";
import { useAction, useTyped } from "@/lib/api/hooks";
import { SellerProduct } from "@/lib/api/types";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Field, Input, Select } from "@/components/ui/Field";
import { ErrorText, Rows, SectionTitle } from "@/components/ui/Bits";
import { EmptyState, ErrorState, ListSkeleton, PageHeader } from "@/components/ui/States";
import { BackLink, NotFound } from "@/components/shell/DetailPage";
import { CATEGORIES, label } from "@/lib/ref/reference";
import { PhotoUploader } from "@/components/media/PhotoUploader";
import { WILAYAS, wilayaName } from "@/lib/ref/wilayas";

const ProductsPage = z.object({ items: z.array(SellerProduct), total: z.number() });
const Locations = z.object({ items: z.array(z.object({ id: z.string(), name: z.string(), kind: z.string(), wilaya: z.number(), commune: z.string(), address: z.string() })) });

function LocationKind({ kind }: { kind: string }) {
  const t = useTranslations("stock");
  return <Chip tone={kind === "HOST_SPACE" ? "transit" : "neutral"}>{kind === "HOST_SPACE" ? t("warehouse") : t("ownDepot")}</Chip>;
}

export function ProductsList() {
  const t = useTranslations("stock");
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
            const avail = p.stock.reduce((a, s) => a + s.stockQty - s.reservedQty, 0);
            const reserved = p.stock.reduce((a, s) => a + s.reservedQty, 0);
            const low = p.stock.reduce((a, s) => a + s.lowStockAt, 0);
            return (
              <li key={p.id} className="border-b border-hairline-soft">
                <Link href={`/s/products/${p.id}`} className="flex items-center gap-3 py-3.5 hover:bg-paper">
                  {p.photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.photo} alt="" className="size-14 flex-none rounded-[12px] bg-sand object-cover" />
                  ) : null}
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">{p.stock.map((s) => <span key={s.locationId} className="text-xs text-muted">{s.name} · <span className="num">{s.stockQty - s.reservedQty}</span></span>)}</div>
                    <p className="truncate text-[15px] font-bold">{p.name}</p>
                    <p className="text-sm text-muted"><span className="num">{p.sku}</span> · {label(CATEGORIES, p.categoryId, locale)}</p>
                  </div>
                  <div className="flex flex-col items-end">
                    <span className={`num text-[15px] font-bold ${avail <= 0 ? "text-error" : avail < low ? "text-[#B5701A]" : ""}`}>{avail} {p.unit}</span>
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
  const t = useTranslations("stock");
  const tph = useTranslations("photos");
  const locale = useLocale();
  const router = useRouter();
  const q = useTyped(`/seller/products/${id}`, SellerProduct);
  const act = useAction();
  const archive = useAction({ onSuccess: () => router.push("/s/products") });
  const [edit, setEdit] = useState<Record<string, string>>({});
  if (q.isPending) return <ListSkeleton rows={4} />;
  if (q.isError) return q.error instanceof ApiError && q.error.status === 404 ? <NotFound back="/s/products" /> : <ErrorState onRetry={() => q.refetch()} />;
  const p = q.data;
  const avail = p.stock.reduce((a, s) => a + s.stockQty - s.reservedQty, 0);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader back={<BackLink href="/s/products" />} title={p.name} actions={
        <ButtonLink href={`/s/shipments/new?product=${p.id}`} variant="strong" className={avail <= 0 ? "pointer-events-none opacity-50" : undefined}><Truck size={18} aria-hidden /> {t("ship")}</ButtonLink>
      } />
      <ErrorText error={act.error ?? archive.error} />
      <div className="flex flex-col gap-2">
        <PhotoUploader value={p.photo ? [p.photo] : []} max={1} label={tph("productLabel")}
          onChange={(urls) => act.mutate({ path: `/seller/products/${p.id}/photo`, body: { photoUrl: urls[0] ?? null } })} />
      </div>
      <section>
        <SectionTitle>{t("byLocation")}</SectionTitle>
        <ul className="flex flex-col border-t border-hairline">
          {p.stock.map((s) => (
            <li key={s.locationId} className="flex flex-wrap items-end justify-between gap-3 border-b border-hairline-soft py-3">
              <div className="flex flex-col gap-1">
                <span className="flex flex-wrap items-center gap-2 text-[15px] font-bold">{s.name}<LocationKind kind={s.kind} /></span>
                <span className="text-sm text-muted">{s.commune}, {wilayaName(s.wilaya, locale)} · <span className="num">{s.reservedQty}</span> {t("reserved")}</span>
              </div>
              {s.kind === "OWN" ? (
                <form className="flex items-center gap-2" onSubmit={(e) => {
                  e.preventDefault();
                  act.mutate({ path: `/seller/products/${p.id}/stock`, body: { locationId: s.locationId, stockQty: Number(edit[s.locationId] ?? s.stockQty) } });
                }}>
                  <Input aria-label={t("qty")} inputMode="numeric" className="num h-11 w-24" value={edit[s.locationId] ?? String(s.stockQty)}
                    onChange={(e) => setEdit({ ...edit, [s.locationId]: e.target.value.replace(/\D/g, "") })} />
                  <Button type="submit" size="sm" variant="strong" disabled={act.isPending || (edit[s.locationId] ?? String(s.stockQty)) === String(s.stockQty)}>{t("adjust")}</Button>
                </form>
              ) : <span className="num text-[15px] font-bold">{s.stockQty}</span>}
            </li>
          ))}
        </ul>
        <p className="pt-2 text-sm text-muted">{t("warehouseNote")}</p>
      </section>
      <Rows rows={[
        ["SKU", <span key="s" className="num">{p.sku}</span>],
        [t("category"), label(CATEGORIES, p.categoryId, locale)],
        [t("unit"), p.unit],
        ...(p.contents ? [[t("contents"), p.contents] as [string, string]] : []),
        ...(p.weightG ? [[t("weight"), <span key="w" className="num">{(p.weightG / 1000).toLocaleString("fr-FR")} kg</span>] as [string, React.ReactNode]] : []),
      ]} />
      <div className="flex flex-wrap gap-2">
        <ButtonLink href="/search" variant="secondary">{t("findWarehouse")}</ButtonLink>
        <Button variant="ghost" className="text-error" disabled={archive.isPending} onClick={() => archive.mutate({ path: `/seller/products/${p.id}/archive` })}>{t("archive")}</Button>
      </div>
    </div>
  );
}

export function NewProductForm() {
  const t = useTranslations("stock");
  const tph = useTranslations("photos");
  const tc = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  const locations = useTyped("/seller/locations", Locations);
  const act = useAction<{ id: string }>({ onSuccess: (p) => router.replace(`/s/products/${p.id}`) });
  const [f, setF] = useState({ name: "", sku: "", categoryId: "", description: "", unit: "pièce", weightG: "", contents: "", stockQty: "",
    locationId: "", locName: "Dépôt", locWilaya: "", locCommune: "", locAddress: "" });
  const [touched, setTouched] = useState(false);
  const [photo, setPhoto] = useState<string[]>([]);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const own = (locations.data?.items ?? []).filter((l) => l.kind === "OWN");
  const locId = f.locationId || own[0]?.id || "new";
  const newLoc = locId === "new";
  const errs = {
    name: f.name.trim().length < 2, sku: !f.sku.trim(), categoryId: !f.categoryId, stockQty: f.stockQty === "",
    loc: newLoc && (!f.locWilaya || f.locCommune.trim().length < 2 || f.locAddress.trim().length < 4),
  };
  const show = (k: keyof typeof errs) => touched && errs[k];

  return (
    <div className="flex max-w-[720px] flex-col gap-6">
      <PageHeader back={<BackLink href="/s/products" />} title={t("new")} />
      <p className="text-[15px] text-muted">{t("newBody")}</p>
      <form className="flex flex-col gap-5" noValidate onSubmit={(e) => {
        e.preventDefault();
        setTouched(true);
        if (Object.values(errs).some(Boolean)) return;
        act.mutate({ path: "/seller/products", body: {
          name: f.name.trim(), sku: f.sku.trim(), categoryId: f.categoryId, description: f.description.trim(), photoUrl: photo[0] ?? null,
          unit: f.unit, weightG: Number(f.weightG || 0), contents: f.contents.trim(), stockQty: Number(f.stockQty),
          ...(!newLoc ? { locationId: locId } : { locationName: f.locName.trim() || "Dépôt", locationWilaya: Number(f.locWilaya), locationCommune: f.locCommune.trim(), locationAddress: f.locAddress.trim() }),
        } });
      }}>
        <Field label={t("name")} error={show("name") ? tc("required") : null}>{(id) => <Input id={id} value={f.name} onChange={set("name")} aria-invalid={show("name")} />}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="SKU" error={show("sku") ? tc("required") : null}>{(id) => <Input id={id} className="num uppercase" value={f.sku} onChange={set("sku")} aria-invalid={show("sku")} />}</Field>
          <Field label={t("category")} error={show("categoryId") ? tc("required") : null}>
            {(id) => <Select id={id} value={f.categoryId} onChange={set("categoryId")} aria-invalid={show("categoryId")}><option value="">—</option>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{label(CATEGORIES, c.id, locale)}</option>)}</Select>}
          </Field>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Field label={t("unit")}>{(id) => <Input id={id} value={f.unit} onChange={set("unit")} />}</Field>
          <Field label={t("weightG")}>{(id) => <Input id={id} inputMode="numeric" className="num" value={f.weightG} onChange={(e) => setF({ ...f, weightG: e.target.value.replace(/\D/g, "") })} />}</Field>
          <Field label={t("contents")}>{(id) => <Input id={id} value={f.contents} onChange={set("contents")} />}</Field>
        </div>
        <Field label={`${t("description")} (${tc("optional")})`}>
          {(id) => <textarea id={id} rows={2} value={f.description} onChange={set("description")} className="w-full rounded-[12px] bg-sand px-4 py-3 text-base outline-none focus:bg-white focus:shadow-[inset_0_0_0_2px_#14211C]" />}
        </Field>
        <PhotoUploader value={photo} onChange={setPhoto} max={1} label={tph("productLabel")} />
        <fieldset className="flex flex-col gap-3">
          <legend className="pb-2 text-xs font-bold uppercase tracking-[.5px] text-muted">{t("whereTitle")}</legend>
          <Field label={t("qty")} error={show("stockQty") ? tc("required") : null}>{(id) => <Input id={id} inputMode="numeric" className="num" value={f.stockQty} onChange={(e) => setF({ ...f, stockQty: e.target.value.replace(/\D/g, "") })} aria-invalid={show("stockQty")} />}</Field>
          <Field label={t("depot")}>
            {(id) => <Select id={id} value={locId} onChange={set("locationId")}>{own.map((l) => <option key={l.id} value={l.id}>{l.name} · {l.commune}, {wilayaName(l.wilaya, locale)}</option>)}<option value="new">{t("newDepot")}</option></Select>}
          </Field>
          {newLoc ? (
            <>
              <Field label={t("depotName")}>{(id) => <Input id={id} value={f.locName} onChange={set("locName")} />}</Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={t("wilaya")}>{(id) => <Select id={id} value={f.locWilaya} onChange={set("locWilaya")} aria-invalid={show("loc") && !f.locWilaya}><option value="">—</option>{WILAYAS.map((w) => <option key={w.code} value={w.code}>{String(w.code).padStart(2, "0")} · {locale === "ar" ? w.ar : w.fr}</option>)}</Select>}</Field>
                <Field label={t("commune")}>{(id) => <Input id={id} value={f.locCommune} onChange={set("locCommune")} aria-invalid={show("loc") && f.locCommune.trim().length < 2} />}</Field>
              </div>
              <Field label={t("depotAddress")} error={show("loc") ? tc("required") : null}>{(id) => <Input id={id} value={f.locAddress} onChange={set("locAddress")} aria-invalid={show("loc")} />}</Field>
            </>
          ) : null}
        </fieldset>
        <ErrorText error={act.error} />
        <Button type="submit" size="lg" disabled={act.isPending}>{t("create")}</Button>
      </form>
    </div>
  );
}
