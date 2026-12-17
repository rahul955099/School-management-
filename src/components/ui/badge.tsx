import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export const badgeVariants = cva(
  "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium [&_svg]:size-3",
  {
    variants: {
      variant: {
        default: "bg-primary/10 text-primary",
        secondary: "bg-secondary text-secondary-foreground",
        outline: "border text-foreground",
        success: "bg-success/12 text-[color-mix(in_oklch,var(--success)_80%,var(--foreground))]",
        warning: "bg-warning/18 text-[color-mix(in_oklch,var(--warning)_55%,var(--foreground))]",
        destructive: "bg-destructive/12 text-[color-mix(in_oklch,var(--destructive)_80%,var(--foreground))]",
        info: "bg-info/12 text-[color-mix(in_oklch,var(--info)_80%,var(--foreground))]",
        violet: "bg-violet/12 text-[color-mix(in_oklch,var(--violet)_80%,var(--foreground))]",
        cyan: "bg-cyan/15 text-[color-mix(in_oklch,var(--cyan)_55%,var(--foreground))]",
        muted: "bg-muted text-muted-foreground",
        solid: "bg-primary text-primary-foreground",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

export type BadgeVariant = NonNullable<VariantProps<typeof badgeVariants>["variant"]>;

export function Badge({
  className,
  variant,
  dot,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants> & { dot?: boolean }) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props}>
      {dot && <span className="size-1.5 rounded-full bg-current" aria-hidden />}
      {props.children}
    </span>
  );
}
