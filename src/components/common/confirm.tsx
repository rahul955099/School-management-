import * as React from "react";
import { TriangleAlert, ShieldAlert } from "lucide-react";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface ConfirmOptions {
  title: string;
  description?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "default" | "destructive";
  /** User must type this exact text to enable the confirm button (for irreversible actions). */
  requireText?: string;
  /** Ask for a reason (stored in the audit trail). */
  requireReason?: boolean;
}
type Resolver = (v: { confirmed: boolean; reason?: string }) => void;

const ConfirmContext = React.createContext<((o: ConfirmOptions) => Promise<{ confirmed: boolean; reason?: string }>) | null>(null);

/** Promise-based confirmation dialogs for sensitive actions. Never uses window.confirm(). */
export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [opts, setOpts] = React.useState<ConfirmOptions | null>(null);
  const [typed, setTyped] = React.useState("");
  const [reason, setReason] = React.useState("");
  const resolver = React.useRef<Resolver | null>(null);

  const confirm = React.useCallback((o: ConfirmOptions) => {
    setOpts(o);
    setTyped("");
    setReason("");
    return new Promise<{ confirmed: boolean; reason?: string }>((resolve) => (resolver.current = resolve));
  }, []);

  const close = (confirmed: boolean) => {
    resolver.current?.({ confirmed, reason: reason.trim() || undefined });
    resolver.current = null;
    setOpts(null);
  };

  const blocked = (opts?.requireText && typed !== opts.requireText) || (opts?.requireReason && reason.trim().length < 5);
  const destructive = opts?.tone === "destructive";

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <AlertDialog open={!!opts} onOpenChange={(o) => !o && close(false)}>
        <AlertDialogContent>
          {opts && (
            <>
              <div className="flex gap-4">
                <div className={destructive ? "flex size-11 shrink-0 items-center justify-center rounded-full bg-destructive/10 text-destructive" : "flex size-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"}>
                  {destructive ? <TriangleAlert className="size-5" /> : <ShieldAlert className="size-5" />}
                </div>
                <div className="min-w-0 flex-1">
                  <AlertDialogTitle>{opts.title}</AlertDialogTitle>
                  {opts.description && <AlertDialogDescription asChild><div>{opts.description}</div></AlertDialogDescription>}
                </div>
              </div>
              {opts.requireReason && (
                <div className="mt-4 space-y-1.5">
                  <Label htmlFor="confirm-reason">Reason (recorded in audit log)</Label>
                  <Textarea id="confirm-reason" value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-20" placeholder="Explain why this change is needed…" />
                </div>
              )}
              {opts.requireText && (
                <div className="mt-4 space-y-1.5">
                  <Label htmlFor="confirm-text">
                    Type <span className="font-mono font-semibold text-foreground">{opts.requireText}</span> to confirm
                  </Label>
                  <Input id="confirm-text" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
                </div>
              )}
              <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <AlertDialogCancel>{opts.cancelLabel ?? "Cancel"}</AlertDialogCancel>
                <Button variant={destructive ? "destructive" : "default"} disabled={!!blocked} onClick={() => close(true)}>
                  {opts.confirmLabel ?? "Confirm"}
                </Button>
              </div>
            </>
          )}
        </AlertDialogContent>
      </AlertDialog>
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const ctx = React.useContext(ConfirmContext);
  if (!ctx) throw new Error("useConfirm must be used inside ConfirmProvider");
  return ctx;
}
