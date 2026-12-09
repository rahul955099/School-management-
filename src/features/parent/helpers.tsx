import * as React from "react";
import { Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Avatar } from "@/components/ui/misc";
import { EmptyState, PageSkeleton } from "@/components/common/states";
import { useSelectedChild } from "@/hooks";
import { cn } from "@/lib/utils";
import type { Student } from "@/types";

/** Inline child switcher shown on parent pages when the parent has more than one child. */
export function ChildTabs({ className }: { className?: string }) {
  const { children, childId, setSelected } = useSelectedChild();
  if (children.length < 2) return null;
  return (
    <div role="tablist" aria-label="Select child" className={cn("inline-flex gap-1 rounded-xl border bg-card p-1", className)}>
      {children.map((c) => (
        <button
          key={c.id}
          role="tab"
          type="button"
          aria-selected={c.id === childId}
          onClick={() => setSelected(c.id)}
          className={cn("flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition", c.id === childId ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-accent hover:text-foreground")}
        >
          <Avatar name={c.name} size="xs" /> {c.name.split(" ")[0]} <span className="text-xs opacity-75">{c.grade}-{c.section}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * Renders children only once the selected child is known. Parents can only
 * see children linked to their account (the server must enforce this too).
 */
export function WithChild({ children }: { children: (child: Student) => React.ReactNode }) {
  const { child, isLoading } = useSelectedChild();
  if (isLoading) return <PageSkeleton />;
  if (!child) {
    return (
      <Card>
        <EmptyState icon={Users} title="No linked children" description="No student profiles are linked to your account yet. Please contact the school office." />
      </Card>
    );
  }
  return <>{children(child)}</>;
}
