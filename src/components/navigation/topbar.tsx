import * as React from "react";
import { Link, useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Bell, Check, ChevronDown, LogOut, Menu, Monitor, Moon, Search, Settings, Sun, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/misc";
import { Dialog, SheetContent, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { ROLES, PORTAL_LABEL, ACCOUNT_LINKS } from "@/constants/roles";
import { usePortal, useSelectedChild } from "@/hooks";
import { services } from "@/services";
import { useAuthStore, useUser } from "@/store/auth-store";
import { useUIStore, type Theme } from "@/store/ui-store";
import { Logo } from "./logo";
import { NavList } from "./sidebar";
import { NotificationCenter } from "./notification-center";
import { GlobalSearch } from "./global-search";
import { DemoModeIndicator } from "@/components/common/demo-mode-indicator";

export function ThemeMenu() {
  const theme = useUIStore((s) => s.theme);
  const setTheme = useUIStore((s) => s.setTheme);
  const opts: { v: Theme; label: string; icon: typeof Sun }[] = [
    { v: "light", label: "Light", icon: Sun },
    { v: "dark", label: "Dark", icon: Moon },
    { v: "system", label: "System", icon: Monitor },
  ];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Change theme">
          <Sun className="size-5 dark:hidden" />
          <Moon className="hidden size-5 dark:block" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        <DropdownMenuLabel>Theme</DropdownMenuLabel>
        {opts.map((o) => (
          <DropdownMenuItem key={o.v} onSelect={() => setTheme(o.v)}>
            <o.icon /> {o.label}
            {theme === o.v && <Check className="ml-auto text-primary!" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function useLogout() {
  const clear = useAuthStore((s) => s.clear);
  const qc = useQueryClient();
  const navigate = useNavigate();
  return async () => {
    await services.auth.logout().catch(() => undefined);
    clear("logout");
    qc.clear();
    navigate("/login", { replace: true });
    toast.success("You have been signed out", { description: "Your session on this device has ended." });
  };
}

export function LogoutDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const logout = useLogout();
  const [busy, setBusy] = React.useState(false);
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <div className="flex gap-4">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"><LogOut className="size-5" /></span>
          <div>
            <AlertDialogTitle>Sign out of School Management System?</AlertDialogTitle>
            <AlertDialogDescription>You'll need to sign in again to access your portal. Unsaved changes on this page will be lost.</AlertDialogDescription>
          </div>
        </div>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <AlertDialogCancel disabled={busy}>Stay signed in</AlertDialogCancel>
          <Button loading={busy} onClick={async () => { setBusy(true); await logout(); setBusy(false); onOpenChange(false); }}>
            <LogOut /> Sign out
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function ProfileMenu() {
  const user = useUser()!;
  const portal = usePortal();
  const [logoutOpen, setLogoutOpen] = React.useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" className="flex items-center gap-2.5 rounded-full p-1 pr-2 transition hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">
            <span className="sr-only">Open profile menu: </span>
            <Avatar name={user.name} src={user.avatarUrl} size="sm" />
            <span className="hidden text-left leading-tight xl:block">
              <span className="block max-w-36 truncate text-sm font-semibold">{user.name}</span>
              <span className="block text-[11px] text-muted-foreground">{ROLES[user.role].label}</span>
            </span>
            <ChevronDown className="hidden size-4 text-muted-foreground xl:block" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <div className="flex items-center gap-3 px-2.5 py-2">
            <Avatar name={user.name} src={user.avatarUrl} />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{user.name}</p>
              <p className="truncate text-xs text-muted-foreground">{user.email}</p>
            </div>
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild><Link to={ACCOUNT_LINKS[portal].profile}><UserRound /> My profile</Link></DropdownMenuItem>
          <DropdownMenuItem asChild><Link to={ACCOUNT_LINKS[portal].notifications}><Bell /> Notifications</Link></DropdownMenuItem>
          <DropdownMenuItem asChild><Link to={ACCOUNT_LINKS[portal].settings}><Settings /> Settings</Link></DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem destructive onSelect={() => setLogoutOpen(true)}><LogOut /> Sign out</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <LogoutDialog open={logoutOpen} onOpenChange={setLogoutOpen} />
    </>
  );
}

function ChildSwitcher() {
  const { children, child, setSelected } = useSelectedChild();
  if (children.length < 2 || !child) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="flex items-center gap-2 rounded-full border bg-card py-1 pl-1 pr-3 text-sm shadow-xs hover:bg-accent">
          <span className="sr-only">Switch child. Now viewing {child.name}: </span>
          <Avatar name={child.name} size="xs" />
          <span className="hidden font-medium sm:inline">{child.name.split(" ")[0]}</span>
          <span className="hidden text-xs text-muted-foreground sm:inline">{child.grade}-{child.section}</span>
          <ChevronDown className="size-3.5 text-muted-foreground" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>Linked children</DropdownMenuLabel>
        {children.map((c) => (
          <DropdownMenuItem key={c.id} onSelect={() => { setSelected(c.id); toast.success(`Now viewing ${c.name}`); }}>
            <Avatar name={c.name} size="xs" />
            <span className="flex-1">
              <span className="block font-medium text-foreground">{c.name}</span>
              <span className="block text-xs">Grade {c.grade}-{c.section} · Roll {c.rollNo}</span>
            </span>
            {c.id === child.id && <Check className="text-primary!" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function Topbar() {
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [navOpen, setNavOpen] = React.useState(false);
  const portal = usePortal();
  React.useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setSearchOpen(true); }
      if (e.key === "/" && !(e.target as HTMLElement).closest("input,textarea,select,[contenteditable]")) { e.preventDefault(); setSearchOpen(true); }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b bg-background/80 px-3 backdrop-blur-md sm:gap-3 sm:px-6">
      <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setNavOpen(true)} aria-label="Open navigation menu">
        <Menu className="size-5" />
      </Button>
      <Link to={`/${portal}`} className="lg:hidden" aria-label="Home"><Logo subtitle={false} className="[&>span:last-child]:hidden sm:[&>span:last-child]:block" /></Link>
      <button
        type="button"
        onClick={() => setSearchOpen(true)}
        className="ml-auto flex h-10 min-w-0 shrink-0 items-center gap-2 rounded-lg border bg-card px-3 text-sm text-muted-foreground shadow-xs transition hover:bg-accent sm:ml-0 sm:max-w-72 sm:flex-1 sm:shrink lg:max-w-96"
        aria-keyshortcuts="Control+K /"
      >
        <span className="sr-only sm:hidden">Search</span>
        <Search className="size-4 shrink-0" />
        <span className="hidden truncate sm:inline">Search anything…</span>
        <kbd className="ml-auto hidden shrink-0 rounded border bg-muted px-1.5 text-[10px] font-medium lg:inline">Ctrl K</kbd>
      </button>
      <div className="flex shrink-0 items-center gap-1 sm:ml-auto sm:gap-2">
        <DemoModeIndicator />
        {portal === "parent" && <ChildSwitcher />}
        <ThemeMenu />
        <NotificationCenter />
        <ProfileMenu />
      </div>
      <GlobalSearch open={searchOpen} onOpenChange={setSearchOpen} />
      <Dialog open={navOpen} onOpenChange={setNavOpen}>
        <SheetContent side="left" className="w-[min(86vw,300px)]">
          <DialogTitle className="sr-only">Navigation</DialogTitle>
          <div className="flex h-16 items-center border-b px-4"><Logo /></div>
          <p className="mx-3 mt-3 rounded-lg bg-muted/60 px-3 py-2 text-xs font-medium text-muted-foreground">{PORTAL_LABEL[portal]}</p>
          <NavList onNavigate={() => setNavOpen(false)} />
        </SheetContent>
      </Dialog>
    </header>
  );
}
