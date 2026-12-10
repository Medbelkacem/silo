"use client";
import { use } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ApiError } from "@/lib/api/client";
import { useTyped } from "@/lib/api/hooks";
import { Track } from "@/lib/api/types";
import { Money, Notice, StatusChip } from "@/components/ui/Bits";
import { Button } from "@/components/ui/Button";
import { ErrorState, ListSkeleton } from "@/components/ui/States";
import { Timeline } from "@/components/orders/OrderView";
import { wilayaName } from "@/lib/ref/wilayas";

export default function TrackPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const t = useTranslations("track");
  const tp = useTranslations("public");
  const locale = useLocale();
  const q = useTyped(`/track/${encodeURIComponent(token)}`, Track, { refetchInterval: 20_000 });
  return (
    <main className="mx-auto flex max-w-[520px] flex-col gap-6 px-4 py-8">
      <h1 className="text-[28px] font-extrabold tracking-[-0.5px]">{t("title")}</h1>
      {q.isPending ? <ListSkeleton rows={3} /> : q.isError ? (
        q.error instanceof ApiError && q.error.status === 404 ? <p className="text-[15px] text-muted">{tp("trackNotFound")}</p> : <ErrorState onRetry={() => q.refetch()} />
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <span className="num font-bold">{q.data.trackingCode}</span>
            <StatusChip kind="parcel" status={q.data.status} />
          </div>
          <p className="text-[15px] text-muted">{q.data.recipientName} · {q.data.commune}, {wilayaName(q.data.wilaya, locale)} · {q.data.company}</p>
          {q.data.pickupPoint ? (
            <section className="flex flex-col gap-1 rounded-[24px] border border-hairline p-5">
              <p className="text-xs font-bold uppercase tracking-[.5px] text-muted">{t("pickupTitle")}</p>
              <p className="text-lg font-extrabold">{q.data.pickupPoint.name}</p>
              <p className="text-[15px]">{q.data.pickupPoint.address}, {q.data.pickupPoint.commune}, {wilayaName(q.data.pickupPoint.wilaya, locale)}</p>
              {q.data.pickupPoint.hours ? <p className="text-sm text-muted">{q.data.pickupPoint.hours}</p> : null}
              {q.data.pickupPoint.phone ? <a href={`tel:${q.data.pickupPoint.phone}`} className="num text-sm font-bold text-green">{q.data.pickupPoint.phone}</a> : null}
              <a className="mt-2 text-sm font-bold text-green underline" target="_blank" rel="noreferrer"
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${q.data.pickupPoint.address}, ${q.data.pickupPoint.commune}`)}`}>{t("directions")}</a>
            </section>
          ) : null}
          {q.data.code ? (
            <section className="flex flex-col gap-3 rounded-[24px] bg-ink p-6 text-paper">
              <p className="text-sm font-bold uppercase tracking-[.5px] text-paper/70">{q.data.pickupPoint ? t("pickupCodeTitle") : t("codeTitle")}</p>
              <div className="flex gap-2" dir="ltr">
                {q.data.code.split("").map((d, i) => (
                  <span key={i} className="num flex h-16 w-14 items-center justify-center rounded-[12px] bg-paper text-[32px] font-bold text-ink">{d}</span>
                ))}
              </div>
              <p className="text-sm text-paper/80">{q.data.pickupPoint ? t("pickupCodeBody") : t("codeBody")}</p>
              {q.data.courier ? <p className="text-sm">{t("courier")} : <b>{q.data.courier}</b></p> : null}
            </section>
          ) : null}
          <div className="flex h-12 items-center justify-between rounded-[12px] bg-chip-pending-bg px-4">
            <span className="font-bold text-chip-pending-fg">{t("toPay")}</span><Money da={q.data.codDa} className="text-lg" />
          </div>
          {q.data.status === "DELIVERY_FAILED" ? <Notice>{t("failed")}</Notice> : null}
          {["RETURN_IN_TRANSIT", "RETURNED"].includes(q.data.status) ? <Notice>{t("returned")}</Notice> : null}
          <Timeline status={q.data.status} pickup={!!q.data.pickupPoint} />
          <Button variant="secondary" className="self-start" onClick={() => q.refetch()}>{t("refresh")}</Button>
        </>
      )}
    </main>
  );
}
