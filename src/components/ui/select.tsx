import { Select as P } from "radix-ui";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SelectOption {
  value: string;
  label: string;
}

/** Compact Radix select for toolbars and filters. Use NativeSelect inside long forms. */
export function Select({
  value,
  onValueChange,
  options,
  placeholder = "Select…",
  className,
  "aria-label": ariaLabel,
  disabled,
  id,
}: {
  value: string;
  onValueChange: (v: string) => void;
  options: SelectOption[];
  placeholder?: string;
  className?: string;
  "aria-label"?: string;
  disabled?: boolean;
  id?: string;
}) {
  return (
    <P.Root value={value} onValueChange={onValueChange} disabled={disabled}>
      <P.Trigger
        id={id}
        aria-label={ariaLabel}
        className={cn(
          "inline-flex h-10 min-w-36 items-center justify-between gap-2 rounded-lg border border-input bg-card px-3 text-sm shadow-xs outline-none transition hover:bg-accent/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20 disabled:opacity-60 data-[placeholder]:text-muted-foreground",
          className,
        )}
      >
        <span className="truncate">
          <P.Value placeholder={placeholder} />
        </span>
        <P.Icon>
          <ChevronDown className="size-4 opacity-60" />
        </P.Icon>
      </P.Trigger>
      <P.Portal>
        <P.Content
          position="popper"
          sideOffset={6}
          className="z-50 max-h-[min(var(--radix-select-content-available-height),320px)] min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-xl border bg-popover p-1 shadow-lg data-[state=open]:animate-fade-in"
        >
          <P.Viewport className="scrollbar-thin">
            {options.map((o) => (
              <P.Item
                key={o.value}
                value={o.value}
                className="relative flex cursor-pointer select-none items-center rounded-md py-2 pl-8 pr-3 text-sm outline-none focus:bg-accent data-[state=checked]:font-medium"
              >
                <span className="absolute left-2.5">
                  <P.ItemIndicator>
                    <Check className="size-4 text-primary" />
                  </P.ItemIndicator>
                </span>
                <P.ItemText>{o.label}</P.ItemText>
              </P.Item>
            ))}
          </P.Viewport>
        </P.Content>
      </P.Portal>
    </P.Root>
  );
}
