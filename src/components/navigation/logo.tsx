import { cn } from "@/lib/utils";
import { TAGLINE, TAGLINE_SHORT } from "@/constants";

export function LogoMark({ className }: { className?: string }) {
  return (
    <span className={cn("brand-gradient flex size-9 shrink-0 items-center justify-center rounded-xl text-white shadow-glow", className)} aria-hidden>
      <svg viewBox="0 0 24 24" className="size-5" fill="currentColor">
        <path d="M12 3 2 8l10 5 8-4v6h2V8L12 3Zm-6 9.2V16c0 2.2 2.7 4 6 4s6-1.8 6-4v-3.8l-6 3-6-3Z" />
      </svg>
    </span>
  );
}

export function Logo({ collapsed, className, subtitle = true }: { collapsed?: boolean; className?: string; subtitle?: boolean }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <LogoMark />
      {!collapsed && (
        <span className="leading-tight">
          <span className="block whitespace-nowrap font-display text-[14px] font-extrabold tracking-tight">
            School <span className="text-gradient">Management</span> System
          </span>
          {subtitle && <span className="block text-[10.5px] font-medium text-muted-foreground" title={TAGLINE}>{TAGLINE_SHORT}</span>}
        </span>
      )}
    </span>
  );
}
