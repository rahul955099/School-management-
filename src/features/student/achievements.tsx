import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Award, Download, Medal, Star, Trophy } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { EmptyState, PageSkeleton, QueryBoundary } from "@/components/common/states";
import { useUser } from "@/store/auth-store";
import { services } from "@/services";
import { formatDate } from "@/lib/format";
import { SCHOOL_NAME } from "@/constants";
import type { Achievement } from "@/types";
import { useStudentId } from "./helpers";

const CATS = ["All", "Academic", "Sports", "Cultural", "Leadership", "Olympiad"] as const;
const LEVEL_VARIANT = { School: "muted", District: "cyan", State: "violet", National: "default", International: "success" } as const;

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** Opens a printable certificate in a new window (the user saves it as PDF). */
export function downloadCertificate(a: Achievement, studentName: string) {
  const w = window.open("", "_blank", "width=1000,height=720");
  if (!w) {
    toast.error("Pop-up blocked", { description: "Allow pop-ups to download the certificate." });
    return;
  }
  w.document.write(`<!doctype html><html><head><title>Certificate - ${escapeHtml(a.title)}</title><style>
    @page{size:A4 landscape;margin:0}body{margin:0;font-family:Georgia,serif;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#f5f5fb}
    .c{width:900px;padding:56px;border:14px double #4f46e5;background:#fff;text-align:center;color:#1e1b4b}
    h1{font-size:44px;margin:8px 0;letter-spacing:2px}h2{font-size:32px;margin:12px 0;color:#4f46e5}p{font-size:17px;line-height:1.6}.s{font-size:12px;color:#64748b;margin-top:40px}
  </style></head><body><div class="c"><p style="letter-spacing:4px;font-size:13px">${escapeHtml(SCHOOL_NAME.toUpperCase())}</p><h1>Certificate of Achievement</h1><p>This certificate is proudly presented to</p>
  <h2>${escapeHtml(studentName)}</h2><p>for <strong>${escapeHtml(a.title)}</strong>${a.position ? ` — ${escapeHtml(a.position)}` : ""}<br/>${escapeHtml(a.level)} level · ${escapeHtml(a.category)} · ${escapeHtml(formatDate(a.date))}</p>
  <p class="s">Sample certificate generated from development data. Not an official document.</p></div><script>window.onload=()=>setTimeout(()=>window.print(),300)<${"/"}script></body></html>`);
  w.document.close();
  toast.success("Certificate opened", { description: "Use “Save as PDF” in the print dialog." });
}

export default function StudentAchievements() {
  const id = useStudentId();
  const user = useUser();
  const query = useQuery({ queryKey: ["achievements", id], queryFn: () => services.students.getAchievements(id) });
  const [cat, setCat] = React.useState<(typeof CATS)[number]>("All");
  const [year, setYear] = React.useState("all");
  return (
    <>
      <PageHeader title="Achievements" description="Awards, competitions and recognitions you've earned." />
      <QueryBoundary query={query} skeleton={<PageSkeleton variant="cards" />}>
        {(list) => {
          const years = [...new Set(list.map((a) => a.date.slice(0, 4)))].sort().reverse();
          const filtered = list.filter((a) => (cat === "All" || a.category === cat) && (year === "all" || a.date.startsWith(year)));
          return (
            <>
              <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
                <StatCard label="Total achievements" value={list.length} icon={Trophy} tone="indigo" />
                <StatCard label="Podium finishes" value={list.filter((a) => a.position && /1st|2nd|3rd|first|second|third|gold|silver|bronze|winner/i.test(a.position)).length} icon={Medal} tone="amber" />
                <StatCard label="State & above" value={list.filter((a) => ["State", "National", "International"].includes(a.level)).length} icon={Star} tone="violet" />
                <StatCard label="Certificates" value={list.filter((a) => a.hasCertificate).length} icon={Award} tone="emerald" />
              </div>
              <div className="mb-5 flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by category">
                  {CATS.map((c) => (
                    <Button key={c} size="sm" variant={cat === c ? "default" : "outline"} aria-pressed={cat === c} onClick={() => setCat(c)}>{c}</Button>
                  ))}
                </div>
                <Select aria-label="Year" value={year} onValueChange={setYear} options={[{ value: "all", label: "All years" }, ...years.map((y) => ({ value: y, label: y }))]} className="ml-auto" />
              </div>
              {filtered.length === 0 ? (
                <Card><EmptyState icon={Trophy} title="No achievements in this filter" description="Try a different category or year." /></Card>
              ) : (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {filtered.map((a) => (
                    <Card key={a.id} className="relative flex flex-col overflow-hidden p-5">
                      <div className="brand-gradient absolute inset-x-0 top-0 h-1" />
                      <div className="flex items-start gap-3">
                        <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Trophy className="size-5" /></div>
                        <div className="min-w-0 flex-1">
                          <p className="font-display font-semibold leading-snug">{a.title}</p>
                          <p className="text-xs text-muted-foreground">{formatDate(a.date)}</p>
                        </div>
                      </div>
                      <p className="mt-3 text-sm text-muted-foreground">{a.description}</p>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        <Badge variant="secondary">{a.category}</Badge>
                        <Badge variant={LEVEL_VARIANT[a.level]}>{a.level}</Badge>
                        {a.position && <Badge variant="warning">{a.position}</Badge>}
                      </div>
                      <div className="mt-auto pt-4">
                        {a.hasCertificate ? (
                          <Button variant="outline" size="sm" className="w-full" onClick={() => downloadCertificate(a, user?.name ?? "Student")}><Download /> Download certificate</Button>
                        ) : (
                          <p className="text-center text-xs text-muted-foreground">No certificate issued</p>
                        )}
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </>
          );
        }}
      </QueryBoundary>
    </>
  );
}
