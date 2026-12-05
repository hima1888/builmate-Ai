import { cn } from "@/lib/cn";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden className={cn("size-8", className)}>
      <defs>
        <linearGradient id="bm-g" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFB547" />
          <stop offset="1" stopColor="#FF7A45" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="#1d222d" />
      <rect x="7" y="17" width="12" height="8" rx="2.5" fill="url(#bm-g)" />
      <rect x="13" y="7" width="12" height="8" rx="2.5" fill="url(#bm-g)" opacity="0.85" />
      <path d="M19 15v2" stroke="#FFB547" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="text-[15px] font-semibold tracking-tight text-ink-50">
        BuildMate <span className="text-spark-400">AI</span>
      </span>
    </span>
  );
}
