import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { ArrowDownRight, ArrowUpRight, Info, PiggyBank, TrendingUp, Wallet } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/misc";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { PageSkeleton, QueryBoundary } from "@/components/common/states";
import { CrudTable, type FieldConfig } from "@/components/data-display/crud";
import type { Column } from "@/components/data-display/data-table";
import { BarCompare, Donut, LineTrend } from "@/components/charts";
import { useCan } from "@/hooks";
import { services } from "@/services";
import { formatDate, formatINR, formatINRCompact } from "@/lib/format";
import { dateString, feeAmount, requiredText } from "@/lib/validation";
import type { Budget, Transaction } from "@/types";

const INCOME_CATS = ["Tuition & Fees", "Transport Fees", "Grants & Donations", "Other Income"];
const EXPENSE_CATS = ["Salaries", "Utilities", "Maintenance", "Transport", "Supplies", "Technology", "Events", "Library", "Other"];

const txSchema = z.object({
  date: dateString("Date"),
  type: z.enum(["Income", "Expense"]),
  category: requiredText("Category", 60),
  description: requiredText("Description", 160),
  amount: feeAmount,
  method: z.enum(["Bank", "Cheque", "UPI", "Cash"]),
  reference: z.string().trim().max(40, "Reference is too long"),
});
const txFields: FieldConfig[] = [
  { name: "date", label: "Date", type: "date", required: true },
  { name: "type", label: "Type", type: "select", options: [{ value: "Income", label: "Income" }, { value: "Expense", label: "Expense" }] },
  { name: "category", label: "Category", type: "select", options: [...INCOME_CATS, ...EXPENSE_CATS].map((c) => ({ value: c, label: c })), hint: "Choose an income category for income, an expense category for expenses" },
  { name: "amount", label: "Amount (₹)", type: "number", min: 1, required: true },
  { name: "description", label: "Description", required: true, span: 2 },
  { name: "method", label: "Mode", type: "select", options: ["Bank", "Cheque", "UPI", "Cash"].map((m) => ({ value: m, label: m })) },
  { name: "reference", label: "Reference / voucher no.", placeholder: "Optional" },
];

const budgetSchema = z.object({
  department: requiredText("Department", 60),
  allocated: feeAmount,
  spent: z.coerce.number<number>().int("Whole rupees only").min(0, "Cannot be negative").max(100_000_000, "Too large"),
  year: z.string().regex(/^\d{4}-\d{2}$/, "Use the format 2026-27"),
}).refine((v) => v.spent <= v.allocated * 1.5, { path: ["spent"], message: "Spent is more than 150% of allocation — check the figure" });
const budgetFields: FieldConfig[] = [
  { name: "department", label: "Department", required: true },
  { name: "year", label: "Academic year", required: true, placeholder: "2026-27" },
  { name: "allocated", label: "Allocated (₹)", type: "number", min: 1, required: true },
  { name: "spent", label: "Spent to date (₹)", type: "number", min: 0 },
];

const pct = (b: Budget) => (b.allocated ? Math.round((b.spent / b.allocated) * 100) : 0);

