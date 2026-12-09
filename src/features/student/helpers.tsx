import * as React from "react";
import { format } from "date-fns";
import { useUser } from "@/store/auth-store";
import type { TimetableSlot } from "@/types";

export function useStudentId() {
  const user = useUser();
  return user?.profileId ?? "";
}

/** Re-renders every minute so "in session" indicators stay current. */
export function useNow(intervalMs = 60_000) {
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => {
    const t = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

export function slotStatus(slot: Pick<TimetableSlot, "start" | "end">, now: Date, isToday: boolean): "done" | "live" | "next" | "upcoming" {
  if (!isToday) return "upcoming";
  const hm = format(now, "HH:mm");
  if (hm >= slot.end) return "done";
  if (hm >= slot.start) return "live";
  return "upcoming";
}

export const to12h = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return `${((h! + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h! >= 12 ? "PM" : "AM"}`;
};
