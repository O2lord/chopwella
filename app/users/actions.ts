"use server";

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth";
import { loadRoles, mayAssign } from "@/lib/role-data";
import { can } from "@/lib/roles";
import { createAdminClient } from "@/lib/supabase/admin";

type Values = { full_name: string; email: string; phone: string; roles: string[] };
export type StaffState = { error?: string; values?: Values; created?: { name: string; email: string; password: string } };
export type EditState = { error?: string; saved?: boolean; values?: Values & { username: string } };

// No 0/O or 1/l/I, so it can be read out or typed from a note.
const LETTERS = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const temporaryPassword = () => Array.from({ length: 10 }, () => LETTERS[randomInt(LETTERS.length)]).join("");

const read = (formData: FormData): Values => ({
  full_name: String(formData.get("full_name") ?? "").trim(),
  email: String(formData.get("email") ?? "").trim().toLowerCase(),
  phone: String(formData.get("phone") ?? "").replace(/[\s-]/g, "").replace(/^0/, "+234"),
  roles: [...new Set(formData.getAll("role").map(String))],
});

function problem(v: Values) {
  if (v.full_name.length < 2 || v.full_name.length > 80) return "Enter their full name.";
  if (!/^\S+@\S+\.\S+$/.test(v.email)) return "Enter a valid email.";
  if (!/^\+234\d{10}$/.test(v.phone)) return "Enter a Nigerian phone number, like 0803 123 4567.";
}

export async function createStaff(_state: StaffState, formData: FormData): Promise<StaffState> {
  const me = await requirePermission("users.create");
  const values = read(formData);
  const roles = await loadRoles();
  const staff = values.roles.filter((id) => id !== "customer");
  const invalid =
    problem(values) ??
    (staff.length ? undefined : "Choose at least one staff role.") ??
    (values.roles.every((id) => roles.some((r) => r.id === id && mayAssign(me, r))) ? undefined : "You cannot give one of those roles.");
  if (invalid) return { values, error: invalid };

  const password = temporaryPassword();
  const db = createAdminClient();
  const { data, error } = await db.auth.admin.createUser({
    email: values.email,
    password,
    email_confirm: true,
    app_metadata: { must_change_password: true },
  });
  if (error) {
    return { values, error: error.code === "email_exists" ? "That email already has an account. Edit it in the list." : error.message };
  }

  // The new-user trigger has made the profile row; fill it in.
  const profile = await db.from("profiles").update({ full_name: values.full_name, phone: values.phone }).eq("id", data.user.id);
  const given = profile.error ? null : await db.rpc("set_user_roles", { p_user: data.user.id, p_roles: values.roles });
  if (profile.error || given?.error) {
    await db.auth.admin.deleteUser(data.user.id); // Do not leave a half-made account behind.
    return { values, error: "Could not create the account." };
  }

  revalidatePath("/users");
  return { created: { name: values.full_name, email: values.email, password } };
}

export async function updateUser(id: string, _state: EditState, formData: FormData): Promise<EditState> {
  const me = await requirePermission("users.edit", "users.roles");
  const values = { ...read(formData), username: String(formData.get("username") ?? "").trim().toLowerCase() };
  const db = createAdminClient();
  const [roles, held] = await Promise.all([loadRoles(), db.from("user_roles").select("role_id").eq("user_id", id)]);
  if (held.error) return { values, error: "Could not find that account." };
  const before = held.data.map((r) => r.role_id as string);
  const assignable = (roleId: string) => roles.some((r) => r.id === roleId && mayAssign(me, r));

  // Changing someone's email hands over their account, so it needs at least their access.
  if (id !== me.id && !before.every(assignable)) return { values, error: "This person has more access than you." };

  if (can(me, "users.edit")) {
    const invalid = problem(values);
    if (invalid) return { values, error: invalid };
    if (values.username && !/^[a-z0-9_]{3,20}$/.test(values.username)) {
      return { values, error: "Use 3 to 20 letters, numbers or underscores for the username." };
    }

    const current = await db.auth.admin.getUserById(id);
    if (current.error) return { values, error: "Could not find that account." };
    if (values.email !== current.data.user.email) {
      const { error } = await db.auth.admin.updateUserById(id, { email: values.email, email_confirm: true });
      if (error) return { values, error: error.code === "email_exists" ? "That email already has an account." : error.message };
    }

    const { error } = await db
      .from("profiles")
      .update({ full_name: values.full_name, phone: values.phone, username: values.username || null })
      .eq("id", id);
    if (error) return { values, error: error.code === "23505" ? "That username is taken." : "Could not save the details." };
  }

  // Nobody changes their own roles, so an admin cannot lock themselves out.
  if (id !== me.id && can(me, "users.roles")) {
    const next = values.roles;
    if (!next.length) return { values, error: "Choose at least one role." };
    const changed = [...next.filter((r) => !before.includes(r)), ...before.filter((r) => !next.includes(r))];
    if (!changed.every(assignable)) return { values, error: "You cannot give or remove one of those roles." };
    if (changed.length) {
      const { error } = await db.rpc("set_user_roles", { p_user: id, p_roles: next });
      if (error) return { values, error: "Could not save the roles." };
    }
  }

  revalidatePath("/users");
  return { values, saved: true };
}