export default function FinancePage() {
  const can = useCan();
  const edit = can("finance.view") && can("fees.manage");
  const summary = useQuery({ queryKey: ["finance-summary"], queryFn: () => services.finance.summary() });
  const txCols: Column<Transaction>[] = [
    { id: "date", header: "Date", sortValue: (t) => t.date, cell: (t) => formatDate(t.date, "dd MMM yy") },
    { id: "desc", header: "Description", sortValue: (t) => t.description, cell: (t) => <span><span className="block font-medium">{t.description}</span><span className="block text-xs text-muted-foreground">{t.category}{t.reference && ` · ${t.reference}`}</span></span> },
    { id: "type", header: "Type", cell: (t) => <Badge variant={t.type === "Income" ? "success" : "warning"}>{t.type}</Badge>, hideBelow: "md" },
    { id: "method", header: "Mode", cell: (t) => t.method, hideBelow: "lg" },
    { id: "amount", header: "Amount", sortValue: (t) => (t.type === "Income" ? t.amount : -t.amount), cell: (t) => <span className={`font-semibold tabular-nums ${t.type === "Income" ? "text-success" : ""}`}>{t.type === "Income" ? "+" : "−"}{formatINR(t.amount)}</span> },
  ];
  const budgetCols: Column<Budget>[] = [
    { id: "dept", header: "Department", sortValue: (b) => b.department, cell: (b) => <span className="font-medium">{b.department}</span> },
    { id: "alloc", header: "Allocated", sortValue: (b) => b.allocated, cell: (b) => <span className="tabular-nums">{formatINR(b.allocated)}</span>, hideBelow: "md" },
    { id: "spent", header: "Spent", sortValue: (b) => b.spent, cell: (b) => <span className="tabular-nums">{formatINR(b.spent)}</span>, hideBelow: "sm" },
    { id: "util", header: "Utilisation", sortValue: pct, cell: (b) => <div className="flex min-w-36 items-center gap-2"><Progress value={Math.min(100, pct(b))} className="h-2" aria-label={`${b.department} utilisation`} /><span className={`w-10 text-right text-sm tabular-nums ${pct(b) > 100 ? "font-semibold text-destructive" : ""}`}>{pct(b)}%</span></div> },
    { id: "remaining", header: "Remaining", sortValue: (b) => b.allocated - b.spent, cell: (b) => <span className={`tabular-nums ${b.allocated - b.spent < 0 ? "text-destructive" : ""}`}>{formatINR(b.allocated - b.spent)}</span> },
  ];
  return (
    <>
      <PageHeader title="Finance" description="Income, expenses, budgets and forecasts for the last 12 months." />
      <QueryBoundary query={summary} skeleton={<PageSkeleton stats={4} variant="cards" />}>
        {(s) => (
          <>
            <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
              <StatCard label="Revenue (12 mo)" value={formatINRCompact(s.revenue)} icon={Wallet} tone="emerald" delta={s.revenueChange} deltaLabel="vs previous month" />
              <StatCard label="Expenses (12 mo)" value={formatINRCompact(s.expenses)} icon={ArrowDownRight} tone="amber" delta={s.expenseChange} deltaLabel="vs previous month" invertDelta />
              <StatCard label="Net surplus" value={formatINRCompact(s.net)} icon={s.net >= 0 ? ArrowUpRight : ArrowDownRight} tone={s.net >= 0 ? "indigo" : "rose"} />
              <StatCard label="Budget remaining" value={formatINRCompact(s.budgetRemaining)} icon={PiggyBank} tone="violet" hint={`${formatINRCompact(s.outstanding)} fees outstanding`} />
            </div>
            <div className="mb-6 grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
              <Card><CardHeaderRow title="Income vs expenses" description="Monthly, last 12 months" /><CardContent><BarCompare data={s.monthly} xKey="month" series={[{ key: "income", label: "Income" }, { key: "expenses", label: "Expenses", color: "var(--chart-4)" }]} formatter={formatINRCompact} height={280} label="Monthly income versus expenses" /></CardContent></Card>
              <Card><CardHeaderRow title="Where the money goes" description="Expense categories, 12 months" /><CardContent><Donut data={s.expenseBreakdown.slice(0, 5).map((e) => ({ name: e.category, value: e.amount })).concat(s.expenseBreakdown.length > 5 ? [{ name: "Other", value: s.expenseBreakdown.slice(5).reduce((a, e) => a + e.amount, 0) }] : [])} formatter={formatINRCompact} label="Expense breakdown" centerLabel="Total" centerValue={formatINRCompact(s.expenses)} height={240} /></CardContent></Card>
            </div>
            <Card className="mb-6">
              <CardHeaderRow title={<span className="inline-flex items-center gap-2"><TrendingUp className="size-4" /> Income forecast <Badge variant="info">Estimate</Badge></span>} description="Projected monthly income with a likely range" />
              <CardContent>
                <LineTrend data={s.forecast} xKey="month" series={[{ key: "projected", label: "Projected" }, { key: "low", label: "Low estimate", color: "var(--muted-foreground)" }, { key: "high", label: "High estimate", color: "var(--muted-foreground)" }]} dashedKeys={["low", "high"]} formatter={formatINRCompact} height={220} label="Income forecast with low and high estimates" />
                <p className="mt-3 flex items-start gap-2 text-xs text-muted-foreground"><Info className="mt-0.5 size-3.5 shrink-0" /> Forecasts are statistical estimates from past 12-month trends, not guaranteed figures. Do not commit spending on the high estimate.</p>
              </CardContent>
            </Card>
          </>
        )}
      </QueryBoundary>
      <Tabs defaultValue="ledger">
        <TabsList className="mb-4"><TabsTrigger value="ledger">Ledger</TabsTrigger><TabsTrigger value="budgets">Budgets</TabsTrigger></TabsList>
        <TabsContent value="ledger">
          <Card className="p-4">
            <CrudTable<Transaction, z.infer<typeof txSchema>> entityName="Transaction" queryKey={["transactions"]} service={services.finance.transactions} columns={txCols} fields={txFields} schema={txSchema} titleOf={(t) => t.description}
              canCreate={edit} canEdit={edit} canDelete={edit} defaultSort={{ id: "date", dir: "desc" }} pageSize={15}
              searchText={(t) => `${t.description} ${t.category} ${t.reference}`}
              filters={[
                { id: "type", label: "Type", options: [{ value: "Income", label: "Income" }, { value: "Expense", label: "Expense" }], predicate: (t, v) => t.type === v },
                { id: "category", label: "Category", options: [...INCOME_CATS, ...EXPENSE_CATS].map((c) => ({ value: c, label: c })), predicate: (t, v) => t.category === v },
              ]}
              exportColumns={[{ header: "Date", value: (t) => formatDate(t.date) }, { header: "Type", value: (t) => t.type }, { header: "Category", value: (t) => t.category }, { header: "Description", value: (t) => t.description }, { header: "Mode", value: (t) => t.method }, { header: "Reference", value: (t) => t.reference }, { header: "Amount", value: (t) => t.amount }]}
              deleteWarning={() => "Deleting a ledger entry changes reported totals. Prefer a reversing entry for audited periods."}
              toForm={(t) => (t ? { date: t.date.slice(0, 10), type: t.type, category: t.category, description: t.description, amount: t.amount, method: t.method as "Bank", reference: t.reference } : { date: new Date().toISOString().slice(0, 10), type: "Expense", category: "Supplies", description: "", amount: 0, method: "Bank", reference: "" })}
              fromForm={(v) => v}
              view={(t) => [{ label: "Date", value: formatDate(t.date) }, { label: "Type", value: t.type }, { label: "Category", value: t.category }, { label: "Amount", value: formatINR(t.amount) }, { label: "Mode", value: t.method }, { label: "Reference", value: t.reference || "—" }]} />
          </Card>
        </TabsContent>
        <TabsContent value="budgets">
          <Card className="p-4">
            <CrudTable<Budget, z.infer<typeof budgetSchema>> entityName="Budget" queryKey={["budgets"]} service={services.finance.budgets} columns={budgetCols} fields={budgetFields} schema={budgetSchema} titleOf={(b) => `${b.department} ${b.year}`}
              canCreate={edit} canEdit={edit} canDelete={edit} defaultSort={{ id: "util", dir: "desc" }}
              searchText={(b) => b.department}
              filters={[{ id: "status", label: "Utilisation", options: [{ value: "over", label: "Over 90%" }, { value: "ok", label: "Within budget" }], predicate: (b, v) => (v === "over" ? pct(b) > 90 : pct(b) <= 90) }]}
              exportColumns={[{ header: "Department", value: (b) => b.department }, { header: "Year", value: (b) => b.year }, { header: "Allocated", value: (b) => b.allocated }, { header: "Spent", value: (b) => b.spent }, { header: "Utilisation %", value: pct }]}
              toForm={(b) => (b ? { department: b.department, allocated: b.allocated, spent: b.spent, year: b.year } : { department: "", allocated: 0, spent: 0, year: "2026-27" })}
              fromForm={(v) => v} />
          </Card>
        </TabsContent>
      </Tabs>
    </>
  );
}
