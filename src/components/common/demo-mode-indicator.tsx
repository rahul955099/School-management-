import { FlaskConical } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/misc";
import { USE_MOCK_API } from "@/services";
import { cn } from "@/lib/utils";

/**
 * Persistent "Demo data" badge, shown in the sticky top bar of every portal and on the
 * sign-in screens whenever the in-browser mock services are active (VITE_USE_MOCK_API is not
 * "false"). It disappears automatically in builds that talk to the real API, so no screen can
 * be mistaken for live school data while running on samples.
 */
export function DemoModeIndicator({ className, enabled = USE_MOCK_API }: { className?: string; enabled?: boolean }) {
  if (!enabled) return null;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-testid="demo-mode-indicator"
          aria-label="Demo data: sample data and simulated sign-in. Show details"
          className={cn(
            "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-dashed border-warning/70 bg-warning/12 px-2.5 text-xs font-semibold",
            "text-[color-mix(in_oklch,var(--warning)_40%,var(--foreground))] transition hover:bg-warning/20 focus-visible:ring-2 focus-visible:ring-ring",
            className,
          )}
        >
          <FlaskConical className="size-3.5" aria-hidden />
          <span className="hidden sm:inline">Demo data</span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-4 text-sm" align="end">
        <p className="flex items-center gap-2 font-semibold">
          <FlaskConical className="size-4 text-warning" aria-hidden /> Development demo mode
        </p>
        <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-muted-foreground">
          <li>Everything you see comes from sample data generated in your browser. None of it is real students, staff or payments.</li>
          <li>Sign-in is simulated and not secure. Never enter real passwords here.</li>
          <li>Changes are kept in memory only and reset when the page reloads.</li>
          <li>Nothing is sent to a server, SMS gateway, payment provider or AI model.</li>
        </ul>
        <p className="mt-3 border-t pt-2.5 text-xs text-muted-foreground">
          Builds connected to the real backend set <code className="rounded bg-muted px-1">VITE_USE_MOCK_API=false</code>, and this badge disappears.
        </p>
      </PopoverContent>
    </Popover>
  );
}
