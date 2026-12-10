"use client";
import { use, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { BadgeCheck, ImageOff, MapPin } from "lucide-react";
import { ApiError } from "@/lib/api/client";
import { useTyped } from "@/lib/api/hooks";
import { SpaceDetail } from "@/lib/api/types";
import { Chip } from "@/components/ui/Chip";
import { Money, Rows } from "@/components/ui/Bits";
import { ErrorState, ListSkeleton } from "@/components/ui/States";
import { NotFound } from "@/components/shell/DetailPage";
import { BookSpace } from "@/components/storage/Storage";
import { SPACE_SERVICES, SPACE_TYPES, label } from "@/lib/ref/reference";
import { wilayaName } from "@/lib/ref/wilayas";

function Gallery({ photos, title }: { photos: string[]; title: string }) {
  const [i, setI] = useState(0);
  if (!photos.length) return <span className="flex aspect-[3/1] w-full items-center justify-center rounded-[24px] bg-sand text-faint"><ImageOff size={40} aria-hidden /></span>;
  return (
    <div className="flex flex-col gap-2">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photos[i]} alt={`${title} (${i + 1}/${photos.length})`} className="aspect-[16/9] w-full rounded-[24px] bg-sand object-cover desk:aspect-[2/1]" />
      {photos.length > 1 ? (
        <div className="flex gap-2 overflow-x-auto">
          {photos.map((u, k) => (
            <button key={u} type="button" aria-label={`${k + 1}/${photos.length}`} aria-pressed={k === i} onClick={() => setI(k)}
              className={`size-16 flex-none overflow-hidden rounded-[12px] ${k === i ? "shadow-[inset_0_0_0_2px_#14211C]" : "opacity-70"}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={u} alt="" className="size-full object-cover" />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export default function SpacePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const t = useTranslations("space");
  const ts = useTranslations("search");
  const locale = useLocale();
  const q = useTyped(`/spaces/${encodeURIComponent(id)}`, SpaceDetail);
  return (
    <main className="mx-auto flex max-w-[900px] flex-col gap-6 px-4 py-8 desk:px-8">
      {q.isPending ? <ListSkeleton rows={4} /> : q.isError ? (
        q.error instanceof ApiError && q.error.status === 404 ? <NotFound back="/search?tab=spaces" /> : <ErrorState onRetry={() => q.refetch()} />
      ) : (
        <>
          <Gallery photos={q.data.photos?.length ? q.data.photos : q.data.photo ? [q.data.photo] : []} title={q.data.title} />
          <div className="flex flex-wrap gap-2"><Chip>{label(SPACE_TYPES, q.data.type, locale)}</Chip></div>
          <h1 className="text-[28px] font-extrabold leading-[34px] tracking-[-0.5px]">{q.data.title}</h1>
          <p className="flex items-center gap-1.5 text-[15px] text-muted">{q.data.host.name}{q.data.host.verified ? <BadgeCheck size={18} className="text-green" aria-label="Vérifié" /> : null}</p>
          <p className="flex items-center gap-1 text-[15px]"><MapPin size={16} aria-hidden />{q.data.commune}, {wilayaName(q.data.wilaya, locale)}</p>
          {q.data.description ? <p className="max-w-[65ch] text-[15px] leading-6">{q.data.description}</p> : null}
          <Rows rows={[
            [t("price"), <span key="p"><Money da={q.data.pricePerMonthDa} /> <span className="text-sm text-muted">{ts("perMonth")}</span></span>],
            ...(q.data.surfaceM2 ? [[t("surface"), <span key="s" className="num">{q.data.surfaceM2} m²</span>] as [string, React.ReactNode]] : []),
            ...(q.data.palletPositions ? [[t("pallets"), <span key="pl" className="num">{q.data.palletPositions}</span>] as [string, React.ReactNode]] : []),
            [t("minTerm"), t("months", { n: q.data.minTermMonths })],
            [t("services"), q.data.services.map((s) => label(SPACE_SERVICES, s, locale)).join(" · ") || "—"],
          ]} />
          <BookSpace space={q.data} />
        </>
      )}
    </main>
  );
}
