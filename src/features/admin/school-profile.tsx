import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Building2, ImageUp, MapPin, Save, Undo2, Users } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/common/page-header";
import { PageSkeleton, QueryBoundary } from "@/components/common/states";
import { FormErrorSummary, SelectField, TextField, TextAreaField } from "@/components/forms";
import { LogoMark } from "@/components/navigation/logo";
import { services } from "@/services";
import { formatNumber } from "@/lib/format";
import { email, indianMobile, intInRange, requiredText, validateFile } from "@/lib/validation";
import { ACADEMIC_YEARS, ALLOWED_IMAGE_EXTENSIONS } from "@/constants";
import type { SchoolProfile } from "@/types";

const schema = z.object({
  name: requiredText("School name", 120),
  code: requiredText("School code", 20),
  affiliation: requiredText("Affiliation board", 40),
  affiliationNo: requiredText("Affiliation number", 30),
  established: intInRange("Year established", 1800, new Date().getFullYear()),
  principal: requiredText("Principal", 80),
  email,
  phone: indianMobile,
  website: z.string().trim().url("Enter a valid URL starting with https://").or(z.literal("")),
  address: requiredText("Address", 200),
  city: requiredText("City", 60),
  state: requiredText("State", 60),
  pincode: z.string().regex(/^[1-9]\d{5}$/, "Enter a valid 6-digit PIN code"),
  academicYear: z.string().min(1),
  start: z.string().regex(/^\d{2}:\d{2}$/, "Enter a time"),
  end: z.string().regex(/^\d{2}:\d{2}$/, "Enter a time"),
  saturday: requiredText("Saturday timings", 40),
}).refine((v) => v.end > v.start, { path: ["end"], message: "End time must be after start time" });
type Values = z.infer<typeof schema>;

const toForm = (p: SchoolProfile): Values => ({ ...p, phone: p.phone.replace(/\D/g, "").slice(-10), start: p.timings.start, end: p.timings.end, saturday: p.timings.saturday });

