"use client";
import { useTranslations } from "next-intl";
import { ShieldAlert, ShieldCheck, ShieldQuestion } from "lucide-react";
import clsx from "clsx";
import { z } from "zod";
import { useTyped } from "@/lib/api/hooks";

export const Reliability = z.object({ delivered: z.number(), returned: z.number(), failedAttempts: z.number(), level: z.enum(["NEW", "RELIABLE", "MIXED", "RISKY"]) });
export type Reliability = z.infer<typeof Reliability>;

const STYLE = {
  NEW: { cls: "bg-sand text-ink", Icon: ShieldQuestion },
  RELIABLE: { cls: "bg-chip-delivered-bg text-chip-delivered-fg", Icon: ShieldCheck },
  MIXED: { cls: "bg-chip-pending-bg text-chip-pending-fg", Icon: ShieldQuestion },
  RISKY: { cls: "bg-chip-failed-bg text-chip-failed-fg", Icon: ShieldAlert },
} as const;

/** Compact chip: "Fiable · 4 livrés" / "À risque · 2 refus". */
export function ReliabilityChip({ r }: { r: Reliability }) {
  const t = useTranslations("reliability");
  const { cls, Icon } = STYLE[r.level];
  return (
    <span className={clsx("inline-flex h-[26px] items-center gap-1 whitespace-nowrap rounded-lg px-2 text-xs font-bold", cls)}>
      <Icon size={14} aria-hidden />{t(`level.${r.level}`)}{r.level !== "NEW" ? <span className="num font-medium">· {t("counts", { d: r.delivered, r: r.returned })}</span> : null}
    </span>
  );
}

/** Banner shown while typing the customer's phone in a new delivery. */
export function ReliabilityBanner({ phone }: { phone: string | null }) {
  const t = useTranslations("reliability");
  const q = useTyped(phone ? `/seller/customers/reliability?phone=${phone}` : null, Reliability);
  if (!phone || !q.data) return null;
  const r = q.data;
  const { cls, Icon } = STYLE[r.level];
  return (
    <div className={clsx("flex items-start gap-2 rounded-[12px] px-3.5 py-3 text-sm", cls)} role="status">
      <Icon size={18} className="mt-0.5 flex-none" aria-hidden />
      <div className="flex flex-col gap-0.5">
        <span className="font-bold">{t(`level.${r.level}`)}</span>
        <span>{t(`advice.${r.level}`, { d: r.delivered, r: r.returned, f: r.failedAttempts })}</span>
      </div>
    </div>
  );
}
