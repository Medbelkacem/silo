"use client";
import { useLocale, useTranslations } from "next-intl";
import { z } from "zod";
import { useTyped } from "@/lib/api/hooks";
import { Chip } from "@/components/ui/Chip";
import { fmtDate } from "@/components/ui/Bits";
import { EmptyState, ErrorState, ListSkeleton, PageHeader } from "@/components/ui/States";

const Users = z.object({ items: z.array(z.object({ id: z.string(), name: z.string(), email: z.string(), isAdmin: z.boolean(), createdAt: z.string() })) });

export default function UsersPage() {
  const t = useTranslations("admin");
  const locale = useLocale();
  const q = useTyped("/admin/users", Users);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("users")} />
      {q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data.items.length === 0 ? <EmptyState text="—" /> : (
        <ul className="flex flex-col border-t border-hairline">
          {q.data.items.map((u) => (
            <li key={u.id} className="flex items-center justify-between gap-3 border-b border-hairline-soft py-3">
              <div className="flex min-w-0 flex-col"><span className="text-[15px] font-bold">{u.name}</span><span className="truncate text-sm text-muted" dir="ltr">{u.email}</span></div>
              <div className="flex items-center gap-2">{u.isAdmin ? <Chip tone="transit">Admin</Chip> : null}<span className="num text-xs text-muted">{fmtDate(u.createdAt, locale)}</span></div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
