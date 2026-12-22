"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth";
import type { Permission } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";

type Result = { error?: string };

// The service role skips row-level security, so each action names the permission it needs.
async function adminDb(permission: Permission) {
  await requirePermission(permission);
  return createAdminClient();
}

function done(error: unknown, message: string): Result {
  if (error) return { error: message };
  revalidatePath("/admin/discounts", "layout"); // the list and each company page
  return {};
}

export async function saveCompany(id: number | null, name: string, percent: number, active: boolean): Promise<Result> {
  const db = await adminDb("companies.edit");
  const values = { name: name.trim(), discount_percent: percent, active };
  if (!values.name) return { error: "Enter the company name." };
  if (!Number.isInteger(percent) || percent < 1 || percent > 100) return { error: "Enter a discount from 1 to 100." };

  const { error } = id
    ? await db.from("companies").update(values).eq("id", id)
    : await db.from("companies").insert(values);
  return done(error, error?.code === "23505" ? "A company with that name already exists." : "Could not save the company.");
}

export async function createPromo(form: FormData): Promise<Result> {
  const db = await adminDb("promos.create");
  const text = (k: string) => String(form.get(k) ?? "").trim();
  const num = (k: string) => (text(k) ? Number(text(k)) : null);
  const percent = num("percent");
  const amount = num("amount");
  if (!text("code")) return { error: "Enter the code." };
  if ((percent === null) === (amount === null)) return { error: "Fill in either percent off or amount off, not both." };

  const { error } = await db.from("promo_codes").insert({
    code: text("code").toUpperCase(),
    percent,
    amount,
    ends_at: text("ends") ? `${text("ends")}T23:59:59+01:00` : null,
    max_uses: num("max"),
    per_user_limit: num("each") ?? 1,
    min_order: num("min") ?? 0,
  });
  return done(error, error?.code === "23505" ? "That code already exists." : "Could not create the code.");
}

export async function setMemberStatus(company: number, user: string, status: "approved" | "rejected"): Promise<Result> {
  const db = await adminDb("companies.members");
  const { error } = await db.from("company_members").update({ status }).eq("company_id", company).eq("user_id", user);
  return done(error, "Could not update this person.");
}

export async function removeMember(company: number, user: string): Promise<Result> {
  const db = await adminDb("companies.members");
  const { error } = await db.from("company_members").delete().eq("company_id", company).eq("user_id", user);
  return done(error, "Could not remove this person.");
}

export async function addStaff(company: number, emails: string[]): Promise<Result & { missing?: string[] }> {
  const db = await adminDb("companies.members");
  // One insert cannot take the same person twice.
  const unique = [...new Set(emails.map((e) => e.trim().toLowerCase()))].filter((e) => /^\S+@\S+\.\S+$/.test(e));
  if (!unique.length) return { error: "No email addresses found." };
  if (unique.length > 5000) return { error: "Add up to 5,000 emails at a time." };
  const { data, error } = await db.rpc("add_company_staff", { p_company: company, p_emails: unique });
  const result = done(error, "Could not add those staff.");
  return result.error ? result : { missing: data as string[] };
}
