import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Building2, CircleCheckBig, CreditCard, Download, FileText, IndianRupee, Receipt, ShieldCheck, Smartphone, TriangleAlert, Wallet } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/misc";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { EmptyState, PageSkeleton, QueryBoundary } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { useConfirm } from "@/components/common/confirm";
import { services } from "@/services";
import { exportToPdf } from "@/lib/export";
import { formatDate, formatDateTime, formatINR } from "@/lib/format";
import { feeAmount } from "@/lib/validation";
import { cn } from "@/lib/utils";
import { SCHOOL_NAME } from "@/constants";
import type { FeeInvoice, Payment, Student } from "@/types";
import { ChildTabs, WithChild } from "./helpers";

const METHODS: { value: "UPI" | "Card" | "Net Banking"; label: string; icon: typeof Smartphone; hint: string }[] = [
  { value: "UPI", label: "UPI", icon: Smartphone, hint: "GPay, PhonePe, Paytm, BHIM" },
  { value: "Card", label: "Debit / credit card", icon: CreditCard, hint: "Visa, Mastercard, RuPay" },
  { value: "Net Banking", label: "Net banking", icon: Building2, hint: "All major Indian banks" },
];

export const balanceOf = (i: FeeInvoice) => i.amount - i.discount - i.paid;

export function printInvoice(inv: FeeInvoice) {
  const ok = exportToPdf(
    `Fee invoice ${inv.invoiceNo}`,
    [...inv.items, ...(inv.discount ? [{ category: "Less: concession", amount: -inv.discount }] : []), ...(inv.paid ? [{ category: "Less: paid", amount: -inv.paid }] : []), { category: "Balance due", amount: balanceOf(inv) }],
    [{ header: "Particulars", value: (r) => r.category }, { header: "Amount (INR)", value: (r) => formatINR(r.amount) }],
    `${SCHOOL_NAME} · ${inv.studentName} (${inv.className}) · ${inv.term} · Issued ${formatDate(inv.issueDate)} · Due ${formatDate(inv.dueDate)} · Status: ${inv.status}`,
  );
  if (!ok) toast.error("Pop-up blocked", { description: "Allow pop-ups to download the invoice." });
}

export function printReceipt(p: Payment) {
  const ok = exportToPdf(
    `Payment receipt ${p.receiptNo}`,
    [
      { k: "Receipt no.", v: p.receiptNo }, { k: "Student", v: p.studentName }, { k: "Invoice", v: p.invoiceNo },
      { k: "Amount paid", v: formatINR(p.amount) }, { k: "Payment method", v: p.method }, { k: "Transaction ref.", v: p.reference }, { k: "Date", v: formatDateTime(p.paidAt) },
    ],
    [{ header: "Field", value: (r) => r.k }, { header: "Details", value: (r) => r.v }],
    `${SCHOOL_NAME} · Computer-generated receipt (sample data in development mode)`,
  );
  if (!ok) toast.error("Pop-up blocked", { description: "Allow pop-ups to download the receipt." });
}

