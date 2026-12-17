import { DEFAULT_ROLE_PERMISSIONS, PERMISSION_CATALOGUE, ROLE_TEMPLATE_INFO } from "@sms/shared";
import type { Db } from "../database/clients";

/**
 * Reference data every environment needs (not demo data): the permission catalogue, the 13
 * school role templates, subscription plans and the platform settings row. Idempotent.
 * Runs as the schema owner (acharya_migrator); these tables have no row-level security.
 *
 * PLACEHOLDERS: plan prices, limits and the support contact below mirror the Phase 2 mock
 * catalogue and must be confirmed by the business before production.
 */
export const PLANS = [
  {
    id: "trial", name: "Free trial", tagline: "Explore every module for 30 days", annual: 0, monthly: 0, cycles: ["monthly"], trialDays: 30, sortOrder: 0,
    limits: { students: 200, staff: 25, storageGb: 5, aiQueriesPerMonth: 500, branches: 1 },
    features: ["All core modules", "Sample data import", "Email support"], support: "Email (2 business days)", highlighted: false,
  },
  {
    id: "basic", name: "Basic", tagline: "Core ERP for small schools", annual: 60000, monthly: 5500, cycles: ["annual", "monthly"], trialDays: null, sortOrder: 1,
    limits: { students: 500, staff: 50, storageGb: 25, aiQueriesPerMonth: 2000, branches: 1 },
    features: ["Students, attendance & timetable", "Fees & receipts", "Parent app", "Email support"], support: "Email (1 business day)", highlighted: false,
  },
  {
    id: "standard", name: "Standard", tagline: "Academics, finance and communication", annual: 150000, monthly: 13500, cycles: ["annual", "monthly"], trialDays: null, sortOrder: 2,
    limits: { students: 1500, staff: 150, storageGb: 100, aiQueriesPerMonth: 10000, branches: 2 },
    features: ["Everything in Basic", "Examinations & report cards", "Transport & library", "SMS notifications", "Phone support"], support: "Phone & email (same day)", highlighted: true,
  },
  {
    id: "premium", name: "Premium", tagline: "AI learning and multi-campus operations", annual: 320000, monthly: 29000, cycles: ["annual", "monthly"], trialDays: null, sortOrder: 3,
    limits: { students: 4000, staff: 400, storageGb: 500, aiQueriesPerMonth: 50000, branches: 5 },
    features: ["Everything in Standard", "AI study & teaching assistants", "HR & payroll", "Advanced analytics", "Priority support"], support: "Priority (4-hour response)", highlighted: false,
  },
  {
    id: "enterprise", name: "Enterprise", tagline: "School groups and trusts", annual: null, monthly: null, cycles: ["annual"], trialDays: null, sortOrder: 4,
    limits: { students: null, staff: null, storageGb: null, aiQueriesPerMonth: null, branches: null },
    features: ["Everything in Premium", "Unlimited campuses", "Dedicated success manager", "Custom integrations", "Data residency options"], support: "Dedicated manager (1-hour response)", highlighted: false,
  },
] as const;

const paise = (rupees: number | null) => (rupees === null ? null : BigInt(rupees * 100));

export async function seedReference(db: Db): Promise<void> {
  for (const p of PERMISSION_CATALOGUE) {
    await db.permission.upsert({
      where: { key: p.key },
      create: { key: p.key, scope: p.scope, groupName: p.group, description: p.label },
      update: { scope: p.scope, groupName: p.group, description: p.label },
    });
  }
  let order = 0;
  for (const [key, info] of Object.entries(ROLE_TEMPLATE_INFO)) {
    const permissions = [...DEFAULT_ROLE_PERMISSIONS[key as keyof typeof ROLE_TEMPLATE_INFO]];
    await db.roleTemplate.upsert({
      where: { key },
      create: { key, name: info.name, description: info.description, permissions, sortOrder: order },
      update: { name: info.name, description: info.description, permissions, sortOrder: order },
    });
    order += 1;
  }
  for (const p of PLANS) {
    await db.plan.upsert({
      where: { id: p.id },
      create: { id: p.id, name: p.name, tagline: p.tagline, billingCycles: [...p.cycles], trialDays: p.trialDays, support: p.support, highlighted: p.highlighted, sortOrder: p.sortOrder },
      update: { name: p.name, tagline: p.tagline, billingCycles: [...p.cycles], trialDays: p.trialDays, support: p.support, highlighted: p.highlighted, sortOrder: p.sortOrder },
    });
    const existing = await db.planVersion.findFirst({ where: { planId: p.id } });
    if (!existing) {
      await db.planVersion.create({
        data: { planId: p.id, priceAnnualPaise: paise(p.annual), priceMonthlyPaise: paise(p.monthly), limits: p.limits, features: [...p.features], effectiveFrom: new Date("2026-01-01T00:00:00Z") },
      });
    }
  }
  await db.platformSetting.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      platformName: "School Management System",
      supportEmail: "support@sms.example", // placeholder: set the real address in Platform settings
      supportPhone: "+911800419000", // placeholder
      defaultTrialDays: 30,
      gracePeriodDays: 15,
      renewalReminderDays: [30, 14, 7, 1],
      allowSelfRegistration: true,
      requireManualApproval: true,
      maintenanceMode: false,
      dataRegion: "India (Mumbai)",
    },
  });
}
