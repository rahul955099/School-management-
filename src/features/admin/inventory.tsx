import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";
import { Boxes, PackagePlus, TriangleAlert, Wallet, Wrench } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { StatusBadge } from "@/components/common/status-badge";
import { useConfirm } from "@/components/common/confirm";
import { CrudTable, type FieldConfig } from "@/components/data-display/crud";
import type { Column } from "@/components/data-display/data-table";
import { Donut } from "@/components/charts";
import { services } from "@/services";
import { formatDate, formatINR, formatINRCompact } from "@/lib/format";
import { intInRange, requiredText } from "@/lib/validation";
import type { InventoryItem } from "@/types";

const CATEGORIES: InventoryItem["category"][] = ["Classroom", "Laboratory", "Sports", "IT Equipment", "Furniture", "Stationery"];

const schema = z.object({
  name: requiredText("Item name", 80),
  category: z.enum(["Classroom", "Laboratory", "Sports", "IT Equipment", "Furniture", "Stationery"]),
  location: requiredText("Location", 60),
  quantity: intInRange("Quantity", 0, 100000),
  minStock: intInRange("Minimum stock", 0, 10000),
  unitCost: intInRange("Unit cost", 0, 10_000_000),
  condition: z.enum(["Good", "Needs Repair", "Damaged"]),
  lastMaintenance: z.string(),
});
type Values = z.infer<typeof schema>;

const fields: FieldConfig[] = [
  { name: "name", label: "Item name", required: true, span: 2 },
  { name: "category", label: "Category", type: "select", options: CATEGORIES.map((c) => ({ value: c, label: c })) },
  { name: "location", label: "Location", required: true, placeholder: "e.g. Physics Lab, Store Room 2" },
  { name: "quantity", label: "Quantity", type: "number", min: 0, required: true },
  { name: "minStock", label: "Reorder level", type: "number", min: 0, hint: "Alert when stock falls below this" },
  { name: "unitCost", label: "Unit cost (₹)", type: "number", min: 0 },
  { name: "condition", label: "Condition", type: "select", options: ["Good", "Needs Repair", "Damaged"].map((c) => ({ value: c, label: c })) },
  { name: "lastMaintenance", label: "Last maintenance", type: "date" },
];

