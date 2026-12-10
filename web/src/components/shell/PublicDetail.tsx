"use client";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { api, ApiError } from "@/lib/api/client";
import { ErrorState, ListSkeleton, PageHeader } from "@/components/ui/States";
import { ButtonLink } from "@/components/ui/Button";

/** Public detail shell (product, space, tracking). Real views land in milestones 3, 5 and 6. */
export function PublicDetail({ api: path, titleKey, notFoundKey, back }: { api: string; titleKey: string; notFoundKey?: string; back: string }) {
  const t = useTranslations();
  const q = useQuery({ queryKey: ["public", path], queryFn: () => api(path) });
  return (
    <main className="mx-auto flex max-w-[1180px] flex-col gap-6 px-4 py-8 desk:px-8">
      {q.isPending ? (
        <ListSkeleton rows={3} />
      ) : q.isError && q.error instanceof ApiError && q.error.status === 404 ? (
        <div className="flex max-w-[560px] flex-col items-start gap-4">
          <h1 className="text-[26px] font-extrabold tracking-[-0.5px]">{t(titleKey)}</h1>
          <p className="text-[15px] text-muted">{t(notFoundKey ?? "common.notFoundBody")}</p>
          <ButtonLink href={back} variant="secondary">{t("common.back")}</ButtonLink>
        </div>
      ) : q.isError ? (
        <ErrorState onRetry={() => q.refetch()} />
      ) : (
        <PageHeader title={t(titleKey)} />
      )}
    </main>
  );
}
