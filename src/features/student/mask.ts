/** "+91 98•••••210": keeps the first two and last three digits of a 10-digit Indian mobile number. */
export function maskPhone(phone: string): string {
  const d = phone.replace(/\D/g, "").slice(-10);
  if (d.length < 6) return "•••";
  return `+91 ${d.slice(0, 2)}${"•".repeat(d.length - 5)}${d.slice(-3)}`;
}

/** "r•••@example.com": keeps the first character of the name and the domain. */
export function maskEmail(email: string): string {
  const [name, domain] = email.split("@");
  if (!name || !domain) return "•••";
  return `${name[0]}•••@${domain}`;
}
