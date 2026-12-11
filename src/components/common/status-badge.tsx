import { Badge, type BadgeVariant } from "@/components/ui/badge";

const MAP: Record<string, BadgeVariant> = {
  // generic
  Active: "success", Inactive: "muted", "On Leave": "warning", Locked: "destructive", Invited: "info", Alumni: "violet", Transferred: "muted",
  // assignments
  Pending: "warning", Submitted: "info", Graded: "success", Overdue: "destructive", Completed: "success",
  // exams
  Scheduled: "info", Ongoing: "violet", "Results Published": "success", Draft: "muted", Upcoming: "info",
  // fees
  Paid: "success", "Partially Paid": "warning", Waived: "muted",
  // attendance
  Present: "success", Absent: "destructive", Late: "warning", "Half Day": "cyan", "Medical Leave": "violet", Holiday: "muted",
  // admissions
  "Under Review": "info", "Documents Pending": "warning", Approved: "success", Rejected: "destructive", Enrolled: "violet",
  // meetings & leave
  Requested: "warning", Confirmed: "success", Declined: "destructive",
  // inventory / transport / library
  Good: "success", "Needs Repair": "warning", Damaged: "destructive", Maintenance: "warning", "On Duty": "success", "Off Duty": "muted",
  Issued: "info", Returned: "success", Reserved: "violet",
  // risk
  High: "destructive", Medium: "warning", Low: "success", Closed: "muted",
  // platform: schools, subscriptions, registrations, support
  Trial: "cyan", Trialing: "cyan", "Grace period": "warning", Expired: "destructive", "Pending review": "warning", "Needs information": "info",
  Open: "info", "In progress": "info", "Waiting on school": "muted", Resolved: "success", Urgent: "destructive",
  // driver: trips, boarding, verification
  "Not started": "muted", Paused: "warning", Cancelled: "muted", Waiting: "muted", "Picked up": "info", "Dropped off": "success",
  Verified: "success", "Not verified": "muted", Failed: "destructive", "Awaiting approval": "warning",
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <Badge variant={MAP[status] ?? "secondary"} dot className={className}>
      {status}
    </Badge>
  );
}
