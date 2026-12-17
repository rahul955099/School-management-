import * as React from "react";
import { Tabs as P } from "radix-ui";
import { cn } from "@/lib/utils";

export const Tabs = P.Root;

export function TabsList({ className, ...props }: React.ComponentProps<typeof P.List>) {
  return (
    <P.List
      className={cn(
        "scrollbar-thin inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-xl bg-muted p-1 text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}
export function TabsTrigger({ className, ...props }: React.ComponentProps<typeof P.Trigger>) {
  const ref = React.useRef<HTMLButtonElement>(null);
  // Many screens use Tabs as a filter/segmented control without <TabsContent>. Radix still sets
  // aria-controls to a panel id that is never rendered, which screen readers announce as a broken
  // reference (axe: aria-valid-attr-value). Keep aria-controls only while that panel exists.
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const id = el.dataset.panelId ?? el.getAttribute("aria-controls");
    if (!id) return;
    el.dataset.panelId = id;
    if (document.getElementById(id)) el.setAttribute("aria-controls", id);
    else el.removeAttribute("aria-controls");
  });
  return (
    <P.Trigger
      ref={ref}
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-all hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-sm [&_svg]:size-4",
        className,
      )}
      {...props}
    />
  );
}
export function TabsContent({ className, ...props }: React.ComponentProps<typeof P.Content>) {
  return <P.Content className={cn("mt-4 outline-none data-[state=active]:animate-fade-in", className)} {...props} />;
}
