export function LogoMark({ size = 36, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" className={className}>
      <rect width="100" height="100" rx="24" fill="#0B6B4F" />
      <path d="M54.86 22.43A28 28 0 1 0 77.57 45.14" stroke="#F7F4EC" strokeWidth="14" strokeLinecap="round" fill="none" />
      <rect x="65" y="15" width="20" height="7" rx="2" fill="#F4A63A" />
      <rect x="67" y="22" width="16" height="12" rx="2" fill="#F4A63A" />
      <rect x="67" y="22" width="16" height="1.6" fill="#14211C" fillOpacity=".3" />
      <rect x="73" y="15" width="4" height="19" fill="#14211C" fillOpacity=".3" />
    </svg>
  );
}

export function Logo({ size = 32 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5" dir="ltr">
      <LogoMark size={size} />
      <span className="font-extrabold tracking-[-1px] text-ink" style={{ fontSize: size * 0.72, fontFamily: "var(--font-jakarta)" }}>
        silo
      </span>
    </span>
  );
}
