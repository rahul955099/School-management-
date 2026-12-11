import { NavLink } from "react-router";
import { ChevronsLeft, ChevronsRight, LifeBuoy, Sparkles } from "lucide-react";
import { NAVIGATION, type NavItem } from "@/constants/navigation";
import { can } from "@/constants/permissions";
import { PORTAL_LABEL, hasAssistant } from "@/constants/roles";
import { useUnreadMessages, useNotifications, usePortal } from "@/hooks";
import { useUser } from "@/store/auth-store";
import { useUIStore } from "@/store/ui-store";
import { Tooltip } from "@/components/ui/misc";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";

export function useNavGroups() {
  const portal = usePortal();
  const user = useUser();
  return NAVIGATION[portal]
    .map((g) => ({ ...g, items: g.items.filter((i) => !i.permission || can(user?.role, i.permission)) }))
    .filter((g) => g.items.length);
}

function NavBadge({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  const { unread } = useNotifications();
  const messages = useUnreadMessages();
  const n = item.badgeKey === "notifications" ? unread : item.badgeKey === "messages" ? messages : 0;
  if (!n) return null;
  return collapsed ? (
    <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-destructive ring-2 ring-sidebar" aria-label={`${n} unread`} />
  ) : (
    <span className="ml-auto rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-semibold leading-none text-primary-foreground">{n > 99 ? "99+" : n}<span className="sr-only"> unread</span></span>
  );
}

export function NavList({ collapsed = false, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const groups = useNavGroups();
  return (
    <nav aria-label="Main navigation" className="scrollbar-thin flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {groups.map((g, gi) => (
        <div key={gi}>
          {g.label && !collapsed && <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{g.label}</p>}
          {g.label && collapsed && <div className="mx-auto mb-2 h-px w-6 bg-sidebar-border" />}
          <ul className="space-y-0.5">
            {g.items.map((item) => {
              const link = (
                <NavLink
                  to={item.to}
                  end={item.end}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cn(
                      "group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                      collapsed && "justify-center px-0",
                      isActive ? "bg-primary/10 text-primary" : "text-sidebar-foreground hover:bg-accent hover:text-accent-foreground",
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && <span className="absolute inset-y-1.5 left-0 w-[3px] rounded-r-full bg-primary" aria-hidden />}
                      <item.icon className={cn("size-[18px] shrink-0", isActive ? "text-primary" : "text-muted-foreground group-hover:text-foreground")} aria-hidden />
                      {collapsed ? <span className="sr-only">{item.label}</span> : <span className="truncate">{item.label}</span>}
                      <NavBadge item={item} collapsed={collapsed} />
                    </>
                  )}
                </NavLink>
              );
              return <li key={item.to}>{collapsed ? <Tooltip content={item.label} side="right">{link}</Tooltip> : link}</li>;
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function Sidebar() {
  const collapsed = useUIStore((s) => s.sidebarCollapsed);
  const toggle = useUIStore((s) => s.toggleSidebar);
  const portal = usePortal();
  return (
    <aside className={cn("sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-200 lg:flex", collapsed ? "w-[72px]" : "w-64")}>
      <div className={cn("flex h-16 items-center border-b border-sidebar-border px-4", collapsed && "justify-center px-0")}>
        <Logo collapsed={collapsed} />
      </div>
      {!collapsed && (
        <div className="mx-3 mt-3 rounded-lg bg-muted/60 px-3 py-2 text-xs font-medium text-muted-foreground">{PORTAL_LABEL[portal]}</div>
      )}
      <NavList collapsed={collapsed} />
      <div className="space-y-2 border-t border-sidebar-border p-3">
        {!collapsed && hasAssistant(portal) && (
          <div className="relative overflow-hidden rounded-xl brand-gradient p-3.5 text-white">
            <div className="grid-pattern absolute inset-0 opacity-60" aria-hidden />
            <div className="relative">
              <Sparkles className="mb-1.5 size-4" aria-hidden />
              <p className="text-sm font-semibold">AI Acharya Assistant</p>
              <p className="mt-0.5 text-xs text-white/80">Press the ✦ button any time for help.</p>
            </div>
          </div>
        )}
        <div className={cn("flex items-center gap-1", collapsed && "flex-col")}>
          <Tooltip content="Help & support" side="right">
            <a href="mailto:support@aiacharya.example" className="flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground" aria-label="Help and support">
              <LifeBuoy className="size-[18px]" />
            </a>
          </Tooltip>
          <button type="button" onClick={toggle} className="ml-auto flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!collapsed}>
            {collapsed ? <ChevronsRight className="size-[18px]" /> : <ChevronsLeft className="size-[18px]" />}
          </button>
        </div>
      </div>
    </aside>
  );
}
