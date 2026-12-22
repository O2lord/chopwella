"use server";

import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export async function decide(formData: FormData) {
  await requirePermission("profile.apps");
  const id = String(formData.get("authorization_id") ?? "");
  const supabase = await createClient();
  const options = { skipBrowserRedirect: true };
  const { data, error } =
    formData.get("decision") === "allow"
      ? await supabase.auth.oauth.approveAuthorization(id, options)
      : await supabase.auth.oauth.denyAuthorization(id, options);
  if (error) throw new Error(`Could not finish linking: ${error.message}`);
  redirect(data.redirect_url);
}
