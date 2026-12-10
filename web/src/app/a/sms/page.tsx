"use client";
import { useLocale, useTranslations } from "next-intl";
import { z } from "zod";
import { useTyped } from "@/lib/api/hooks";
import { Chip } from "@/components/ui/Chip";
import { fmtDate } from "@/components/ui/Bits";
import { EmptyState, ErrorState, ListSkeleton, PageHeader } from "@/components/ui/States";
import { formatPhone } from "@/lib/format";

const Sms = z.object({ items: z.array(z.object({ id: z.string(), to: z.string(), body: z.string(), kind: z.string(), provider: z.string(), status: z.string(), createdAt: z.string() })) });

export default function SmsOutbox() {
  const t = useTranslations("adminx");
  const locale = useLocale();
  const q = useTyped("/admin/sms", Sms, { refetchInterval: 15_000 });
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("sms")} />
      <p className="text-sm text-muted">{t("smsBody")}</p>
      {q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data.items.length === 0 ? <EmptyState text={t("noSms")} /> : (
        <ul className="flex flex-col border-t border-hairline">
          {q.data.items.map((m) => (
            <li key={m.id} className="flex flex-col gap-1 border-b border-hairline-soft py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="num text-sm font-bold">{formatPhone(m.to)}</span>
                <Chip tone={m.status === "SENT" ? "delivered" : "failed"}>{m.kind}</Chip>
                <span className="text-xs text-muted">{m.provider} · <span className="num">{fmtDate(m.createdAt, locale)}</span></span>
              </div>
              <p className="text-[15px]" dir="auto">{m.body}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