function PayDialog({ invoice, onClose }: { invoice: FeeInvoice | null; onClose: () => void }) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const balance = invoice ? balanceOf(invoice) : 0;
  const schema = React.useMemo(() => z.object({ amount: feeAmount.refine((v) => v <= balance, `You can pay at most ${formatINR(balance)} on this invoice`), method: z.enum(["UPI", "Card", "Net Banking"]) }), [balance]);
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { amount: balance, method: "UPI" } });
  const [receipt, setReceipt] = React.useState<Payment | null>(null);
  React.useEffect(() => { form.reset({ amount: balance, method: "UPI" }); setReceipt(null); }, [invoice?.id]);
  const pay = useMutation({
    mutationFn: (v: Values) => services.fees.recordPayment(invoice!.id, { amount: v.amount, method: v.method }),
    onSuccess: (p) => {
      setReceipt(p);
      qc.invalidateQueries({ queryKey: ["invoices"] });
      qc.invalidateQueries({ queryKey: ["payments"] });
      qc.invalidateQueries({ queryKey: ["parent-dashboard"] });
      toast.success("Payment successful", { description: `${formatINR(p.amount)} · ${p.receiptNo}` });
    },
    onError: (e) => toast.error("Payment failed", { description: (e as Error).message }),
  });
  const onSubmit = form.handleSubmit(async (v) => {
    const { confirmed } = await confirm({ title: `Pay ${formatINR(v.amount)}?`, description: `Invoice ${invoice!.invoiceNo} · ${invoice!.term} via ${v.method}.`, confirmLabel: "Proceed to pay" });
    if (confirmed) pay.mutate(v);
  });
  const method = form.watch("method");
  return (
    <Dialog open={!!invoice} onOpenChange={(o) => !o && !pay.isPending && onClose()}>
      <DialogContent size="md">
        {invoice && (receipt ? (
          <>
            <DialogBody className="flex flex-col items-center py-8 text-center">
              <div className="flex size-16 items-center justify-center rounded-full bg-success/12"><CircleCheckBig className="size-9 text-success" /></div>
              <DialogTitle className="mt-4">Payment successful</DialogTitle>
              <DialogDescription className="mt-1">{formatINR(receipt.amount)} paid for {invoice.term}</DialogDescription>
              <dl className="mt-5 grid w-full grid-cols-2 gap-2 rounded-xl border p-4 text-left text-sm">
                <dt className="text-muted-foreground">Receipt no.</dt><dd className="font-medium">{receipt.receiptNo}</dd>
                <dt className="text-muted-foreground">Reference</dt><dd className="truncate font-mono text-xs">{receipt.reference}</dd>
                <dt className="text-muted-foreground">Method</dt><dd>{receipt.method}</dd>
                <dt className="text-muted-foreground">Date</dt><dd>{formatDateTime(receipt.paidAt)}</dd>
              </dl>
            </DialogBody>
            <DialogFooter>
              <Button variant="outline" onClick={() => printReceipt(receipt)}><Download /> Download receipt</Button>
              <Button onClick={onClose}>Done</Button>
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={onSubmit} noValidate>
            <DialogHeader>
              <DialogTitle>Pay school fees</DialogTitle>
              <DialogDescription>{invoice.invoiceNo} · {invoice.term} · Balance {formatINR(balance)}</DialogDescription>
            </DialogHeader>
            <DialogBody className="space-y-5">
              <div className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-xs">
                <p className="flex items-center gap-1.5 font-semibold"><TriangleAlert className="size-3.5" /> Development mode — no real money is charged</p>
                <p className="mt-1 text-muted-foreground">In production, you'll be redirected to the school's secure payment gateway. Card and bank details are entered only on the gateway's page — never in this app.</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pay-amount">Amount (₹)</Label>
                <div className="relative">
                  <IndianRupee className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input id="pay-amount" type="number" inputMode="numeric" min={1} max={balance} className="pl-9" aria-invalid={!!form.formState.errors.amount} aria-describedby="pay-amount-err" {...form.register("amount", { valueAsNumber: true })} />
                </div>
                {form.formState.errors.amount ? <p id="pay-amount-err" className="text-xs text-destructive" role="alert">{form.formState.errors.amount.message}</p> : <p className="text-xs text-muted-foreground">Partial payments are allowed.</p>}
                <div className="flex gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={() => form.setValue("amount", balance, { shouldValidate: true })}>Full balance</Button>
                  {balance > 2000 && <Button type="button" size="sm" variant="outline" onClick={() => form.setValue("amount", Math.round(balance / 2), { shouldValidate: true })}>Half</Button>}
                </div>
              </div>
              <fieldset>
                <legend className="mb-2 text-sm font-medium">Payment method</legend>
                <div className="grid gap-2">
                  {METHODS.map((m) => (
                    <label key={m.value} className={cn("flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition", method === m.value ? "border-primary bg-primary/5 ring-1 ring-primary" : "hover:bg-accent")}>
                      <input type="radio" value={m.value} className="sr-only" {...form.register("method")} />
                      <m.icon className="size-5 text-primary" />
                      <span className="flex-1"><span className="block text-sm font-medium">{m.label}</span><span className="block text-xs text-muted-foreground">{m.hint}</span></span>
                      <span className={cn("size-4 rounded-full border-2", method === m.value ? "border-primary bg-primary shadow-[inset_0_0_0_2px_var(--card)]" : "border-input")} />
                    </label>
                  ))}
                </div>
              </fieldset>
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><ShieldCheck className="size-3.5 text-success" /> Payments are processed over an encrypted connection by an RBI-authorised payment aggregator.</p>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose} disabled={pay.isPending}>Cancel</Button>
              <Button type="submit" variant="gradient" loading={pay.isPending}>{pay.isPending ? "Processing…" : `Pay ${formatINR(Number(form.watch("amount")) || 0)}`}</Button>
            </DialogFooter>
          </form>
        ))}
      </DialogContent>
    </Dialog>
  );
}

