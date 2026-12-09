import * as React from "react";
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/misc";
import { ConfirmProvider } from "@/components/common/confirm";
import { ServiceError } from "@/services";
import { useAuthStore } from "@/store/auth-store";
import { applyTheme, useUIStore } from "@/store/ui-store";

function onSessionError(error: unknown) {
  if (error instanceof ServiceError && error.code === "SESSION_EXPIRED") useAuthStore.getState().clear("expired");
}

const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: onSessionError }),
  mutationCache: new MutationCache({ onError: onSessionError }),
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      refetchOnWindowFocus: false,
      retry: (count, err) => !(err instanceof ServiceError && ["FORBIDDEN", "NOT_FOUND", "SESSION_EXPIRED"].includes(err.code)) && count < 1,
    },
  },
});

function ThemeSync() {
  const theme = useUIStore((s) => s.theme);
  React.useEffect(() => {
    applyTheme(theme);
    if (theme !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const on = () => applyTheme("system");
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [theme]);
  return null;
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const theme = useUIStore((s) => s.theme);
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={300}>
        <ConfirmProvider>
          <ThemeSync />
          {children}
          <Toaster richColors closeButton position="top-right" theme={theme} toastOptions={{ className: "font-sans" }} />
        </ConfirmProvider>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export { queryClient };
