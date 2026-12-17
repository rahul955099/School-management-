import { useSearchParams } from "react-router";
import { Sparkles } from "lucide-react";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/common/page-header";
import { usePortal } from "@/hooks";
import { AssistantChat } from "./assistant-chat";

import type { Portal } from "@/types";

// The platform and driver portals do not route to this page in Phase 2; their entries keep the map total.
const COPY: Record<Portal, { title: string; description: string }> = {
  student: { title: "Study Assistant (Demo)", description: "Ask doubts, get concepts explained, generate practice questions, summarise chapters and build revision plans." },
  parent: { title: "Assistant (Demo)", description: "Get plain-language summaries of your child's progress, attendance, fees and school schedule." },
  teacher: { title: "Teaching Assistant (Demo)", description: "Plan lessons, generate questions and review student insights." },
  admin: { title: "Insights Assistant (Demo)", description: "Ask about school-wide statistics, finances, attendance and operations. Answers respect your role's permissions." },
  platform: { title: "Assistant (Demo)", description: "Not available in the platform portal." },
  driver: { title: "Assistant (Demo)", description: "Not available in the driver portal." },
};

export default function AIAssistantPage() {
  const portal = usePortal();
  const c = COPY[portal];
  const [params] = useSearchParams();
  const q = params.get("q")?.slice(0, 500) ?? undefined;
  return (
    <div className="flex h-[calc(100dvh-8.5rem)] min-h-[560px] flex-col">
      <PageHeader title={<span className="flex items-center gap-2"><Sparkles className="size-6 text-primary" /> {c.title}</span>} description={c.description} className="mb-4" />
      <Card className="flex min-h-0 flex-1 overflow-hidden">
        <AssistantChat key={q ?? "default"} title={c.title} initialPrompt={q} />
      </Card>
    </div>
  );
}
