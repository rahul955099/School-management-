import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { z } from "zod";
import { toast } from "sonner";
import { BadgePercent, BellRing, CircleCheckBig, Download, FilePlus2, IndianRupee, Receipt, RotateCcw, TriangleAlert, Wallet, X } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { PageSkeleton, QueryBoundary, TableSkeleton } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { useConfirm } from "@/components/common/confirm";
import { SelectField, TextAreaField, TextField } from "@/components/forms";
import { CrudTable, RowActionsMenu, type FieldConfig } from "@/components/data-display/crud";
import { DataTable, type Column } from "@/components/data-display/data-table";
import { AreaTrend, BarCompare } from "@/components/charts";
import { useCan } from "@/hooks";
import { services } from "@/services";
import { formatDate, formatDateTime, formatINR, formatINRCompact } from "@/lib/format";
import { feeAmount, futureDate, intInRange, requiredText } from "@/lib/validation";
import type { FeeInvoice, FeeStructure, Payment } from "@/types";
import { balanceOf, printInvoice, printReceipt } from "@/features/parent/fees";

type Action = { kind: "payment" | "concession"; inv: FeeInvoice } | null;

function InvoiceActionDialog({ action, onClose }: { action: Action; onClose: () => void }) {
  const qc = useQueryClient();
  const [amount, setAmount] = React.useState("");
  const [method, setMethod] = React.useState<Payment["method"]>("Cash");
  const [reference, setReference] = React.useState("");
  const [ctype, setCtype] = React.useState<"Scholarship" | "Discount" | "Waiver">("Scholarship");
  const [reason, setReason] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  React.useEffect(() => { if (action) { setAmount(String(balanceOf(action.inv))); setReference(""); setReason(""); setErrors({}); setMethod("Cash"); setCtype("Scholarship"); } }, [action]);
  const done = () => { qc.invalidateQueries({ queryKey: ["admin-invoices"] }); qc.invalidateQueries({ queryKey: ["admin-payments"] }); qc.invalidateQueries({ queryKey: ["fee-summary"] }); onClose(); };
  const pay = useMutation({
    mutationFn: () => services.fees.recordPayment(action!.inv.id, { amount: Number(amount), method, reference: reference.trim() || undefined }),
    onSuccess: (p) => { toast.success("Payment recorded", { description: `${p.receiptNo} · ${formatINR(p.amount)}`, action: { label: "Receipt", onClick: () => printReceipt(p) } }); done(); },
    onError: (e) => toast.error("Couldn't record payment", { description: (e as Error).message }),
  });
  const concession = useMutation({
    mutationFn: () => services.fees.applyConcession(action!.inv.id, { amount: Number(amount), type: ctype, reason: reason.trim() }),
    onSuccess: (i) => { toast.success(`${ctype} applied`, { description: `${i.invoiceNo} · balance ${formatINR(balanceOf(i))}` }); done(); },
    onError: (e) => toast.error("Couldn't apply concession", { description: (e as Error).message }),
  });
  if (!action) return null;
  const bal = balanceOf(action.inv);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    const amt = feeAmount.safeParse(Number(amount));
    if (!(action.kind === "concession" && ctype === "Waiver")) {
      if (!amt.success) errs.amount = amt.error.issues[0]!.message;
      else if (Number(amount) > bal) errs.amount = `Cannot exceed the balance of ${formatINR(bal)}`;
    }
    if (action.kind === "payment" && method !== "Cash" && reference.trim().length < 4) errs.reference = "Enter the transaction / cheque reference";
    if (action.kind === "concession" && reason.trim().length < 10) errs.reason = "Give a reason (at least 10 characters) for the audit trail";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    if (action.kind === "payment") pay.mutate();
    else concession.mutate();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">
        <form onSubmit={submit} noValidate>
          <DialogHeader><DialogTitle>{action.kind === "payment" ? "Record payment" : "Apply concession"}</DialogTitle><DialogDescription>{action.inv.studentName} · {action.inv.invoiceNo} · balance {formatINR(bal)}</DialogDescription></DialogHeader>
          <DialogBody className="space-y-4">
            {action.kind === "concession" && <SelectField label="Type" options={["Scholarship", "Discount", "Waiver"].map((t) => ({ value: t, label: t === "Waiver" ? "Full waiver" : t }))} value={ctype} onChange={(e) => setCtype(e.target.value as typeof ctype)} />}
            {!(action.kind === "concession" && ctype === "Waiver") && <TextField label="Amount (₹)" type="number" inputMode="numeric" required min={1} max={bal} value={amount} onChange={(e) => setAmount(e.target.value)} error={errors.amount} />}
            {action.kind === "payment" && (
              <>
                <SelectField label="Payment mode" options={["Cash", "Cheque", "UPI", "Card", "Net Banking"].map((m) => ({ value: m, label: m }))} value={method} onChange={(e) => setMethod(e.target.value as Payment["method"])} />
                {method !== "Cash" && <TextField label={method === "Cheque" ? "Cheque number & bank" : "Transaction reference"} required value={reference} onChange={(e) => setReference(e.target.value)} maxLength={60} error={errors.reference} />}
              </>
            )}
            {action.kind === "concession" && <TextAreaField label="Reason" required maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} error={errors.reason} placeholder="e.g. Merit scholarship approved by the principal (ref. MS/2026/14)" />}
          </DialogBody>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" loading={pay.isPending || concession.isPending}>{action.kind === "payment" ? "Record payment" : "Apply"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CreateInvoiceDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const classes = useQuery({ queryKey: ["classes"], queryFn: () => services.admin.collections.classes.list(), enabled: open });
  const students = useQuery({ queryKey: ["admin-students"], queryFn: () => services.students.list(), enabled: open });
  const structures = useQuery({ queryKey: ["fee-structures"], queryFn: () => services.fees.structures.list(), enabled: open });
  const [classId, setClassId] = React.useState("");
  const [studentId, setStudentId] = React.useState("");
  const [term, setTerm] = React.useState("Term 3");
  const [dueDate, setDueDate] = React.useState("");
  const [items, setItems] = React.useState<{ category: string; amount: string }[]>([]);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  React.useEffect(() => { if (open) { setClassId(""); setStudentId(""); setDueDate(""); setItems([{ category: "Tuition fee", amount: "" }]); setErrors({}); } }, [open]);
  const cls = classes.data?.find((c) => c.id === classId);
  React.useEffect(() => {
    if (cls && structures.data) {
      const s = structures.data.filter((f) => f.grade === cls.grade && f.frequency === "Term");
      if (s.length) setItems(s.map((f) => ({ category: f.category, amount: String(f.amount) })));
    }
  }, [cls, structures.data]);
  const create = useMutation({
    mutationFn: () => services.fees.createInvoice({ studentId, term, dueDate, items: items.map((i) => ({ category: i.category.trim(), amount: Number(i.amount) })) }),
    onSuccess: (i) => { qc.invalidateQueries({ queryKey: ["admin-invoices"] }); toast.success("Invoice created", { description: `${i.invoiceNo} · ${formatINR(i.amount)}` }); onClose(); },
    onError: (e) => toast.error("Couldn't create invoice", { description: (e as Error).message }),
  });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!studentId) errs.student = "Select a student";
    const d = futureDate("Due date").safeParse(dueDate);
    if (!d.success) errs.dueDate = d.error.issues[0]!.message;
    if (!term.trim()) errs.term = "Enter a term";
    items.forEach((it, i) => { if (!it.category.trim()) errs[`c${i}`] = "Required"; if (!feeAmount.safeParse(Number(it.amount)).success) errs[`a${i}`] = "Invalid amount"; });
    setErrors(errs);
    if (!Object.keys(errs).length) create.mutate();
  };
  const total = items.reduce((s, i) => s + (Number(i.amount) || 0), 0);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="lg">
        <form onSubmit={submit} noValidate>
          <DialogHeader><DialogTitle>Create invoice</DialogTitle><DialogDescription>Line items are pre-filled from the fee structure for the student's grade.</DialogDescription></DialogHeader>
          <DialogBody className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField label="Class" placeholder="Select class" options={[...(classes.data ?? [])].sort((a, b) => a.grade - b.grade || a.section.localeCompare(b.section)).map((c) => ({ value: c.id, label: c.name }))} value={classId} onChange={(e) => { setClassId(e.target.value); setStudentId(""); }} />
              <SelectField label="Student" required placeholder={classId ? "Select student" : "Select a class first"} disabled={!classId} options={(students.data ?? []).filter((s) => s.classId === classId && s.status === "Active").sort((a, b) => a.rollNo - b.rollNo).map((s) => ({ value: s.id, label: `${s.rollNo}. ${s.name}` }))} value={studentId} onChange={(e) => setStudentId(e.target.value)} error={errors.student} />
              <TextField label="Term / description" required value={term} onChange={(e) => setTerm(e.target.value)} error={errors.term} maxLength={40} />
              <TextField label="Due date" type="date" required min={new Date().toISOString().slice(0, 10)} value={dueDate} onChange={(e) => setDueDate(e.target.value)} error={errors.dueDate} />
            </div>
            <fieldset className="space-y-2">
              <legend className="mb-1 text-sm font-medium">Line items</legend>
              {items.map((it, i) => (
                <div key={i} className="flex items-start gap-2">
                  <TextField label={`Item ${i + 1}`} className="flex-1 [&_label]:sr-only" value={it.category} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, category: e.target.value } : x)))} error={errors[`c${i}`]} placeholder="Category" />
                  <TextField label={`Amount ${i + 1}`} className="w-36 [&_label]:sr-only" type="number" value={it.amount} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} error={errors[`a${i}`]} placeholder="₹" />
                  <Button type="button" size="icon" variant="ghost" aria-label={`Remove item ${i + 1}`} disabled={items.length === 1} onClick={() => setItems(items.filter((_, j) => j !== i))}><X /></Button>
                </div>
              ))}
              <div className="flex items-center justify-between pt-1">
                <Button type="button" size="sm" variant="outline" onClick={() => setItems([...items, { category: "", amount: "" }])}>Add item</Button>
                <p className="text-sm">Total <span className="font-display text-lg font-bold">{formatINR(total)}</span></p>
              </div>
            </fieldset>
          </DialogBody>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" loading={create.isPending}><FilePlus2 /> Create invoice</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Invoices() {
  const can = useCan();
  const confirm = useConfirm();
  const [params, setParams] = useSearchParams();
  const studentFilter = params.get("student");
  const query = useQuery({ queryKey: ["admin-invoices"], queryFn: () => services.fees.listInvoices() });
  const students = useQuery({ queryKey: ["admin-students"], queryFn: () => services.students.list(), enabled: !!studentFilter });
  const filterId = studentFilter ? students.data?.find((s) => s.admissionNo === studentFilter)?.id : undefined;
  const [action, setAction] = React.useState<Action>(null);
  const [creating, setCreating] = React.useState(false);
  const remind = useMutation({
    mutationFn: (ids: string[]) => services.fees.sendReminders(ids),
    onSuccess: (n) => toast.success(`Reminders sent to ${n} parent${n === 1 ? "" : "s"}`, { description: "Via app notification and SMS." }),
  });
  const cols: Column<FeeInvoice>[] = [
    { id: "no", header: "Invoice", sortValue: (i) => i.invoiceNo, cell: (i) => <span><span className="block font-medium">{i.studentName}</span><span className="block text-xs text-muted-foreground">{i.invoiceNo} · {i.className}</span></span> },
    { id: "term", header: "Term", sortValue: (i) => i.term, cell: (i) => i.term, hideBelow: "md" },
    { id: "due", header: "Due", sortValue: (i) => i.dueDate, cell: (i) => formatDate(i.dueDate, "dd MMM yy"), hideBelow: "sm" },
    { id: "amount", header: "Amount", sortValue: (i) => i.amount - i.discount, cell: (i) => <span className="tabular-nums">{formatINR(i.amount - i.discount)}{i.discount > 0 && <span className="block text-xs text-muted-foreground">−{formatINR(i.discount)} concession</span>}</span>, hideBelow: "lg" },
    { id: "balance", header: "Balance", sortValue: (i) => balanceOf(i), cell: (i) => <span className={balanceOf(i) > 0 ? "font-semibold tabular-nums" : "tabular-nums text-success"}>{formatINR(balanceOf(i))}</span> },
    { id: "status", header: "Status", cell: (i) => <StatusBadge status={i.status} /> },
  ];
  const data = (query.data ?? []).filter((i) => !filterId || i.studentId === filterId);
  return (
    <Card className="p-4">
      {studentFilter && <div className="mb-3 flex items-center gap-2"><Badge variant="secondary">Student: {studentFilter}</Badge><Button size="sm" variant="ghost" onClick={() => setParams({})}><X /> Clear filter</Button></div>}
      <DataTable data={query.data ? data : undefined} loading={query.isPending} columns={cols} getRowId={(i) => i.id} caption="Fee invoices" searchText={(i) => `${i.studentName} ${i.invoiceNo} ${i.className}`} searchPlaceholder="Search student or invoice…" defaultSort={{ id: "due", dir: "asc" }} selectable={can("fees.manage")}
        filters={[
          { id: "status", label: "Status", options: ["Pending", "Overdue", "Partially Paid", "Paid", "Waived"].map((s) => ({ value: s, label: s })), predicate: (i, v) => i.status === v },
          { id: "grade", label: "Grade", options: Array.from({ length: 12 }, (_, g) => ({ value: String(g + 1), label: `Grade ${g + 1}` })), predicate: (i, v) => i.className.startsWith(`${v}-`) },
          { id: "term", label: "Term", options: [...new Set((query.data ?? []).map((i) => i.term))].map((t) => ({ value: t, label: t })), predicate: (i, v) => i.term === v },
        ]}
        toolbar={can("fees.manage") ? <Button onClick={() => setCreating(true)}><FilePlus2 /> New invoice</Button> : undefined}
        exportConfig={{ filename: "fee-invoices", title: "Fee invoices", columns: [{ header: "Invoice", value: (i) => i.invoiceNo }, { header: "Student", value: (i) => i.studentName }, { header: "Class", value: (i) => i.className }, { header: "Term", value: (i) => i.term }, { header: "Due", value: (i) => formatDate(i.dueDate) }, { header: "Amount", value: (i) => i.amount }, { header: "Concession", value: (i) => i.discount }, { header: "Paid", value: (i) => i.paid }, { header: "Balance", value: (i) => balanceOf(i) }, { header: "Status", value: (i) => i.status }] }}
        bulkActions={(rows, clear) => {
          const due = rows.filter((r) => balanceOf(r) > 0 && r.status !== "Waived");
          return <Button size="sm" variant="outline" disabled={!due.length} loading={remind.isPending} onClick={async () => { const { confirmed } = await confirm({ title: `Send ${due.length} payment reminder${due.length === 1 ? "" : "s"}?`, description: rows.length !== due.length ? `${rows.length - due.length} selected invoices have no balance and will be skipped.` : "Parents receive an app notification and SMS.", confirmLabel: "Send reminders" }); if (confirmed) remind.mutate(due.map((r) => r.id), { onSuccess: clear }); }}><BellRing /> Remind ({due.length})</Button>;
        }}
        rowActions={(i) => (
          <RowActionsMenu label={`Actions for ${i.invoiceNo}`}>
            <DropdownMenuItem onSelect={() => printInvoice(i)}><Download /> Download invoice</DropdownMenuItem>
            {can("fees.manage") && balanceOf(i) > 0 && i.status !== "Waived" && (
              <>
                <DropdownMenuItem onSelect={() => setAction({ kind: "payment", inv: i })}><IndianRupee /> Record payment</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setAction({ kind: "concession", inv: i })}><BadgePercent /> Concession / scholarship</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => remind.mutate([i.id])}><BellRing /> Send reminder</DropdownMenuItem>
              </>
            )}
          </RowActionsMenu>
        )} />
      <InvoiceActionDialog action={action} onClose={() => setAction(null)} />
      <CreateInvoiceDialog open={creating} onClose={() => setCreating(false)} />
      {!query.data && query.isError && <QueryBoundary query={query}>{() => null}</QueryBoundary>}
    </Card>
  );
}

