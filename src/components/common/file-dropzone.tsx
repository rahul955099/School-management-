import * as React from "react";
import { FileText, Image as ImageIcon, Upload, X } from "lucide-react";
import { ALLOWED_DOC_EXTENSIONS, MAX_UPLOAD_MB } from "@/constants";
import { formatFileSize } from "@/lib/format";
import { validateFile } from "@/lib/validation";
import { cn, uid } from "@/lib/utils";
import type { Attachment } from "@/types";

/**
 * Drag-and-drop file picker with client-side extension/size validation.
 * Files stay in the browser in Phase 1 (only metadata is sent to mock services).
 * The server must re-validate type (magic bytes), size and scan for malware.
 */
export function FileDropzone({
  value,
  onChange,
  accept = ALLOWED_DOC_EXTENSIONS,
  maxMb = MAX_UPLOAD_MB,
  maxFiles = 5,
  label = "Drop files here or click to browse",
  error,
  id,
}: {
  value: Attachment[];
  onChange: (files: Attachment[]) => void;
  accept?: string[];
  maxMb?: number;
  maxFiles?: number;
  label?: string;
  error?: string;
  id?: string;
}) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [drag, setDrag] = React.useState(false);
  const [localError, setLocalError] = React.useState<string | null>(null);

  const add = (list: FileList | null) => {
    if (!list) return;
    const next = [...value];
    const errors: string[] = [];
    for (const f of Array.from(list)) {
      const err = validateFile(f, accept, maxMb);
      if (err) { errors.push(`${f.name}: ${err}`); continue; }
      if (next.length >= maxFiles) { errors.push(`You can attach up to ${maxFiles} files.`); break; }
      next.push({ id: uid("file"), name: f.name, size: f.size, type: f.type || "application/octet-stream", url: URL.createObjectURL(f) });
    }
    setLocalError(errors[0] ?? null);
    onChange(next);
  };

  const shownError = localError ?? error;
  return (
    <div className="space-y-2">
      <button
        type="button"
        id={id}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}
        aria-describedby={id ? [`${id}-help`, shownError && `${id}-error`].filter(Boolean).join(" ") : undefined}
        className={cn(
          "flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-7 text-center transition",
          drag ? "border-primary bg-primary/5" : "border-input hover:border-primary/50 hover:bg-accent/40",
          shownError && "border-destructive/60",
        )}
      >
        <span className="flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Upload className="size-5" />
        </span>
        <span className="text-sm font-medium">{label}</span>
        <span id={id ? `${id}-help` : undefined} className="text-xs text-muted-foreground">
          {accept.map((a) => a.toUpperCase()).join(", ")} · up to {maxMb} MB each · max {maxFiles} files
        </span>
      </button>
      <input ref={inputRef} type="file" multiple={maxFiles > 1} className="sr-only" tabIndex={-1} accept={accept.map((a) => `.${a}`).join(",")} onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
      {shownError && <p id={id ? `${id}-error` : undefined} className="text-xs font-medium text-destructive" role="alert">{shownError}</p>}
      {value.length > 0 && (
        <ul className="space-y-2">
          {value.map((f) => (
            <li key={f.id} className="flex items-center gap-3 rounded-lg border bg-muted/30 px-3 py-2">
              {f.type.startsWith("image/") ? <ImageIcon className="size-4 text-cyan" /> : <FileText className="size-4 text-primary" />}
              <span className="min-w-0 flex-1 truncate text-sm">{f.name}</span>
              <span className="text-xs text-muted-foreground">{formatFileSize(f.size)}</span>
              <button type="button" onClick={() => onChange(value.filter((x) => x.id !== f.id))} className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={`Remove ${f.name}`}>
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
