import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { toAccess, type Access } from "@/lib/roles";

// supabase acts as this user, so RLS applies to every read.
export type McpUser = Access & { id: string; email: string; name: string; supabase: SupabaseClient };

// Returns the person behind a connected app's token, or why it cannot be used.
export async function authenticate(request: Request): Promise<McpUser | { status: 401 | 403; message: string }> {
  const denied = { status: 401 as const, message: "Sign in to Chopwella." };
  const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return denied;

  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  // getUser asks Supabase, so a disconnected app is refused. getClaims gives the verified token contents.
  const [user, claims] = await Promise.all([supabase.auth.getUser(token), supabase.auth.getClaims(token)]);
  // Only tokens issued to a connected app carry client_id. A website session token is not accepted.
  if (user.error || !user.data.user || !claims.data?.claims.client_id) return denied;

  if (claims.data.claims.app_metadata?.must_change_password === true) {
    return { status: 403, message: "Change your temporary password on the Chopwella website first." };
  }

  const [profile, access] = await Promise.all([
    supabase.from("profiles").select("full_name, phone").eq("id", user.data.user.id).single(),
    supabase.rpc("my_access"),
  ]);
  const error = profile.error ?? access.error;
  if (error) throw new Error(`Could not load profile: ${error.message}`);
  const data = profile.data!;
  if (!data.full_name || !data.phone) {
    return { status: 403, message: "Finish your profile on the Chopwella website first." };
  }

  return { id: user.data.user.id, email: user.data.user.email!, name: data.full_name, ...toAccess(access.data), supabase };
}
