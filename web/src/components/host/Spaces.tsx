"use client";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { ImageIcon, Plus } from "lucide-react";
import { PhotoUploader } from "@/components/media/PhotoUploader";
import { Sheet } from "@/components/ui/Sheet";
import clsx from "clsx";
import { z } from "zod";
import { useAction, useSession, useTyped } from "@/lib/api/hooks";
import { SpaceDetail } from "@/lib/api/types";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Field";
import { ErrorText, Money, Notice, StatusChip } from "@/components/ui/Bits";
import { EmptyState, ErrorState, ListSkeleton, PageHeader } from "@/components/ui/States";
import { BackLink } from "@/components/shell/DetailPage";
import { SPACE_SERVICES, SPACE_TYPES, label } from "@/lib/ref/reference";
import { WILAYAS, wilayaName } from "@/lib/ref/wilayas";

const SpacesPage = z.object({ items: z.array(SpaceDetail), total: z.number() });

export function HostSpaces() {
  const t = useTranslations("hostSpaces");
  const tsel = useTranslations("hostSpaces");
  const locale = useLocale();
  const q = useTyped("/host/spaces", SpacesPage);
  const act = useAction();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} actions={<ButtonLink href="/h/spaces/new" variant="strong"><Plus size={18} aria-hidden /> {t("new")}</ButtonLink>} />
      <ErrorText error={act.error} />
      {q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data.items.length === 0 ? (
        <EmptyState text={t("empty")} cta={t("new")} href="/h/spaces/new" />
      ) : (
        <ul className="flex flex-col border-t border-hairline">
          {q.data.items.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3 border-b border-hairline-soft py-3.5">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex flex-wrap gap-2"><StatusChip kind="product" status={s.status ?? "DRAFT"} /></div>
                <p className="text-[15px] font-bold">{s.title}</p>
                <p className="text-sm text-muted">{label(SPACE_TYPES, s.type, locale)} · {s.commune}, {wilayaName(s.wilaya, locale)}</p>
              </div>
              <Money da={s.pricePerMonthDa} />
              <Button size="sm" variant="secondary" disabled={act.isPending}
                onClick={() => act.mutate({ path: `/host/spaces/${s.id}/status`, body: { status: s.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED" } })}>
                {s.status === "PUBLISHED" ? tsel("unpublish") : tsel("publish")}
              </Button>
              <SpacePhotos space={s} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SpacePhotos({ space }: { space: SpaceDetail }) {
  const tph = useTranslations("photos");
  const [open, setOpen] = useState(false);
  const [photos, setPhotos] = useState<string[]>(space.photos ?? []);
  const act = useAction({ onSuccess: () => setOpen(false) });
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}><ImageIcon size={16} aria-hidden /> {tph("manage", { n: (space.photos ?? []).length })}</Button>
      {open ? <Sheet open onClose={() => setOpen(false)} title={space.title}
        footer={<Button block disabled={act.isPending} onClick={() => act.mutate({ path: `/host/spaces/${space.id}/photos`, body: { photos } })}>{tph("save")}</Button>}>
        <PhotoUploader value={photos} onChange={setPhotos} />
        <ErrorText error={act.error} />
      </Sheet> : null}
    </>
  );
}

export function NewSpaceForm() {
  const tph = useTranslations("photos");
  const t = useTranslations("hostSpaces");
  const tsp = useTranslations("space");
  const ts = useTranslations("search");
  const tc = useTranslations("common");
  const tsel = useTranslations("hostSpaces");
  const locale = useLocale();
  const router = useRouter();
  const org = useSession().data?.org;
  const act = useAction({ onSuccess: () => router.replace("/h/spaces") });
  const [f, setF] = useState({ title: "", description: "", wilaya: String(org?.wilaya ?? ""), commune: "", type: "AMBIENT", surfaceM2: "", palletPositions: "", price: "", minTerm: "1" });
  const [services, setServices] = useState<string[]>([]);
  const [photos, setPhotos] = useState<string[]>([]);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const digits = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value.replace(/\D/g, "") });
  const valid = f.title.trim().length >= 4 && f.wilaya && f.commune.trim().length >= 2 && f.price !== "" && (f.surfaceM2 || f.palletPositions);
  return (
    <div className="flex max-w-[720px] flex-col gap-6">
      <PageHeader back={<BackLink href="/h/spaces" />} title={t("new")} />
      {org && org.verification !== "VERIFIED" ? <Notice>{tsel("draftNote")}</Notice> : null}
      <form className="flex flex-col gap-4" onSubmit={(e) => {
        e.preventDefault();
        act.mutate({ path: "/host/spaces", body: {
          title: f.title.trim(), description: f.description.trim(), wilaya: Number(f.wilaya), commune: f.commune.trim(), type: f.type,
          surfaceM2: f.surfaceM2 ? Number(f.surfaceM2) : null, palletPositions: f.palletPositions ? Number(f.palletPositions) : null,
          pricePerMonthDa: Number(f.price), services, minTermMonths: Number(f.minTerm || 1), photos,
        } });
      }}>
        <Field label={t("titleField")}>{(id) => <Input id={id} value={f.title} onChange={set("title")} />}</Field>
        <Field label={`${tsel("description")} (${tc("optional")})`}>
          {(id) => <textarea id={id} rows={3} value={f.description} onChange={set("description")} className="w-full rounded-[12px] bg-sand px-4 py-3 text-base outline-none focus:bg-white focus:shadow-[inset_0_0_0_2px_#14211C]" />}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={ts("wilaya")}>{(id) => <Select id={id} value={f.wilaya} onChange={set("wilaya")}><option value="">—</option>{WILAYAS.map((w) => <option key={w.code} value={w.code}>{String(w.code).padStart(2, "0")} · {locale === "ar" ? w.ar : w.fr}</option>)}</Select>}</Field>
          <Field label={ts("commune")}>{(id) => <Input id={id} value={f.commune} onChange={set("commune")} />}</Field>
        </div>
        <Field label={tsp("type")}>{(id) => <Select id={id} value={f.type} onChange={set("type")}>{SPACE_TYPES.map((s) => <option key={s.id} value={s.id}>{label(SPACE_TYPES, s.id, locale)}</option>)}</Select>}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={`${tsp("surface")} (m²)`}>{(id) => <Input id={id} inputMode="numeric" className="num" value={f.surfaceM2} onChange={digits("surfaceM2")} />}</Field>
          <Field label={tsp("pallets")}>{(id) => <Input id={id} inputMode="numeric" className="num" value={f.palletPositions} onChange={digits("palletPositions")} />}</Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("price")}>{(id) => <Input id={id} inputMode="numeric" className="num" value={f.price} onChange={digits("price")} />}</Field>
          <Field label={tsp("minTerm")}>{(id) => <Input id={id} inputMode="numeric" className="num" value={f.minTerm} onChange={digits("minTerm")} />}</Field>
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-bold">{tsp("services")}</legend>
          <div className="flex flex-wrap gap-2">
            {SPACE_SERVICES.map((s) => {
              const on = services.includes(s.id);
              return <button key={s.id} type="button" aria-pressed={on} onClick={() => setServices(on ? services.filter((x) => x !== s.id) : [...services, s.id])}
                className={clsx("h-9 rounded-full px-4 text-sm", on ? "bg-ink font-bold text-white" : "bg-sand font-semibold")}>{label(SPACE_SERVICES, s.id, locale)}</button>;
            })}
          </div>
        </fieldset>
        <PhotoUploader value={photos} onChange={setPhotos} label={tph("spaceLabel")} />
        <ErrorText error={act.error} />
        <Button type="submit" size="lg" disabled={act.isPending || !valid}>{t("create")}</Button>
      </form>
    </div>
  );
}
