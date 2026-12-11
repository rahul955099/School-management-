import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { services, ServiceError } from "@/services";
import type { DriverTrip } from "@/types";

export const DRIVER_KEY = ["driver"] as const;

export const useTrip = () => useQuery({ queryKey: [...DRIVER_KEY, "trip"], queryFn: () => services.driver.getTodayTrip() });
export const useDriverProfile = () => useQuery({ queryKey: [...DRIVER_KEY, "profile"], queryFn: () => services.driver.getProfile(), staleTime: 5 * 60_000 });

/** Runs a trip mutation, refreshes every driver query and reports errors in plain language. */
export function useTripAction<A>(fn: (arg: A) => Promise<DriverTrip>, success?: (t: DriverTrip, arg: A) => string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (t, arg) => {
      qc.setQueryData([...DRIVER_KEY, "trip"], t);
      qc.invalidateQueries({ queryKey: DRIVER_KEY });
      const msg = success?.(t, arg);
      if (msg) toast.success(msg);
    },
    onError: (e) => toast.error(e instanceof ServiceError ? e.message : "Something went wrong. Try again."),
  });
}

export const tripCounts = (t: DriverTrip) => ({
  total: t.students.length,
  waiting: t.students.filter((s) => s.status === "Waiting").length,
  onBoard: t.students.filter((s) => s.status === "Picked up").length,
  droppedOff: t.students.filter((s) => s.status === "Dropped off").length,
  absent: t.students.filter((s) => s.status === "Absent").length,
});