function Payments() {
  const can = useCan();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const query = useQuery({ queryKey: ["admin-payments"], queryFn: () => services.fees.listPayments() });
  const refund = useMutation({
    mutationFn: ({ p, amount, reason }: { p: Payment; amount: number; reason: string }) => services.fees.refund(p.id, { amount, reason }),
    onSuccess: (r) => { qc.invalidateQueries({ queryKey: ["admin-payments"] }); qc.invalidateQueries({ queryKey: ["admin-invoices"] }); toast.success("Refund processed", { description: `${r.receiptNo} · ${formatINR(Math.abs(r.amount))}` }); },
    onError: (e) => toast.error("Refund failed", { description: (e as Error).message }),
  });
  const refundedFor = new Set((query.data ?? []).filter((p) => p.amount < 0).map((p) => p.reference.replace("REFUND of ", "")));
  const cols: Column<Payment>[] = [
    { id: "receipt", header: "Receipt", sortValue: (p) => p.receiptNo, cell: (p) => <span><span className="block font-medium">{p.receiptNo}</span><span className="block text-xs text-muted-foreground">{p.invoiceNo}</span></span> },
    { id: "student", header: "Student", sortValue: (p) => p.studentName, cell: (p) => p.studentName },
    { id: "date", header: "Date", sortValue: (p) => p.paidAt, cell: (p) => formatDateTime(p.paidAt), hideBelow: "md" },
    { id: "method", header: "Mode", cell: (p) => <Badge variant="muted">{p.method}</Badge>, hideBelow: "lg" },
    { id: "amount", header: "Amount", sortValue: (p) => p.amount, cell: (p) => <span className={p.amount < 0 ? "font-semibold tabular-nums text-destructive" : "font-semibold tabular-nums"}>{p.amount < 0 ? `−${formatINR(-p.amount)}` : formatINR(p.amount)}</span> },
  ];
  return (
    <Card className="p-4">
      <DataTable data={query.data} loading={query.isPending} columns={cols} getRowId={(p) => p.id} caption="Payments" searchText={(p) => `${p.receiptNo} ${p.invoiceNo} ${p.studentName} ${p.reference}`} searchPlaceholder="Search receipts…" defaultSort={{ id: "date", dir: "desc" }}
        filters={[{ id: "method", label: "Mode", options: ["UPI", "Card", "Net Banking", "Cash", "Cheque"].map((m) => ({ value: m, label: m })), predicate: (p, v) => p.method === v }, { id: "kind", label: "Type", options: [{ value: "in", label: "Payments" }, { value: "out", label: "Refunds" }], predicate: (p, v) => (v === "in" ? p.amount > 0 : p.amount < 0) }]}
        exportConfig={{ filename: "fee-payments", title: "Fee payments", columns: [{ header: "Receipt", value: (p) => p.receiptNo }, { header: "Invoice", value: (p) => p.invoiceNo }, { header: "Student", value: (p) => p.studentName }, { header: "Date", value: (p) => formatDateTime(p.paidAt) }, { header: "Mode", value: (p) => p.method }, { header: "Reference", value: (p) => p.reference }, { header: "Amount", value: (p) => p.amount }] }}
        rowActions={(p) => (
          <RowActionsMenu label={`Actions for ${p.receiptNo}`}>
            <DropdownMenuItem onSelect={() => printReceipt(p)}><Receipt /> Download receipt</DropdownMenuItem>
            {can("fees.refund") && p.amount > 0 && !refundedFor.has(p.receiptNo) && (
              <DropdownMenuItem destructive onSelect={async () => {
                const { confirmed, reason } = await confirm({ title: `Refund ${formatINR(p.amount)} to ${p.studentName}?`, description: `Full refund of ${p.receiptNo}. The invoice balance increases by the same amount. Type the receipt number to confirm.`, confirmLabel: "Process refund", tone: "destructive", requireReason: true, requireText: p.receiptNo });
                if (confirmed && reason) refund.mutate({ p, amount: p.amount, reason });
              }}><RotateCcw /> Refund</DropdownMenuItem>
            )}
          </RowActionsMenu>
        )} />
    </Card>
  );
}

