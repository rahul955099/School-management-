import * as React from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Download, FileSpreadsheet, FileText, Inbox } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, TableSkeleton } from "@/components/common/states";
import { SearchInput } from "@/components/common/misc";
import { exportToCsv, exportToExcel, exportToPdf, type ExportColumn } from "@/lib/export";
import { cn } from "@/lib/utils";

export interface Column<T> {
  id: string;
  header: React.ReactNode;
  cell: (row: T) => React.ReactNode;
  sortValue?: (row: T) => string | number;
  className?: string;
  headerClassName?: string;
  /** Hide on narrow screens to avoid horizontal overflow. */
  hideBelow?: "sm" | "md" | "lg" | "xl";
}

export interface FilterDef<T> {
  id: string;
  label: string;
  options: { value: string; label: string }[];
  predicate: (row: T, value: string) => boolean;
}

export interface DataTableProps<T> {
  data: T[] | undefined;
  columns: Column<T>[];
  getRowId: (row: T) => string;
  loading?: boolean;
  searchText?: (row: T) => string;
  searchPlaceholder?: string;
  filters?: FilterDef<T>[];
  toolbar?: React.ReactNode;
  pageSize?: number;
  onRowClick?: (row: T) => void;
  rowActions?: (row: T) => React.ReactNode;
  selectable?: boolean;
  bulkActions?: (selected: T[], clear: () => void) => React.ReactNode;
  exportConfig?: { filename: string; title?: string; columns: ExportColumn<T>[] };
  empty?: React.ReactNode;
  defaultSort?: { id: string; dir: "asc" | "desc" };
  className?: string;
  caption?: string;
}

const hideCls = { sm: "hidden sm:table-cell", md: "hidden md:table-cell", lg: "hidden lg:table-cell", xl: "hidden xl:table-cell" };

