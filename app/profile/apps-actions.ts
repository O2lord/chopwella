"use server";

import { revalidatePath } from "next/cache";
import { requireSignedIn } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export async function disconnectApp(formData: FormData) {
  await requireSignedIn(); // Unlinking only removes access, so anyone may do it.
  const supabase = await createClient();
  const { error } = await supabase.auth.oauth.revokeGrant({ clientId: String(formData.get("client_id") ?? "") });
  if (error) throw new Error(`Could not disconnect: ${error.message}`);
  revalidatePath("/profile");
}
