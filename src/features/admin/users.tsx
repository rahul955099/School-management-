import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";
import { Copy, KeyRound, LockOpen, Power, PowerOff, Save, ShieldCheck, TriangleAlert, Undo2 } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, Checkbox } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/common/page-header";
import { QueryBoundary, TableSkeleton } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { useConfirm } from "@/components/common/confirm";
import { CrudTable, type FieldConfig } from "@/components/data-display/crud";
import { DataTable, type Column } from "@/components/data-display/data-table";
import { useCan } from "@/hooks";
import { useUser } from "@/store/auth-store";
import { ROLES, ROLE_LIST } from "@/constants/roles";

/** Roles a school can assign. Platform roles are managed only by the platform team. */
const SCHOOL_ROLES = ROLE_LIST.filter((r) => r.portal !== "platform");
import { PERMISSION_GROUPS } from "@/constants/permissions";
import { services } from "@/services";
import { formatDateTime, timeAgo } from "@/lib/format";
import { email, indianMobile, personName } from "@/lib/validation";
import type { AuditLog, Role, UserAccount } from "@/types";

const schema = z.object({
  name: personName(),
  email,
  phone: indianMobile,
  role: z.string().min(1, "Select a role"),
  username: z.string().trim().min(4, "Username must be at least 4 characters").max(30).regex(/^[a-z0-9._]+$/, "Use lowercase letters, numbers, dots and underscores"),
  twoFactor: z.boolean(),
});
type Values = z.infer<typeof schema>;

