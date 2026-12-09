import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { differenceInCalendarDays } from "date-fns";
import { Bus, IdCard, MapPin, Route as RouteIcon, ShieldAlert, Users } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { StatusBadge } from "@/components/common/status-badge";
import { CrudTable, type FieldConfig } from "@/components/data-display/crud";
import type { Column } from "@/components/data-display/data-table";
import { services } from "@/services";
import { formatDate, formatINR, formatPhone } from "@/lib/format";
import { dateString, feeAmount, indianMobile, intInRange, personName, requiredText } from "@/lib/validation";
import type { Driver, TransportRoute, Vehicle } from "@/types";

const col = services.admin.collections;
const daysLeft = (d: string) => differenceInCalendarDays(new Date(d), new Date());
function Expiry({ date }: { date: string }) {
  const n = daysLeft(date);
  return <span className={n < 0 ? "font-semibold text-destructive" : n <= 30 ? "font-medium text-warning" : ""}>{formatDate(date, "dd MMM yy")}<span className="block text-xs font-normal text-muted-foreground">{n < 0 ? `expired ${-n}d ago` : `${n}d left`}</span></span>;
}

const vehicleSchema = z.object({
  regNo: z.string().trim().toUpperCase().regex(/^[A-Z]{2}\s?\d{1,2}\s?[A-Z]{0,3}\s?\d{4}$/, "Use the Indian format, e.g. TS 09 EA 4521"),
  type: z.enum(["Bus", "Mini Bus", "Van"]),
  capacity: intInRange("Capacity", 4, 80),
  driverId: z.string(),
  routeId: z.string(),
  status: z.enum(["Active", "Maintenance", "Inactive"]),
  insuranceExpiry: dateString("Insurance expiry"),
  fitnessExpiry: dateString("Fitness certificate expiry"),
  gpsDeviceId: z.string().trim().max(30, "Too long"),
});
const driverSchema = z.object({
  name: personName("Driver name"),
  phone: indianMobile,
  licenseNo: z.string().trim().toUpperCase().regex(/^[A-Z]{2}\d{2}\s?\d{4,11}$/, "Enter a valid DL number, e.g. TS0920190012345"),
  licenseExpiry: dateString("Licence expiry"),
  experienceYears: intInRange("Experience", 0, 50),
  status: z.enum(["On Duty", "Off Duty", "On Leave"]),
});
const STOP_RE = /^([01]\d|2[0-3]):[0-5]\d\s+\S.*$/;
const routeSchema = z.object({
  name: requiredText("Route name", 60),
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{2,10}$/, "2–10 letters, digits or hyphens"),
  distanceKm: intInRange("Distance", 1, 150),
  vehicleId: z.string(),
  monthlyFee: feeAmount,
  stops: z.string().trim().min(1, "Add at least one stop").refine((s) => s.split("\n").map((l) => l.trim()).filter(Boolean).every((l) => STOP_RE.test(l)), "Each line must be ‘HH:mm Stop name’, e.g. 07:05 Kukatpally Metro"),
});

