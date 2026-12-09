import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function AuthHeader({ icon: Icon, title, description, tone = "primary" }: { icon?: LucideIcon; title: string; description?: React.ReactNode; tone?: "primary" | "destructive" | "success" | "warning" }) {
  const tones = { primary: "bg-primary/10 text-primary", destructive: "bg-destructive/10 text-destructive", success: "bg-success/12 text-success", warning: "bg-warning/18 text-[color-mix(in_oklch,var(--warning)_60%,var(--foreground))]" };
  return (
    <div className="mb-7">
      {Icon && (
        <span className={cn("mb-5 flex size-12 items-center justify-center rounded-2xl", tones[tone])}>
          <Icon className="size-6" aria-hidden />
        </span>
      )}
      <h1 className="font-display text-2xl font-bold tracking-tight sm:text-[1.75rem]">{title}</h1>
      {description && <p className="mt-2 text-sm text-muted-foreground">{description}</p>}
    </div>
  );
}

export function AuthAlert({ tone = "destructive", children, icon: Icon }: { tone?: "destructive" | "warning" | "info"; children: React.ReactNode; icon: LucideIcon }) {
  const tones = { destructive: "border-destructive/30 bg-destructive/5 text-destructive", warning: "border-warning/40 bg-warning/10 text-[color-mix(in_oklch,var(--warning)_45%,var(--foreground))]", info: "border-info/30 bg-info/5 text-info" };
  return (
    <div role="alert" className={cn("mb-5 flex gap-3 rounded-xl border p-3.5 text-sm animate-fade-in", tones[tone])}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
