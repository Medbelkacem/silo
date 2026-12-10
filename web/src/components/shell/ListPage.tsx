"use client";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { EmptyState, ErrorState, ListSkeleton, PageHeader } from "@/components/ui/States";
import { useList } from "@/lib/api/hooks";
import type { AnyRecord } from "@/lib/api/types";
import { LISTS } from "@/lib/nav";

/**
 * Generic list screen used by the shell: title, loading skeleton, inline error with retry,
 * and a one-sentence empty state with one button. Entity-specific rows replace `row`
 * as each milestone lands.
 */
export function ListPage({ id, actions, row, detailHref }: { id: string; actions?: ReactNode; row?: (r: AnyRecord) => ReactNode; detailHref?: (r: AnyRecord) => string }) {
  const t = useTranslations(`pages.${id}`);
  const conf = LISTS[id];
  const q = useList(conf.api);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} actions={actions} />
      {q.isPending ? (
        <ListSkeleton />
      ) : q.isError ? (
        <ErrorState onRetry={() => q.refetch()} />
      ) : q.data.items.length === 0 ? (
        <EmptyState text={t("empty")} cta={t.has("cta") && conf.cta ? t("cta") : undefined} href={conf.cta} />
      ) : (
        <ul className="flex flex-col border-t border-hairline">
          {q.data.items.map((r) => (
            <li key={r.id} className="border-b border-hairline-soft">
              {detailHref ? (
                <Link href={detailHref(r)} className="flex min-h-14 items-center gap-3 py-3 hover:bg-paper">
                  <div className="flex-1">{row ? row(r) : <span className="num text-sm">{r.id}</span>}</div>
                  <ChevronRight size={18} className="text-faint rtl:rotate-180" aria-hidden />
                </Link>
              ) : (
                <div className="py-3">{row ? row(r) : <span className="num text-sm">{r.id}</span>}</div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
