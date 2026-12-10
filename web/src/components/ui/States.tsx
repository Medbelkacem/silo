"use client";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Button, ButtonLink } from "./Button";

/** One sentence and one button — every list's empty state. */
export function EmptyState({ text, cta, href, onClick, icon }: { text: string; cta?: string; href?: string; onClick?: () => void; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-4 border-y border-hairline py-8">
      {icon ? <span className="flex size-11 items-center justify-center rounded-full bg-sand text-ink">{icon}</span> : null}
      <p className="max-w-[52ch] text-[15px] leading-6 text-muted">{text}</p>
      {cta && href ? <ButtonLink href={href} variant="strong">{cta}</ButtonLink> : null}
      {cta && onClick && !href ? <Button variant="strong" onClick={onClick}>{cta}</Button> : null}
    </div>
  );
}

export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  const t = useTranslations("common");
  return (
    <div role="status" aria-label={t("loading")} className="flex flex-col">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 border-b border-hairline-soft py-3.5">
          <div className="skeleton size-10 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <div className="skeleton h-3.5 w-2/5" />
            <div className="skeleton h-3 w-3/5" />
          </div>
          <div className="skeleton h-3.5 w-16" />
        </div>
      ))}
    </div>
  );
}

export function ErrorState({ onRetry, message }: { onRetry: () => void; message?: string }) {
  const t = useTranslations("common");
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] bg-chip-failed-bg px-4 py-3">
      <p className="text-sm font-bold text-chip-failed-fg">{message ?? t("errorTitle")}</p>
      <Button size="sm" variant="secondary" className="bg-white" onClick={onRetry}>{t("retry")}</Button>
    </div>
  );
}

export function PageHeader({ title, actions, back }: { title: string; actions?: ReactNode; back?: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      {back}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[26px] font-extrabold leading-[34px] tracking-[-0.5px] desk:text-[30px] desk:leading-[38px]">{title}</h1>
        {actions ? <div className="flex flex-wrap items-center gap-3">{actions}</div> : null}
      </div>
    </div>
  );
}
