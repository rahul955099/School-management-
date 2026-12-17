import * as React from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { useAuthStore } from "@/store/auth-store";
import { PORTAL_HOME, portalForRole } from "@/constants/roles";
import { can, type Permission } from "@/constants/permissions";
import type { Portal } from "@/types";

/**
 * Route guards shape the UI only. They are NOT authorization: the backend must enforce
 * authentication, role permissions and tenant isolation on every request.
 */
export function RequireAuth({ portal }: { portal: Portal }) {
  const session = useAuthStore((s) => s.session);
  const status = useAuthStore((s) => s.status);
  const checkExpiry = useAuthStore((s) => s.checkExpiry);
  const location = useLocation();

  React.useEffect(() => {
    const t = setInterval(() => checkExpiry(), 30_000);
    return () => clearInterval(t);
  }, [checkExpiry]);

  if (!session) {
    if (status === "expired") return <Navigate to="/session-expired" replace state={{ from: location.pathname }} />;
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  const userPortal = portalForRole(session.user.role);
  if (userPortal !== portal) return <Navigate to="/unauthorized" replace state={{ from: location.pathname, home: PORTAL_HOME[userPortal] }} />;
  return <Outlet />;
}

export function RequirePermission({ permission, children }: { permission: Permission; children: React.ReactNode }) {
  const role = useAuthStore((s) => s.session?.user.role);
  const location = useLocation();
  if (!can(role, permission)) return <Navigate to="/unauthorized" replace state={{ from: location.pathname, home: role ? PORTAL_HOME[portalForRole(role)] : "/login" }} />;
  return <>{children}</>;
}

/** Sends signed-in users away from the login screens to their portal. */
export function RedirectIfAuthenticated({ children }: { children: React.ReactNode }) {
  const session = useAuthStore((s) => s.session);
  if (session) return <Navigate to={PORTAL_HOME[portalForRole(session.user.role)]} replace />;
  return <>{children}</>;
}
