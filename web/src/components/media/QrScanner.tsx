"use client";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { Camera, ScanLine } from "lucide-react";
import { Button } from "@/components/ui/Button";

/** Camera QR scanner (html5-qrcode). Calls onCode once per distinct code read. */
export function QrScanner({ onCode, compact }: { onCode: (code: string) => void; compact?: boolean }) {
  const t = useTranslations("courierApp");
  const id = useId().replace(/:/g, "");
  const [state, setState] = useState<"off" | "on" | "error">("off");
  const stopRef = useRef<(() => Promise<void>) | null>(null);
  const last = useRef("");
  useEffect(() => {
    if (state !== "on") return;
    let stopped = false;
    import("html5-qrcode").then(({ Html5Qrcode }) => {
      if (stopped) return;
      const s = new Html5Qrcode(`qr-${id}`);
      stopRef.current = () => s.stop();
      s.start({ facingMode: "environment" }, { fps: 10, qrbox: 220 }, (text) => {
        if (text !== last.current) { last.current = text; onCode(text); }
      }, () => undefined).catch(() => setState("error"));
    });
    return () => { stopped = true; stopRef.current?.().catch(() => undefined); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  return (
    <div className={`relative flex w-full items-center justify-center overflow-hidden rounded-[24px] bg-ink text-paper ${compact ? "aspect-[4/3] max-w-[360px]" : "aspect-square max-w-[420px]"}`}>
      <div id={`qr-${id}`} className="absolute inset-0 [&_video]:h-full [&_video]:w-full [&_video]:object-cover" />
      {state !== "on" ? (
        <div className="relative flex flex-col items-center gap-4 p-6 text-center">
          <ScanLine size={48} strokeWidth={1.6} aria-hidden />
          {state === "error" ? <p className="text-sm">{t("cameraError")}</p> : null}
          <Button variant="secondary" onClick={() => setState("on")}><Camera size={18} aria-hidden /> {t("camera")}</Button>
        </div>
      ) : null}
    </div>
  );
}
