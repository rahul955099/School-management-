import * as React from "react";
import { Link, useNavigate } from "react-router";
import { Bell, BookOpen, Bus, CalendarCheck, CheckCheck, ClipboardList, FileText, Megaphone, MessageSquare, Siren, Wallet } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/components/common/states";
import { useNotifications, usePortal } from "@/hooks";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AppNotification, NotificationCategory } from "@/types";

export const CATEGORY_ICON: Record<NotificationCategory, LucideIcon> = {
  Academic: BookOpen, Attendance: CalendarCheck, Assignments: ClipboardList, Examinations: FileText, Fees: Wallet,
  Transport: Bus, Messages: MessageSquare, Announcements: Megaphone, Emergency: Siren,
};
export const CATEGORY_TONE: Record<NotificationCategory, string> = {
  Academic: "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300",
  Attendance: "bg-cyan-50 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300",
  Assignments: "bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300",
  Examinations: "bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
  Fees: "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  Transport: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  Messages: "bg-fuchsia-50 text-fuchsia-700 dark:bg-fuchsia-500/15 dark:text-fuchsia-300",
  Announcements: "bg-slate-100 text-slate-700 dark:bg-slate-500/20 dark:text-slate-200",
  Emergency: "bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300",
};

export function NotificationItem({ n, onOpen, compact }: { n: AppNotification; onOpen: (n: AppNotification) => void; compact?: boolean }) {
  const Icon = CATEGORY_ICON[n.category];
  return (
    <button type="button" onClick={() => onOpen(n)} className={cn("flex w-full gap-3 rounded-lg px-3 py-3 text-left transition hover:bg-accent", !n.read && "bg-primary/[0.04]")}>
      <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", CATEGORY_TONE[n.category])}>
        <Icon className="size-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-start gap-2">
          <span className={cn("flex-1 text-sm", n.read ? "font-medium" : "font-semibold")}>{n.title}</span>
          {!n.read && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
        </span>
        <span className={cn("mt-0.5 block text-xs text-muted-foreground", compact && "line-clamp-2")}>{n.body}</span>
        <span className="mt-1 flex items-center gap-2 text-[11px] text-muted-foreground/80">
          {timeAgo(n.createdAt)} · {n.category}
          {n.priority === "high" && <span className="rounded bg-destructive/10 px-1 font-semibold text-destructive">High priority</span>}
        </span>
      </span>
    </button>
  );
}

export function NotificationCenter() {
  const { query, unread, markRead, markAll } = useNotifications();
  const [open, setOpen] = React.useState(false);
  const [tab, setTab] = React.useState("all");
  const navigate = useNavigate();
  const portal = usePortal();
  const list = (query.data ?? []).filter((n) => (tab === "unread" ? !n.read : true)).slice(0, 8);
  const openItem = (n: AppNotification) => {
    if (!n.read) markRead.mutate([n.id]);
    setOpen(false);
    if (n.link) navigate(n.link);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}>
          <Bell className="size-5" />
          {unread > 0 && <span className="absolute right-1.5 top-1.5 flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold leading-4 text-white ring-2 ring-background">{unread}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(92vw,400px)] p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div>
            <p className="font-display font-semibold">Notifications</p>
            <p className="text-xs text-muted-foreground">{unread} unread</p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => markAll.mutate()} disabled={!unread || markAll.isPending}>
            <CheckCheck /> Mark all read
          </Button>
        </div>
        <div className="px-3 pt-3">
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList className="w-full">
              <TabsTrigger value="all" className="flex-1">All</TabsTrigger>
              <TabsTrigger value="unread" className="flex-1">Unread {unread > 0 && `(${unread})`}</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
        <div className="scrollbar-thin max-h-[420px] overflow-y-auto p-2">
          {list.length ? list.map((n) => <NotificationItem key={n.id} n={n} onOpen={openItem} compact />) : <EmptyState icon={Bell} title="You're all caught up" description="New notifications will appear here." className="py-8" />}
        </div>
        <div className="border-t p-2">
          <Button asChild variant="ghost" className="w-full" onClick={() => setOpen(false)}>
            <Link to={`/${portal}/notifications`}>View all notifications</Link>
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
