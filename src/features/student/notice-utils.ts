import { differenceInCalendarDays, parseISO } from "date-fns";
import type { Notice } from "@/types";

/**
 * Notices have no stored priority field yet, so priority is derived from data that exists:
 * Emergency notices are "Urgent", pinned notices are "Important", everything else is normal.
 */
export type NoticePriority = "Urgent" | "Important" | null;

export function noticePriority(n: Pick<Notice, "category" | "pinned">): NoticePriority {
  if (n.category === "Emergency") return "Urgent";
  if (n.pinned) return "Important";
  return null;
}

export const isImportantNotice = (n: Pick<Notice, "category" | "pinned">) => noticePriority(n) !== null;

/** Only notices this recent are shown in the dashboard popup. Older ones stay on the Notices page. */
export const POPUP_WINDOW_DAYS = 7;
export const POPUP_MAX = 5;

/** Defence in depth: the service already filters by audience; never show staff/parent-only notices to a student. */
export const isForStudents = (n: Pick<Notice, "audience">) => n.audience.includes("All") || n.audience.includes("Students");

/** Notices posted in the last `POPUP_WINDOW_DAYS` days, important first, then newest. Each notice appears once. */
export function recentStudentNotices(list: Notice[], now: Date = new Date()): Notice[] {
  const seen = new Set<string>();
  return list
    .filter((n) => !seen.has(n.id) && !!seen.add(n.id))
    .filter(isForStudents)
    .filter((n) => {
      const age = differenceInCalendarDays(now, parseISO(n.postedAt));
      return age >= 0 && age <= POPUP_WINDOW_DAYS;
    })
    .sort((a, b) => Number(isImportantNotice(b)) - Number(isImportantNotice(a)) || b.postedAt.localeCompare(a.postedAt));
}

/**
 * The notices to pop up: recent ones the student has not dismissed in this browser session.
 * Normal notices stay hidden once dismissed. Important and emergency notices are never suppressed:
 * they pop up again on every dashboard visit. All notices stay on the Notices page.
 */
export function selectPopupNotices(list: Notice[], dismissed: ReadonlySet<string>, now: Date = new Date()): Notice[] {
  return recentStudentNotices(list, now)
    .filter((n) => isImportantNotice(n) || !dismissed.has(n.id))
    .slice(0, POPUP_MAX);
}

// Dismissals live in sessionStorage (this tab's session only), keyed by user, and hold only notice ids.
const storageKey = (userId: string) => `sms-dismissed-notices:${userId}`;

export function readDismissed(userId: string): Set<string> {
  try {
    const raw = sessionStorage.getItem(storageKey(userId));
    const ids: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

export function rememberDismissed(userId: string, ids: string[]): void {
  try {
    const all = readDismissed(userId);
    ids.forEach((id) => all.add(id));
    sessionStorage.setItem(storageKey(userId), JSON.stringify([...all].slice(-200)));
  } catch {
    // Storage unavailable (private mode, quota): the popup simply shows again next visit.
  }
}
