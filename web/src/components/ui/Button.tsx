import Link from "next/link";
import clsx from "clsx";
import type { ComponentProps } from "react";

type Variant = "primary" | "secondary" | "strong" | "ghost" | "danger";
type Size = "lg" | "md" | "sm";

const base =
  "inline-flex items-center justify-center gap-2 rounded-full font-bold whitespace-nowrap transition-colors select-none disabled:bg-sand-strong disabled:text-faint disabled:cursor-not-allowed";
const variants: Record<Variant, string> = {
  primary: "bg-green text-white hover:bg-[#095a43]",
  secondary: "bg-sand text-ink hover:bg-hairline",
  strong: "bg-ink text-white hover:bg-[#0c1511]",
  ghost: "bg-transparent text-ink hover:bg-sand",
  danger: "bg-error text-white hover:bg-[#bf3a3a]",
};
const sizes: Record<Size, string> = {
  lg: "h-[52px] px-7 text-base font-extrabold",
  md: "h-11 px-5 text-[15px]",
  sm: "h-9 px-4 text-sm font-semibold",
};

export type ButtonStyle = { variant?: Variant; size?: Size; block?: boolean };

export function buttonClass({ variant = "primary", size = "md", block }: ButtonStyle = {}) {
  return clsx(base, variants[variant], sizes[size], block && "w-full");
}

export function Button({ variant, size, block, className, ...rest }: ComponentProps<"button"> & ButtonStyle) {
  return <button type="button" className={clsx(buttonClass({ variant, size, block }), className)} {...rest} />;
}

export function ButtonLink({ variant, size, block, className, ...rest }: ComponentProps<typeof Link> & ButtonStyle) {
  return <Link className={clsx(buttonClass({ variant, size, block }), className)} {...rest} />;
}

export function IconButton({ className, label, ...rest }: ComponentProps<"button"> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={clsx("inline-flex size-11 flex-none items-center justify-center rounded-full bg-sand text-ink hover:bg-hairline", className)}
      {...rest}
    />
  );
}
