"use client";
import { useTranslations } from "next-intl";
import { PageHeader } from "@/components/ui/States";
import { CATEGORIES } from "@/lib/ref/reference";

// Reference categories (admin-editable once the backend lands in milestone 7/8).
export default function Page() {
  const t = useTranslations("pages.a.categories");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} />
      <ul className="flex flex-col border-t border-hairline">
        {CATEGORIES.map((c) => (
          <li key={c.id} className="flex items-center justify-between gap-4 border-b border-hairline-soft py-3.5">
            <span className="text-[15px] font-bold">{c.fr}</span>
            <span lang="ar" dir="rtl" className="text-[15px] text-muted" style={{ fontFamily: "var(--font-cairo)" }}>{c.ar}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
