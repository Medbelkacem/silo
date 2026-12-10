import clsx from "clsx";
import { useId, type ComponentProps, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

const control =
  "h-[52px] w-full rounded-[12px] bg-sand px-4 text-base text-ink placeholder:text-faint outline-none focus:bg-white focus:shadow-[inset_0_0_0_2px_#14211C] aria-[invalid=true]:bg-white aria-[invalid=true]:shadow-[inset_0_0_0_2px_#D64545]";

export function Field({ label, error, hint, children }: { label: string; error?: string | null; hint?: ReactNode; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-bold text-ink">{label}</label>
      {children(id)}
      {error ? <p className="text-sm font-semibold text-error" role="alert">{error}</p> : hint ? <p className="text-sm text-muted">{hint}</p> : null}
    </div>
  );
}

export function Input({ className, ...rest }: ComponentProps<"input">) {
  return <input className={clsx(control, className)} {...rest} />;
}

export function Select({ className, wrapperClassName, ...rest }: ComponentProps<"select"> & { wrapperClassName?: string }) {
  return (
    <span className={clsx("relative block", wrapperClassName)}>
      <select className={clsx(control, "cursor-pointer appearance-none pe-11", className)} {...rest} />
      <ChevronDown size={18} strokeWidth={2.2} aria-hidden className="pointer-events-none absolute end-4 top-1/2 -translate-y-1/2 text-muted" />
    </span>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
      <span className="text-[15px] font-semibold">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={clsx("flex h-7 w-12 flex-none items-center rounded-full p-[3px] transition-colors", checked ? "justify-end bg-green" : "justify-start bg-sand-strong")}
      >
        <span className="size-[22px] rounded-full bg-white" />
      </button>
    </label>
  );
}
