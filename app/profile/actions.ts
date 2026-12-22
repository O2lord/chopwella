"use server";

import { revalidatePath } from "next/cache";
import { requirePermission, requireSignedIn } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type FormState = { error?: string; message?: string; values?: { full_name: string; username: string; phone: string } };

export async function saveDetails(_state: FormState, formData: FormData): Promise<FormState> {
  const profile = await requirePermission("profile.edit");
  const values = {
    full_name: String(formData.get("full_name") ?? "").trim(),
    username: String(formData.get("username") ?? "").trim().toLowerCase(),
    phone: String(formData.get("phone") ?? "").replace(/[\s-]/g, "").replace(/^0/, "+234"),
  };

  if (values.full_name.length < 2 || values.full_name.length > 80) return { values, error: "Enter your full name." };
  if (values.username && !/^[a-z0-9_]{3,20}$/.test(values.username)) {
    return { values, error: "Use 3 to 20 letters, numbers or underscores for your username." };
  }
  if (!/^\+234\d{10}$/.test(values.phone)) return { values, error: "Enter a Nigerian phone number, like 0803 123 4567." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ ...values, username: values.username || null })
    .eq("id", profile.id);
  if (error) return { values, error: error.code === "23505" ? "That username is taken." : "We could not save your details." };

  revalidatePath("/profile");
  return { values, message: "Saved." };
}

export async function saveAvatar(path: string): Promise<{ error?: string }> {
  const profile = await requirePermission("profile.edit");
  if (!path.startsWith(`${profile.id}/`)) return { error: "Could not save the photo." };

  const supabase = await createClient();
  const old = await supabase.from("profiles").select("avatar_path").eq("id", profile.id).single();
  const { error } = await supabase.from("profiles").update({ avatar_path: path }).eq("id", profile.id);
  if (error) return { error: "Could not save the photo." };
  if (old.data?.avatar_path) await supabase.storage.from("avatars").remove([old.data.avatar_path]);

  revalidatePath("/profile");
  return {};
}

export async function changePassword(_state: FormState, formData: FormData): Promise<FormState> {
  await requireSignedIn(); // Anyone may secure their own account.
  const current = String(formData.get("current") ?? "");
  const next = String(formData.get("next") ?? "");
  if (next.length < 8) return { error: "Use at least 8 characters for your new password." };
  if (next !== String(formData.get("confirm") ?? "")) return { error: "The new passwords do not match." };

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  // Signing in again proves the person knows the current password.
  const check = await supabase.auth.signInWithPassword({ email: auth!.claims.email as string, password: current });
  if (check.error) return { error: "Your current password is wrong." };

  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) return { error: error.message };
  return { message: "Password changed." };
}

export async function claimCompany(companyId: number): Promise<{ error?: string }> {
  const profile = await requirePermission("profile.discount");
  const supabase = await createClient();
  const { error } = await supabase.from("company_members").insert({ company_id: companyId, user_id: profile.id });
  // 23505: already asked.
  if (error && error.code !== "23505") return { error: "Could not add your company." };
  revalidatePath("/profile");
  return {};
}

export async function addLocation(lat: number, lng: number, name: string, landmark: string): Promise<{ error?: string }> {
  await requirePermission("profile.locations");
  if (!name.trim()) return { error: "Give this location a name." };
  const supabase = await createClient();
  const { error } = await supabase.from("addresses").insert({ lat, lng, name: name.trim().slice(0, 40), landmark: landmark.trim().slice(0, 200) });
  if (error) return { error: "Could not save the location." };
  revalidatePath("/profile");
  return {};
}

export async function removeLocation(id: number): Promise<{ error?: string }> {
  await requirePermission("profile.locations");
  const supabase = await createClient();
  // Row level security limits this to the user's own locations.
  const { error } = await supabase.from("addresses").delete().eq("id", id);
  if (error) return { error: "Could not remove the location." };
  revalidatePath("/profile");
  return {};
}
