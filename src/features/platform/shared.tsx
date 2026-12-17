import { FlaskConical } from "lucide-react";
import { cn } from "@/lib/utils";
import { USE_MOCK_API } from "@/services";

/** Shown on every platform page that reads or changes data through the mock platform service. */
export function MockServiceNotice({ className, children }: { className?: string; children?: React.ReactNode }) {
  if (!USE_MOCK_API) return null;
  return (
    <p
      className={cn(
        "flex items-start gap-2 rounded-lg border border-dashed border-warning/60 bg-warning/10 px-3 py-2 text-xs text-[color-mix(in_oklch,var(--warning)_45%,var(--foreground))]",
        className,
      )}
    >
      <FlaskConical className="mt-px size-3.5 shrink-0" aria-hidden />
      <span>
        <strong className="font-semibold">Mock platform service.</strong> Sample schools and figures; changes are kept in memory until reload.{" "}
        {children ?? "No payments are processed and no emails or messages are sent."}
      </span>
    </p>
  );
}
