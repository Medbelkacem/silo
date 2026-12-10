"use client";
import clsx from "clsx";

export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          type="button"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={clsx(
            "h-9 whitespace-nowrap rounded-full px-4 text-sm",
            value === o.value ? "bg-ink font-bold text-white" : "bg-sand font-semibold text-ink hover:bg-hairline",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
