import * as React from "react";
import { FlaskConical, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function SearchInput({
  value,
  onChange,
  placeholder = "Search…",
  className,
  "aria-label": ariaLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
  "aria-label"?: string;
}) {
  return (
    <div className={cn("relative w-full sm:w-72", className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={ariaLabel ?? placeholder} className="pl-9 pr-8" type="search" />
      {value && (
        <button type="button" onClick={() => onChange("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground" aria-label="Clear search">
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
}

export function KeyValue({ items, className, columns = 2 }: { items: { label: string; value: React.ReactNode }[]; className?: string; columns?: 1 | 2 | 3 }) {
  return (
    <dl className={cn("grid gap-x-6 gap-y-4", columns === 1 ? "grid-cols-1" : columns === 2 ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3", className)}>
      {items.map((it) => (
        <div key={it.label} className="min-w-0">
          <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{it.label}</dt>
          <dd className="mt-1 break-words text-sm font-medium">{it.value || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

export function SampleDataNotice({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2 rounded-lg border border-dashed border-warning/60 bg-warning/10 px-3 py-2 text-xs text-[color-mix(in_oklch,var(--warning)_50%,var(--foreground))]", className)}>
      <FlaskConical className="size-3.5 shrink-0" aria-hidden />
      <span>Sample data for development only. Not real students, staff or payments.</span>
    </div>
  );
}

export function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="font-display text-base font-semibold">{children}</h2>
      {action}
    </div>
  );
}

const SUBJECT_TONES: Record<string, string> = {
  indigo: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/10 dark:text-indigo-200 dark:border-indigo-500/25",
  violet: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/10 dark:text-violet-200 dark:border-violet-500/25",
  cyan: "bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-500/10 dark:text-cyan-200 dark:border-cyan-500/25",
  emerald: "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-200 dark:border-emerald-500/25",
  amber: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/10 dark:text-amber-200 dark:border-amber-500/25",
  rose: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-200 dark:border-rose-500/25",
  sky: "bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-500/10 dark:text-sky-200 dark:border-sky-500/25",
  orange: "bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-500/10 dark:text-orange-200 dark:border-orange-500/25",
  teal: "bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-500/10 dark:text-teal-200 dark:border-teal-500/25",
  fuchsia: "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200 dark:bg-fuchsia-500/10 dark:text-fuchsia-200 dark:border-fuchsia-500/25",
};
const SUBJECT_DOTS: Record<string, string> = {
  indigo: "bg-indigo-500", violet: "bg-violet-500", cyan: "bg-cyan-500", emerald: "bg-emerald-500", amber: "bg-amber-500",
  rose: "bg-rose-500", sky: "bg-sky-500", orange: "bg-orange-500", teal: "bg-teal-500", fuchsia: "bg-fuchsia-500",
};
const SUBJECT_COLOR_BY_NAME: Record<string, string> = {
  Mathematics: "violet", Science: "emerald", English: "indigo", "Social Studies": "amber", Hindi: "orange", Telugu: "teal",
  "Computer Science": "cyan", "Physical Education": "rose", "Art & Craft": "fuchsia", Physics: "sky", Chemistry: "emerald",
  Biology: "teal", "Environmental Studies": "emerald",
};
export const subjectTone = (subject: string) => SUBJECT_TONES[SUBJECT_COLOR_BY_NAME[subject] ?? "indigo"]!;
export const subjectDot = (subject: string) => SUBJECT_DOTS[SUBJECT_COLOR_BY_NAME[subject] ?? "indigo"]!;