function ChildFees({ student }: { student: Student }) {
  const invoices = useQuery({ queryKey: ["invoices", student.id], queryFn: () => services.fees.listInvoices({ studentId: student.id }) });
  const payments = useQuery({ queryKey: ["payments", student.id], queryFn: () => services.fees.listPayments({ studentId: student.id }) });
  const [paying, setPaying] = React.useState<FeeInvoice | null>(null);
  return (
    <QueryBoundary query={invoices} skeleton={<PageSkeleton />}>
      {(list) => {
        const total = list.reduce((s, i) => s + i.amount - i.discount, 0);
        const paid = list.reduce((s, i) => s + i.paid, 0);
        const due = list.filter((i) => balanceOf(i) > 0 && i.status !== "Waived").sort((a, b) => a.dueDate.localeCompare(b.dueDate));
        const overdue = due.filter((i) => i.status === "Overdue");
        return (
          <div className="space-y-6">
            {overdue.length > 0 && (
              <Card className="flex flex-col gap-3 border-destructive/40 bg-destructive/5 p-4 sm:flex-row sm:items-center">
                <TriangleAlert className="size-5 text-destructive" />
                <p className="flex-1 text-sm"><span className="font-semibold">{overdue.length} invoice{overdue.length > 1 ? "s are" : " is"} overdue</span> — {formatINR(overdue.reduce((s, i) => s + balanceOf(i), 0))} outstanding. Please pay at the earliest to avoid late fees.</p>
                <Button size="sm" variant="destructive" onClick={() => setPaying(overdue[0]!)}>Pay now</Button>
              </Card>
            )}
            <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
              <StatCard label="Annual fees" value={formatINR(total)} icon={Wallet} tone="indigo" hint="After concessions" />
              <StatCard label="Paid" value={formatINR(paid)} icon={CircleCheckBig} tone="emerald" hint={`${total ? Math.round((paid / total) * 100) : 0}% of total`} />
              <StatCard label="Outstanding" value={formatINR(total - paid)} icon={IndianRupee} tone={total - paid > 0 ? "rose" : "emerald"} />
              <StatCard label="Next due" value={due[0] ? formatDate(due[0].dueDate, "dd MMM") : "—"} icon={Receipt} tone="amber" hint={due[0] ? `${due[0].term} · ${formatINR(balanceOf(due[0]))}` : "No dues"} />
            </div>
            <Card>
              <CardHeaderRow title="Invoices" description={`Academic year fees for ${student.name}`} />
              <CardContent className="space-y-3">
                {list.length === 0 && <EmptyState icon={FileText} title="No invoices yet" />}
                {list.map((inv) => {
                  const bal = balanceOf(inv);
                  const pct = inv.amount - inv.discount ? Math.round((inv.paid / (inv.amount - inv.discount)) * 100) : 100;
                  return (
                    <div key={inv.id} className="flex flex-col gap-4 rounded-xl border p-4 lg:flex-row lg:items-center">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2"><p className="font-display font-semibold">{inv.term}</p><StatusBadge status={inv.status} /><span className="text-xs text-muted-foreground">{inv.invoiceNo}</span></div>
                        <p className="mt-1 text-xs text-muted-foreground">{inv.items.map((i) => `${i.category} ${formatINR(i.amount)}`).join(" · ")}</p>
                        <div className="mt-2 flex items-center gap-3"><Progress value={pct} className="h-1.5 max-w-60" aria-label={`${inv.term} paid percentage`} /><span className="text-xs text-muted-foreground">{formatINR(inv.paid)} of {formatINR(inv.amount - inv.discount)} paid{inv.discount ? ` · ${formatINR(inv.discount)} concession` : ""}</span></div>
                      </div>
                      <div className="flex items-center gap-4 lg:text-right">
                        <div><p className="text-xs text-muted-foreground">Due {formatDate(inv.dueDate)}</p><p className="font-display text-lg font-bold">{bal > 0 ? formatINR(bal) : <span className="text-success">Paid</span>}</p></div>
                        <Button size="icon-sm" variant="ghost" aria-label={`Download invoice ${inv.invoiceNo}`} onClick={() => printInvoice(inv)}><Download /></Button>
                        {bal > 0 && inv.status !== "Waived" && <Button onClick={() => setPaying(inv)}>Pay {formatINR(bal)}</Button>}
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
            <Card>
              <CardHeaderRow title="Payment history" description="Download receipts for your records" />
              <CardContent className="p-0">
                <QueryBoundary query={payments}>
                  {(ps) => ps.length === 0 ? <EmptyState icon={Receipt} title="No payments yet" /> : (
                    <Table>
                      <TableHeader><TableRow><TableHead>Receipt</TableHead><TableHead>Date</TableHead><TableHead className="hidden sm:table-cell">Invoice</TableHead><TableHead className="hidden md:table-cell">Method</TableHead><TableHead className="text-right">Amount</TableHead><TableHead className="w-12"><span className="sr-only">Actions</span></TableHead></TableRow></TableHeader>
                      <TableBody>
                        {ps.map((p) => (
                          <TableRow key={p.id}>
                            <TableCell className="font-medium">{p.receiptNo}</TableCell>
                            <TableCell>{formatDate(p.paidAt)}</TableCell>
                            <TableCell className="hidden sm:table-cell">{p.invoiceNo}</TableCell>
                            <TableCell className="hidden md:table-cell"><Badge variant="muted">{p.method}</Badge></TableCell>
                            <TableCell className="text-right font-semibold tabular-nums">{formatINR(p.amount)}</TableCell>
                            <TableCell><Button size="icon-sm" variant="ghost" aria-label={`Download receipt ${p.receiptNo}`} onClick={() => printReceipt(p)}><Download /></Button></TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </QueryBoundary>
              </CardContent>
            </Card>
            <PayDialog invoice={paying} onClose={() => setPaying(null)} />
          </div>
        );
      }}
    </QueryBoundary>
  );
}

export default function ParentFees() {
  return (
    <>
      <PageHeader title="Fees & payments" description="View invoices, pay online and download receipts." actions={<ChildTabs />} />
      <WithChild>{(child) => <ChildFees key={child.id} student={child} />}</WithChild>
    </>
  );
}
