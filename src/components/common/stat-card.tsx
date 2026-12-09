import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { TrendingDown, TrendingUp } from "lucide-react";
import { Link } from "react-router";
import { cn } from "@/lib/utils";

const tones = {
  indigo: "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300",
  violet: "bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300",
  cyan: "bg-cyan-50 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300",
  emerald: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300",
  amber: "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  rose: "bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300",
  sky: "bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300",
};
export type Tone = keyof typeof tones;

export function StatCard({
  label,
  value,
  icon: Icon,
  tone = "indigo",
  delta,
  deltaLabel,
  hint,
  to,
  footer,
  className,
  invertDelta,
}: {
  label: string;
  value: React.ReactNode;
  icon: LucideIcon;
  tone?: Tone;
  delta?: number;
  deltaLabel?: string;
  hint?: React.ReactNode;
  to?: string;
  footer?: React.ReactNode;
  className?: string;
  /** For metrics where a decrease is good (e.g. expenses, absences). */
  invertDelta?: boolean;
}) {
  const positive = delta !== undefined && (invertDelta ? delta < 0 : delta >= 0);
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-muted-foreground">{label}</p>
          <p className="mt-1.5 font-display text-2xl font-bold tracking-tight tabular-nums">{value}</p>
        </div>
        <div className={cn("flex size-11 shrink-0 items-center justify-center rounded-xl", tones[tone])}>
          <Icon className="size-5" aria-hidden />
        </div>
      </div>
      {(delta !== undefined || hint) && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
          {delta !== undefined && (
            <span className={cn("inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold", positive ? "bg-success/12 text-success" : "bg-destructive/10 text-destructive")}>
              {delta >= 0 ? <TrendingUp className="size-3" aria-hidden /> : <TrendingDown className="size-3" aria-hidden />}
              {delta > 0 ? "+" : ""}
              {delta}%<span className="sr-only">{positive ? " (favourable)" : " (unfavourable)"}</span>
            </span>
          )}
          {(deltaLabel || hint) && <span className="text-muted-foreground">{deltaLabel ?? hint}</span>}
        </div>
      )}
      {footer && <div className="mt-3">{footer}</div>}
    </>
  );
  const cls = cn("block rounded-xl border bg-card p-5 shadow-sm transition-all", to && "hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring", className);
  return to ? (
    <Link to={to} className={cls}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}
