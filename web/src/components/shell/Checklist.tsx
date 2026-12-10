"use client";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Check, ChevronRight } from "lucide-react";
import clsx from "clsx";
import { Chip } from "@/components/ui/Chip";
import { PageHeader } from "@/components/ui/States";
import { useList, useSession } from "@/lib/api/hooks";
import { VerificationBox } from "./OrgProfile";

type Step = { key: string; title: string; body: string; href: string; done: boolean };

/** Onboarding checklist for sellers and hosts: verify, add, publish. */
export function Checklist({ kind, embedded }: { kind: "seller" | "host"; embedded?: boolean }) {
  const t = useTranslations("checklist");
  const tn = useTranslations("nav");
  const session = useSession();
  const items = useList(kind === "seller" ? "/seller/products" : "/host/spaces");
  const org = session.data?.org;
  const verified = org?.verification === "VERIFIED";
  const count = items.data?.items.length ?? 0;
  const published = (items.data?.items ?? []).some((r) => r.status === "PUBLISHED");
  const base = kind === "seller" ? "/s" : "/h";

  const steps: Step[] = kind === "seller" ? [
    { key: "stock", title: t("addStock"), body: t("addStockBody"), href: "/s/products/new", done: count > 0 },
    { key: "warehouse", title: t("findWarehouse"), body: t("findWarehouseBody"), href: "/search", done: false },
    { key: "ship", title: t("firstShipment"), body: t("firstShipmentBody"), href: "/s/shipments/new", done: false },
  ] : [
    { key: "verify", title: t("verify"), body: t("verifyBody"), href: `${base}/profile`, done: verified },
    { key: "add", title: t("addSpace"), body: t("addSpaceBody"), href: "/h/spaces/new", done: count > 0 },
    { key: "publish", title: t("publishSpace"), body: t("publishSpaceBody"), href: "/h/spaces", done: published },
  ];

  return (
    <div className="flex flex-col gap-6">
      {embedded ? null : <PageHeader
        title={tn(kind === "seller" ? "s.home" : "h.home")}
        actions={org ? <Chip tone={verified ? "delivered" : org.verification === "PENDING" ? "pending" : org.verification === "REJECTED" ? "failed" : "neutral"}>{t(`status.${org.verification}`)}</Chip> : null}
      />}
      <VerificationBox />
      <section className="flex flex-col">
        <h2 className="pb-3 text-xs font-bold uppercase tracking-[.5px] text-muted">{t("title")}</h2>
        <ol className="flex flex-col border-t border-hairline">
          {steps.map((s, i) => (
            <li key={s.key} className="border-b border-hairline">
              <Link href={s.href} className="flex items-center gap-4 py-4 hover:bg-paper">
                <span className={clsx("num flex size-8 flex-none items-center justify-center rounded-full text-sm font-extrabold", s.done ? "bg-green text-white" : "bg-ink text-white")}>
                  {s.done ? <Check size={16} strokeWidth={3} aria-hidden /> : i + 1}
                </span>
                <span className="flex flex-1 flex-col gap-0.5">
                  <span className={clsx("text-base font-extrabold", s.done && "text-muted line-through")}>{s.title}</span>
                  <span className="text-sm text-muted">{s.body}</span>
                </span>
                <ChevronRight size={18} className="text-faint rtl:rotate-180" aria-hidden />
              </Link>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
