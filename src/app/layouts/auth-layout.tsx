import * as React from "react";
import { Outlet } from "react-router";
import { BrainCircuit, ChartLine, ShieldCheck, Sparkles } from "lucide-react";
import { Logo } from "@/components/navigation/logo";
import { ThemeMenu } from "@/components/navigation/topbar";
import { DemoModeIndicator } from "@/components/common/demo-mode-indicator";
import { PageSkeleton } from "@/components/common/states";
import { TAGLINE } from "@/constants";
import { SchoolIllustration } from "@/features/authentication/school-illustration";

export function AuthLayout() {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <aside className="brand-gradient relative hidden overflow-hidden p-10 text-white lg:flex lg:flex-col">
        <div className="grid-pattern absolute inset-0" aria-hidden />
        <div className="absolute -right-24 -top-24 size-96 rounded-full bg-cyan-300/20 blur-3xl" aria-hidden />
        <div className="absolute -bottom-32 -left-20 size-96 rounded-full bg-fuchsia-400/20 blur-3xl" aria-hidden />
        <div className="relative flex items-center gap-2.5">
          <span className="flex size-10 items-center justify-center rounded-xl bg-white/15 backdrop-blur"><Sparkles className="size-5" /></span>
          <span className="font-display text-lg font-extrabold tracking-tight">AI ACHARYA</span>
        </div>
        <div className="relative mt-auto max-w-lg">
          <SchoolIllustration className="mb-8 w-full max-w-md" />
          <h2 className="font-display text-3xl font-bold leading-tight xl:text-4xl">Every learner seen.<br />Every decision informed.</h2>
          <p className="mt-3 text-base text-white/80">{TAGLINE} for students, parents, teachers and school leaders.</p>
          <ul className="mt-6 grid gap-3 text-sm text-white/90 sm:grid-cols-3">
            <li className="flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 backdrop-blur"><BrainCircuit className="size-4" /> Personalised AI</li>
            <li className="flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 backdrop-blur"><ChartLine className="size-4" /> Live insights</li>
            <li className="flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 backdrop-blur"><ShieldCheck className="size-4" /> Privacy first</li>
          </ul>
        </div>
      </aside>
      <main className="relative flex flex-col bg-background">
        <div className="flex items-center justify-between p-4 sm:p-6">
          <Logo className="lg:invisible" />
          <div className="flex items-center gap-2">
            <DemoModeIndicator />
            <ThemeMenu />
          </div>
        </div>
        <div className="flex flex-1 items-start justify-center px-4 pb-10 sm:items-center sm:px-6">
          <div className="w-full max-w-[460px] animate-slide-up">
            <React.Suspense fallback={<PageSkeleton stats={0} variant="table" />}>
              <Outlet />
            </React.Suspense>
          </div>
        </div>
        <p className="px-6 pb-5 text-center text-xs text-muted-foreground">© {new Date().getFullYear()} AI Acharya · Sample environment · <a className="underline-offset-2 hover:underline" href="mailto:support@aiacharya.example">Support</a></p>
      </main>
    </div>
  );
}
