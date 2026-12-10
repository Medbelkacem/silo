"use client";
import { useQuery } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { api } from "@/lib/api/client";
import { Page, SpaceHit } from "@/lib/api/types";
import { Button, ButtonLink } from "@/components/ui/Button";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/ui/States";
import { Select } from "@/components/ui/Field";
import { Sheet } from "@/components/ui/Sheet";
import { Segmented } from "@/components/ui/Segmented";
import { SaveSearchButton } from "@/components/records/Records";
import { SearchBar } from "./SearchBar";
import { SpaceFiltersForm, type FilterValues } from "./Filters";
import { SpaceRow } from "./Results";

const SpacesMap = dynamic(() => import("./SpacesMap").then((m) => m.SpacesMap), { ssr: false });
const KEYS = ["wilaya", "commune", "surfaceMin", "palletsMin", "type", "priceMax", "services", "minTermMax", "availableBy", "sort"];

/** Warehouse search: where to store my stock. */
export function SearchView() {
  const t = useTranslations("search");
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [sheet, setSheet] = useState(false);
  const [view, setView] = useState<"list" | "map">("list");

  const q = sp.get("q") ?? "";
  const values: FilterValues = Object.fromEntries(KEYS.map((k) => [k, sp.get(k) ?? ""]).filter(([, v]) => v));
  const activeFilters = Object.keys(values).filter((k) => k !== "sort").length;
  const push = (next: Record<string, string>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(next)) if (v) p.set(k, v);
    router.replace(`${pathname}?${p}`, { scroll: false });
  };
  const set = (k: string, v: string) => push({ q, ...values, [k]: v });

  const query = useQuery({
    queryKey: ["search", q, values],
    queryFn: () => api("/search/spaces", { query: { q, ...values }, schema: Page(SpaceHit) }),
  });
  const filtersForm = <SpaceFiltersForm values={values} set={set} />;
  const requestHref = `/s/requests/new?${new URLSearchParams({ ...(q ? { q } : {}), ...(values.wilaya ? { wilaya: values.wilaya } : {}), ...(values.type ? { type: values.type } : {}) })}`;

  return (
    <div className="flex flex-col gap-6">
      <SearchBar key={q} initialQuery={q} size="md" onSearch={(nextQ) => push({ ...values, q: nextQ })} />
      <div className="flex gap-8">
        <aside className="hidden w-[280px] flex-none desk:block" aria-label={t("filters")}>
          <div className="flex items-center justify-between pb-3">
            <h2 className="text-xs font-bold uppercase tracking-[.5px] text-muted">{t("filters")}</h2>
            {activeFilters ? <button type="button" onClick={() => push({ q })} className="text-sm font-bold text-green">{t("clearFilters")}</button> : null}
          </div>
          {filtersForm}
        </aside>
        <section className="flex min-w-0 flex-1 flex-col gap-3" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-3">
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm font-bold text-muted">{query.data ? t("results", { count: query.data.total }) : " "}</p>
              {q || activeFilters ? <SaveSearchButton key={q + JSON.stringify(values)} kind="spaces" query={q} filters={Object.fromEntries(Object.entries(values).filter(([k]) => k !== "sort"))} /> : null}
            </div>
            <div className="flex items-center gap-2">
              <Segmented label={t("map")} value={view} onChange={setView} options={[{ value: "list", label: t("list") }, { value: "map", label: t("map") }]} />
              <Button size="sm" variant="secondary" className="desk:hidden" onClick={() => setSheet(true)}>
                <SlidersHorizontal size={16} strokeWidth={2.2} aria-hidden /> {t("filters")}{activeFilters ? <span className="num">· {activeFilters}</span> : null}
              </Button>
              <label className="sr-only" htmlFor="sort">{t("sort")}</label>
              <Select id="sort" value={values.sort ?? "relevance"} onChange={(e) => set("sort", e.target.value === "relevance" ? "" : e.target.value)} wrapperClassName="w-auto" className="h-9 w-auto rounded-full py-0 ps-4 pe-10 text-sm font-semibold">
                {[["relevance", t("sortRelevance")], ["price", t("sortPrice")], ["distance", t("sortDistance")], ["surface", t("sortSurface")]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </Select>
            </div>
          </div>
          {query.isPending ? <ListSkeleton rows={5} /> : query.isError ? <ErrorState onRetry={() => query.refetch()} /> : query.data.items.length === 0 ? (
            !q && !activeFilters ? <EmptyState text={t("emptyCatalog")} /> : (
              <div className="flex flex-col items-start gap-3 py-6">
                <p className="text-lg font-extrabold">{t("emptySpacesTitle")}</p>
                <p className="max-w-[52ch] text-[15px] leading-6 text-muted">{t("emptySpacesBody")}</p>
                <div className="flex flex-wrap gap-2">
                  <ButtonLink href={requestHref} variant="strong">{t("postRequest")}</ButtonLink>
                  <ButtonLink href="/search" variant="secondary">{t("seeAll")}</ButtonLink>
                </div>
              </div>
            )
          ) : view === "map" ? <SpacesMap items={query.data.items} /> : (
            <ul className="flex flex-col">
              {query.data.items.map((s) => <li key={s.id} className="border-b border-hairline-soft"><SpaceRow s={s} /></li>)}
            </ul>
          )}
        </section>
      </div>
      <Sheet open={sheet} onClose={() => setSheet(false)} title={t("filters")} footer={
        <div className="flex gap-3">
          <Button variant="secondary" onClick={() => push({ q })}>{t("clearFilters")}</Button>
          <Button block onClick={() => setSheet(false)}>{t("applyFilters")}</Button>
        </div>
      }>
        {filtersForm}
      </Sheet>
    </div>
  );
}
