"use client";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";
import { ErrorText } from "@/components/ui/Bits";
import { uploadPhoto } from "@/lib/upload";

/** Pick photos (camera or gallery), upload them, show thumbnails; the first one is the cover. */
export function PhotoUploader({ value, onChange, max = 8, label }: { value: string[]; onChange: (urls: string[]) => void; max?: number; label?: string }) {
  const t = useTranslations("photos");
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(0);
  const [error, setError] = useState<unknown>(null);
  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    setError(null);
    const list = Array.from(files).slice(0, max - value.length);
    setBusy(list.length);
    const urls = [...value];
    for (const f of list) {
      try {
        urls.push(await uploadPhoto(f));
        onChange([...urls]);
      } catch (e) {
        setError(e);
      } finally {
        setBusy((b) => b - 1);
      }
    }
    if (input.current) input.current.value = "";
  };
  return (
    <div className="flex flex-col gap-2">
      {label ? <p className="text-sm font-bold">{label}</p> : null}
      <div className="flex flex-wrap gap-2">
        {value.map((u, i) => (
          <div key={u} className="relative size-24 overflow-hidden rounded-[12px] bg-sand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={u} alt={t("photo", { n: i + 1 })} className="size-full object-cover" />
            {i === 0 && max > 1 ? <span className="absolute start-1 top-1 rounded-md bg-ink px-1.5 text-[11px] font-bold text-white">{t("cover")}</span> : null}
            <button type="button" aria-label={t("remove")} onClick={() => onChange(value.filter((x) => x !== u))}
              className="absolute end-1 top-1 flex size-7 items-center justify-center rounded-full bg-white/90 text-ink"><X size={14} aria-hidden /></button>
          </div>
        ))}
        {Array.from({ length: busy }, (_, i) => <div key={`b${i}`} className="flex size-24 items-center justify-center rounded-[12px] bg-sand"><Loader2 size={20} className="animate-spin text-muted" aria-label={t("uploading")} /></div>)}
        {value.length + busy < max ? (
          <button type="button" onClick={() => input.current?.click()}
            className="flex size-24 flex-col items-center justify-center gap-1 rounded-[12px] border border-dashed border-sand-strong text-sm font-bold text-muted hover:bg-paper">
            <ImagePlus size={22} aria-hidden />{t("add")}
          </button>
        ) : null}
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple={max > 1} className="sr-only" tabIndex={-1} aria-hidden
        onChange={(e) => add(e.target.files)} />
      <p className="text-xs text-muted">{t("hint", { max })}</p>
      <ErrorText error={error} />
    </div>
  );
}