export default function TransportPage() {
  const vehicles = useQuery({ queryKey: ["vehicles"], queryFn: () => col.vehicles.list() });
  const drivers = useQuery({ queryKey: ["drivers"], queryFn: () => col.drivers.list() });
  const routes = useQuery({ queryKey: ["routes"], queryFn: () => col.routes.list() });
  const V = vehicles.data ?? [], D = drivers.data ?? [], R = routes.data ?? [];
  const driverName = (id: string) => D.find((d) => d.id === id)?.name ?? "Unassigned";
  const routeName = (id: string) => R.find((r) => r.id === id)?.name ?? "Unassigned";
  const vehicleReg = (id: string) => V.find((v) => v.id === id)?.regNo ?? "Unassigned";
  const alerts = [
    ...V.flatMap((v) => [{ what: "Insurance", d: v.insuranceExpiry }, { what: "Fitness certificate", d: v.fitnessExpiry }].filter((x) => daysLeft(x.d) <= 30).map((x) => ({ key: `${v.id}${x.what}`, label: `${v.regNo} · ${x.what}`, days: daysLeft(x.d) }))),
    ...D.filter((d) => daysLeft(d.licenseExpiry) <= 30).map((d) => ({ key: d.id, label: `${d.name} · Driving licence`, days: daysLeft(d.licenseExpiry) })),
  ].sort((a, b) => a.days - b.days);
  const riders = R.reduce((s, r) => s + r.studentsCount, 0);
  const seats = V.filter((v) => v.status === "Active").reduce((s, v) => s + v.capacity, 0);

  const vehicleFields: FieldConfig[] = [
    { name: "regNo", label: "Registration no.", required: true, placeholder: "TS 09 EA 4521" },
    { name: "type", label: "Type", type: "select", options: ["Bus", "Mini Bus", "Van"].map((t) => ({ value: t, label: t })) },
    { name: "capacity", label: "Seating capacity", type: "number", min: 4, max: 80, required: true },
    { name: "status", label: "Status", type: "select", options: ["Active", "Maintenance", "Inactive"].map((t) => ({ value: t, label: t })) },
    { name: "driverId", label: "Driver", type: "select", options: [{ value: "", label: "Unassigned" }, ...D.map((d) => ({ value: d.id, label: d.name }))] },
    { name: "routeId", label: "Route", type: "select", options: [{ value: "", label: "Unassigned" }, ...R.map((r) => ({ value: r.id, label: `${r.code} · ${r.name}` }))] },
    { name: "insuranceExpiry", label: "Insurance expiry", type: "date", required: true },
    { name: "fitnessExpiry", label: "Fitness certificate expiry", type: "date", required: true },
    { name: "gpsDeviceId", label: "GPS device ID", placeholder: "Optional", span: 2 },
  ];
  const driverFields: FieldConfig[] = [
    { name: "name", label: "Full name", required: true },
    { name: "phone", label: "Mobile", type: "phone", required: true },
    { name: "licenseNo", label: "Driving licence no.", required: true },
    { name: "licenseExpiry", label: "Licence expiry", type: "date", required: true },
    { name: "experienceYears", label: "Experience (years)", type: "number", min: 0, max: 50 },
    { name: "status", label: "Status", type: "select", options: ["On Duty", "Off Duty", "On Leave"].map((t) => ({ value: t, label: t })) },
  ];
  const routeFields: FieldConfig[] = [
    { name: "name", label: "Route name", required: true },
    { name: "code", label: "Route code", required: true, placeholder: "R-07" },
    { name: "distanceKm", label: "Distance (km)", type: "number", min: 1, max: 150 },
    { name: "monthlyFee", label: "Monthly fee (₹)", type: "number", min: 1, required: true },
    { name: "vehicleId", label: "Vehicle", type: "select", span: 2, options: [{ value: "", label: "Unassigned" }, ...V.map((v) => ({ value: v.id, label: `${v.regNo} (${v.type}, ${v.capacity} seats)` }))] },
    { name: "stops", label: "Stops & pickup times", type: "textarea", span: 2, required: true, hint: "One stop per line in pickup order: HH:mm Stop name" },
  ];

  const vCols: Column<Vehicle>[] = [
    { id: "reg", header: "Vehicle", sortValue: (v) => v.regNo, cell: (v) => <span><span className="block font-medium">{v.regNo}</span><span className="block text-xs text-muted-foreground">{v.type} · {v.capacity} seats</span></span> },
    { id: "route", header: "Route / driver", cell: (v) => <span><span className="block">{routeName(v.routeId)}</span><span className="block text-xs text-muted-foreground">{driverName(v.driverId)}</span></span>, hideBelow: "md" },
    { id: "ins", header: "Insurance", sortValue: (v) => v.insuranceExpiry, cell: (v) => <Expiry date={v.insuranceExpiry} />, hideBelow: "lg" },
    { id: "fit", header: "Fitness", sortValue: (v) => v.fitnessExpiry, cell: (v) => <Expiry date={v.fitnessExpiry} />, hideBelow: "lg" },
    { id: "status", header: "Status", cell: (v) => <StatusBadge status={v.status} /> },
  ];
  const dCols: Column<Driver>[] = [
    { id: "name", header: "Driver", sortValue: (d) => d.name, cell: (d) => <span><span className="block font-medium">{d.name}</span><span className="block text-xs text-muted-foreground">{formatPhone(d.phone)}</span></span> },
    { id: "lic", header: "Licence", cell: (d) => <span className="font-mono text-xs">{d.licenseNo}</span>, hideBelow: "md" },
    { id: "exp", header: "Licence expiry", sortValue: (d) => d.licenseExpiry, cell: (d) => <Expiry date={d.licenseExpiry} /> },
    { id: "years", header: "Experience", sortValue: (d) => d.experienceYears, cell: (d) => `${d.experienceYears} yrs`, hideBelow: "lg" },
    { id: "status", header: "Status", cell: (d) => <Badge variant={d.status === "On Duty" ? "success" : d.status === "On Leave" ? "warning" : "muted"}>{d.status}</Badge> },
  ];
  const rCols: Column<TransportRoute>[] = [
    { id: "name", header: "Route", sortValue: (r) => r.code, cell: (r) => <span><span className="block font-medium">{r.code} · {r.name}</span><span className="block text-xs text-muted-foreground">{r.stops.length} stops · {r.distanceKm} km</span></span> },
    { id: "veh", header: "Vehicle", cell: (r) => vehicleReg(r.vehicleId), hideBelow: "md" },
    { id: "students", header: "Students", sortValue: (r) => r.studentsCount, cell: (r) => { const cap = V.find((v) => v.id === r.vehicleId)?.capacity; return <span className={cap && r.studentsCount > cap ? "font-semibold text-destructive" : ""}>{r.studentsCount}{cap ? ` / ${cap}` : ""}</span>; } },
    { id: "fee", header: "Monthly fee", sortValue: (r) => r.monthlyFee, cell: (r) => formatINR(r.monthlyFee), hideBelow: "sm" },
  ];

  return (
    <>
      <PageHeader title="Transport" description="Fleet, drivers, routes, pickup schedules and compliance." />
      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Vehicles" value={V.length} icon={Bus} tone="indigo" hint={`${V.filter((v) => v.status === "Active").length} active · ${V.filter((v) => v.status === "Maintenance").length} in maintenance`} />
        <StatCard label="Routes" value={R.length} icon={RouteIcon} tone="cyan" />
        <StatCard label="Students using transport" value={riders} icon={Users} tone="violet" hint={seats ? `${Math.round((riders / seats) * 100)}% of active seats` : undefined} />
        <StatCard label="Compliance alerts" value={alerts.length} icon={ShieldAlert} tone={alerts.length ? "rose" : "emerald"} hint="Expired or due within 30 days" />
      </div>
      {alerts.length > 0 && (
        <Card className="mb-6 border-warning/40">
          <CardHeaderRow title="Documents expiring" description="Vehicles must not run with expired insurance or fitness certificates." />
          <CardContent><ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{alerts.slice(0, 9).map((a) => <li key={a.key} className="flex items-center justify-between gap-2 rounded-md border p-2 text-sm"><span className="truncate">{a.label}</span><Badge variant={a.days < 0 ? "destructive" : "warning"}>{a.days < 0 ? "Expired" : `${a.days}d`}</Badge></li>)}</ul>{alerts.length > 9 && <p className="mt-2 text-xs text-muted-foreground">+{alerts.length - 9} more — sort the Vehicles and Drivers tables by expiry.</p>}</CardContent>
        </Card>
      )}
      <Tabs defaultValue="routes">
        <TabsList className="mb-4"><TabsTrigger value="routes">Routes</TabsTrigger><TabsTrigger value="vehicles">Vehicles</TabsTrigger><TabsTrigger value="drivers">Drivers</TabsTrigger></TabsList>
        <TabsContent value="routes">
          <Card className="p-4">
            <CrudTable<TransportRoute, z.infer<typeof routeSchema>> entityName="Route" queryKey={["routes"]} service={col.routes} columns={rCols} fields={routeFields} schema={routeSchema} titleOf={(r) => `${r.code} ${r.name}`}
              canCreate canEdit canDelete defaultSort={{ id: "name", dir: "asc" }} searchText={(r) => `${r.code} ${r.name} ${r.stops.map((s) => s.name).join(" ")}`}
              exportColumns={[{ header: "Code", value: (r) => r.code }, { header: "Route", value: (r) => r.name }, { header: "Vehicle", value: (r) => vehicleReg(r.vehicleId) }, { header: "Students", value: (r) => r.studentsCount }, { header: "Distance km", value: (r) => r.distanceKm }, { header: "Monthly fee", value: (r) => r.monthlyFee }, { header: "Stops", value: (r) => r.stops.map((s) => `${s.time} ${s.name}`).join("; ") }]}
              deleteWarning={(r) => `${r.studentsCount} students are assigned to this route. Reassign them before the next school day.`}
              toForm={(r) => (r ? { name: r.name, code: r.code, distanceKm: r.distanceKm, vehicleId: r.vehicleId, monthlyFee: r.monthlyFee, stops: r.stops.map((s) => `${s.time} ${s.name}`).join("\n") } : { name: "", code: "", distanceKm: 10, vehicleId: "", monthlyFee: 1800, stops: "" })}
              fromForm={(v, r) => ({ ...v, studentsCount: r?.studentsCount ?? 0, stops: v.stops.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => ({ time: l.slice(0, 5), name: l.slice(5).trim() })) })}
              view={(r) => [{ label: "Vehicle", value: vehicleReg(r.vehicleId) }, { label: "Driver", value: driverName(V.find((v) => v.id === r.vehicleId)?.driverId ?? "") }, { label: "Students", value: r.studentsCount }, { label: "Monthly fee", value: formatINR(r.monthlyFee) }, { label: "Stops", value: <ol className="space-y-1">{r.stops.map((s, i) => <li key={i} className="flex gap-2"><MapPin className="mt-0.5 size-3.5 text-muted-foreground" /><span className="tabular-nums text-muted-foreground">{s.time}</span> {s.name}</li>)}</ol> }]} />
          </Card>
        </TabsContent>
        <TabsContent value="vehicles">
          <Card className="p-4">
            <CrudTable<Vehicle, z.infer<typeof vehicleSchema>> entityName="Vehicle" queryKey={["vehicles"]} service={col.vehicles} columns={vCols} fields={vehicleFields} schema={vehicleSchema} titleOf={(v) => v.regNo}
              canCreate canEdit canDelete defaultSort={{ id: "reg", dir: "asc" }} searchText={(v) => `${v.regNo} ${routeName(v.routeId)} ${driverName(v.driverId)}`}
              filters={[{ id: "status", label: "Status", options: ["Active", "Maintenance", "Inactive"].map((s) => ({ value: s, label: s })), predicate: (v, s) => v.status === s }, { id: "exp", label: "Compliance", options: [{ value: "due", label: "Expired / due in 30 days" }], predicate: (v) => daysLeft(v.insuranceExpiry) <= 30 || daysLeft(v.fitnessExpiry) <= 30 }]}
              exportColumns={[{ header: "Reg no", value: (v) => v.regNo }, { header: "Type", value: (v) => v.type }, { header: "Capacity", value: (v) => v.capacity }, { header: "Route", value: (v) => routeName(v.routeId) }, { header: "Driver", value: (v) => driverName(v.driverId) }, { header: "Insurance expiry", value: (v) => formatDate(v.insuranceExpiry) }, { header: "Fitness expiry", value: (v) => formatDate(v.fitnessExpiry) }, { header: "Status", value: (v) => v.status }]}
              toForm={(v) => (v ? { regNo: v.regNo, type: v.type, capacity: v.capacity, driverId: v.driverId, routeId: v.routeId, status: v.status, insuranceExpiry: v.insuranceExpiry.slice(0, 10), fitnessExpiry: v.fitnessExpiry.slice(0, 10), gpsDeviceId: v.gpsDeviceId } : { regNo: "", type: "Bus", capacity: 40, driverId: "", routeId: "", status: "Active", insuranceExpiry: "", fitnessExpiry: "", gpsDeviceId: "" })}
              fromForm={(v) => v}
              view={(v) => [{ label: "Type", value: `${v.type}, ${v.capacity} seats` }, { label: "Route", value: routeName(v.routeId) }, { label: "Driver", value: driverName(v.driverId) }, { label: "Insurance", value: <Expiry date={v.insuranceExpiry} /> }, { label: "Fitness", value: <Expiry date={v.fitnessExpiry} /> }, { label: "GPS device", value: v.gpsDeviceId || "Not fitted" }, { label: "Status", value: <StatusBadge status={v.status} /> }]} />
          </Card>
        </TabsContent>
        <TabsContent value="drivers">
          <Card className="p-4">
            <CrudTable<Driver, z.infer<typeof driverSchema>> entityName="Driver" queryKey={["drivers"]} service={col.drivers} columns={dCols} fields={driverFields} schema={driverSchema} titleOf={(d) => d.name}
              canCreate canEdit canDelete defaultSort={{ id: "name", dir: "asc" }} searchText={(d) => `${d.name} ${d.phone} ${d.licenseNo}`}
              filters={[{ id: "status", label: "Status", options: ["On Duty", "Off Duty", "On Leave"].map((s) => ({ value: s, label: s })), predicate: (d, s) => d.status === s }]}
              exportColumns={[{ header: "Name", value: (d) => d.name }, { header: "Mobile", value: (d) => d.phone }, { header: "Licence", value: (d) => d.licenseNo }, { header: "Licence expiry", value: (d) => formatDate(d.licenseExpiry) }, { header: "Experience", value: (d) => d.experienceYears }, { header: "Status", value: (d) => d.status }]}
              deleteWarning={(d) => { const v = V.filter((x) => x.driverId === d.id); return v.length ? `${d.name} is assigned to ${v.map((x) => x.regNo).join(", ")}. Assign another driver first.` : undefined; }}
              toForm={(d) => (d ? { name: d.name, phone: d.phone, licenseNo: d.licenseNo, licenseExpiry: d.licenseExpiry.slice(0, 10), experienceYears: d.experienceYears, status: d.status } : { name: "", phone: "", licenseNo: "", licenseExpiry: "", experienceYears: 0, status: "Off Duty" })}
              fromForm={(v) => v}
              view={(d) => [{ label: "Mobile", value: <span className="inline-flex items-center gap-1">{formatPhone(d.phone)}</span> }, { label: "Licence", value: <span className="inline-flex items-center gap-1"><IdCard className="size-3.5" /> {d.licenseNo}</span> }, { label: "Licence expiry", value: <Expiry date={d.licenseExpiry} /> }, { label: "Experience", value: `${d.experienceYears} years` }, { label: "Status", value: d.status }]} />
          </Card>
        </TabsContent>
      </Tabs>
    </>
  );
}
