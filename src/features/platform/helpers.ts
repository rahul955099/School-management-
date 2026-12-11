import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CircleAlert, Info, TriangleAlert } from "lucide-react";
import { useConfirm } from "@/components/common/confirm";
import { services, ServiceError } from "@/services";
import { formatINR } from "@/lib/format";
import type { PlanId, School, SubscriptionAlert, SubscriptionPlan } from "@/types";

export const PLAN_NAME: Record<PlanId, string> = { trial: "Free trial", basic: "Basic", standard: "Standard", premium: "Premium", enterprise: "Enterprise" };

export function planPrice(p: SubscriptionPlan, cycle: "Annual" | "Monthly") {
  const v = cycle === "Annual" ? p.priceAnnual : p.priceMonthly;
  if (v === null) return "Custom quote";
  if (v === 0) return "Free";
  return `${formatINR(v)} / ${cycle === "Annual" ? "year" : "month"}`;
}

export const limit = (n: number | null, unit = "") => (n === null ? "Unlimited" : `${n.toLocaleString("en-IN")}${unit}`);

export const ALERT_STYLE: Record<SubscriptionAlert["severity"], { icon: typeof Info; cls: string }> = {
  critical: { icon: CircleAlert, cls: "border-destructive/40 bg-destructive/5 text-destructive" },
  warning: { icon: TriangleAlert, cls: "border-warning/50 bg-warning/10 text-[color-mix(in_oklch,var(--warning)_55%,var(--foreground))]" },
  info: { icon: Info, cls: "border-info/40 bg-info/5 text-info" },
};

/** Activate / deactivate a school with a confirmed, audit-logged reason. Shared with the detail page. */
export function useSchoolStatusAction() {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const m = useMutation({
    mutationFn: (v: { id: string; status: "Active" | "Inactive"; reason: string }) => services.platform.setSchoolStatus(v.id, v.status, v.reason),
    onSuccess: (s) => {
      qc.invalidateQueries({ queryKey: ["platform"] });
      toast.success(`${s.name} is now ${s.status === "Inactive" ? "inactive" : "active"}`, { description: "Mock change, recorded in the platform audit log." });
    },
    onError: (e) => toast.error(e instanceof ServiceError ? e.message : "Could not update the school."),
  });
  const run = async (s: School) => {
    const activate = s.status === "Inactive";
    const { confirmed, reason } = await confirm({
      title: `${activate ? "Activate" : "Deactivate"} ${s.name}?`,
      description: activate
        ? "Users of this school will be able to sign in again."
        : "Everyone at this school will be signed out and unable to sign in until the workspace is reactivated. School data is kept.",
      confirmLabel: activate ? "Activate school" : "Deactivate school",
      tone: activate ? "default" : "destructive",
      requireReason: true,
    });
    if (confirmed && reason) m.mutate({ id: s.id, status: activate ? "Active" : "Inactive", reason });
  };
  return { run, pending: m.isPending };
}
