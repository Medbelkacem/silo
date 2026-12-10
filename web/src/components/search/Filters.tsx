"use client";
import { useLocale, useTranslations } from "next-intl";
import { Field, Input, Select, Toggle } from "@/components/ui/Field";
import { WILAYAS } from "@/lib/ref/wilayas";
import { AVAILABILITY_BANDS, CATEGORIES, SPACE_SERVICES, SPACE_TYPES, label } from "@/lib/ref/reference";
import clsx from "clsx";

export type FilterValues = Record<string, string>;

function WilayaSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const t = useTranslations("search");
  const locale = useLocale();
  return (
    <Field label={t("wilaya")}>
      {(id) => (
        <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">{t("anyWilaya")}</option>
          {WILAYAS.map((w) => (
            <option key={w.code} value={w.code}>{String(w.code).padStart(2, "0")} · {locale === "ar" ? w.ar : w.fr}</option>
          ))}
        </Select>
      )}
    </Field>
  );
}

function NumberField({ name, labelText, values, set }: { name: string; labelText: string; values: FilterValues; set: (k: string, v: string) => void }) {
  return (
    <Field label={labelText}>
      {(id) => <Input id={id} inputMode="numeric" className="num" value={values[name] ?? ""} onChange={(e) => set(name, e.target.value.replace(/\D/g, ""))} />}
    </Field>
  );
}

export function ProductFiltersForm({ values, set }: { values: FilterValues; set: (k: string, v: string) => void }) {
  const t = useTranslations("search");
  const locale = useLocale();
  return (
    <div className="flex flex-col gap-4">
      <WilayaSelect value={values.wilaya ?? ""} onChange={(v) => set("wilaya", v)} />
      <Field label={t("category")}>
        {(id) => (
          <Select id={id} value={values.category ?? ""} onChange={(e) => set("category", e.target.value)}>
            <option value="">{t("anyCategory")}</option>
            {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{label(CATEGORIES, c.id, locale)}</option>)}
          </Select>
        )}
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <NumberField name="priceMin" labelText={t("priceMin")} values={values} set={set} />
        <NumberField name="priceMax" labelText={t("priceMax")} values={values} set={set} />
      </div>
      <NumberField name="minOrderMax" labelText={t("minOrderMax")} values={values} set={set} />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-bold">{t("band")}</legend>
        <div className="flex flex-wrap gap-2">
          {[{ id: "", fr: t("anyBand"), ar: t("anyBand") }, ...AVAILABILITY_BANDS].map((b) => (
            <button key={b.id} type="button" aria-pressed={(values.band ?? "") === b.id} onClick={() => set("band", b.id)}
              className={clsx("h-9 rounded-full px-4 text-sm", (values.band ?? "") === b.id ? "bg-ink font-bold text-white" : "bg-sand font-semibold")}>
              {locale === "ar" ? b.ar : b.fr}
            </button>
          ))}
        </div>
      </fieldset>
      <Toggle label={t("verifiedOnly")} checked={values.verified === "true"} onChange={(v) => set("verified", v ? "true" : "")} />
    </div>
  );
}

export function SpaceFiltersForm({ values, set }: { values: FilterValues; set: (k: string, v: string) => void }) {
  const t = useTranslations("search");
  const locale = useLocale();
  const services = (values.services ?? "").split(",").filter(Boolean);
  return (
    <div className="flex flex-col gap-4">
      <WilayaSelect value={values.wilaya ?? ""} onChange={(v) => set("wilaya", v)} />
      <Field label={t("commune")}>{(id) => <Input id={id} value={values.commune ?? ""} onChange={(e) => set("commune", e.target.value)} />}</Field>
      <Field label={t("spaceType")}>
        {(id) => (
          <Select id={id} value={values.type ?? ""} onChange={(e) => set("type", e.target.value)}>
            <option value="">{t("anyType")}</option>
            {SPACE_TYPES.map((s) => <option key={s.id} value={s.id}>{label(SPACE_TYPES, s.id, locale)}</option>)}
          </Select>
        )}
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <NumberField name="surfaceMin" labelText={t("surfaceMin")} values={values} set={set} />
        <NumberField name="palletsMin" labelText={t("palletsMin")} values={values} set={set} />
      </div>
      <NumberField name="priceMax" labelText={t("pricePerMonthMax")} values={values} set={set} />
      <NumberField name="minTermMax" labelText={t("minTermMax")} values={values} set={set} />
      <Field label={t("availableBy")}>{(id) => <Input id={id} type="date" value={values.availableBy ?? ""} onChange={(e) => set("availableBy", e.target.value)} />}</Field>
      <fieldset>
        <legend className="mb-2 text-sm font-bold">{t("services")}</legend>
        <div className="flex flex-wrap gap-2">
          {SPACE_SERVICES.map((s) => {
            const on = services.includes(s.id);
            return (
              <button key={s.id} type="button" aria-pressed={on}
                onClick={() => set("services", (on ? services.filter((x) => x !== s.id) : [...services, s.id]).join(","))}
                className={clsx("h-9 rounded-full px-4 text-sm", on ? "bg-ink font-bold text-white" : "bg-sand font-semibold")}>
                {label(SPACE_SERVICES, s.id, locale)}
              </button>
            );
          })}
        </div>
      </fieldset>
    </div>
  );
}
