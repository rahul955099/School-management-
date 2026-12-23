import * as React from "react";
import { Link } from "react-router";
import { AlertTriangle, CalendarDays, ChevronLeft, ChevronRight, Megaphone, Pin, UserRound } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { NOTICE_VARIANT } from "@/features/communication/notices-page";
import { useUser } from "@/store/auth-store";
import { formatDate, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Notice } from "@/types";
import { noticePriority, readDismissed, rememberDismissed, selectPopupNotices } from "./notice-utils";

export function PriorityBadge({ notice }: { notice: Pick<Notice, "category" | "pinned"> }) {
  const p = noticePriority(notice);
  if (!p) return null;
  return p === "Urgent" ? (
    <Badge variant="destructive"><AlertTriangle /> Urgent</Badge>
  ) : (
    <Badge variant="warning"><Pin /> Important</Badge>
  );
}

/**
 * Pops up recent school notices when a student opens the dashboard. Render it only once the
 * notice list has loaded: the selection is taken once per dashboard visit and does not shift while open.
 * Closing dismisses the shown notices for this browser session; important and emergency ones come back on the next visit.
 */
export function StudentNoticePopup({ notices }: { notices: Notice[] }) {
  const user = useUser();
  const [items] = React.useState(() => (user ? selectPopupNotices(notices, readDismissed(user.id)) : []));
  const [open, setOpen] = React.useState(items.length > 0);
  const [index, setIndex] = React.useState(0);
  if (!user || items.length === 0) return null;

  const n = items[index]!;
  const many = items.length > 1;
  const go = (delta: number) => setIndex((i) => Math.min(items.length - 1, Math.max(0, i + delta)));
  const close = () => {
    rememberDismissed(user.id, items.map((x) => x.id));
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent
        size="md"
        aria-describedby="notice-popup-body"
        onKeyDown={(e) => {
          if (!many) return;
          if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
          if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
        }}
      >
        <div className="brand-gradient relative overflow-hidden px-6 pb-5 pt-5 text-white">
          <div className="grid-pattern absolute inset-0 opacity-60" aria-hidden />
          <div className="relative flex items-center gap-3 pr-8">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/15 backdrop-blur"><Megaphone className="size-5" aria-hidden /></span>
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-white/80">School notices</p>
              <p className="text-sm text-white/90">{many ? `${items.length} new notices for you` : "A new notice for you"}</p>
            </div>
            {many && <span className="ml-auto shrink-0 rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold tabular-nums" aria-hidden>{index + 1} / {items.length}</span>}
          </div>
        </div>

        <div className="scrollbar-thin flex-1 overflow-y-auto px-6 py-5" aria-live="polite" aria-atomic="true">
          <p className="sr-only">{many ? `Notice ${index + 1} of ${items.length}` : ""}</p>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={NOTICE_VARIANT[n.category]}>{n.category}</Badge>
            <PriorityBadge notice={n} />
            <span className="ml-auto text-xs text-muted-foreground">{timeAgo(n.postedAt)}</span>
          </div>
          <DialogTitle className="mt-3 text-xl leading-snug">{n.title}</DialogTitle>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-1"><CalendarDays className="size-3.5" aria-hidden /> {formatDate(n.postedAt, "EEE, dd MMM yyyy")}</span>
            <span className="flex items-center gap-1"><UserRound className="size-3.5" aria-hidden /> {n.postedBy}</span>
          </div>
          <DialogDescription id="notice-popup-body" className="mt-4 max-h-56 overflow-y-auto whitespace-pre-line text-sm leading-relaxed text-foreground">{n.body}</DialogDescription>
        </div>

        {many && (
          <div className="flex items-center justify-center gap-1.5 pb-3" role="group" aria-label="Choose a notice">
            {items.map((x, i) => (
              <button
                key={x.id}
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Show notice ${i + 1}: ${x.title}`}
                aria-current={i === index ? "true" : undefined}
                className={cn("h-2 rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2", i === index ? "w-6 bg-primary" : "w-2 bg-muted-foreground/30 hover:bg-muted-foreground/50")}
              />
            ))}
          </div>
        )}

        <div className="flex flex-col gap-2 border-t bg-muted/40 px-6 py-3.5 sm:flex-row sm:items-center">
          {many && (
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => go(-1)} disabled={index === 0} aria-label="Previous notice"><ChevronLeft /> Previous</Button>
              <Button variant="outline" size="sm" onClick={() => go(1)} disabled={index === items.length - 1} aria-label="Next notice">Next <ChevronRight /></Button>
            </div>
          )}
          <div className="flex gap-2 sm:ml-auto">
            <Button asChild variant="ghost" size="sm" className="flex-1 sm:flex-none"><Link to="/student/notices" onClick={close}>View all notices</Link></Button>
            <Button size="sm" className="flex-1 sm:flex-none" onClick={close}>Dismiss</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
