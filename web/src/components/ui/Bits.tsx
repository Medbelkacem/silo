"use client";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Chip, type Tone } from "./Chip";
import { ApiError } from "@/lib/api/client";
import { formatDA } from "@/lib/format";

export function Money({ da, className }: { da: number | null | undefined; className?: string }) {
  if (da == null) return null;
  return <span className={`num font-bold ${className ?? ""}`}>{formatDA(da)}</span>;
}

const ORDER_TONE: Record<string, Tone> = {
  PLACED: "pending", CONFIRMED: "neutral", IN_DELIVERY: "transit", COMPLETED: "delivered", REJECTED: "failed", CANCELLED: "failed", RETURNED: "failed",
};
const PARCEL_TONE: Record<string, Tone> = {
  CREATED: "pending", ASSIGNED: "neutral", PICKED_UP: "transit", OUT_FOR_DELIVERY: "transit", DELIVERED: "delivered",
  DELIVERY_FAILED: "failed", RETURN_IN_TRANSIT: "failed", RETURNED: "failed", CANCELLED: "failed",
};

export function StatusChip({ kind, status }: { kind: "order" | "parcel" | "product"; status: string }) {
  const t = useTranslations(`status.${kind}`);
  const tone = kind === "order" ? ORDER_TONE[status] : kind === "parcel" ? PARCEL_TONE[status] : status === "PUBLISHED" ? "delivered" : "neutral";
  return <Chip tone={tone ?? "neutral"}>{t.has(status) ? t(status) : status}</Chip>;
}

export function DemoChip() {
  const t = useTranslations("common");
  return <Chip tone="pending">{t("demo")}</Chip>;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 pb-2">
      <h2 className="text-xs font-bold uppercase tracking-[.5px] text-muted">{children}</h2>
      {action}
    </div>
  );
}

export function Rows({ rows }: { rows: [ReactNode, ReactNode][] }) {
  return (
    <dl className="flex flex-col border-t border-hairline">
      {rows.map(([k, v], i) => (
        <div key={i} className="flex items-start justify-between gap-4 border-b border-hairline-soft py-3">
          <dt className="text-sm text-muted">{k}</dt>
          <dd className="text-end text-[15px] font-semibold">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ErrorText({ error }: { error: unknown }) {
  if (!error) return null;
  const msg = error instanceof ApiError ? error.message : String((error as Error)?.message ?? error);
  return <p role="alert" className="rounded-[12px] bg-chip-failed-bg px-4 py-3 text-sm font-bold text-chip-failed-fg">{msg}</p>;
}

export function Notice({ children, tone = "pending" }: { children: ReactNode; tone?: "pending" | "delivered" | "transit" }) {
  const cls = { pending: "bg-chip-pending-bg text-chip-pending-fg", delivered: "bg-chip-delivered-bg text-chip-delivered-fg", transit: "bg-chip-transit-bg text-chip-transit-fg" }[tone];
  return <p className={`rounded-[12px] px-4 py-3 text-sm font-bold ${cls}`}>{children}</p>;
}

export function fmtDate(iso: string, locale: string) {
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-DZ-u-nu-latn" : "fr-DZ", { dateStyle: "short", timeStyle: "short", hourCycle: "h23", timeZone: "Africa/Algiers" }).format(new Date(iso));
}
