"use server";

import { redirect } from "next/navigation";
import { getProfile } from "@/lib/auth";
import { homeFor } from "@/lib/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export async function setFirstPassword(_state: { error?: string }, formData: FormData): Promise<{ error?: string }> {
  const profile = await getProfile();
  if (!profile) redirect("/login");
  if (!profile.mustChangePassword) redirect(homeFor(profile));

  const next = String(formData.get("next") ?? "");
  if (next.length < 8) return { error: "Use at least 8 characters." };
  if (next !== String(formData.get("confirm") ?? "")) return { error: "The passwords do not match." };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) {
    return { error: error.code === "same_password" ? "Choose a password different from the temporary one." : error.message };
  }

  const cleared = await createAdminClient().auth.admin.updateUserById(profile.id, {
    app_metadata: { must_change_password: false },
  });
  if (cleared.error) return { error: "Could not finish. Try again with another new password." };
  await supabase.auth.refreshSession(); // The old token still carries the flag.

  redirect(homeFor(profile));
}
