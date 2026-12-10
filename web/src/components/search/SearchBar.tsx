"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Search } from "lucide-react";
import clsx from "clsx";

/** The one search box: where to store my stock (wilaya, commune, type of space). */
export function SearchBar({ initialQuery = "", onSearch, size = "lg", autoFocus }: {
  initialQuery?: string;
  onSearch?: (q: string) => void;
  size?: "lg" | "md";
  autoFocus?: boolean;
}) {
  const t = useTranslations("search");
  const router = useRouter();
  const [q, setQ] = useState(initialQuery);
  return (
    <form role="search" className="flex w-full flex-col gap-3" onSubmit={(e) => {
      e.preventDefault();
      const query = q.trim();
      if (onSearch) return onSearch(query);
      router.push(`/search${query ? `?q=${encodeURIComponent(query)}` : ""}`);
    }}>
      <div className={clsx("flex items-center gap-2 rounded-full bg-sand ps-5 pe-1.5 focus-within:bg-white focus-within:shadow-[inset_0_0_0_2px_#14211C]", size === "lg" ? "h-16" : "h-[52px]")}>
        <Search size={22} strokeWidth={2.2} className="flex-none text-muted" aria-hidden />
        <input type="search" name="q" value={q} autoFocus={autoFocus} onChange={(e) => setQ(e.target.value)} enterKeyHint="search"
          placeholder={t("placeholderSpaces")} aria-label={t("placeholderSpaces")}
          className={clsx("min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-faint focus-visible:outline-none", size === "lg" ? "text-lg" : "text-base")} />
        <button type="submit" className={clsx("flex-none rounded-full bg-green px-5 font-extrabold text-white hover:bg-[#095a43]", size === "lg" ? "h-[52px] text-base" : "h-10 text-sm")}>
          {t("submit")}
        </button>
      </div>
    </form>
  );
}
