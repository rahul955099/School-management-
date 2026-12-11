import * as React from "react";
import { useLocation } from "react-router";
import { Sparkles, X } from "lucide-react";
import { Dialog, DialogTitle, SheetContent } from "@/components/ui/dialog";
import { hasAssistant } from "@/constants/roles";
import { usePortal } from "@/hooks";
import { AssistantChat } from "./assistant-chat";

/** Floating ✦ button that opens the assistant in a side panel from any page. */
export function FloatingAssistant() {
  const [open, setOpen] = React.useState(false);
  const { pathname } = useLocation();
  const portal = usePortal();
  if (!hasAssistant(portal)) return null;
  if (pathname.endsWith("/ai-assistant") || pathname.includes("/mock-tests/take")) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="brand-gradient fixed bottom-5 right-5 z-40 flex size-14 items-center justify-center rounded-full text-white shadow-glow transition hover:scale-105 focus-visible:ring-4 focus-visible:ring-ring/40 sm:bottom-6 sm:right-6"
        aria-label="Open AI Acharya assistant"
      >
        {open ? <X className="size-6" /> : <Sparkles className="size-6" />}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <SheetContent className="flex w-[min(100vw,460px)] flex-col p-0">
          <div className="brand-gradient flex items-center gap-3 px-5 py-4 pr-12 text-white">
            <span className="flex size-9 items-center justify-center rounded-xl bg-white/15"><Sparkles className="size-5" /></span>
            <div>
              <DialogTitle className="font-display text-base font-semibold">AI Acharya Assistant</DialogTitle>
              <p className="text-xs text-white/80">Ask about your school, classes and progress</p>
            </div>
          </div>
          <AssistantChat compact />
        </SheetContent>
      </Dialog>
    </>
  );
}
