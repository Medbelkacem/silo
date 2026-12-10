"use client";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { Trash2 } from "lucide-react";
import { z } from "zod";
import { useAction, useSession, useTyped } from "@/lib/api/hooks";
import { Button, IconButton } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Field";
import { ErrorText, Money, SectionTitle } from "@/components/ui/Bits";
import { EmptyState, ErrorState, ListSkeleton, PageHeader } from "@/components/ui/States";
import { WILAYAS, wilayaName } from "@/lib/ref/wilayas";

const Couriers = z.object({ items: z.array(z.object({ id: z.string(), name: z.string(), email: z.string(), activeParcels: z.number() })) });
const Tariffs = z.object({ items: z.array(z.object({ id: z.string(), fromWilaya: z.number(), toWilaya: z.number(), feeDa: z.number(), delayDays: z.number() })), total: z.number() });
const Cash = z.object({ items: z.array(z.object({ id: z.string(), courier: z.string(), pendingDa: z.number(), receivedDa: z.number(),
  parcels: z.array(z.object({ id: z.string(), trackingCode: z.string(), collectedDa: z.number().nullable(), codDa: z.number(), gapReason: z.string().nullable(), received: z.boolean() })) })) });

export function CouriersScreen() {
  const t = useTranslations("company");
  const q = useTyped("/company/couriers", Couriers);
  const act = useAction();
  const [email, setEmail] = useState("");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("couriers")} />
      <form className="flex max-w-[560px] flex-col gap-3" onSubmit={(e) => { e.preventDefault(); act.mutate({ path: "/company/couriers", body: { email: email.trim() } }, { onSuccess: () => setEmail("") }); }}>
        <Field label={t("courierEmail")} hint={t("courierHint")}>
          {(id) => <Input id={id} type="email" dir="ltr" className="text-start" value={email} onChange={(e) => setEmail(e.target.value)} />}
        </Field>
        <ErrorText error={act.error} />
        <Button type="submit" variant="strong" className="self-start" disabled={act.isPending || !email.includes("@")}>{t("addCourier")}</Button>
      </form>
      {q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data.items.length === 0 ? (
        <EmptyState text={t("emptyCouriers")} />
      ) : (
        <ul className="flex flex-col border-t border-hairline">
          {q.data.items.map((c) => (
            <li key={c.id} className="flex items-center gap-3 border-b border-hairline-soft py-3">
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="text-[15px] font-bold">{c.name}</span>
                <span className="truncate text-sm text-muted" dir="ltr">{c.email}</span>
              </div>
              <span className="text-sm text-muted">{t("active", { n: c.activeParcels })}</span>
              <IconButton label={t("remove")} className="bg-transparent" onClick={() => act.mutate({ path: `/company/couriers/${c.id}`, method: "DELETE" })}><Trash2 size={18} /></IconButton>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function TariffsScreen() {
  const t = useTranslations("company");
  const locale = useLocale();
  const org = useSession().data?.org;
  const q = useTyped("/company/tariffs", Tariffs);
  const act = useAction();
  const [from, setFrom] = useState(String(org?.wilaya ?? 16));
  const [to, setTo] = useState("ALL");
  const [fee, setFee] = useState("");
  const [delay, setDelay] = useState("2");
  const [filter, setFilter] = useState("");
  const wname = (c: number) => `${String(c).padStart(2, "0")} · ${wilayaName(c, locale)}`;
  const grouped = useMemo(() => {
    const items = (q.data?.items ?? []).filter((x) => !filter || String(x.fromWilaya) === filter);
    return items;
  }, [q.data, filter]);
  const froms = [...new Set((q.data?.items ?? []).map((x) => x.fromWilaya))];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("tariffs")} />
      <form className="grid max-w-[720px] gap-3 desk:grid-cols-4" onSubmit={(e) => {
        e.preventDefault();
        const toWilayas = to === "ALL" ? WILAYAS.map((w) => w.code) : [Number(to)];
        act.mutate({ path: "/company/tariffs", body: { fromWilaya: Number(from), toWilayas, feeDa: Number(fee), delayDays: Number(delay) } });
      }}>
        <Field label={t("from")}>{(id) => <Select id={id} value={from} onChange={(e) => setFrom(e.target.value)}>{WILAYAS.map((w) => <option key={w.code} value={w.code}>{wname(w.code)}</option>)}</Select>}</Field>
        <Field label={t("to")}>
          {(id) => <Select id={id} value={to} onChange={(e) => setTo(e.target.value)}><option value="ALL">{t("allWilayas")}</option>{WILAYAS.map((w) => <option key={w.code} value={w.code}>{wname(w.code)}</option>)}</Select>}
        </Field>
        <Field label={t("fee")}>{(id) => <Input id={id} inputMode="numeric" className="num" value={fee} onChange={(e) => setFee(e.target.value.replace(/\D/g, ""))} />}</Field>
        <Field label={t("delay")}>{(id) => <Input id={id} inputMode="numeric" className="num" value={delay} onChange={(e) => setDelay(e.target.value.replace(/\D/g, ""))} />}</Field>
        <div className="desk:col-span-4"><ErrorText error={act.error} /></div>
        <Button type="submit" variant="strong" className="self-start desk:col-span-4 desk:justify-self-start" disabled={act.isPending || fee === ""}>{t("addTariffs")}</Button>
      </form>
      {q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data.items.length === 0 ? (
        <EmptyState text={t("emptyTariffs")} />
      ) : (
        <section>
          <SectionTitle action={froms.length > 1 ? (
            <Select aria-label={t("from")} wrapperClassName="w-auto" className="h-9 w-auto rounded-full py-0 text-sm" value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="">{t("from")} · *</option>{froms.map((f) => <option key={f} value={f}>{wname(f)}</option>)}
            </Select>
          ) : null}>{t("tariffCount", { n: q.data.total })}</SectionTitle>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] border-separate border-spacing-0 text-[15px]">
              <thead>
                <tr>{[t("from"), t("to"), t("fee"), t("delay"), ""].map((h, i) => <th key={i} className="border-b border-hairline p-3 text-start text-xs font-bold uppercase tracking-[.5px] text-muted">{h}</th>)}</tr>
              </thead>
              <tbody>
                {grouped.map((x) => (
                  <tr key={x.id}>
                    <td className="border-b border-hairline-soft p-3">{wname(x.fromWilaya)}</td>
                    <td className="border-b border-hairline-soft p-3">{wname(x.toWilaya)}</td>
                    <td className="border-b border-hairline-soft p-3"><Money da={x.feeDa} /></td>
                    <td className="num border-b border-hairline-soft p-3">{x.delayDays}</td>
                    <td className="border-b border-hairline-soft p-1 text-end">
                      <IconButton label="Supprimer" className="bg-transparent" onClick={() => act.mutate({ path: `/company/tariffs/${x.id}`, method: "DELETE" })}><Trash2 size={16} /></IconButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

export function CompanyCashScreen() {
  const t = useTranslations("company");
  const to = useTranslations("orders");
  const q = useTyped("/company/cash", Cash, { refetchInterval: 20_000 });
  const act = useAction();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("cash")} />
      <ErrorText error={act.error} />
      {q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data.items.length === 0 ? (
        <EmptyState text={t("emptyCash")} cta={t("dispatch")} href="/c" />
      ) : q.data.items.map((c) => (
        <section key={c.id} className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-2">
            <h2 className="text-lg font-extrabold">{c.courier || "—"}</h2>
            <div className="flex gap-4 text-sm">
              <span className="text-muted">{t("pending")} <Money da={c.pendingDa} className="text-ink" /></span>
              <span className="text-muted">{t("received")} <Money da={c.receivedDa} className="text-ink" /></span>
            </div>
          </div>
          <ul className="flex flex-col">
            {c.parcels.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 border-b border-hairline-soft py-2.5">
                <span className="num flex-1 text-sm font-bold">{p.trackingCode}</span>
                {p.gapReason ? <span className="text-sm font-bold text-error">{to("gap")} · {p.gapReason}</span> : null}
                <Money da={p.collectedDa} className="text-sm" />
                {p.received ? <span className="text-sm font-bold text-success">{t("received")}</span>
                  : <Button size="sm" disabled={act.isPending} onClick={() => act.mutate({ path: `/company/parcels/${p.id}/cash-received` })}>{t("cashReceived")}</Button>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
