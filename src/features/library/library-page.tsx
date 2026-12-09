import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";
import { addDays, differenceInCalendarDays } from "date-fns";
import { BookCheck, BookOpen, BookUp, CalendarClock, IndianRupee, Library, TriangleAlert } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { StatusBadge } from "@/components/common/status-badge";
import { useConfirm } from "@/components/common/confirm";
import { SelectField, TextField } from "@/components/forms";
import { CrudTable, RowActionsMenu, type FieldConfig } from "@/components/data-display/crud";
import { DataTable, type Column } from "@/components/data-display/data-table";
import { services } from "@/services";
import { formatDate, formatINR } from "@/lib/format";
import { intInRange, requiredText } from "@/lib/validation";
import type { Book, BookIssue } from "@/types";

const col = services.admin.collections;
/** Library policy (mock): ₹2 per day after the due date, 14-day loan for students, 30 for teachers. */
const FINE_PER_DAY = 2;
const LOAN_DAYS = { Student: 14, Teacher: 30 } as const;
const today = () => new Date().toISOString().slice(0, 10);
const overdueDays = (i: BookIssue) => Math.max(0, differenceInCalendarDays(new Date(), new Date(i.dueOn)));
const isOverdue = (i: BookIssue) => !i.returnedOn && i.status !== "Reserved" && overdueDays(i) > 0;
const CATEGORIES = ["Fiction", "Science", "Mathematics", "History", "Reference", "Biography", "Languages", "Computers", "Children"];

const bookSchema = z.object({
  title: requiredText("Title", 150),
  author: requiredText("Author", 100),
  isbn: z.string().trim().transform((v) => v.replace(/[-\s]/g, "").toUpperCase()).pipe(z.string().regex(/^(97[89])?\d{9}[\dX]$/, "Enter a valid 10 or 13 digit ISBN")),
  category: requiredText("Category", 40),
  publisher: z.string().trim().max(80, "Too long"),
  copies: intInRange("Copies", 1, 500),
  shelf: z.string().trim().regex(/^[A-Z]-?\d{1,3}$/i, "Use a shelf code like B-12"),
});
const bookFields: FieldConfig[] = [
  { name: "title", label: "Title", required: true, span: 2 },
  { name: "author", label: "Author", required: true },
  { name: "isbn", label: "ISBN", required: true, placeholder: "978-81-…" },
  { name: "category", label: "Category", type: "select", options: CATEGORIES.map((c) => ({ value: c, label: c })) },
  { name: "publisher", label: "Publisher" },
  { name: "copies", label: "Total copies", type: "number", min: 1, required: true, hint: "Available copies are adjusted automatically" },
  { name: "shelf", label: "Shelf", required: true, placeholder: "B-12" },
];

