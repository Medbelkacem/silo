"use client";
import { useLocale, useTranslations } from "next-intl";
import { z } from "zod";
import { useTyped } from "@/lib/api/hooks";
import { fmtDate } from "@/components/ui/Bits";
import { EmptyState, ErrorState, ListSkeleton, PageHeader } from "@/components/ui/States";

const Audit = z.object({ items: z.array(z.object({ id: z.string(), at: z.string(), entity: z.string(), entityId: z.string(), action: z.string(), actor: z.string().nullable(), data: z.unknown() })) });

export default function AuditPage() {
  const t = useTranslations("admin");
  const locale = useLocale();
  const q = useTyped("/admin/audit", Audit);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("audit")} />
      {q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data.items.length === 0 ? <EmptyState text="—" /> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-separate border-spacing-0 text-sm">
            <thead><tr>{["Date", "Entité", "Action", "Détails"].map((h) => <th key={h} className="border-b border-hairline p-3 text-start text-xs font-bold uppercase tracking-[.5px] text-muted">{h}</th>)}</tr></thead>
            <tbody>
              {q.data.items.map((e) => (
                <tr key={e.id}>
                  <td className="num border-b border-hairline-soft p-3 text-muted">{fmtDate(e.at, locale)}</td>
                  <td className="border-b border-hairline-soft p-3"><span className="font-semibold">{e.entity}</span> <span className="num text-xs text-muted">{e.entityId.slice(0, 8)}</span></td>
                  <td className="border-b border-hairline-soft p-3 font-bold">{e.action}</td>
                  <td className="num max-w-[320px] truncate border-b border-hairline-soft p-3 text-xs text-muted">{e.data ? JSON.stringify(e.data) : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
