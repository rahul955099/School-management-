import * as React from "react";
import {
  Switch as SwitchP,
  Checkbox as CheckboxP,
  Avatar as AvatarP,
  Progress as ProgressP,
  Tooltip as TooltipP,
  Separator as SeparatorP,
  Popover as PopoverP,
  RadioGroup as RadioP,
} from "radix-ui";
import { Check, Minus } from "lucide-react";
import { cn, initials } from "@/lib/utils";

export function Switch({ className, ...props }: React.ComponentProps<typeof SwitchP.Root>) {
  return (
    <SwitchP.Root
      className={cn(
        "peer inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent bg-input transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-primary",
        className,
      )}
      {...props}
    >
      <SwitchP.Thumb className="pointer-events-none block size-5 rounded-full bg-white shadow-sm transition-transform data-[state=checked]:translate-x-5 data-[state=unchecked]:translate-x-0" />
    </SwitchP.Root>
  );
}

export function Checkbox({ className, ...props }: React.ComponentProps<typeof CheckboxP.Root>) {
  return (
    <CheckboxP.Root
      className={cn(
        "peer flex size-4.5 shrink-0 items-center justify-center rounded-[5px] border border-input bg-card shadow-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=indeterminate]:border-primary data-[state=indeterminate]:bg-primary text-primary-foreground",
        className,
      )}
      {...props}
    >
      <CheckboxP.Indicator>
        {props.checked === "indeterminate" ? <Minus className="size-3.5" strokeWidth={3} /> : <Check className="size-3.5" strokeWidth={3} />}
      </CheckboxP.Indicator>
    </CheckboxP.Root>
  );
}

const avatarTones = [
  "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200",
  "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-200",
  "bg-cyan-100 text-cyan-700 dark:bg-cyan-500/20 dark:text-cyan-200",
  "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200",
  "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200",
  "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-200",
];

export function Avatar({
  name,
  src,
  size = "md",
  className,
}: {
  name: string;
  src?: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
}) {
  const sizes = { xs: "size-6 text-[10px]", sm: "size-8 text-xs", md: "size-10 text-sm", lg: "size-14 text-lg", xl: "size-20 text-2xl" };
  const tone = avatarTones[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % avatarTones.length];
  return (
    <AvatarP.Root className={cn("relative inline-flex shrink-0 overflow-hidden rounded-full", sizes[size], className)}>
      {src && <AvatarP.Image src={src} alt={name} className="size-full object-cover" />}
      <AvatarP.Fallback className={cn("flex size-full items-center justify-center font-semibold", tone)} delayMs={src ? 300 : 0}>
        {initials(name)}
      </AvatarP.Fallback>
    </AvatarP.Root>
  );
}

export function Progress({
  value,
  className,
  indicatorClassName,
  "aria-label": ariaLabel,
}: {
  value: number;
  className?: string;
  indicatorClassName?: string;
  "aria-label"?: string;
}) {
  return (
    <ProgressP.Root
      value={value}
      aria-label={ariaLabel}
      className={cn("relative h-2 w-full overflow-hidden rounded-full bg-muted", className)}
    >
      <ProgressP.Indicator
        className={cn("h-full rounded-full bg-primary transition-all duration-500", indicatorClassName)}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </ProgressP.Root>
  );
}

export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("animate-pulse rounded-lg bg-muted", className)} aria-hidden {...props} />;
}

export const TooltipProvider = TooltipP.Provider;
export function Tooltip({
  content,
  children,
  side = "top",
}: {
  content: React.ReactNode;
  children: React.ReactNode;
  side?: "top" | "right" | "bottom" | "left";
}) {
  return (
    <TooltipP.Root>
      <TooltipP.Trigger asChild>{children}</TooltipP.Trigger>
      <TooltipP.Portal>
        <TooltipP.Content
          side={side}
          sideOffset={6}
          className="z-50 rounded-md bg-foreground px-2.5 py-1.5 text-xs font-medium text-background shadow-md data-[state=delayed-open]:animate-fade-in"
        >
          {content}
        </TooltipP.Content>
      </TooltipP.Portal>
    </TooltipP.Root>
  );
}

export function Separator({ className, ...props }: React.ComponentProps<typeof SeparatorP.Root>) {
  return (
    <SeparatorP.Root
      className={cn("shrink-0 bg-border data-[orientation=horizontal]:h-px data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-px", className)}
      {...props}
    />
  );
}

export const Popover = PopoverP.Root;
export const PopoverTrigger = PopoverP.Trigger;
export function PopoverContent({ className, align = "end", sideOffset = 8, ...props }: React.ComponentProps<typeof PopoverP.Content>) {
  return (
    <PopoverP.Portal>
      <PopoverP.Content
        align={align}
        sideOffset={sideOffset}
        className={cn("z-50 rounded-xl border bg-popover text-popover-foreground shadow-lg outline-none data-[state=open]:animate-fade-in", className)}
        {...props}
      />
    </PopoverP.Portal>
  );
}

export const RadioGroup = ({ className, ...props }: React.ComponentProps<typeof RadioP.Root>) => (
  <RadioP.Root className={cn("grid gap-2", className)} {...props} />
);
export function RadioGroupItem({ className, ...props }: React.ComponentProps<typeof RadioP.Item>) {
  return (
    <RadioP.Item
      className={cn(
        "aspect-square size-4.5 shrink-0 rounded-full border border-input bg-card shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=checked]:border-primary",
        className,
      )}
      {...props}
    >
      <RadioP.Indicator className="flex items-center justify-center after:block after:size-2.5 after:rounded-full after:bg-primary" />
    </RadioP.Item>
  );
}
