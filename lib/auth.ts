import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Permission } from "@/lib/permissions";
import { can, homeFor, toAccess } from "@/lib/roles";

export const getProfile = cache(async () => {
  await connection(); // getClaims() reads the clock, so wait for a real request
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth) return null;

  const [profile, access] = await Promise.all([
    supabase.from("profiles").select("id, full_name, phone").eq("id", auth.claims.sub).single(),
    supabase.rpc("my_access"),
  ]);
  const error = profile.error ?? access.error;
  if (error) throw new Error(`Could not load profile: ${error.message}`);

  // Set on staff accounts made with a temporary password. Only the server can write app_metadata.
  const mustChangePassword = auth.claims.app_metadata?.must_change_password === true;

  return {
    ...(profile.data as { id: string; full_name: string | null; phone: string | null }),
    ...toAccess(access.data),
    mustChangePassword,
  };
});

export async function requireSignedIn() {
  const profile = await getProfile();
  if (!profile) redirect("/login");
  if (profile.mustChangePassword) redirect("/change-password");
  if (!profile.full_name || !profile.phone) redirect("/register");
  return profile;
}

// Passes with any one of the permissions. Every page and server action calls this or requireSignedIn().
export async function requirePermission(...any: [Permission, ...Permission[]]) {
  const profile = await requireSignedIn();
  if (!can(profile, ...any)) redirect(homeFor(profile));
  return profile;
}
