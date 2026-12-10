"use client";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { CloudCheck, CloudOff, RefreshCw, TriangleAlert, X } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { discard, syncQueue, useAutoSync, useQueue } from "@/lib/offline";

export function SyncBadge() {
  const t = useTranslations("offline");
  useAutoSync();
  const { items, online, pending, errors } = useQueue();
  const [open, setOpen] = useState(false);
  const state = errors.length ? "error" : !online ? "offline" : pending ? "pending" : "ok";
  const cls = { error: "bg-chip-failed-bg text-chip-failed-fg", offline: "bg-chip-pending-bg text-chip-pending-fg", pending: "bg-chip-transit-bg text-chip-transit-fg", ok: "bg-chip-delivered-bg text-chip-delivered-fg" }[state];
  const Icon = { error: TriangleAlert, offline: CloudOff, pending: RefreshCw, ok: CloudCheck }[state];
  const text = state === "error" ? t("errors", { n: errors.length }) : state === "offline" ? t("offline", { n: pending }) : state === "pending" ? t("pending", { n: pending }) : t("ok");
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-bold ${cls}`} aria-live="polite">
        <Icon size={16} aria-hidden className={state === "pending" ? "animate-spin" : undefined} />{text}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={t("title")} footer={<Button block disabled={!online || !pending} onClick={() => syncQueue()}>{t("syncNow")}</Button>}>
        <p className="pb-3 text-sm text-muted">{t("body")}</p>
        {items.length === 0 ? <p className="py-4 text-sm font-bold text-success">{t("ok")}</p> : (
          <ul className="flex flex-col">
            {items.map((i) => (
              <li key={i.id} className="flex items-start justify-between gap-3 border-b border-hairline-soft py-3">
                <div className="flex flex-col">
                  <span className="text-[15px] font-bold">{i.label}</span>
                  <span className="num text-xs text-muted">{new Date(i.createdAt).toLocaleTimeString("fr-DZ", { hour12: false })}</span>
                  {i.error ? <span className="text-sm font-bold text-error">{i.error}</span> : <span className="text-sm text-muted">{t("waiting")}</span>}
                </div>
                {i.status === "error" ? <Button size="sm" variant="secondary" onClick={() => discard(i.id!)}><X size={14} aria-hidden /> {t("discard")}</Button> : null}
              </li>
            ))}
          </ul>
        )}
      </Sheet>
    </>
  );
}
