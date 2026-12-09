import { Link, useLocation } from "react-router";
import { ChevronRight, House } from "lucide-react";
import { NAVIGATION } from "@/constants/navigation";
import { PORTAL_HOME } from "@/constants/roles";
import { usePortal } from "@/hooks";

const EXTRA: Record<string, string> = { take: "Take test", result: "Result", new: "New" };

export function Breadcrumbs() {
  const { pathname } = useLocation();
  const portal = usePortal();
  const items = NAVIGATION[portal].flatMap((g) => g.items);
  const parts = pathname.split("/").filter(Boolean);
  const crumbs = parts.slice(1).map((seg, i) => {
    const to = "/" + parts.slice(0, i + 2).join("/");
    const nav = items.find((it) => it.to === to);
    const label = nav?.label ?? EXTRA[seg] ?? (/^[a-z]+_/.test(seg) || seg.length > 14 ? "Details" : seg.replace(/-/g, " ").replace(/^\w/, (c) => c.toUpperCase()));
    return { to, label };
  });
  if (!crumbs.length) return null;
  return (
    <nav aria-label="Breadcrumb" className="mb-4">
      <ol className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
        <li>
          <Link to={PORTAL_HOME[portal]} className="flex items-center gap-1 hover:text-foreground">
            <House className="size-3.5" aria-hidden /> <span>Home</span>
          </Link>
        </li>
        {crumbs.map((c, i) => (
          <li key={c.to} className="flex items-center gap-1">
            <ChevronRight className="size-3.5" aria-hidden />
            {i === crumbs.length - 1 ? <span aria-current="page" className="font-medium text-foreground">{c.label}</span> : <Link to={c.to} className="hover:text-foreground">{c.label}</Link>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