function IssueDialog({ open, onClose, books, preselect }: { open: boolean; onClose: () => void; books: Book[]; preselect?: Book }) {
  const qc = useQueryClient();
  const students = useQuery({ queryKey: ["admin-students"], queryFn: () => services.students.list(), enabled: open });
  const teachers = useQuery({ queryKey: ["teachers"], queryFn: () => col.teachers.list(), enabled: open });
  const [bookId, setBookId] = React.useState("");
  const [memberType, setMemberType] = React.useState<"Student" | "Teacher">("Student");
  const [memberQuery, setMemberQuery] = React.useState("");
  const [memberId, setMemberId] = React.useState("");
  const [due, setDue] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  React.useEffect(() => { if (open) { setBookId(preselect?.id ?? ""); setMemberType("Student"); setMemberQuery(""); setMemberId(""); setErrors({}); } }, [open, preselect]);
  React.useEffect(() => { setDue(addDays(new Date(), LOAN_DAYS[memberType]).toISOString().slice(0, 10)); setMemberId(""); }, [memberType]);
  const members = memberType === "Student"
    ? (students.data ?? []).filter((s) => s.status === "Active").map((s) => ({ id: s.id, name: s.name, sub: `${s.grade}-${s.section} · ${s.admissionNo}` }))
    : (teachers.data ?? []).map((t) => ({ id: t.id, name: t.name, sub: t.employeeId }));
  const q = memberQuery.trim().toLowerCase();
  const matches = q.length >= 2 ? members.filter((m) => `${m.name} ${m.sub}`.toLowerCase().includes(q)).slice(0, 30) : [];
  const issue = useMutation({
    mutationFn: async () => {
      const book = books.find((b) => b.id === bookId)!;
      const member = members.find((m) => m.id === memberId)!;
      const fresh = await col.books.get(book.id);
      if (!fresh || fresh.available < 1) throw new Error("No copies available — reserve it instead.");
      await col.books.update(book.id, { available: fresh.available - 1 });
      return col.bookIssues.create({ bookId: book.id, bookTitle: book.title, memberId: member.id, memberName: member.name, memberType, issuedOn: today(), dueOn: due, fine: 0, status: "Issued" });
    },
    onSuccess: (i) => { qc.invalidateQueries({ queryKey: ["books"] }); qc.invalidateQueries({ queryKey: ["book-issues"] }); toast.success("Book issued", { description: `${i.bookTitle} → ${i.memberName}, due ${formatDate(i.dueOn)}` }); onClose(); },
    onError: (e) => toast.error("Couldn't issue book", { description: (e as Error).message }),
  });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!bookId) errs.book = "Select a book";
    else if ((books.find((b) => b.id === bookId)?.available ?? 0) < 1) errs.book = "No copies available";
    if (!memberId) errs.member = "Search and select a member";
    if (!due || due <= today()) errs.due = "Due date must be after today";
    setErrors(errs);
    if (!Object.keys(errs).length) issue.mutate();
  };
  const chosen = members.find((m) => m.id === memberId);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form onSubmit={submit} noValidate>
          <DialogHeader><DialogTitle>Issue a book</DialogTitle><DialogDescription>Loan period: {LOAN_DAYS.Student} days for students, {LOAN_DAYS.Teacher} for teachers. Late fine {formatINR(FINE_PER_DAY)}/day.</DialogDescription></DialogHeader>
          <DialogBody className="space-y-4">
            <SelectField label="Book" required placeholder="Select book" value={bookId} onChange={(e) => setBookId(e.target.value)} error={errors.book}
              options={[...books].sort((a, b) => a.title.localeCompare(b.title)).map((b) => ({ value: b.id, label: `${b.title} — ${b.available}/${b.copies} available` }))} />
            <SelectField label="Member type" value={memberType} onChange={(e) => setMemberType(e.target.value as "Student" | "Teacher")} options={[{ value: "Student", label: "Student" }, { value: "Teacher", label: "Teacher" }]} />
            {chosen ? (
              <div className="flex items-center justify-between rounded-md border p-3 text-sm"><span><span className="block font-medium">{chosen.name}</span><span className="text-xs text-muted-foreground">{chosen.sub}</span></span><Button type="button" size="sm" variant="ghost" onClick={() => setMemberId("")}>Change</Button></div>
            ) : (
              <div>
                <TextField label={`Find ${memberType.toLowerCase()}`} required placeholder={memberType === "Student" ? "Name or admission no." : "Name or employee ID"} value={memberQuery} onChange={(e) => setMemberQuery(e.target.value)} error={errors.member} autoComplete="off" />
                {q.length >= 2 && (
                  <ul className="mt-1 max-h-48 overflow-y-auto rounded-md border" role="listbox" aria-label="Matching members">
                    {matches.length === 0 ? <li className="p-2 text-sm text-muted-foreground">No matches</li> : matches.map((m) => (
                      <li key={m.id}><button type="button" role="option" aria-selected={false} className="flex w-full justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none" onClick={() => setMemberId(m.id)}><span>{m.name}</span><span className="text-xs text-muted-foreground">{m.sub}</span></button></li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            <TextField label="Due date" type="date" required min={today()} value={due} onChange={(e) => setDue(e.target.value)} error={errors.due} />
          </DialogBody>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" loading={issue.isPending}><BookUp /> Issue book</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function LibraryPage() {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const books = useQuery({ queryKey: ["books"], queryFn: () => col.books.list() });
  const issues = useQuery({ queryKey: ["book-issues"], queryFn: () => col.bookIssues.list() });
  const [issuing, setIssuing] = React.useState<{ book?: Book } | null>(null);
  const B = books.data ?? [], I = issues.data ?? [];
  const out = I.filter((i) => !i.returnedOn && i.status !== "Reserved");
  const overdue = out.filter(isOverdue);
  const finesDue = overdue.reduce((s, i) => s + overdueDays(i) * FINE_PER_DAY, 0);

  const ret = useMutation({
    mutationFn: async ({ i, waive }: { i: BookIssue; waive: boolean }) => {
      const fine = waive ? 0 : overdueDays(i) * FINE_PER_DAY;
      const updated = await col.bookIssues.update(i.id, { returnedOn: today(), status: "Returned", fine });
      const b = await col.books.get(i.bookId);
      if (b) await col.books.update(b.id, { available: Math.min(b.copies, b.available + 1) });
      return updated;
    },
    onSuccess: (i) => { qc.invalidateQueries({ queryKey: ["books"] }); qc.invalidateQueries({ queryKey: ["book-issues"] }); toast.success("Book returned", { description: i.fine ? `Fine collected: ${formatINR(i.fine)}` : i.bookTitle }); },
    onError: (e) => toast.error("Return failed", { description: (e as Error).message }),
  });
  const renew = useMutation({
    mutationFn: (i: BookIssue) => col.bookIssues.update(i.id, { dueOn: addDays(new Date(), LOAN_DAYS[i.memberType]).toISOString().slice(0, 10), status: "Issued" }),
    onSuccess: (i) => { qc.invalidateQueries({ queryKey: ["book-issues"] }); toast.success("Loan renewed", { description: `New due date ${formatDate(i.dueOn)}` }); },
  });

  const bookCols: Column<Book>[] = [
    { id: "title", header: "Title", sortValue: (b) => b.title, cell: (b) => <span><span className="block font-medium">{b.title}</span><span className="block text-xs text-muted-foreground">{b.author}</span></span> },
    { id: "cat", header: "Category", cell: (b) => <Badge variant="muted">{b.category}</Badge>, hideBelow: "md" },
    { id: "isbn", header: "ISBN / shelf", cell: (b) => <span className="text-xs"><span className="block font-mono">{b.isbn}</span><span className="text-muted-foreground">Shelf {b.shelf}</span></span>, hideBelow: "lg" },
    { id: "avail", header: "Available", sortValue: (b) => b.available, cell: (b) => <Badge variant={b.available === 0 ? "destructive" : b.available <= 1 ? "warning" : "success"}>{b.available} / {b.copies}</Badge> },
  ];
  const issueCols: Column<BookIssue>[] = [
    { id: "book", header: "Book", sortValue: (i) => i.bookTitle, cell: (i) => <span className="font-medium">{i.bookTitle}</span> },
    { id: "member", header: "Member", sortValue: (i) => i.memberName, cell: (i) => <span><span className="block">{i.memberName}</span><span className="text-xs text-muted-foreground">{i.memberType}</span></span> },
    { id: "issued", header: "Issued", sortValue: (i) => i.issuedOn, cell: (i) => formatDate(i.issuedOn, "dd MMM yy"), hideBelow: "lg" },
    { id: "due", header: "Due", sortValue: (i) => i.dueOn, cell: (i) => <span className={isOverdue(i) ? "font-semibold text-destructive" : ""}>{formatDate(i.dueOn, "dd MMM yy")}{isOverdue(i) && <span className="block text-xs font-normal">{overdueDays(i)}d late · {formatINR(overdueDays(i) * FINE_PER_DAY)}</span>}</span> },
    { id: "status", header: "Status", cell: (i) => <StatusBadge status={i.returnedOn ? "Returned" : isOverdue(i) ? "Overdue" : i.status} /> },
  ];
  return (
    <>
      <PageHeader title="Library" description="Catalogue, circulation, reservations and fines." actions={<Button onClick={() => setIssuing({})} disabled={!B.length}><BookUp /> Issue book</Button>} />
      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Titles" value={B.length} icon={Library} tone="indigo" hint={`${B.reduce((s, b) => s + b.copies, 0)} copies`} />
        <StatCard label="On loan" value={out.length} icon={BookOpen} tone="cyan" />
        <StatCard label="Overdue" value={overdue.length} icon={TriangleAlert} tone="rose" />
        <StatCard label="Fines accrued" value={formatINR(finesDue)} icon={IndianRupee} tone="amber" hint={`${formatINR(FINE_PER_DAY)} per day late`} />
      </div>
      <Tabs defaultValue="circulation">
        <TabsList className="mb-4"><TabsTrigger value="circulation">Circulation</TabsTrigger><TabsTrigger value="catalogue">Catalogue</TabsTrigger></TabsList>
        <TabsContent value="circulation">
          <Card className="p-4">
            <DataTable data={issues.data} loading={issues.isPending} columns={issueCols} getRowId={(i) => i.id} caption="Book loans" searchText={(i) => `${i.bookTitle} ${i.memberName}`} searchPlaceholder="Search book or member…" defaultSort={{ id: "due", dir: "asc" }}
              filters={[
                { id: "state", label: "Status", options: [{ value: "out", label: "On loan" }, { value: "overdue", label: "Overdue" }, { value: "Reserved", label: "Reserved" }, { value: "Returned", label: "Returned" }], predicate: (i, v) => (v === "out" ? !i.returnedOn && i.status !== "Reserved" : v === "overdue" ? isOverdue(i) : v === "Returned" ? !!i.returnedOn : i.status === v && !i.returnedOn) },
                { id: "type", label: "Member", options: [{ value: "Student", label: "Students" }, { value: "Teacher", label: "Teachers" }], predicate: (i, v) => i.memberType === v },
              ]}
              exportConfig={{ filename: "library-loans", title: "Library loans", columns: [{ header: "Book", value: (i) => i.bookTitle }, { header: "Member", value: (i) => i.memberName }, { header: "Type", value: (i) => i.memberType }, { header: "Issued", value: (i) => formatDate(i.issuedOn) }, { header: "Due", value: (i) => formatDate(i.dueOn) }, { header: "Returned", value: (i) => (i.returnedOn ? formatDate(i.returnedOn) : "") }, { header: "Fine", value: (i) => (i.returnedOn ? i.fine : overdueDays(i) * FINE_PER_DAY) }] }}
              rowActions={(i) => i.returnedOn ? null : (
                <RowActionsMenu label={`Actions for ${i.bookTitle}`}>
                  {i.status !== "Reserved" && <DropdownMenuItem onSelect={async () => {
                    const fine = overdueDays(i) * FINE_PER_DAY;
                    const { confirmed } = await confirm({ title: `Return “${i.bookTitle}”?`, description: fine ? `${overdueDays(i)} days late — collect a fine of ${formatINR(fine)} from ${i.memberName}.` : `Returned on time by ${i.memberName}.`, confirmLabel: fine ? `Return & collect ${formatINR(fine)}` : "Mark returned" });
                    if (confirmed) ret.mutate({ i, waive: false });
                  }}><BookCheck /> Mark returned</DropdownMenuItem>}
                  {isOverdue(i) && <DropdownMenuItem onSelect={async () => { const { confirmed } = await confirm({ title: "Return and waive the fine?", description: `Waives ${formatINR(overdueDays(i) * FINE_PER_DAY)}. A reason is recorded.`, confirmLabel: "Waive fine", requireReason: true }); if (confirmed) ret.mutate({ i, waive: true }); }}><BookCheck /> Return, waive fine</DropdownMenuItem>}
                  {i.status !== "Reserved" && !isOverdue(i) && <DropdownMenuItem onSelect={() => renew.mutate(i)}><CalendarClock /> Renew loan</DropdownMenuItem>}
                  {i.status === "Reserved" && <DropdownMenuItem onSelect={async () => { const { confirmed } = await confirm({ title: "Cancel this reservation?", confirmLabel: "Cancel reservation", cancelLabel: "Keep", tone: "destructive" }); if (confirmed) { await col.bookIssues.remove(i.id); qc.invalidateQueries({ queryKey: ["book-issues"] }); toast.success("Reservation cancelled"); } }}>Cancel reservation</DropdownMenuItem>}
                </RowActionsMenu>
              )} />
          </Card>
        </TabsContent>
        <TabsContent value="catalogue">
          <Card className="p-4">
            <CrudTable<Book, z.infer<typeof bookSchema>> entityName="Book" queryKey={["books"]} service={col.books} columns={bookCols} fields={bookFields} schema={bookSchema} titleOf={(b) => b.title}
              canCreate canEdit canDelete defaultSort={{ id: "title", dir: "asc" }} pageSize={15} searchText={(b) => `${b.title} ${b.author} ${b.isbn} ${b.publisher}`}
              filters={[{ id: "cat", label: "Category", options: [...new Set(B.map((b) => b.category))].sort().map((c) => ({ value: c, label: c })), predicate: (b, v) => b.category === v }, { id: "avail", label: "Availability", options: [{ value: "yes", label: "Available" }, { value: "no", label: "All copies out" }], predicate: (b, v) => (v === "yes" ? b.available > 0 : b.available === 0) }]}
              exportColumns={[{ header: "Title", value: (b) => b.title }, { header: "Author", value: (b) => b.author }, { header: "ISBN", value: (b) => b.isbn }, { header: "Category", value: (b) => b.category }, { header: "Publisher", value: (b) => b.publisher }, { header: "Copies", value: (b) => b.copies }, { header: "Available", value: (b) => b.available }, { header: "Shelf", value: (b) => b.shelf }]}
              deleteWarning={(b) => (b.available < b.copies ? `${b.copies - b.available} copies are on loan. Collect them before removing this title.` : undefined)}
              toForm={(b) => (b ? { title: b.title, author: b.author, isbn: b.isbn, category: b.category, publisher: b.publisher, copies: b.copies, shelf: b.shelf } : { title: "", author: "", isbn: "", category: "Fiction", publisher: "", copies: 1, shelf: "" })}
              fromForm={(v, b) => ({ ...v, shelf: v.shelf.toUpperCase(), available: b ? Math.max(0, v.copies - (b.copies - b.available)) : v.copies })}
              view={(b) => [{ label: "Author", value: b.author }, { label: "ISBN", value: b.isbn }, { label: "Publisher", value: b.publisher || "—" }, { label: "Category", value: b.category }, { label: "Shelf", value: b.shelf }, { label: "Copies", value: `${b.available} of ${b.copies} available` }]}
              extraActions={(b) => (
                <>
                  {b.available > 0 && <DropdownMenuItem onSelect={() => setIssuing({ book: b })}><BookUp /> Issue this book</DropdownMenuItem>}
                </>
              )} />
          </Card>
        </TabsContent>
      </Tabs>
      <IssueDialog open={!!issuing} onClose={() => setIssuing(null)} books={B} preselect={issuing?.book} />
    </>
  );
}
