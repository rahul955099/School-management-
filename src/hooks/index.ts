import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useNavigate } from "react-router";
import { services } from "@/services";
import { useUser } from "@/store/auth-store";
import { useUIStore } from "@/store/ui-store";
import { portalForRole } from "@/constants/roles";
import { can, type Permission } from "@/constants/permissions";
import type { Portal } from "@/types";

export function useDebounce<T>(value: T, ms = 250) {
  const [v, setV] = React.useState(value);
  React.useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function useMediaQuery(q: string) {
  const [m, setM] = React.useState(() => window.matchMedia(q).matches);
  React.useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [q]);
  return m;
}

export function usePortal(): Portal {
  const user = useUser();
  return user ? portalForRole(user.role) : "student";
}

export function useCan() {
  const user = useUser();
  return React.useCallback((p: Permission) => can(user?.role, p), [user?.role]);
}

export const notificationsKey = (userId?: string) => ["notifications", userId] as const;

/** Notifications list + live subscription (toasts for new items). */
export function useNotifications() {
  const user = useUser();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const query = useQuery({ queryKey: notificationsKey(user?.id), queryFn: () => services.notifications.list(user!), enabled: !!user });
  React.useEffect(() => {
    if (!user) return;
    return services.notifications.subscribe(user, (n) => {
      qc.invalidateQueries({ queryKey: notificationsKey(user.id) });
      toast(n.title, { description: n.body, action: n.link ? { label: "View", onClick: () => navigate(n.link!) } : undefined });
    });
  }, [user, qc, navigate]);
  const markRead = useMutation({
    mutationFn: (ids: string[]) => services.notifications.markRead(user!, ids),
    onSuccess: () => qc.invalidateQueries({ queryKey: notificationsKey(user?.id) }),
  });
  const markAll = useMutation({
    mutationFn: () => services.notifications.markAllRead(user!),
    onSuccess: () => { qc.invalidateQueries({ queryKey: notificationsKey(user?.id) }); toast.success("All notifications marked as read"); },
  });
  const remove = useMutation({
    mutationFn: (id: string) => services.notifications.remove(user!, id),
    onSuccess: () => qc.invalidateQueries({ queryKey: notificationsKey(user?.id) }),
  });
  const unread = (query.data ?? []).filter((n) => !n.read).length;
  return { query, unread, markRead, markAll, remove };
}

export function useUnreadMessages() {
  const user = useUser();
  const q = useQuery({ queryKey: ["conversations", user?.id], queryFn: () => services.communication.listConversations(user!), enabled: !!user });
  return (q.data ?? []).reduce((a, c) => a + c.unread, 0);
}

/** Parent portal: the currently selected child (defaults to the first linked child). */
export function useSelectedChild() {
  const user = useUser();
  const selected = useUIStore((s) => s.selectedChildId);
  const setSelected = useUIStore((s) => s.setSelectedChild);
  const children = useQuery({ queryKey: ["children", user?.id], queryFn: () => services.students.getChildren(user!), enabled: !!user && portalForRole(user.role) === "parent" });
  const list = children.data ?? [];
  const child = list.find((c) => c.id === selected) ?? list[0];
  return { children: list, child, childId: child?.id, setSelected, isLoading: children.isPending };
}