export function DataTable<T>({
  data, columns, getRowId, loading, searchText, searchPlaceholder = "Search…", filters = [], toolbar, pageSize: initialPageSize = 10,
  onRowClick, rowActions, selectable, bulkActions, exportConfig, empty, defaultSort, className, caption,
}: DataTableProps<T>) {
  const [query, setQuery] = React.useState("");
  const [filterValues, setFilterValues] = React.useState<Record<string, string>>({});
  const [sort, setSort] = React.useState<{ id: string; dir: "asc" | "desc" } | null>(defaultSort ?? null);
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(initialPageSize);
  const [selected, setSelected] = React.useState<Set<string>>(new Set());

  const filtered = React.useMemo(() => {
    let rows = data ?? [];
    const q = query.trim().toLowerCase();
    if (q && searchText) rows = rows.filter((r) => searchText(r).toLowerCase().includes(q));
    for (const f of filters) {
      const v = filterValues[f.id];
      if (v && v !== "all") rows = rows.filter((r) => f.predicate(r, v));
    }
    if (sort) {
      const col = columns.find((c) => c.id === sort.id);
      if (col?.sortValue) {
        const sv = col.sortValue;
        rows = [...rows].sort((a, b) => {
          const x = sv(a), y = sv(b);
          const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "en-IN", { numeric: true });
          return sort.dir === "asc" ? c : -c;
        });
      }
    }
    return rows;
  }, [data, query, filterValues, sort, columns, filters, searchText]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, pageCount);
  const pageRows = filtered.slice((current - 1) * pageSize, current * pageSize);
  React.useEffect(() => setPage(1), [query, filterValues, pageSize]);

  const selectedRows = (data ?? []).filter((r) => selected.has(getRowId(r)));
  const allOnPage = pageRows.length > 0 && pageRows.every((r) => selected.has(getRowId(r)));
  const someOnPage = pageRows.some((r) => selected.has(getRowId(r)));
  const toggleAll = () => {
    const next = new Set(selected);
    pageRows.forEach((r) => (allOnPage ? next.delete(getRowId(r)) : next.add(getRowId(r))));
    setSelected(next);
  };
  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };

  const doExport = (kind: "csv" | "xls" | "pdf") => {
    if (!exportConfig) return;
    const rows = selectedRows.length ? selectedRows : filtered;
    if (!rows.length) return toast.error("Nothing to export", { description: "Adjust your filters and try again." });
    const name = `${exportConfig.filename}-${new Date().toISOString().slice(0, 10)}`;
    if (kind === "csv") exportToCsv(name, rows, exportConfig.columns);
    if (kind === "xls") exportToExcel(name, rows, exportConfig.columns, exportConfig.title ?? exportConfig.filename);
    if (kind === "pdf" && !exportToPdf(exportConfig.title ?? exportConfig.filename, rows, exportConfig.columns, `${rows.length} records`)) {
      return toast.error("Pop-up blocked", { description: "Allow pop-ups for this site to export PDF." });
    }
    toast.success(`Exported ${rows.length} ${rows.length === 1 ? "row" : "rows"}`, { description: kind === "pdf" ? "Choose “Save as PDF” in the print dialog." : `${name}.${kind}` });
  };

  const colCount = columns.length + (selectable ? 1 : 0) + (rowActions ? 1 : 0);

  return (
    <div className={cn("rounded-xl border bg-card shadow-sm", className)}>
      <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          {searchText && <SearchInput value={query} onChange={setQuery} placeholder={searchPlaceholder} />}
          {filters.map((f) => (
            <Select
              key={f.id}
              aria-label={f.label}
              value={filterValues[f.id] ?? "all"}
              onValueChange={(v) => setFilterValues((s) => ({ ...s, [f.id]: v }))}
              options={[{ value: "all", label: `All ${f.label.toLowerCase()}` }, ...f.options]}
              className="w-full sm:w-auto"
            />
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {exportConfig && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="default">
                  <Download /> Export
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => doExport("csv")}><FileText /> CSV</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => doExport("xls")}><FileSpreadsheet /> Excel (.xls)</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => doExport("pdf")}><FileText /> PDF (print)</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {toolbar}
        </div>
      </div>

      {selectable && selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-b bg-primary/5 px-4 py-2.5 text-sm animate-fade-in">
          <span className="font-medium">{selected.size} selected</span>
          <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>Clear</Button>
          <div className="ml-auto flex flex-wrap gap-2">{bulkActions?.(selectedRows, () => setSelected(new Set()))}</div>
        </div>
      )}

      {loading ? (
        <div className="p-4"><TableSkeleton rows={6} /></div>
      ) : (
        <Table>
          {caption && <caption className="sr-only">{caption}</caption>}
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {selectable && (
                <TableHead className="w-10">
                  <Checkbox checked={allOnPage ? true : someOnPage ? "indeterminate" : false} onCheckedChange={toggleAll} aria-label="Select all rows on this page" />
                </TableHead>
              )}
              {columns.map((c) => {
                const active = sort?.id === c.id;
                return (
                  <TableHead key={c.id} className={cn(c.headerClassName, c.hideBelow && hideCls[c.hideBelow])} aria-sort={active ? (sort!.dir === "asc" ? "ascending" : "descending") : undefined}>
                    {c.sortValue ? (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 uppercase hover:text-foreground"
                        onClick={() => setSort(active ? (sort!.dir === "asc" ? { id: c.id, dir: "desc" } : null) : { id: c.id, dir: "asc" })}
                      >
                        {c.header}
                        {active ? sort!.dir === "asc" ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" /> : <ArrowUpDown className="size-3.5 opacity-40" />}
                      </button>
                    ) : (
                      c.header
                    )}
                  </TableHead>
                );
              })}
              {rowActions && <TableHead className="w-12 text-right"><span className="sr-only">Actions</span></TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {pageRows.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={colCount}>
                  {empty ?? <EmptyState icon={Inbox} title={query || Object.values(filterValues).some((v) => v && v !== "all") ? "No matching records" : "No records yet"} description={query ? `Nothing matches “${query}”. Try a different search or clear filters.` : undefined} />}
                </TableCell>
              </TableRow>
            ) : (
              pageRows.map((row) => {
                const id = getRowId(row);
                return (
                  <TableRow
                    key={id}
                    data-state={selected.has(id) ? "selected" : undefined}
                    className={cn(onRowClick && "cursor-pointer")}
                    onClick={onRowClick ? (e) => { if (!(e.target as HTMLElement).closest("button,a,input,[role=checkbox],[role=menuitem]")) onRowClick(row); } : undefined}
                    onKeyDown={onRowClick ? (e) => { if (e.key === "Enter" && e.target === e.currentTarget) onRowClick(row); } : undefined}
                    tabIndex={onRowClick ? 0 : undefined}
                  >
                    {selectable && (
                      <TableCell className="w-10">
                        <Checkbox checked={selected.has(id)} onCheckedChange={() => toggle(id)} aria-label="Select row" />
                      </TableCell>
                    )}
                    {columns.map((c) => (
                      <TableCell key={c.id} className={cn(c.className, c.hideBelow && hideCls[c.hideBelow])}>{c.cell(row)}</TableCell>
                    ))}
                    {rowActions && <TableCell className="text-right">{rowActions(row)}</TableCell>}
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      )}

      <div className="flex flex-col items-center justify-between gap-3 border-t px-4 py-3 text-sm text-muted-foreground sm:flex-row">
        <div className="flex items-center gap-3">
          <span>
            {filtered.length === 0 ? "0 results" : `${(current - 1) * pageSize + 1}–${Math.min(current * pageSize, filtered.length)} of ${filtered.length.toLocaleString("en-IN")}`}
          </span>
          <Select aria-label="Rows per page" value={String(pageSize)} onValueChange={(v) => setPageSize(Number(v))} options={[10, 20, 50, 100].map((n) => ({ value: String(n), label: `${n} / page` }))} className="h-8 min-w-28" />
        </div>
        <nav className="flex items-center gap-1" aria-label="Pagination">
          <Button variant="outline" size="icon-sm" onClick={() => setPage(current - 1)} disabled={current <= 1} aria-label="Previous page">
            <ChevronLeft />
          </Button>
          <span className="px-2 tabular-nums" aria-current="page">
            Page {current} of {pageCount}
          </span>
          <Button variant="outline" size="icon-sm" onClick={() => setPage(current + 1)} disabled={current >= pageCount} aria-label="Next page">
            <ChevronRight />
          </Button>
        </nav>
      </div>
    </div>
  );
}