function CredentialsDialog({ creds, onClose }: { creds: { name: string; username: string; temporaryPassword: string; expiresAt: string } | null; onClose: () => void }) {
  const [shown, setShown] = React.useState(false);
  React.useEffect(() => setShown(false), [creds]);
  return (
    <Dialog open={!!creds} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">
        {creds && (
          <>
            <DialogHeader><DialogTitle className="flex items-center gap-2"><KeyRound className="size-5 text-primary" /> Temporary credentials</DialogTitle><DialogDescription>For {creds.name}. Shown only once — share through a secure channel.</DialogDescription></DialogHeader>
            <DialogBody className="space-y-3">
              <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Username</p><p className="font-mono text-sm">{creds.username}</p></div>
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">One-time password</p>
                <div className="flex items-center gap-2">
                  <p className="flex-1 font-mono text-sm">{shown ? creds.temporaryPassword : "•".repeat(12)}</p>
                  <Button size="sm" variant="ghost" onClick={() => setShown((s) => !s)}>{shown ? "Hide" : "Reveal"}</Button>
                  <Button size="icon-sm" variant="ghost" aria-label="Copy password" onClick={async () => { await navigator.clipboard.writeText(creds.temporaryPassword); toast.success("Password copied"); }}><Copy /></Button>
                </div>
              </div>
              <p className="flex items-start gap-2 rounded-lg bg-warning/10 p-3 text-xs"><TriangleAlert className="mt-0.5 size-3.5 shrink-0" /> Expires {formatDateTime(creds.expiresAt)}. The user must set a new password at first sign-in. In production, credentials are generated and delivered by the server, never displayed in the browser.</p>
            </DialogBody>
            <DialogFooter><Button onClick={onClose}>Done</Button></DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Accounts() {
  const me = useUser()!;
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [creds, setCreds] = React.useState<{ name: string; username: string; temporaryPassword: string; expiresAt: string } | null>(null);
  const setStatus = useMutation({
    mutationFn: ({ u, status }: { u: UserAccount; status: UserAccount["status"] }) => services.admin.collections.users.update(u.id, { status }),
    onSuccess: (u) => { qc.invalidateQueries({ queryKey: ["users"] }); toast.success(`${u.name} is now ${u.status.toLowerCase()}`); },
    onError: (e) => toast.error("Couldn't update the account", { description: (e as Error).message }),
  });
  const gen = useMutation({
    mutationFn: (u: UserAccount) => services.admin.generateCredentials(u.id).then((c) => ({ ...c, name: u.name })),
    onSuccess: (c) => { qc.invalidateQueries({ queryKey: ["users"] }); setCreds(c); },
    onError: (e) => toast.error("Couldn't generate credentials", { description: (e as Error).message }),
  });
  const fields: FieldConfig[] = [
    { name: "name", label: "Full name", required: true }, { name: "username", label: "Username", required: true, hint: "Lowercase, used to sign in" },
    { name: "email", label: "Email", type: "email", required: true }, { name: "phone", label: "Mobile", type: "phone", required: true },
    { name: "role", label: "Role", type: "select", required: true, options: SCHOOL_ROLES.map((r) => ({ value: r.role, label: r.label })) },
    { name: "twoFactor", label: "Require two-factor authentication", type: "switch", hint: "OTP at every sign-in" },
  ];
  const columns: Column<UserAccount>[] = [
    { id: "name", header: "User", sortValue: (u) => u.name, cell: (u) => <span className="flex items-center gap-2"><Avatar name={u.name} size="xs" /><span><span className="block font-medium">{u.name}</span><span className="block text-xs text-muted-foreground">{u.email}</span></span></span> },
    { id: "role", header: "Role", sortValue: (u) => ROLES[u.role].label, cell: (u) => <Badge variant="secondary">{ROLES[u.role].label}</Badge> },
    { id: "2fa", header: "2FA", cell: (u) => (u.twoFactor ? <ShieldCheck className="size-4 text-success" aria-label="Enabled" /> : <span className="text-xs text-muted-foreground">Off</span>), hideBelow: "md" },
    { id: "last", header: "Last sign-in", sortValue: (u) => u.lastLogin ?? "", cell: (u) => (u.lastLogin ? timeAgo(u.lastLogin) : "Never"), hideBelow: "lg" },
    { id: "status", header: "Status", cell: (u) => <StatusBadge status={u.status} /> },
  ];
  return (
    <Card className="p-4">
      <CrudTable<UserAccount, Values>
        entityName="User" queryKey={["users"]} service={services.admin.collections.users} columns={columns} fields={fields} schema={schema} titleOf={(u) => u.name}
        canCreate canEdit canDelete
        searchText={(u) => `${u.name} ${u.email} ${u.username} ${u.phone}`}
        filters={[{ id: "role", label: "Role", options: SCHOOL_ROLES.map((r) => ({ value: r.role, label: r.label })), predicate: (u, v) => u.role === v }, { id: "status", label: "Status", options: ["Active", "Inactive", "Locked", "Invited"].map((s) => ({ value: s, label: s })), predicate: (u, v) => u.status === v }]}
        exportColumns={[{ header: "Name", value: (u) => u.name }, { header: "Username", value: (u) => u.username }, { header: "Email", value: (u) => u.email }, { header: "Role", value: (u) => ROLES[u.role].label }, { header: "Status", value: (u) => u.status }, { header: "2FA", value: (u) => (u.twoFactor ? "Yes" : "No") }]}
        deleteWarning={(u) => `${u.name}'s account will be permanently deleted and they will lose access immediately. Deactivating is usually safer.`}
        toForm={(u) => (u ? { name: u.name, email: u.email, phone: u.phone, role: u.role, username: u.username, twoFactor: u.twoFactor } : { name: "", email: "", phone: "", role: "receptionist", username: "", twoFactor: true })}
        fromForm={(v, u) => ({ ...v, role: v.role as Role, status: u?.status ?? "Invited", createdAt: u?.createdAt ?? new Date().toISOString(), lastLogin: u?.lastLogin })}
        view={(u) => [{ label: "Username", value: u.username }, { label: "Role", value: ROLES[u.role].label }, { label: "Email", value: u.email }, { label: "Phone", value: u.phone }, { label: "Two-factor", value: u.twoFactor ? "Enabled" : "Disabled" }, { label: "Created", value: formatDateTime(u.createdAt) }, { label: "Last sign-in", value: u.lastLogin ? formatDateTime(u.lastLogin) : "Never" }, { label: "Status", value: <StatusBadge status={u.status} /> }]}
        extraActions={(u) => (
          <>
            <DropdownMenuItem onSelect={async () => { const { confirmed } = await confirm({ title: `Generate new credentials for ${u.name}?`, description: "Any existing password stops working. The account moves to “Invited” until the user signs in and sets a new password.", confirmLabel: "Generate" }); if (confirmed) gen.mutate(u); }}><KeyRound /> Generate credentials</DropdownMenuItem>
            {u.status === "Locked" && <DropdownMenuItem onSelect={() => setStatus.mutate({ u, status: "Active" })}><LockOpen /> Unlock account</DropdownMenuItem>}
            {u.status === "Active" && u.email !== me.email && <DropdownMenuItem onSelect={async () => { const { confirmed, reason } = await confirm({ title: `Deactivate ${u.name}?`, description: "They will be signed out everywhere and cannot sign in until reactivated.", confirmLabel: "Deactivate", tone: "destructive", requireReason: true }); if (confirmed && reason) setStatus.mutate({ u, status: "Inactive" }); }}><PowerOff /> Deactivate</DropdownMenuItem>}
            {u.status === "Inactive" && <DropdownMenuItem onSelect={() => setStatus.mutate({ u, status: "Active" })}><Power /> Reactivate</DropdownMenuItem>}
          </>
        )}
      />
      <CredentialsDialog creds={creds} onClose={() => setCreds(null)} />
    </Card>
  );
}

function PermissionMatrix() {
  const can = useCan();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const query = useQuery({ queryKey: ["role-permissions"], queryFn: () => services.admin.getRolePermissions() });
  const staffRoles = ROLE_LIST.filter((r) => r.portal === "admin").map((r) => r.role);
  const [role, setRole] = React.useState<Role>("principal");
  const [draft, setDraft] = React.useState<string[]>([]);
  React.useEffect(() => { if (query.data) setDraft(query.data[role] ?? []); }, [query.data, role]);
  const saved = query.data?.[role] ?? [];
  const dirty = JSON.stringify([...draft].sort()) !== JSON.stringify([...saved].sort());
  const editable = can("permissions.manage") && role !== "super_admin";
  const save = useMutation({
    mutationFn: () => services.admin.setRolePermissions(role, draft),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["role-permissions"] }); toast.success(`${ROLES[role].label} permissions saved`, { description: "Logged in the audit trail." }); },
    onError: (e) => toast.error("Couldn't save permissions", { description: (e as Error).message }),
  });
  if (query.isPending) return <TableSkeleton />;
  return (
    <Card>
      <CardHeaderRow title="Role permissions" description="What each staff role can see and do. The server enforces these rules on every request." action={
        <div className="flex items-center gap-2"><Label htmlFor="perm-role" className="sr-only">Role</Label><Select id="perm-role" value={role} onValueChange={(v) => setRole(v as Role)} options={staffRoles.map((r) => ({ value: r, label: ROLES[r].label }))} className="w-52" /></div>
      } />
      <CardContent className="space-y-5">
        <p className="text-sm text-muted-foreground">{ROLES[role].description}{role === "super_admin" && " Super Admin always has every permission."}</p>
        {PERMISSION_GROUPS.map((g) => (
          <fieldset key={g.group} className="rounded-xl border p-4">
            <legend className="px-1 text-sm font-semibold">{g.group}</legend>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {g.items.map((p) => (
                <label key={p.key} className="flex items-center gap-2 text-sm">
                  <Checkbox disabled={!editable} checked={draft.includes(p.key)} onCheckedChange={(c) => setDraft((d) => (c ? [...d, p.key] : d.filter((x) => x !== p.key)))} />
                  {p.label}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        {editable && (
          <div className="flex justify-end gap-2">
            <Button variant="outline" disabled={!dirty} onClick={() => setDraft(saved)}><Undo2 /> Discard</Button>
            <Button disabled={!dirty} loading={save.isPending} onClick={async () => {
              const removed = saved.filter((p) => !draft.includes(p)).length;
              const added = draft.filter((p) => !saved.includes(p)).length;
              const { confirmed } = await confirm({ title: `Update ${ROLES[role].label} permissions?`, description: `${added} added, ${removed} removed. This affects every user with this role.`, confirmLabel: "Save permissions", requireText: removed > 3 ? ROLES[role].label.toUpperCase() : undefined });
              if (confirmed) save.mutate();
            }}><Save /> Save permissions</Button>
          </div>
        )}
        <p className="text-xs text-muted-foreground">Development note: in this frontend-only phase, navigation is filtered by the built-in role map; saved changes are stored by the mock service and will be enforced by the backend in Phase 2.</p>
      </CardContent>
    </Card>
  );
}

function AuditTrail() {
  const query = useQuery({ queryKey: ["audit-logs"], queryFn: () => services.admin.collections.auditLogs.list() });
  const columns: Column<AuditLog>[] = [
    { id: "at", header: "Time", sortValue: (l) => l.at, cell: (l) => <span className="whitespace-nowrap text-sm">{formatDateTime(l.at)}</span> },
    { id: "actor", header: "User", sortValue: (l) => l.actor, cell: (l) => <span><span className="block font-medium">{l.actor}</span><span className="block text-xs text-muted-foreground">{l.actorRole}</span></span> },
    { id: "action", header: "Action", sortValue: (l) => l.action, cell: (l) => <Badge variant="muted">{l.action}</Badge> },
    { id: "details", header: "Details", cell: (l) => <span className="text-sm">{l.entity}: {l.details}</span>, hideBelow: "md" },
    { id: "ip", header: "IP", cell: (l) => <span className="font-mono text-xs">{l.ip}</span>, hideBelow: "lg" },
  ];
  const actions = [...new Set((query.data ?? []).map((l) => l.action))];
  return (
    <Card className="p-4">
      <QueryBoundary query={query} skeleton={<TableSkeleton />}>
        {(logs) => (
          <DataTable data={logs} columns={columns} getRowId={(l) => l.id} searchText={(l) => `${l.actor} ${l.action} ${l.entity} ${l.details} ${l.ip}`} searchPlaceholder="Search audit log…" defaultSort={{ id: "at", dir: "desc" }} caption="Audit log"
            filters={[{ id: "action", label: "Action", options: actions.map((a) => ({ value: a, label: a })), predicate: (l, v) => l.action === v }]}
            exportConfig={{ filename: "audit-log", title: "Audit log", columns: [{ header: "Time", value: (l) => formatDateTime(l.at) }, { header: "User", value: (l) => l.actor }, { header: "Role", value: (l) => l.actorRole }, { header: "Action", value: (l) => l.action }, { header: "Entity", value: (l) => l.entity }, { header: "Details", value: (l) => l.details }, { header: "IP", value: (l) => l.ip }] }} />
        )}
      </QueryBoundary>
    </Card>
  );
}

export default function UsersPage() {
  return (
    <>
      <PageHeader title="Users & access" description="User accounts, role permissions and the audit trail." />
      <Tabs defaultValue="accounts">
        <TabsList className="mb-4"><TabsTrigger value="accounts">Accounts</TabsTrigger><TabsTrigger value="roles">Roles & permissions</TabsTrigger><TabsTrigger value="audit">Audit log</TabsTrigger></TabsList>
        <TabsContent value="accounts"><Accounts /></TabsContent>
        <TabsContent value="roles"><PermissionMatrix /></TabsContent>
        <TabsContent value="audit"><AuditTrail /></TabsContent>
      </Tabs>
    </>
  );
}
