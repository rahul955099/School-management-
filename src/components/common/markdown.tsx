import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Minimal, safe Markdown renderer for AI responses: headings, bold, italics, inline code,
 * lists, tables and paragraphs. Builds React elements (no dangerouslySetInnerHTML), so model
 * output can never inject HTML or scripts.
 */
function inline(text: string, keyPrefix: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|_[^_]+_)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const tok = m[0];
    const k = `${keyPrefix}-${i++}`;
    if (tok.startsWith("**")) out.push(<strong key={k} className="font-semibold text-foreground">{tok.slice(2, -2)}</strong>);
    else if (tok.startsWith("`")) out.push(<code key={k} className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.85em]">{tok.slice(1, -1)}</code>);
    else out.push(<em key={k}>{tok.slice(1, -1)}</em>);
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Markdown({ content, className }: { content: string; className?: string }) {
  const lines = content.split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    const key = `b${i}`;
    if (!line.trim()) { i++; continue; }
    const h = /^(#{1,3})\s+(.*)$/.exec(line);
    if (h) {
      const level = h[1]!.length;
      const cls = level === 1 ? "text-lg font-bold" : level === 2 ? "text-base font-semibold" : "text-sm font-semibold";
      blocks.push(<p key={key} className={cn("font-display mt-3 first:mt-0", cls)}>{inline(h[2]!, key)}</p>);
      i++;
      continue;
    }
    if (line.trim().startsWith("|")) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i]!.trim().startsWith("|")) {
        const cells = lines[i]!.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
        if (!cells.every((c) => /^:?-+:?$/.test(c))) rows.push(cells);
        i++;
      }
      const [head, ...body] = rows;
      blocks.push(
        <div key={key} className="my-2 overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/60"><tr>{head?.map((c, k) => <th key={k} className="px-3 py-2 text-left font-semibold">{inline(c, `${key}h${k}`)}</th>)}</tr></thead>
            <tbody>{body.map((r, ri) => <tr key={ri} className="border-t">{r.map((c, k) => <td key={k} className="px-3 py-2">{inline(c, `${key}${ri}${k}`)}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (/^\s*([-*]|\d+\.)\s+/.test(line)) {
      const ordered = /^\s*\d+\./.test(line);
      const items: string[] = [];
      while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i]!)) {
        items.push(lines[i]!.replace(/^\s*([-*]|\d+\.)\s+/, ""));
        i++;
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]!) && !/^\s*([-*]|\d+\.)\s+/.test(lines[i]!)) { items[items.length - 1] += `\n${lines[i]!.trim()}`; i++; }
      }
      const Tag = ordered ? "ol" : "ul";
      blocks.push(
        <Tag key={key} className={cn("my-1.5 space-y-1 pl-5", ordered ? "list-decimal" : "list-disc")}>
          {items.map((it, k) => <li key={k} className="whitespace-pre-line pl-0.5">{inline(it, `${key}l${k}`)}</li>)}
        </Tag>,
      );
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i]!.trim() && !/^(#{1,3}\s|\s*([-*]|\d+\.)\s|\|)/.test(lines[i]!)) { para.push(lines[i]!); i++; }
    blocks.push(<p key={key} className="my-1.5 whitespace-pre-line">{inline(para.join("\n"), key)}</p>);
  }
  return <div className={cn("text-sm leading-relaxed text-foreground/90", className)}>{blocks}</div>;
}
