import * as React from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { Bell, BellOff, CheckCheck, Moon, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch, Skeleton } from "@/components/ui/misc";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, ErrorState } from "@/components/common/states";
import { NotificationItem, CATEGORY_ICON } from "@/components/navigation/notification-center";
import { services, type NotificationPreferences } from "@/services";
import { useNotifications } from "@/hooks";
import { useUser } from "@/store/auth-store";
import { cn } from "@/lib/utils";
import type { NotificationCategory } from "@/types";

const CATS = Object.keys(CATEGORY_ICON) as NotificationCategory[];

/** `readOnly` (Student Portal): shows the current preferences with every control disabled and no Save/Reset. */
export function NotificationPreferencesCard({ readOnly = false }: { readOnly?: boolean }) {
  const user = useUser()!;
  const prefs = useQuery({ queryKey: ["notification-prefs", user.id], queryFn: () => services.notifications.getPreferences(user) });
  const [draft, setDraft] = React.useState<NotificationPreferences | null>(null);
  React.useEffect(() => { if (prefs.data) setDraft(prefs.data); }, [prefs.data]);
  const save = useMutation({
    mutationFn: (p: NotificationPreferences) => services.notifications.savePreferences(user, p),
    onSuccess: () => toast.success("Notification preferences saved"),
    onError: (e) => toast.error("Couldn't save preferences", { description: (e as Error).message }),
  });
  if (prefs.isError) return <Card><ErrorState error={prefs.error} onRetry={() => prefs.refetch()} /></Card>;
  if (!draft) return <Skeleton className="h-96 rounded-xl" />;
  const dirty = JSON.stringify(draft) !== JSON.stringify(prefs.data);
  const set = (fn: (d: NotificationPreferences) => NotificationPreferences) => setDraft((d) => (d ? fn(structuredClone(d)) : d));
  return (
    <Card>
      <CardHeaderRow title="Preferences" description={readOnly ? "How and when you're notified. View only: please contact the school office to change these." : "Choose how and when you're notified."} />
      <CardContent className="space-y-6">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Channels</p>
          <div className="space-y-2.5">
            {([["inApp", "In-app"], ["email", "Email"], ["sms", "SMS"], ["push", "Push notifications"]] as const).map(([k, label]) => (
              <div key={k} className="flex items-center justify-between">
                <Label htmlFor={`ch-${k}`} className="font-normal">{label}</Label>
                <Switch id={`ch-${k}`} checked={draft.channels[k]} disabled={readOnly} onCheckedChange={(v) => set((d) => { d.channels[k] = v; return d; })} />
              </div>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Categories</p>
          <div className="space-y-2.5">
            {CATS.map((c) => {
              const Icon = CATEGORY_ICON[c];
              return (
                <div key={c} className="flex items-center justify-between gap-3">
                  <Label htmlFor={`cat-${c}`} className="flex items-center gap-2 font-normal"><Icon className="size-4 text-muted-foreground" /> {c}</Label>
                  <Switch id={`cat-${c}`} checked={draft.categories[c]} disabled={readOnly || c === "Emergency"} onCheckedChange={(v) => set((d) => { d.categories[c] = v; return d; })} />
                </div>
              );
            })}
            <p className="text-xs text-muted-foreground">Emergency alerts are always delivered for safety reasons.</p>
          </div>
        </div>
        <div className="rounded-lg border p-3">
          <div className="flex items-center justify-between">
            <Label htmlFor="quiet" className="flex items-center gap-2"><Moon className="size-4" /> Quiet hours</Label>
            <Switch id="quiet" checked={draft.quietHours.enabled} disabled={readOnly} onCheckedChange={(v) => set((d) => { d.quietHours.enabled = v; return d; })} />
          </div>
          {draft.quietHours.enabled && (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="space-y-1"><Label htmlFor="qf" className="text-xs">From</Label><Input id="qf" type="time" value={draft.quietHours.from} readOnly={readOnly} disabled={readOnly} onChange={(e) => set((d) => { d.quietHours.from = e.target.value; return d; })} /></div>
              <div className="space-y-1"><Label htmlFor="qt" className="text-xs">To</Label><Input id="qt" type="time" value={draft.quietHours.to} readOnly={readOnly} disabled={readOnly} onChange={(e) => set((d) => { d.quietHours.to = e.target.value; return d; })} /></div>
            </div>
          )}
        </div>
        {!readOnly && (
          <div className="flex justify-end gap-2">
            <Button variant="outline" disabled={!dirty} onClick={() => setDraft(prefs.data!)}>Reset</Button>
            <Button disabled={!dirty} loading={save.isPending} onClick={() => save.mutate(draft)}>Save preferences</Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function NotificationsPage() {
  const { query, unread, markRead, markAll, remove } = useNotifications();
  const navigate = useNavigate();
  const user = useUser();
  const [tab, setTab] = React.useState("all");
  const [cat, setCat] = React.useState<NotificationCategory | "All">("All");
  const list = (query.data ?? []).filter((n) => (tab === "unread" ? !n.read : true) && (cat === "All" || n.category === cat));
  return (
    <>
      <PageHeader
        title="Notifications"
        description="Your complete notification history across academics, attendance, fees and more."
        actions={<Button variant="outline" onClick={() => markAll.mutate()} disabled={!unread} loading={markAll.isPending}><CheckCheck /> Mark all as read</Button>}
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card>
          <div className="space-y-3 border-b p-4">
            <Tabs value={tab} onValueChange={setTab}>
              <TabsList>
                <TabsTrigger value="all">All ({query.data?.length ?? 0})</TabsTrigger>
                <TabsTrigger value="unread">Unread ({unread})</TabsTrigger>
              </TabsList>
            </Tabs>
            <div className="scrollbar-thin flex gap-1.5 overflow-x-auto" role="group" aria-label="Filter by category">
              {(["All", ...CATS] as const).map((c) => (
                <button key={c} type="button" onClick={() => setCat(c)} aria-pressed={cat === c} className={cn("shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition", cat === c ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent")}>{c}</button>
              ))}
            </div>
          </div>
          <div className="divide-y p-2">
            {query.isPending && Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="m-2 h-16" />)}
            {query.isError && <ErrorState error={query.error} onRetry={() => query.refetch()} />}
            {query.data && list.length === 0 && <EmptyState icon={tab === "unread" ? Bell : BellOff} title={tab === "unread" ? "No unread notifications" : "No notifications here"} description="Try another category or check back later." />}
            {list.map((n) => (
              <div key={n.id} className="group flex items-start gap-1">
                <div className="min-w-0 flex-1"><NotificationItem n={n} onOpen={(x) => { if (!x.read) markRead.mutate([x.id]); if (x.link) navigate(x.link); }} /></div>
                <div className="flex shrink-0 flex-col gap-1 pt-2 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                  {!n.read && <Button variant="ghost" size="icon-sm" onClick={() => markRead.mutate([n.id])} aria-label="Mark as read"><CheckCheck /></Button>}
                  <Button variant="ghost" size="icon-sm" onClick={() => { remove.mutate(n.id); toast.success("Notification removed"); }} aria-label="Delete notification"><Trash2 /></Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
        <NotificationPreferencesCard readOnly={user?.role === "student"} />
      </div>
    </>
  );
}
