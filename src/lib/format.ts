import { format, formatDistanceToNow, isToday, isYesterday, parseISO } from "date-fns";

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const inrCompact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });
const num = new Intl.NumberFormat("en-IN");

/** ₹1,25,000 — Indian digit grouping. */
export const formatINR = (amount: number) => inr.format(amount);
/** ₹12.5L / ₹1.2Cr style compact amounts. */
export function formatINRCompact(amount: number) {
  if (Math.abs(amount) >= 1e7) return `₹${(amount / 1e7).toFixed(2)}Cr`;
  if (Math.abs(amount) >= 1e5) return `₹${(amount / 1e5).toFixed(1)}L`;
  if (Math.abs(amount) >= 1e3) return `₹${(amount / 1e3).toFixed(1)}K`;
  return `₹${inrCompact.format(amount)}`;
}
export const formatNumber = (n: number) => num.format(n);
export const formatPercent = (n: number, digits = 1) => `${n.toFixed(digits)}%`;

const toDate = (d: string | Date) => (typeof d === "string" ? parseISO(d) : d);

export const formatDate = (d: string | Date, pattern = "dd MMM yyyy") => format(toDate(d), pattern);
export const formatDateTime = (d: string | Date) => format(toDate(d), "dd MMM yyyy, h:mm a");
export const formatTime = (d: string | Date) => format(toDate(d), "h:mm a");
export const timeAgo = (d: string | Date) => formatDistanceToNow(toDate(d), { addSuffix: true });

export function formatChatTime(d: string | Date) {
  const date = toDate(d);
  if (isToday(date)) return format(date, "h:mm a");
  if (isYesterday(date)) return "Yesterday";
  return format(date, "dd MMM");
}

/** +91 98765 43210 */
export function formatPhone(phone: string) {
  const digits = phone.replace(/\D/g, "").slice(-10);
  if (digits.length !== 10) return phone;
  return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
}

export function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
