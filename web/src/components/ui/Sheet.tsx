"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { IconButton } from "./Button";

/** Bottom sheet on phones (24px top radius), centered panel on desktop. Uses <dialog> for focus + Esc. */
export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const t = useTranslations("common");
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-[88dvh] w-full max-w-none rounded-t-[24px] bg-white p-0 text-ink shadow-[0_-4px_16px_rgba(20,33,28,.12)] backdrop:bg-ink/40 desk:inset-0 desk:m-auto desk:max-w-[520px] desk:rounded-[24px]"
    >
      <div className="flex max-h-[88dvh] flex-col">
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-sand-strong desk:hidden" />
        <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-3">
          <h2 className="text-xl font-extrabold tracking-[-0.3px]">{title}</h2>
          <IconButton label={t("close")} onClick={onClose}><X size={20} strokeWidth={2.2} /></IconButton>
        </div>
        <div className="flex-1 overflow-y-auto px-5 pb-5">{children}</div>
        {footer ? <div className="border-t border-hairline px-5 py-4">{footer}</div> : null}
      </div>
    </dialog>
  );
}
