"use client";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { z } from "zod";
import { useAction, useTyped } from "@/lib/api/hooks";
import { DisputeT, list } from "@/lib/api/more";
import { Button, IconButton } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Field, Input } from "@/components/ui/Field";
import { DemoChip, ErrorText, StatusChip } from "@/components/ui/Bits";
import { EmptyState, ErrorState, ListSkeleton, PageHeader } from "@/components/ui/States";
import { Segmented } from "@/components/ui/Segmented";

const Listing = z.object({ id: z.string(), kind: z.enum(["product", "space"]), title: z.string(), org: z.string(), status: z.string(), isDemo: z.boolean() });

export function AdminListings() {
  const t = useTranslations("adminx");
  const q = useTyped("/admin/listings", list(Listing));
  const act = useAction();
  const [kind, setKind] = useState<"product" | "space">("product");
  const items = (q.data?.items ?? []).filter((l) => l.kind === kind);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("listings")} />
      <Segmented label={t("listings")} value={kind} onChange={setKind} options={[{ value: "product", label: t("products") }, { value: "space", label: t("spaces") }]} />
      <ErrorText error={act.error} />
      {q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : items.length === 0 ? <EmptyState text={t("noListings")} /> : (
        <ul className="flex flex-col border-t border-hairline">
          {items.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center gap-3 border-b border-hairline-soft py-3">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex gap-2"><StatusChip kind="product" status={l.status} />{l.isDemo ? <DemoChip /> : null}</div>
                <Link href={`/${l.kind === "product" ? "products" : "spaces"}/${l.id}`} className="truncate text-[15px] font-bold hover:underline">{l.title}</Link>
                <p className="text-sm text-muted">{l.org}</p>
              </div>
              {l.status !== "ARCHIVED" ? <Button size="sm" variant="danger" disabled={act.isPending} onClick={() => act.mutate({ path: `/admin/listings/${l.kind}/${l.id}/takedown` })}>{t("takedown")}</Button> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function AdminDisputes() {
  const t = useTranslations("adminx");
  const tr = useTranslations("records");
  const q = useTyped("/admin/disputes", list(DisputeT));
  const act = useAction();
  const [res, setRes] = useState<Record<string, string>>({});
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("disputes")} />
      <p className="text-sm text-muted">{t("disputesBody")}</p>
      <ErrorText error={act.error} />
      {q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data.items.length === 0 ? <EmptyState text={t("noDisputes")} /> : (
        <ul className="flex flex-col border-t border-hairline">
          {q.data.items.map((d) => (
            <li key={d.id} className="flex flex-col gap-2 border-b border-hairline-soft py-3.5">
              <div className="flex flex-wrap items-center gap-2"><Chip tone={d.status === "OPEN" ? "failed" : "delivered"}>{tr(`dispute.${d.status}`)}</Chip><span className="text-[15px] font-bold">{d.subject}</span><span className="text-sm text-muted">· {d.openedBy}</span></div>
              <p className="text-[15px]">{d.reason}</p>
              {d.status === "OPEN" ? (
                <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); act.mutate({ path: `/admin/disputes/${d.id}/resolve`, body: { resolution: res[d.id] } }); }}>
                  <div className="min-w-[240px] flex-1"><Field label={tr("resolution")}>{(id) => <Input id={id} value={res[d.id] ?? ""} onChange={(e) => setRes({ ...res, [d.id]: e.target.value })} />}</Field></div>
                  <Button type="submit" variant="strong" disabled={act.isPending || (res[d.id] ?? "").trim().length < 3}>{t("resolve")}</Button>
                </form>
              ) : <p className="text-sm text-muted">{tr("resolution")} : {d.resolution}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const Cats = z.array(z.object({ id: z.string(), fr: z.string(), ar: z.string() }));

export function AdminCategories() {
  const t = useTranslations("adminx");
  const q = useTyped("/categories", Cats);
  const act = useAction();
  const [f, setF] = useState({ id: "", fr: "", ar: "" });
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("categories")} />
      <form className="grid max-w-[720px] gap-3 md:grid-cols-[1fr_1fr_1fr_auto] md:items-end" onSubmit={(e) => {
        e.preventDefault();
        act.mutate({ path: "/admin/categories", body: { id: f.id.trim().toLowerCase().replace(/[^a-z0-9-]/g, "-"), fr: f.fr.trim(), ar: f.ar.trim() } }, { onSuccess: () => setF({ id: "", fr: "", ar: "" }) });
      }}>
        <Field label={t("catId")}>{(id) => <Input id={id} dir="ltr" value={f.id} onChange={(e) => setF({ ...f, id: e.target.value })} />}</Field>
        <Field label={t("catFr")}>{(id) => <Input id={id} value={f.fr} onChange={(e) => setF({ ...f, fr: e.target.value })} />}</Field>
        <Field label={t("catAr")}>{(id) => <Input id={id} dir="rtl" value={f.ar} onChange={(e) => setF({ ...f, ar: e.target.value })} />}</Field>
        <Button type="submit" variant="strong" disabled={act.isPending || !f.id || !f.fr || !f.ar}>{t("save")}</Button>
      </form>
      <ErrorText error={act.error} />
      {q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : (
        <ul className="flex flex-col border-t border-hairline">
          {q.data.map((c) => (
            <li key={c.id} className="flex items-center gap-3 border-b border-hairline-soft py-3">
              <button type="button" className="flex flex-1 items-center justify-between gap-3 text-start" onClick={() => setF(c)}>
                <span className="flex flex-col"><span className="text-[15px] font-bold">{c.fr}</span><span className="num text-xs text-muted">{c.id}</span></span>
                <span lang="ar" dir="rtl" className="text-[15px] text-muted">{c.ar}</span>
              </button>
              <IconButton label={t("delete")} className="bg-transparent" onClick={() => act.mutate({ path: `/admin/categories/${c.id}`, method: "DELETE" })}><Trash2 size={18} /></IconButton>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