function ProfileForm({ profile }: { profile: SchoolProfile }) {
  const qc = useQueryClient();
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: toForm(profile) });
  const [logo, setLogo] = React.useState<string | undefined>(profile.logoUrl);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const save = useMutation({
    mutationFn: (v: Values) => services.admin.updateSchoolProfile({ name: v.name, code: v.code, affiliation: v.affiliation, affiliationNo: v.affiliationNo, established: v.established, principal: v.principal, email: v.email, phone: v.phone, website: v.website, address: v.address, city: v.city, state: v.state, pincode: v.pincode, academicYear: v.academicYear, timings: { start: v.start, end: v.end, saturday: v.saturday }, logoUrl: logo }),
    onSuccess: (p) => { qc.setQueryData(["school-profile"], p); form.reset(toForm(p)); toast.success("School profile saved"); },
    onError: (e) => toast.error("Couldn't save the profile", { description: (e as Error).message }),
  });
  const { errors, isDirty, submitCount } = form.formState;
  const onLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const err = validateFile(f, ALLOWED_IMAGE_EXTENSIONS, 2);
    if (err) return toast.error("Logo not accepted", { description: err });
    setLogo(URL.createObjectURL(f));
    toast.success("Logo selected", { description: "Save the profile to apply it." });
  };
  const logoDirty = logo !== profile.logoUrl;
  return (
    <form onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate className="space-y-6">
      {submitCount > 0 && <FormErrorSummary errors={errors} />}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          <Card>
            <CardHeaderRow title="Institution" />
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <TextField label="School name" required className="sm:col-span-2" error={errors.name?.message} {...form.register("name")} />
              <TextField label="School code" required error={errors.code?.message} {...form.register("code")} />
              <TextField label="Year established" type="number" required error={errors.established?.message} {...form.register("established", { valueAsNumber: true })} />
              <SelectField label="Affiliation board" required options={["CBSE", "ICSE", "State Board", "IB", "Cambridge (IGCSE)"].map((b) => ({ value: b, label: b }))} error={errors.affiliation?.message} {...form.register("affiliation")} />
              <TextField label="Affiliation number" required error={errors.affiliationNo?.message} {...form.register("affiliationNo")} />
              <TextField label="Principal" required error={errors.principal?.message} {...form.register("principal")} />
              <SelectField label="Current academic year" options={ACADEMIC_YEARS.map((y) => ({ value: y, label: y }))} {...form.register("academicYear")} />
            </CardContent>
          </Card>
          <Card>
            <CardHeaderRow title="Contact & address" />
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <TextField label="Email" type="email" required error={errors.email?.message} {...form.register("email")} />
              <TextField label="Phone" required inputMode="numeric" maxLength={10} leading={<span className="text-sm">+91</span>} error={errors.phone?.message} {...form.register("phone", { onChange: (e) => { e.target.value = e.target.value.replace(/\D/g, "").slice(0, 10); } })} />
              <TextField label="Website" type="url" className="sm:col-span-2" error={errors.website?.message} {...form.register("website")} />
              <TextAreaField label="Address" required className="sm:col-span-2" error={errors.address?.message} {...form.register("address")} />
              <TextField label="City" required error={errors.city?.message} {...form.register("city")} />
              <TextField label="State" required error={errors.state?.message} {...form.register("state")} />
              <TextField label="PIN code" required inputMode="numeric" maxLength={6} error={errors.pincode?.message} {...form.register("pincode")} />
            </CardContent>
          </Card>
          <Card>
            <CardHeaderRow title="School timings" />
            <CardContent className="grid gap-4 sm:grid-cols-3">
              <TextField label="Weekday start" type="time" required error={errors.start?.message} {...form.register("start")} />
              <TextField label="Weekday end" type="time" required error={errors.end?.message} {...form.register("end")} />
              <TextField label="Saturday" required placeholder="08:00 – 12:30" error={errors.saturday?.message} {...form.register("saturday")} />
            </CardContent>
          </Card>
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeaderRow title="Logo" />
            <CardContent className="flex flex-col items-center gap-4">
              <div className="flex size-28 items-center justify-center overflow-hidden rounded-2xl border bg-muted/40">{logo ? <img src={logo} alt="School logo" className="size-full object-contain" /> : <LogoMark className="size-16" />}</div>
              <input ref={fileRef} type="file" accept={ALLOWED_IMAGE_EXTENSIONS.map((e) => `.${e}`).join(",")} className="sr-only" onChange={onLogo} aria-label="Upload logo" />
              <div className="flex gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()}><ImageUp /> Upload</Button>
                {logo && <Button type="button" variant="ghost" size="sm" onClick={() => setLogo(undefined)}>Remove</Button>}
              </div>
              <p className="text-center text-xs text-muted-foreground">PNG, JPG or SVG, max 2 MB. Square images work best.</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeaderRow title="Branches" description={`${profile.branches.length} campuses`} />
            <CardContent className="space-y-2.5">
              {profile.branches.map((b) => (
                <div key={b.id} className="rounded-lg border p-3">
                  <p className="flex items-center gap-2 text-sm font-medium"><Building2 className="size-4 text-primary" /> {b.name}</p>
                  <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-muted-foreground"><span className="flex items-center gap-1"><MapPin className="size-3" /> {b.city}</span><span className="flex items-center gap-1"><Users className="size-3" /> {formatNumber(b.students)} students</span><span>Head: {b.head}</span></p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
      <div className="sticky bottom-0 -mx-4 flex justify-end gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-xl sm:border">
        <Button type="button" variant="outline" disabled={!isDirty && !logoDirty} onClick={() => { form.reset(toForm(profile)); setLogo(profile.logoUrl); }}><Undo2 /> Discard changes</Button>
        <Button type="submit" loading={save.isPending} disabled={!isDirty && !logoDirty}><Save /> Save profile</Button>
      </div>
    </form>
  );
}

export default function SchoolProfilePage() {
  const query = useQuery({ queryKey: ["school-profile"], queryFn: () => services.admin.getSchoolProfile() });
  return (
    <>
      <PageHeader title="School profile" description="Institution details shown on report cards, receipts and communications." />
      <QueryBoundary query={query} skeleton={<PageSkeleton variant="cards" stats={0} />}>{(p) => <ProfileForm profile={p} />}</QueryBoundary>
    </>
  );
}