const structureSchema = z.object({ grade: intInRange("Grade", 1, 12), category: requiredText("Category", 60), amount: feeAmount, frequency: z.enum(["Annual", "Term", "Monthly", "One-time"]), dueDay: intInRange("Due day", 1, 28) });
const structureFields: FieldConfig[] = [{ name: "grade", label: "Grade", type: "number", min: 1, max: 12, required: true }, { name: "category", label: "Fee category", required: true, placeholder: "Tuition fee" }, { name: "amount", label: "Amount (₹)", type: "number", min: 1, required: true }, { name: "frequency", label: "Frequency", type: "select", options: ["Annual", "Term", "Monthly", "One-time"].map((f) => ({ value: f, label: f })) }, { name: "dueDay", label: "Due day of month", type: "number", min: 1, max: 28 }];

export default function AdminFees() {
  const can = useCan();
  const summary = useQuery({ queryKey: ["fee-summary"], queryFn: () => services.fees.summary() });
  const structCols: Column<FeeStructure>[] = [
    { id: "grade", header: "Grade", sortValue: (f) => f.grade, cell: (f) => `Grade ${f.grade}` },
    { id: "category", header: "Category", sortValue: (f) => f.category, cell: (f) => <span className="font-medium">{f.category}</span> },
    { id: "freq", header: "Frequency", cell: (f) => <Badge variant="muted">{f.frequency}</Badge> },
    { id: "amount", header: "Amount", sortValue: (f) => f.amount, cell: (f) => <span className="tabular-nums">{formatINR(f.amount)}</span> },
  ];
  return (
    <>
      <PageHeader title="Fees" description="Collections, invoices, payments, concessions and fee structures." />
      <QueryBoundary query={summary} skeleton={<PageSkeleton stats={4} variant="cards" />}>
        {(s) => (
          <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
            <StatCard label="Collected (this year)" value={formatINRCompact(s.collected)} icon={Wallet} tone="emerald" />
            <StatCard label="Pending (not yet due)" value={formatINRCompact(s.pending)} icon={IndianRupee} tone="amber" />
            <StatCard label="Overdue" value={formatINRCompact(s.overdue)} icon={TriangleAlert} tone="rose" />
            <StatCard label="Collection rate" value={`${s.collectionRate}%`} icon={CircleCheckBig} tone="indigo" hint={`${s.invoiceCount} invoices`} />
          </div>
        )}
      </QueryBoundary>
      <Tabs defaultValue="invoices">
        <TabsList className="mb-4 flex-wrap"><TabsTrigger value="invoices">Invoices</TabsTrigger><TabsTrigger value="payments">Payments & refunds</TabsTrigger><TabsTrigger value="analytics">Analytics</TabsTrigger><TabsTrigger value="structures">Fee structure</TabsTrigger></TabsList>
        <TabsContent value="invoices"><Invoices /></TabsContent>
        <TabsContent value="payments"><Payments /></TabsContent>
        <TabsContent value="analytics">
          {summary.data ? (
            <div className="grid gap-6 xl:grid-cols-2">
              <Card><CardHeaderRow title="Monthly collections" /><CardContent><AreaTrend data={summary.data.monthly} xKey="month" series={[{ key: "collected", label: "Collected" }]} formatter={(v) => formatINRCompact(v)} height={260} label="Monthly fee collections" /></CardContent></Card>
              <Card><CardHeaderRow title="Collected vs pending by grade" /><CardContent><BarCompare data={summary.data.byGrade} xKey="grade" stacked series={[{ key: "collected", label: "Collected" }, { key: "pending", label: "Pending", color: "var(--chart-5)" }]} formatter={(v) => formatINRCompact(v)} height={260} label="Collected vs pending by grade" /></CardContent></Card>
            </div>
          ) : <TableSkeleton />}
        </TabsContent>
        <TabsContent value="structures">
          <Card className="p-4">
            <CrudTable<FeeStructure, z.infer<typeof structureSchema>> entityName="Fee item" queryKey={["fee-structures"]} service={services.fees.structures} columns={structCols} fields={structureFields} schema={structureSchema} titleOf={(f) => `Grade ${f.grade} · ${f.category}`}
              canCreate={can("fees.manage")} canEdit={can("fees.manage")} canDelete={can("fees.manage")} defaultSort={{ id: "grade", dir: "asc" }} pageSize={15}
              searchText={(f) => `${f.category} grade ${f.grade}`} filters={[{ id: "grade", label: "Grade", options: Array.from({ length: 12 }, (_, g) => ({ value: String(g + 1), label: `Grade ${g + 1}` })), predicate: (f, v) => f.grade === Number(v) }]}
              exportColumns={[{ header: "Grade", value: (f) => f.grade }, { header: "Category", value: (f) => f.category }, { header: "Frequency", value: (f) => f.frequency }, { header: "Amount", value: (f) => f.amount }, { header: "Due day", value: (f) => f.dueDay }]}
              deleteWarning={(f) => `Grade ${f.grade} ${f.category} will no longer be added to new invoices. Existing invoices are not changed.`}
              toForm={(f) => (f ? { grade: f.grade, category: f.category, amount: f.amount, frequency: f.frequency, dueDay: f.dueDay } : { grade: 1, category: "", amount: 0, frequency: "Term", dueDay: 10 })} fromForm={(v) => v} />
          </Card>
        </TabsContent>
      </Tabs>
    </>
  );
}
