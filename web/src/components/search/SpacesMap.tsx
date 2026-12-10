"use client";
import { useCallback, useEffect, useRef } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { Map as MlMap, Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { SpaceHit } from "@/lib/api/types";
import { formatDA } from "@/lib/format";
import { wilayaName } from "@/lib/ref/wilayas";

const STYLE = {
  version: 8 as const,
  sources: {
    osm: { type: "raster" as const, tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"], tileSize: 256, maxzoom: 18,
           attribution: "© OpenStreetMap contributors" },
  },
  layers: [{ id: "osm", type: "raster" as const, source: "osm" }],
};

/** Space search on a map. Pins sit at commune level (exact addresses stay hidden until a booking is accepted). */
export function SpacesMap({ items }: { items: SpaceHit[] }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const markers = useRef<Marker[]>([]);
  const locale = useLocale();
  const t = useTranslations("search");

  const draw = useCallback((ml: typeof import("maplibre-gl")) => {
    const m = map.current;
    if (!m) return;
    markers.current.forEach((x) => x.remove());
    markers.current = [];
    const pts = items.filter((s) => s.geo);
    for (const s of pts) {
      const pin = document.createElement("button");
      pin.type = "button";
      pin.className = "rounded-full bg-ink px-2.5 py-1 font-mono text-xs font-bold text-white shadow-[0_2px_8px_rgba(20,33,28,.25)]";
      pin.textContent = formatDA(s.pricePerMonthDa);
      pin.setAttribute("aria-label", `${s.title}, ${formatDA(s.pricePerMonthDa)} ${t("perMonth")}`);
      const popup = new ml.Popup({ offset: 14, closeButton: false }).setHTML(
        `<a href="/spaces/${s.id}" style="font:700 14px var(--font-jakarta);color:#14211C;text-decoration:none">${escape(s.title)}</a>` +
        `<div style="font:500 12px var(--font-jakarta);color:#5B6B64">${escape(s.commune)}, ${escape(wilayaName(s.wilaya, locale))}</div>`,
      );
      markers.current.push(new ml.Marker({ element: pin }).setLngLat([s.geo!.lng, s.geo!.lat]).setPopup(popup).addTo(m));
    }
    if (pts.length) {
      const b = new ml.LngLatBounds();
      pts.forEach((s) => b.extend([s.geo!.lng, s.geo!.lat]));
      m.fitBounds(b, { padding: 60, maxZoom: 9, duration: 0 });
    }
  }, [items, locale, t]);

  useEffect(() => {
    let cancelled = false;
    import("maplibre-gl").then((ml) => {
      if (cancelled || !el.current || map.current) return;
      // Served from /public (copied from maplibre-gl/dist, same version) so the bundler does not have to resolve it.
      if (ml.getWorkerUrl() !== "/maplibre-gl-worker.mjs") ml.setWorkerUrl("/maplibre-gl-worker.mjs");
      map.current = new ml.Map({ container: el.current, style: STYLE, center: [3.0, 32.5], zoom: 4.2, attributionControl: { compact: true } });
      map.current.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
      map.current.on("load", () => draw(ml));
    });
    return () => { cancelled = true; map.current?.remove(); map.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (map.current?.loaded()) import("maplibre-gl").then(draw);
  }, [draw]);

  return <div ref={el} className="h-[60dvh] min-h-[360px] w-full overflow-hidden rounded-[24px] border border-hairline" role="region" aria-label={t("map")} />;
}

function escape(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
