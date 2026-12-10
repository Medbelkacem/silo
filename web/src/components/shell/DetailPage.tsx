"use client";
import { useTranslations } from "next-intl";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { ApiError } from "@/lib/api/client";
import { useDetail } from "@/lib/api/hooks";
import { ButtonLink } from "@/components/ui/Button";
import { ErrorState, ListSkeleton, PageHeader } from "@/components/ui/States";

export function BackLink({ href }: { href: string }) {
  const t = useTranslations("common");
  return (
    <Link href={href} className="inline-flex h-9 items-center gap-1.5 self-start text-sm font-bold text-muted hover:text-ink">
      <ArrowLeft size={18} strokeWidth={2.2} className="rtl:rotate-180" aria-hidden /> {t("back")}
    </Link>
  );
}

export function NotFound({ back }: { back: string }) {
  const t = useTranslations("common");
  return (
    <div className="flex max-w-[560px] flex-col items-start gap-4 py-6">
      <h1 className="text-[26px] font-extrabold tracking-[-0.5px]">{t("notFoundTitle")}</h1>
      <p className="text-[15px] text-muted">{t("notFoundBody")}</p>
      <ButtonLink href={back} variant="secondary">{t("back")}</ButtonLink>
    </div>
  );
}

/** Generic detail screen for the shell: fetch, skeleton, 404, error+retry. */
export function DetailPage({ id, api, back }: { id: string; api: string; back: string }) {
  const t = useTranslations(`pages.${id}`);
  const q = useDetail(api);
  if (q.isPending) return <ListSkeleton rows={3} />;
  if (q.isError) {
    if (q.error instanceof ApiError && (q.error.status === 404 || q.error.status === 403)) return <NotFound back={back} />;
    return <ErrorState onRetry={() => q.refetch()} />;
  }
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} back={<BackLink href={back} />} />
      <pre className="num overflow-x-auto rounded-[12px] bg-paper p-4 text-xs">{JSON.stringify(q.data, null, 2)}</pre>
    </div>
  );
}

/** Screen whose real content lands in a later milestone (shell stays navigable). */
export function ComingPage({ id, milestone, back }: { id: string; milestone: number; back: string }) {
  const t = useTranslations();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t(`pages.${id}.title`)} back={<BackLink href={back} />} />
      <div className="flex flex-col items-start gap-2 border-y border-hairline py-8">
        <p className="text-[15px] font-bold">{t("common.comingTitle")}</p>
        <p className="text-[15px] text-muted">{t("common.comingBody", { n: milestone })}</p>
      </div>
    </div>
  );
}
