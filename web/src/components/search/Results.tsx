"use client";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { BadgeCheck, ImageOff, MapPin } from "lucide-react";
import { Chip } from "@/components/ui/Chip";
import { DemoChip } from "@/components/ui/Bits";
import type { ProductHit, SpaceHit } from "@/lib/api/types";
import { formatDA } from "@/lib/format";
import { AVAILABILITY_BANDS, SPACE_SERVICES, SPACE_TYPES, label } from "@/lib/ref/reference";
import { wilayaName } from "@/lib/ref/wilayas";

function Thumb({ src, alt }: { src: string | null; alt: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} className="size-20 flex-none rounded-[12px] bg-sand object-cover desk:size-24" />
  ) : (
    <span className="flex size-20 flex-none items-center justify-center rounded-[12px] bg-sand text-faint desk:size-24"><ImageOff size={22} aria-hidden /></span>
  );
}

const bandTone = { AVAILABLE: "delivered", LIMITED: "pending", OUT: "failed" } as const;

export function ProductRow({ p }: { p: ProductHit }) {
  const locale = useLocale();
  const t = useTranslations("search");
  const lowest = [...p.tiers].sort((a, b) => a.unitPriceDa - b.unitPriceDa)[0];
  return (
    <Link href={`/products/${p.id}`} className="flex gap-4 py-4 hover:bg-paper">
      <Thumb src={p.photo} alt={p.name} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="truncate text-base font-extrabold">{p.name}</p>
        <p className="flex items-center gap-1 text-sm text-muted">
          {p.seller.name}
          {p.seller.verified ? <BadgeCheck size={16} className="text-green" aria-label="Vérifié" /> : null}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          {p.isDemo ? <DemoChip /> : null}
          <Chip tone={bandTone[p.band]}>{p.exactStock != null ? <span className="num">{p.exactStock}</span> : label(AVAILABILITY_BANDS, p.band, locale)}</Chip>
          <span className="flex items-center gap-1 text-sm text-muted"><MapPin size={14} aria-hidden />{wilayaName(p.wilaya, locale)}</span>
          {p.distanceKm != null ? <span className="num text-sm text-muted">{Math.round(p.distanceKm)} km</span> : null}
          {p.deliveryDays != null ? <span className="text-sm text-muted"><span className="num">J+{p.deliveryDays}</span></span> : null}
        </div>
      </div>
      {lowest ? (
        <div className="flex flex-none flex-col items-end gap-0.5">
          <span className="text-xs text-muted">{t("from")}</span>
          <span className="num text-[15px] font-bold">{formatDA(lowest.unitPriceDa)}</span>
          <span className="num text-xs text-muted">min {p.minOrderQty}</span>
        </div>
      ) : null}
    </Link>
  );
}

export function SpaceRow({ s }: { s: SpaceHit }) {
  const locale = useLocale();
  const t = useTranslations("search");
  return (
    <Link href={`/spaces/${s.id}`} className="flex gap-4 py-4 hover:bg-paper">
      <Thumb src={s.photo} alt={s.title} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="truncate text-base font-extrabold">{s.title}</p>
        <p className="flex items-center gap-1 text-sm text-muted">
          {s.host.name}
          {s.host.verified ? <BadgeCheck size={16} className="text-green" aria-label="Vérifié" /> : null}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          {s.isDemo ? <DemoChip /> : null}
          <Chip>{label(SPACE_TYPES, s.type, locale)}</Chip>
          {s.surfaceM2 != null ? <span className="num text-sm">{s.surfaceM2} m²</span> : null}
          {s.palletPositions != null ? <span className="num text-sm">{s.palletPositions} pal.</span> : null}
          <span className="flex items-center gap-1 text-sm text-muted"><MapPin size={14} aria-hidden />{s.commune}, {wilayaName(s.wilaya, locale)}</span>
          {s.distanceKm != null ? <span className="num text-sm text-muted">{Math.round(s.distanceKm)} km</span> : null}
        </div>
        {s.services.length ? <p className="text-sm text-muted">{s.services.map((x) => label(SPACE_SERVICES, x, locale)).join(" · ")}</p> : null}
      </div>
      <div className="flex flex-none flex-col items-end gap-0.5">
        <span className="num text-[15px] font-bold">{formatDA(s.pricePerMonthDa)}</span>
        <span className="text-xs text-muted">{t("perMonth")}</span>
      </div>
    </Link>
  );
}
