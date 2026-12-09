import * as React from "react";
import { Outlet, useLocation } from "react-router";
import { Sidebar } from "@/components/navigation/sidebar";
import { Topbar } from "@/components/navigation/topbar";
import { Breadcrumbs } from "@/components/navigation/breadcrumbs";
import { FloatingAssistant } from "@/features/ai-assistant/floating-assistant";
import { PageSkeleton } from "@/components/common/states";
import { USE_MOCK_API } from "@/services";

export function PortalLayout() {
  const { pathname } = useLocation();
  const mainRef = React.useRef<HTMLElement>(null);
  React.useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pathname]);
  return (
    <div className="flex min-h-dvh bg-background">
      <a href="#main" className="sr-only z-50 rounded-md bg-primary px-3 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        Skip to main content
      </a>
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        {USE_MOCK_API && (
          <div className="border-b border-dashed border-warning/50 bg-warning/10 px-4 py-1.5 text-center text-[11px] font-medium text-[color-mix(in_oklch,var(--warning)_45%,var(--foreground))]">
            Development build · mock services and sample data · sign-in is simulated and not secure
          </div>
        )}
        <main id="main" ref={mainRef} tabIndex={-1} className="brand-gradient-soft mx-auto w-full max-w-[1500px] flex-1 px-4 pt-6 pb-24 outline-none sm:px-6 lg:px-8">
          <Breadcrumbs />
          <React.Suspense fallback={<PageSkeleton />}>
            <div key={pathname} className="animate-fade-in">
              <Outlet />
            </div>
          </React.Suspense>
        </main>
      </div>
      <FloatingAssistant />
    </div>
  );
}
