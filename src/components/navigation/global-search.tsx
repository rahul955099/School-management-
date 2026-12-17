import * as React from "react";
import { Command } from "cmdk";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { BookOpen, ClipboardList, Clock, CornerDownLeft, FileText, GraduationCap, LayoutGrid, Megaphone, MessageSquare, Search, Users, UserRound, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { services, type SearchResultType } from "@/services";
import { useDebounce, usePortal } from "@/hooks";
import { useUser } from "@/store/auth-store";
import { useUIStore } from "@/store/ui-store";
import { cn } from "@/lib/utils";

const TYPE_ICON: Record<SearchResultType, LucideIcon> = {
  Page: LayoutGrid, Student: GraduationCap, Teacher: UserRound, Class: Users, Subject: BookOpen, Assignment: ClipboardList, Exam: FileText, Notice: Megaphone, Message: MessageSquare,
};
const FILTERS: Record<string, SearchResultType[]> = {
  student: ["Page", "Class", "Subject", "Assignment", "Exam", "Notice", "Message", "Teacher"],
  parent: ["Page", "Student", "Teacher", "Exam", "Notice", "Message"],
  teacher: ["Page", "Student", "Class", "Assignment", "Exam", "Notice", "Message"],
  admin: ["Page", "Student", "Teacher", "Class", "Subject", "Exam", "Notice", "Message"],
  platform: ["Page"],
  driver: ["Page"],
};
const SUGGESTIONS: Record<string, string[]> = {
  student: ["Mathematics", "Unit Test 3", "Sports Day", "Science"],
  parent: ["Fees", "Attendance", "Unit Test 3", "Priya"],
  teacher: ["8-A", "Problem set", "Unit Test", "Sharma"],
  admin: ["Grade 9", "Sharma", "Mathematics", "Fee"],
  platform: ["Schools", "Subscription", "Support", "Audit"],
  driver: ["Trip", "Checklist", "Route", "Emergency"],
};

export function GlobalSearch({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const user = useUser();
  const portal = usePortal();
  const navigate = useNavigate();
  const [q, setQ] = React.useState("");
  const [type, setType] = React.useState<SearchResultType | "All">("All");
  const recent = useUIStore((s) => s.recentSearches);
  const addRecent = useUIStore((s) => s.addRecentSearch);
  const clearRecent = useUIStore((s) => s.clearRecentSearches);
  const debounced = useDebounce(q, 200);
  const results = useQuery({
    queryKey: ["search", user?.id, debounced, type],
    queryFn: () => services.search.search(user!, debounced, type === "All" ? undefined : [type]),
    enabled: !!user && debounced.trim().length >= 2,
    placeholderData: (prev) => prev,
  });

  React.useEffect(() => {
    if (!open) { setQ(""); setType("All"); }
  }, [open]);

  const go = (to: string) => {
    if (q.trim().length >= 2) addRecent(q.trim());
    onOpenChange(false);
    navigate(to);
  };

  const grouped = (results.data ?? []).reduce<Record<string, NonNullable<typeof results.data>>>((acc, r) => {
    (acc[r.type] ||= []).push(r);
    return acc;
  }, {});
  const active = debounced.trim().length >= 2;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg" hideClose className="top-[12%] translate-y-0 p-0">
        <DialogTitle className="sr-only">Search School Management System</DialogTitle>
        <Command shouldFilter={false} label="Global search" className="flex max-h-[min(70dvh,600px)] flex-col">
          <div className="flex items-center gap-3 border-b px-4">
            <Search className="size-5 shrink-0 text-muted-foreground" aria-hidden />
            <Command.Input value={q} onValueChange={setQ} placeholder="Search students, classes, assignments, notices…" className="h-14 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground" />
            {results.isFetching && <span className="size-4 animate-spin rounded-full border-2 border-primary border-t-transparent" aria-label="Searching" />}
            <kbd className="hidden rounded border bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground sm:block">ESC</kbd>
          </div>
          <div className="scrollbar-thin flex gap-1.5 overflow-x-auto border-b px-3 py-2" role="group" aria-label="Filter by category">
            {(["All", ...FILTERS[portal]!] as const).map((t) => (
              <button key={t} type="button" onClick={() => setType(t)} aria-pressed={type === t} className={cn("shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium transition", type === t ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent")}>
                {t === "All" ? "All" : `${t}s`}
              </button>
            ))}
          </div>
          <Command.List className="scrollbar-thin flex-1 overflow-y-auto p-2">
            {!active && (
              <>
                {recent.length > 0 && (
                  <Command.Group heading={<span className="flex items-center justify-between">Recent searches <button type="button" onClick={clearRecent} className="text-[11px] font-normal hover:text-foreground">Clear</button></span>} className="mb-2 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pb-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-muted-foreground">
                    {recent.map((r) => (
                      <Command.Item key={r} value={`recent-${r}`} onSelect={() => setQ(r)} className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm data-[selected=true]:bg-accent">
                        <Clock className="size-4 text-muted-foreground" /> {r}
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}
                <Command.Group heading="Try searching for" className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pb-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-muted-foreground">
                  {SUGGESTIONS[portal]!.map((s) => (
                    <Command.Item key={s} value={`suggest-${s}`} onSelect={() => setQ(s)} className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm data-[selected=true]:bg-accent">
                      <Search className="size-4 text-muted-foreground" /> {s}
                    </Command.Item>
                  ))}
                </Command.Group>
              </>
            )}
            {active && !results.isPending && (results.data?.length ?? 0) === 0 && (
              <Command.Empty className="flex flex-col items-center gap-2 py-10 text-center text-sm text-muted-foreground">
                <X className="size-6" /> No results for “{debounced}”.
                <span className="text-xs">You only see records you have access to.</span>
              </Command.Empty>
            )}
            {active &&
              Object.entries(grouped).map(([t, items]) => (
                <Command.Group key={t} heading={`${t}s`} className="mb-1 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-muted-foreground">
                  {items.map((r) => {
                    const Icon = TYPE_ICON[r.type];
                    return (
                      <Command.Item key={`${r.type}-${r.id}`} value={`${r.type}-${r.id}`} onSelect={() => go(r.to)} className="group flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 data-[selected=true]:bg-accent">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><Icon className="size-4" /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{r.title}</span>
                          <span className="block truncate text-xs text-muted-foreground">{r.subtitle}</span>
                        </span>
                        <CornerDownLeft className="size-3.5 text-muted-foreground opacity-0 group-data-[selected=true]:opacity-100" aria-hidden />
                      </Command.Item>
                    );
                  })}
                </Command.Group>
              ))}
          </Command.List>
          <div className="flex items-center gap-4 border-t px-4 py-2 text-[11px] text-muted-foreground">
            <span><kbd className="rounded border bg-muted px-1">↑</kbd> <kbd className="rounded border bg-muted px-1">↓</kbd> navigate</span>
            <span><kbd className="rounded border bg-muted px-1">↵</kbd> open</span>
            <span className="ml-auto">Results respect your role and access</span>
          </div>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
