import { isRouteErrorResponse, Link, useRouteError } from "react-router";
import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Last-resort error boundary for route rendering errors (including failed lazy chunks). */
export function RouteError() {
  const error = useRouteError();
  const chunk = error instanceof Error && /dynamically imported module|Loading chunk/i.test(error.message);
  const message = isRouteErrorResponse(error) ? `${error.status} ${error.statusText}` : error instanceof Error ? error.message : "Unknown error";
  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <div className="max-w-md text-center">
        <span className="mx-auto mb-5 flex size-16 items-center justify-center rounded-2xl bg-destructive/10 text-destructive"><TriangleAlert className="size-8" /></span>
        <h1 className="font-display text-2xl font-bold">{chunk ? "A new version is available" : "Something went wrong"}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{chunk ? "Reload the page to get the latest version." : "An unexpected error occurred on this page. Our team has been notified in production builds."}</p>
        {import.meta.env.DEV && !chunk && <pre className="mt-4 max-h-40 overflow-auto rounded-lg bg-muted p-3 text-left text-xs">{message}</pre>}
        <div className="mt-6 flex justify-center gap-2">
          <Button onClick={() => window.location.reload()}>Reload</Button>
          <Button asChild variant="outline"><Link to="/">Go home</Link></Button>
        </div>
      </div>
    </div>
  );
}
