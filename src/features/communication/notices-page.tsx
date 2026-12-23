import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Megaphone, Paperclip, Pin, UserRound } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/common/page-header";
import { SearchInput } from "@/components/common/misc";
import { EmptyState, PageSkeleton, QueryBoundary } from "@/components/common/states";
import { services } from "@/services";
import { usePortal } from "@/hooks";
import { formatDate, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Notice, NoticeCategory } from "@/types";
import { isForStudents } from "@/features/student/notice-utils";

export const NOTICE_VARIANT: Record<NoticeCategory, BadgeVariant> = { Academic: "default", Sports: "success", Cultural: "violet", General: "secondary", Emergency: "destructive", Examination: "info" };
const CATEGORIES: ("All" | NoticeCategory)[] = ["All", "Academic", "Examination", "Sports", "Cultural", "General", "Emergency"];

export function NoticeCard({ n, onOpen }: { n: Notice; onOpen: (n: Notice) => void }) {
  return (
    <button type="button" onClick={() => onOpen(n)} className={cn("group w-full rounded-xl border bg-card p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md", n.category === "Emergency" && "border-destructive/40")}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={NOTICE_VARIANT[n.category]}>{n.category}</Badge>
        {n.pinned && <Badge variant="outline"><Pin /> Pinned</Badge>}
        <span className="ml-auto text-xs text-muted-foreground">{timeAgo(n.postedAt)}</span>
      </div>
      <h3 className="mt-3 font-display text-base font-semibold group-hover:text-primary">{n.title}</h3>
      <p className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">{n.body}</p>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1"><UserRound className="size-3.5" /> {n.postedBy}</span>
        <span className="flex items-center gap-1"><CalendarDays className="size-3.5" /> {formatDate(n.postedAt)}</span>
      </div>
    </button>
  );
}

export function NoticeDialog({ notice, onClose }: { notice: Notice | null; onClose: () => void }) {
  return (
    <Dialog open={!!notice} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="lg">
        {notice && (
          <>
            <DialogHeader>
              <div className="flex flex-wrap gap-2"><Badge variant={NOTICE_VARIANT[notice.category]}>{notice.category}</Badge>{notice.audience.map((a) => <Badge key={a} variant="outline">{a}</Badge>)}</div>
              <DialogTitle className="mt-1">{notice.title}</DialogTitle>
              <DialogDescription>Posted by {notice.postedBy} · {formatDate(notice.postedAt, "EEEE, dd MMMM yyyy, h:mm a")}</DialogDescription>
            </DialogHeader>
            <DialogBody>
              <p className="whitespace-pre-line text-sm leading-relaxed">{notice.body}</p>
              {notice.attachments?.map((a) => <p key={a.id} className="mt-3 flex items-center gap-2 text-sm text-primary"><Paperclip className="size-4" /> {a.name}</p>)}
            </DialogBody>
            <DialogFooter><Button onClick={onClose}>Close</Button></DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function NoticesPage() {
  const portal = usePortal();
  const query = useQuery({ queryKey: ["notices", portal], queryFn: () => services.communication.listNotices(portal) });
  const [cat, setCat] = React.useState<string>("All");
  const [q, setQ] = React.useState("");
  const [open, setOpen] = React.useState<Notice | null>(null);
  return (
    <>
      <PageHeader title="Notices & announcements" description="Stay up to date with school announcements, events and circulars." />
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs value={cat} onValueChange={setCat}>
          <TabsList>{CATEGORIES.map((c) => <TabsTrigger key={c} value={c}>{c}</TabsTrigger>)}</TabsList>
        </Tabs>
        <SearchInput value={q} onChange={setQ} placeholder="Search notices…" />
      </div>
      <QueryBoundary query={query} skeleton={<PageSkeleton variant="cards" stats={0} />}>
        {(list) => {
          // Student portal: a second audience check on top of the service's filter.
          const filtered = list.filter((n) => (portal !== "student" || isForStudents(n)) && (cat === "All" || n.category === cat) && (!q || `${n.title} ${n.body}`.toLowerCase().includes(q.toLowerCase())));
          return filtered.length ? (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{filtered.map((n) => <NoticeCard key={n.id} n={n} onOpen={setOpen} />)}</div>
          ) : (
            <Card><EmptyState icon={Megaphone} title="No notices found" description={q ? `Nothing matches “${q}” in ${cat === "All" ? "any category" : cat}.` : `There are no ${cat.toLowerCase()} notices right now.`} action={<Button variant="outline" onClick={() => { setQ(""); setCat("All"); }}>Clear filters</Button>} /></Card>
          );
        }}
      </QueryBoundary>
      <NoticeDialog notice={open} onClose={() => setOpen(null)} />
    </>
  );
}