export default function InventoryPage() {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const query = useQuery({ queryKey: ["inventory"], queryFn: () => services.admin.collections.inventory.list() });
  const list = query.data ?? [];
  const low = list.filter((i) => i.quantity < i.minStock);
  const value = list.reduce((s, i) => s + i.quantity * i.unitCost, 0);
  const update = useMutation({
    mutationFn: ({ i, patch }: { i: InventoryItem; patch: Partial<InventoryItem> }) => services.admin.collections.inventory.update(i.id, patch),
    onSuccess: (i) => { qc.invalidateQueries({ queryKey: ["inventory"] }); toast.success("Item updated", { description: i.name }); },
    onError: (e) => toast.error("Update failed", { description: (e as Error).message }),
  });
  const columns: Column<InventoryItem>[] = [
    { id: "name", header: "Item", sortValue: (i) => i.name, cell: (i) => <span><span className="block font-medium">{i.name}</span><span className="block text-xs text-muted-foreground">{i.location}</span></span> },
    { id: "category", header: "Category", sortValue: (i) => i.category, cell: (i) => <Badge variant="muted">{i.category}</Badge>, hideBelow: "md" },
    { id: "qty", header: "Stock", sortValue: (i) => i.quantity, cell: (i) => <span className={i.quantity < i.minStock ? "font-semibold text-destructive" : ""}>{i.quantity}{i.quantity < i.minStock && <TriangleAlert className="ml-1 inline size-3.5" aria-label="Below reorder level" />}<span className="block text-xs font-normal text-muted-foreground">min {i.minStock}</span></span> },
    { id: "value", header: "Value", sortValue: (i) => i.quantity * i.unitCost, cell: (i) => formatINR(i.quantity * i.unitCost), hideBelow: "lg" },
    { id: "condition", header: "Condition", cell: (i) => <StatusBadge status={i.condition} /> },
  ];
  const byCat = CATEGORIES.map((c) => ({ name: c, value: list.filter((i) => i.category === c).reduce((s, i) => s + i.quantity * i.unitCost, 0) })).filter((x) => x.value > 0);
  return (
    <>
      <PageHeader title="Inventory" description="Assets, consumables, stock levels and maintenance." />
      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Items tracked" value={list.length} icon={Boxes} tone="indigo" />
        <StatCard label="Inventory value" value={formatINRCompact(value)} icon={Wallet} tone="violet" />
        <StatCard label="Below reorder level" value={low.length} icon={TriangleAlert} tone="rose" />
        <StatCard label="Needs repair" value={list.filter((i) => i.condition !== "Good").length} icon={Wrench} tone="amber" />
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="p-4">
          <CrudTable<InventoryItem, Values>
            entityName="Item" queryKey={["inventory"]} service={services.admin.collections.inventory} columns={columns} fields={fields} schema={schema} titleOf={(i) => i.name}
            canCreate canEdit canDelete
            searchText={(i) => `${i.name} ${i.location} ${i.category}`}
            filters={[
              { id: "category", label: "Category", options: CATEGORIES.map((c) => ({ value: c, label: c })), predicate: (i, v) => i.category === v },
              { id: "stock", label: "Stock", options: [{ value: "low", label: "Below reorder level" }, { value: "ok", label: "In stock" }], predicate: (i, v) => (v === "low" ? i.quantity < i.minStock : i.quantity >= i.minStock) },
              { id: "condition", label: "Condition", options: ["Good", "Needs Repair", "Damaged"].map((c) => ({ value: c, label: c })), predicate: (i, v) => i.condition === v },
            ]}
            exportColumns={[{ header: "Item", value: (i) => i.name }, { header: "Category", value: (i) => i.category }, { header: "Location", value: (i) => i.location }, { header: "Quantity", value: (i) => i.quantity }, { header: "Reorder level", value: (i) => i.minStock }, { header: "Unit cost", value: (i) => i.unitCost }, { header: "Condition", value: (i) => i.condition }]}
            toForm={(i) => i ? { name: i.name, category: i.category, location: i.location, quantity: i.quantity, minStock: i.minStock, unitCost: i.unitCost, condition: i.condition, lastMaintenance: i.lastMaintenance?.slice(0, 10) ?? "" } : { name: "", category: "Classroom", location: "", quantity: 1, minStock: 0, unitCost: 0, condition: "Good", lastMaintenance: "" }}
            fromForm={(v) => ({ ...v, lastMaintenance: v.lastMaintenance || undefined })}
            view={(i) => [{ label: "Category", value: i.category }, { label: "Location", value: i.location }, { label: "Quantity", value: `${i.quantity} (reorder at ${i.minStock})` }, { label: "Unit cost", value: formatINR(i.unitCost) }, { label: "Total value", value: formatINR(i.quantity * i.unitCost) }, { label: "Condition", value: <StatusBadge status={i.condition} /> }, { label: "Last maintenance", value: i.lastMaintenance ? formatDate(i.lastMaintenance) : "—" }]}
            extraActions={(i) => (
              <>
                {i.condition !== "Good" && <DropdownMenuItem onSelect={async () => { const { confirmed } = await confirm({ title: `Mark ${i.name} as repaired?`, confirmLabel: "Mark repaired" }); if (confirmed) update.mutate({ i, patch: { condition: "Good", lastMaintenance: new Date().toISOString().slice(0, 10) } }); }}><Wrench /> Mark repaired</DropdownMenuItem>}
                {i.quantity < i.minStock && <DropdownMenuItem onSelect={async () => { const qty = i.minStock * 2 - i.quantity; const { confirmed } = await confirm({ title: `Restock ${i.name}?`, description: `Adds ${qty} units (to twice the reorder level). Raise a purchase order in Finance for the cost of ${formatINR(qty * i.unitCost)}.`, confirmLabel: "Record restock" }); if (confirmed) update.mutate({ i, patch: { quantity: i.quantity + qty } }); }}><PackagePlus /> Record restock</DropdownMenuItem>}
              </>
            )}
          />
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeaderRow title="Value by category" />
            <CardContent><Donut data={byCat} formatter={(v) => formatINRCompact(v)} label="Inventory value by category" height={220} /></CardContent>
          </Card>
          <Card>
            <CardHeaderRow title="Reorder alerts" />
            <CardContent>
              {low.length === 0 ? <p className="text-sm text-muted-foreground">All items are above their reorder level.</p> : (
                <ul className="space-y-2">{low.slice(0, 8).map((i) => <li key={i.id} className="flex items-center justify-between gap-2 text-sm"><span className="truncate">{i.name}</span><Badge variant="destructive">{i.quantity}/{i.minStock}</Badge></li>)}</ul>
              )}
              {low.length > 0 && <p className="mt-3 text-xs text-muted-foreground">Tip: filter the table by Stock → “Below reorder level” to restock items.</p>}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
