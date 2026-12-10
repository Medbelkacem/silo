"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Search } from "lucide-react";
import clsx from "clsx";
import { Segmented } from "@/components/ui/Segmented";

export type SearchTab = "products" | "spaces";

/** The one search box: Produits / Espaces. Submits to /search, keeping other params when asked. */
export function SearchBar({ initialTab = "products", initialQuery = "", onSearch, size = "lg", autoFocus }: {
  initialTab?: SearchTab;
  initialQuery?: string;
  onSearch?: (tab: SearchTab, q: string) => void;
  size?: "lg" | "md";
  autoFocus?: boolean;
}) {
  const t = useTranslations("search");
  const router = useRouter();
  const [tab, setTab] = useState<SearchTab>(initialTab);
  const [q, setQ] = useState(initialQuery);

  const submit = (nextTab = tab) => {
    const query = q.trim();
    if (onSearch) return onSearch(nextTab, query);
    const p = new URLSearchParams({ tab: nextTab });
    if (query) p.set("q", query);
    router.push(`/search?${p}`);
  };

  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="flex w-full flex-col gap-3"
    >
      <Segmented
        label={t("submit")}
        value={tab}
        onChange={(v) => {
          setTab(v);
          if (onSearch) submit(v);
        }}
        options={[
          { value: "products", label: t("products") },
          { value: "spaces", label: t("spaces") },
        ]}
      />
      <div className={clsx("flex items-center gap-2 rounded-full bg-sand ps-5 pe-1.5 focus-within:bg-white focus-within:shadow-[inset_0_0_0_2px_#14211C]", size === "lg" ? "h-16" : "h-[52px]")}>
        <Search size={22} strokeWidth={2.2} className="flex-none text-muted" aria-hidden />
        <input
          type="search"
          name="q"
          value={q}
          autoFocus={autoFocus}
          onChange={(e) => setQ(e.target.value)}
          placeholder={tab === "products" ? t("placeholderProducts") : t("placeholderSpaces")}
          aria-label={tab === "products" ? t("placeholderProducts") : t("placeholderSpaces")}
          className={clsx("min-w-0 flex-1 bg-transparent text-ink outline-none focus-visible:outline-none placeholder:text-faint", size === "lg" ? "text-lg" : "text-base")}
          enterKeyHint="search"
        />
        <button type="submit" className={clsx("flex-none rounded-full bg-green px-5 font-extrabold text-white hover:bg-[#095a43]", size === "lg" ? "h-[52px] text-base" : "h-10 text-sm")}>
          {t("submit")}
        </button>
      </div>
    </form>
  );
}
