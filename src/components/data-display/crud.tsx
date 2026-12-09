import * as React from "react";
import { Controller, useForm, type FieldValues, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/misc";
import { Label } from "@/components/ui/label";
import { FormErrorSummary, SelectField, TextAreaField, TextField } from "@/components/forms";
import { useConfirm } from "@/components/common/confirm";
import { ErrorState } from "@/components/common/states";
import { KeyValue } from "@/components/common/misc";
import type { CollectionService } from "@/services";
import type { ExportColumn } from "@/lib/export";
import { cn } from "@/lib/utils";
import { DataTable, type Column, type FilterDef } from "./data-table";

export type FieldType = "text" | "email" | "number" | "date" | "time" | "select" | "textarea" | "phone" | "switch";
export interface FieldConfig {
  name: string;
  label: string;
  type?: FieldType;
  options?: { value: string; label: string }[];
  placeholder?: string;
  hint?: string;
  span?: 1 | 2;
  required?: boolean;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
}

/** Generic form dialog: renders fields from config and validates with a Zod schema. */
export function EntityFormDialog<V extends FieldValues>({
  open,
  onOpenChange,
  title,
  description,
  fields,
  schema,
  defaultValues,
  onSubmit,
  submitLabel = "Save",
  size = "lg",
  children,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string;
  fields: FieldConfig[];
  schema: z.ZodType<V>;
  defaultValues: V;
  onSubmit: (values: V) => Promise<unknown>;
  submitLabel?: string;
  size?: "md" | "lg" | "xl";
  children?: React.ReactNode;
}) {
  const form = useForm<V>({ resolver: zodResolver(schema as never) as unknown as Resolver<V>, defaultValues: defaultValues as never, mode: "onTouched" });
  const { register, handleSubmit, formState, reset, control } = form;
  React.useEffect(() => {
    if (open) reset(defaultValues as never);
  }, [open, defaultValues, reset]);

  const labels = Object.fromEntries(fields.map((f) => [f.name, f.label]));
  const err = (name: string) => (formState.errors as Record<string, { message?: string } | undefined>)[name]?.message;

  return (
    <Dialog open={open} onOpenChange={(o) => !formState.isSubmitting && onOpenChange(o)}>
      <DialogContent size={size}>
        <form onSubmit={handleSubmit(async (v) => { await onSubmit(v); })} noValidate className="flex min-h-0 flex-1 flex-col">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
          <DialogBody>
            {formState.submitCount > 0 && <FormErrorSummary errors={formState.errors} labels={labels} className="mb-4" />}
            <div className="grid gap-4 sm:grid-cols-2">
              {fields.map((f) => {
                const common = { label: f.label, error: err(f.name), hint: f.hint, required: f.required, placeholder: f.placeholder, disabled: f.disabled, className: cn(f.span === 2 && "sm:col-span-2") };
                switch (f.type ?? "text") {
                  case "select":
                    return <SelectField key={f.name} {...common} options={f.options ?? []} placeholder={f.placeholder ?? "Select…"} {...register(f.name as never)} />;
                  case "textarea":
                    return <TextAreaField key={f.name} {...common} {...register(f.name as never)} />;
                  case "number":
                    return <TextField key={f.name} {...common} type="number" inputMode="decimal" min={f.min} max={f.max} step={f.step ?? 1} {...register(f.name as never, { valueAsNumber: true })} />;
                  case "phone":
                    return <TextField key={f.name} {...common} inputMode="numeric" maxLength={10} leading={<span className="text-sm">+91</span>} placeholder="9876543210" {...register(f.name as never, { onChange: (e) => { e.target.value = e.target.value.replace(/\D/g, "").slice(0, 10); } })} />;
                  case "switch":
                    return (
                      <Controller
                        key={f.name}
                        control={control}
                        name={f.name as never}
                        render={({ field }) => (
                          <div className={cn("flex items-center justify-between gap-3 rounded-lg border p-3", common.className)}>
                            <div>
                              <Label htmlFor={`sw-${f.name}`}>{f.label}</Label>
                              {f.hint && <p className="text-xs text-muted-foreground">{f.hint}</p>}
                            </div>
                            <Switch id={`sw-${f.name}`} checked={!!field.value} onCheckedChange={field.onChange} />
                          </div>
                        )}
                      />
                    );
                  default:
                    return <TextField key={f.name} {...common} type={f.type ?? "text"} {...register(f.name as never)} />;
                }
              })}
            </div>
            {children}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={formState.isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" loading={formState.isSubmitting}>
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function RowActionsMenu({ children, label = "Row actions" }: { children: React.ReactNode; label?: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={label}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}

export interface CrudTableProps<T extends { id: string }, V extends FieldValues> {
  entityName: string;
  queryKey: readonly unknown[];
  service: CollectionService<T>;
  columns: Column<T>[];
  fields: FieldConfig[];
  schema: z.ZodType<V>;
  toForm: (row?: T) => V;
  fromForm: (values: V, row?: T) => Omit<T, "id">;
  searchText?: (row: T) => string;
  filters?: FilterDef<T>[];
  exportColumns?: ExportColumn<T>[];
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  view?: (row: T) => { label: string; value: React.ReactNode }[];
  extraActions?: (row: T) => React.ReactNode;
  toolbar?: React.ReactNode;
  deleteWarning?: (row: T) => string | undefined;
  titleOf: (row: T) => string;
  pageSize?: number;
  selectable?: boolean;
  bulkActions?: (rows: T[], clear: () => void) => React.ReactNode;
  defaultSort?: { id: string; dir: "asc" | "desc" };
  formSize?: "md" | "lg" | "xl";
}

/** List + add + edit + view + delete for any collection service, with validation and confirmations. */
export function CrudTable<T extends { id: string }, V extends FieldValues>(p: CrudTableProps<T, V>) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const query = useQuery({ queryKey: p.queryKey, queryFn: () => p.service.list() });
  const [editing, setEditing] = React.useState<T | "new" | null>(null);
  const [viewing, setViewing] = React.useState<T | null>(null);
  const invalidate = () => qc.invalidateQueries({ queryKey: p.queryKey });

  const save = useMutation({
    mutationFn: async ({ values, row }: { values: V; row?: T }) => (row ? p.service.update(row.id, p.fromForm(values, row) as Partial<T>) : p.service.create(p.fromForm(values))),
    onSuccess: (_d, v) => {
      toast.success(v.row ? `${p.entityName} updated` : `${p.entityName} added`);
      setEditing(null);
      invalidate();
    },
    onError: (e) => toast.error(`Could not save ${p.entityName.toLowerCase()}`, { description: (e as Error).message }),
  });
  const remove = useMutation({
    mutationFn: (row: T) => p.service.remove(row.id),
    onSuccess: () => { toast.success(`${p.entityName} deleted`); invalidate(); },
    onError: (e) => toast.error("Delete failed", { description: (e as Error).message }),
  });

  const askDelete = async (row: T) => {
    const { confirmed } = await confirm({
      title: `Delete ${p.entityName.toLowerCase()}?`,
      description: p.deleteWarning?.(row) ?? `“${p.titleOf(row)}” will be permanently removed. This cannot be undone.`,
      confirmLabel: "Delete",
      tone: "destructive",
    });
    if (confirmed) remove.mutate(row);
  };

  const formDefaults = React.useMemo(() => p.toForm(editing && editing !== "new" ? editing : undefined), [editing]); // eslint-disable-line react-hooks/exhaustive-deps

  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;

  const showMenu = p.canEdit || p.canDelete || p.view || p.extraActions;
  return (
    <>
      <DataTable
        data={query.data}
        loading={query.isPending}
        columns={p.columns}
        getRowId={(r) => r.id}
        searchText={p.searchText}
        searchPlaceholder={`Search ${p.entityName.toLowerCase()}s…`}
        filters={p.filters}
        pageSize={p.pageSize}
        selectable={p.selectable}
        bulkActions={p.bulkActions}
        defaultSort={p.defaultSort}
        onRowClick={p.view ? setViewing : p.canEdit ? (r) => setEditing(r) : undefined}
        exportConfig={p.exportColumns ? { filename: p.entityName.toLowerCase().replace(/\s+/g, "-") + "s", title: `${p.entityName}s`, columns: p.exportColumns } : undefined}
        toolbar={
          <>
            {p.toolbar}
            {p.canCreate && (
              <Button onClick={() => setEditing("new")}>
                <Plus /> Add {p.entityName.toLowerCase()}
              </Button>
            )}
          </>
        }
        rowActions={
          showMenu
            ? (row) => (
                <RowActionsMenu label={`Actions for ${p.titleOf(row)}`}>
                  {p.view && <DropdownMenuItem onSelect={() => setViewing(row)}><Eye /> View details</DropdownMenuItem>}
                  {p.canEdit && <DropdownMenuItem onSelect={() => setEditing(row)}><Pencil /> Edit</DropdownMenuItem>}
                  {p.extraActions?.(row)}
                  {p.canDelete && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem destructive onSelect={() => askDelete(row)}><Trash2 /> Delete</DropdownMenuItem>
                    </>
                  )}
                </RowActionsMenu>
              )
            : undefined
        }
      />
      <EntityFormDialog<V>
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        title={editing === "new" ? `Add ${p.entityName.toLowerCase()}` : `Edit ${p.entityName.toLowerCase()}`}
        description={editing && editing !== "new" ? p.titleOf(editing) : `Fields marked * are required.`}
        fields={p.fields}
        schema={p.schema}
        defaultValues={formDefaults}
        size={p.formSize}
        submitLabel={editing === "new" ? `Add ${p.entityName.toLowerCase()}` : "Save changes"}
        onSubmit={(values) => save.mutateAsync({ values, row: editing && editing !== "new" ? editing : undefined }).catch(() => undefined)}
      />
      <Dialog open={!!viewing} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent size="lg">
          {viewing && p.view && (
            <>
              <DialogHeader>
                <DialogTitle>{p.titleOf(viewing)}</DialogTitle>
                <DialogDescription>{p.entityName} details</DialogDescription>
              </DialogHeader>
              <DialogBody>
                <KeyValue items={p.view(viewing)} />
              </DialogBody>
              <DialogFooter>
                <Button variant="outline" onClick={() => setViewing(null)}>Close</Button>
                {p.canEdit && <Button onClick={() => { setEditing(viewing); setViewing(null); }}><Pencil /> Edit</Button>}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
