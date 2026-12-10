import clsx from "clsx";
import type { ReactNode } from "react";

export type Tone = "delivered" | "transit" | "pending" | "failed" | "neutral";
const tones: Record<Tone, string> = {
  delivered: "bg-chip-delivered-bg text-chip-delivered-fg",
  transit: "bg-chip-transit-bg text-chip-transit-fg",
  pending: "bg-chip-pending-bg text-chip-pending-fg",
  failed: "bg-chip-failed-bg text-chip-failed-fg",
  neutral: "bg-sand text-ink",
};

export function Chip({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={clsx("inline-flex h-[26px] items-center whitespace-nowrap rounded-lg px-2.5 text-xs font-bold", tones[tone])}>{children}</span>;
}
