import * as React from "react";
import type { FieldErrors } from "react-hook-form";
import { Check, CircleAlert, Eye, EyeOff, X } from "lucide-react";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { COUNTRY_CODES } from "@/constants";
import { PASSWORD_RULES, passwordStrength } from "@/lib/validation";
import { cn } from "@/lib/utils";

interface FieldShellProps {
  id: string;
  label?: React.ReactNode;
  error?: string;
  hint?: React.ReactNode;
  required?: boolean;
  className?: string;
  labelAction?: React.ReactNode;
  children: React.ReactNode;
}

/** Label + control + hint/error, wired with ids for screen readers. */
export function FieldShell({ id, label, error, hint, required, className, labelAction, children }: FieldShellProps) {
  return (
    <div className={cn("space-y-1.5", className)}>
      {label && (
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={id}>
            {label}
            {required && <span className="ml-0.5 text-destructive" aria-hidden>*</span>}
          </Label>
          {labelAction}
        </div>
      )}
      {children}
      {error ? (
        <p id={`${id}-error`} className="flex items-center gap-1 text-xs font-medium text-destructive" role="alert">
          <CircleAlert className="size-3.5 shrink-0" aria-hidden /> {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

const describedBy = (id: string, error?: string, hint?: React.ReactNode) => (error ? `${id}-error` : hint ? `${id}-hint` : undefined);

type BaseFieldProps = { label?: React.ReactNode; error?: string; hint?: React.ReactNode; className?: string; labelAction?: React.ReactNode };

export const TextField = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement> & BaseFieldProps & { leading?: React.ReactNode }>(
  ({ label, error, hint, className, labelAction, id, required, leading, ...props }, ref) => {
    const auto = React.useId();
    const fid = id ?? auto;
    return (
      <FieldShell id={fid} label={label} error={error} hint={hint} required={required} className={className} labelAction={labelAction}>
        <div className="relative">
          {leading && <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground [&_svg]:size-4">{leading}</span>}
          <Input ref={ref} id={fid} aria-invalid={!!error} aria-required={required} aria-describedby={describedBy(fid, error, hint)} className={cn(leading && "pl-9")} {...props} />
        </div>
      </FieldShell>
    );
  },
);
TextField.displayName = "TextField";

export const TextAreaField = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement> & BaseFieldProps>(
  ({ label, error, hint, className, labelAction, id, required, ...props }, ref) => {
    const auto = React.useId();
    const fid = id ?? auto;
    return (
      <FieldShell id={fid} label={label} error={error} hint={hint} required={required} className={className} labelAction={labelAction}>
        <Textarea ref={ref} id={fid} aria-invalid={!!error} aria-required={required} aria-describedby={describedBy(fid, error, hint)} {...props} />
      </FieldShell>
    );
  },
);
TextAreaField.displayName = "TextAreaField";

export const SelectField = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement> & BaseFieldProps & { options: { value: string; label: string }[]; placeholder?: string }
>(({ label, error, hint, className, labelAction, id, required, options, placeholder, ...props }, ref) => {
  const auto = React.useId();
  const fid = id ?? auto;
  return (
    <FieldShell id={fid} label={label} error={error} hint={hint} required={required} className={className} labelAction={labelAction}>
      <NativeSelect ref={ref} id={fid} aria-invalid={!!error} aria-required={required} aria-describedby={describedBy(fid, error, hint)} {...props}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </NativeSelect>
    </FieldShell>
  );
});
SelectField.displayName = "SelectField";

export const PasswordField = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement> & BaseFieldProps & { showStrength?: boolean; strengthValue?: string }
>(({ label = "Password", error, hint, className, labelAction, id, required, showStrength, strengthValue = "", ...props }, ref) => {
  const auto = React.useId();
  const fid = id ?? auto;
  const [visible, setVisible] = React.useState(false);
  return (
    <FieldShell id={fid} label={label} error={error} hint={hint} required={required} className={className} labelAction={labelAction}>
      <div className="relative">
        <Input
          ref={ref}
          id={fid}
          type={visible ? "text" : "password"}
          aria-invalid={!!error}
          aria-required={required}
          aria-describedby={[describedBy(fid, error, hint), showStrength ? `${fid}-strength` : undefined].filter(Boolean).join(" ") || undefined}
          className="pr-11"
          autoCapitalize="none"
          spellCheck={false}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute right-1.5 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground"
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          aria-controls={fid}
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
      {showStrength && <PasswordStrength id={`${fid}-strength`} value={strengthValue} />}
    </FieldShell>
  );
});
PasswordField.displayName = "PasswordField";

export function PasswordStrength({ value, id }: { value: string; id?: string }) {
  const { score, label } = passwordStrength(value);
  const colors = ["bg-destructive", "bg-destructive", "bg-warning", "bg-info", "bg-success"];
  return (
    <div id={id} className="space-y-2 pt-1" aria-live="polite">
      <div className="flex items-center gap-2">
        <div className="grid flex-1 grid-cols-4 gap-1" aria-hidden>
          {[1, 2, 3, 4].map((i) => (
            <span key={i} className={cn("h-1.5 rounded-full transition-colors", value && score >= i ? colors[score] : "bg-muted")} />
          ))}
        </div>
        <span className="w-20 text-right text-xs font-medium text-muted-foreground">{value ? label : ""}</span>
      </div>
      <ul className="grid grid-cols-1 gap-1 text-xs sm:grid-cols-2">
        {PASSWORD_RULES.map((r) => {
          const ok = r.test(value);
          return (
            <li key={r.id} className={cn("flex items-center gap-1.5", ok ? "text-success" : "text-muted-foreground")}>
              {ok ? <Check className="size-3.5" aria-hidden /> : <X className="size-3.5" aria-hidden />}
              <span>{r.label}<span className="sr-only">{ok ? " — met" : " — not met"}</span></span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Country code + mobile number input. Digits only; length depends on the country (India: 10). */
export function PhoneField({
  label = "Mobile number",
  value,
  onChange,
  onBlur,
  error,
  hint,
  required,
  id,
  className,
  disabled,
}: BaseFieldProps & {
  value: { countryCode: string; number: string };
  onChange: (v: { countryCode: string; number: string }) => void;
  onBlur?: () => void;
  required?: boolean;
  id?: string;
  disabled?: boolean;
}) {
  const auto = React.useId();
  const fid = id ?? auto;
  const cc = COUNTRY_CODES.find((c) => c.code === value.countryCode) ?? COUNTRY_CODES[0];
  return (
    <FieldShell id={fid} label={label} error={error} hint={hint ?? `${cc.digits}-digit mobile number`} required={required} className={className}>
      <div className="flex gap-2">
        <NativeSelect
          aria-label="Country code"
          value={value.countryCode}
          disabled={disabled}
          onChange={(e) => onChange({ ...value, countryCode: e.target.value })}
          className="w-[6.5rem] shrink-0"
        >
          {COUNTRY_CODES.map((c) => (
            <option key={c.code} value={c.code}>{c.flag} {c.code}</option>
          ))}
        </NativeSelect>
        <Input
          id={fid}
          inputMode="numeric"
          autoComplete="tel-national"
          placeholder={cc.code === "+91" ? "98765 43210" : "Mobile number"}
          value={value.number}
          disabled={disabled}
          maxLength={cc.digits}
          onBlur={onBlur}
          onChange={(e) => onChange({ ...value, number: e.target.value.replace(/\D/g, "").slice(0, cc.digits) })}
          onPaste={(e) => {
            // Accept pasted "+91 98765-43210" by keeping the last N digits.
            e.preventDefault();
            const digits = e.clipboardData.getData("text").replace(/\D/g, "");
            onChange({ ...value, number: digits.slice(-cc.digits) });
          }}
          aria-invalid={!!error}
          aria-required={required}
          aria-describedby={describedBy(fid, error, hint ?? "x")}
        />
      </div>
    </FieldShell>
  );
}

/** Form-level error summary; each entry focuses its field. Appears after a failed submit. */
export function FormErrorSummary({ errors, labels, className }: { errors: FieldErrors; labels?: Record<string, string>; className?: string }) {
  const entries = Object.entries(errors).flatMap(([k, v]) => {
    if (!v) return [];
    if (typeof v.message === "string" && v.message) return [[k, v.message] as const];
    // nested (e.g. phone.number)
    return Object.entries(v as Record<string, { message?: string }>).filter(([, x]) => x && typeof x.message === "string").map(([kk, x]) => [`${k}.${kk}`, x.message!] as const);
  });
  if (!entries.length) return null;
  return (
    <div role="alert" className={cn("rounded-lg border border-destructive/30 bg-destructive/5 p-3.5", className)}>
      <p className="flex items-center gap-2 text-sm font-semibold text-destructive">
        <CircleAlert className="size-4" aria-hidden /> Please fix {entries.length} {entries.length === 1 ? "error" : "errors"} before continuing
      </p>
      <ul className="mt-2 list-disc space-y-0.5 pl-6 text-sm text-destructive/90">
        {entries.map(([k, msg]) => (
          <li key={k}>
            <button type="button" className="text-left underline-offset-2 hover:underline" onClick={() => (document.querySelector<HTMLElement>(`[name="${k}"]`) ?? document.getElementById(k))?.focus()}>
              {labels?.[k] ? `${labels[k]}: ` : ""}{msg}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
