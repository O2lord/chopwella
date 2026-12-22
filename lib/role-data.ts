import "server-only";
import { ADMIN_PERMISSIONS, type Permission } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";

export type RoleRow = { id: string; name: string; builtIn: boolean; permissions: Permission[]; users: number };

// Uses the service role, so callers must check permission first.
export async function loadRoles(): Promise<RoleRow[]> {
  const db = createAdminClient();
  const { data, error } = await db
    .from("roles")
    .select("id, name, built_in, role_permissions(permission), user_roles(count)")
    .order("created_at")
    .order("name");
  if (error) throw new Error(`Could not load roles: ${error.message}`);
  return (data as unknown as { id: string; name: string; built_in: boolean; role_permissions: { permission: Permission }[]; user_roles: { count: number }[] }[]).map((r) => ({
    id: r.id,
    name: r.name,
    builtIn: r.built_in,
    permissions: r.id === "admin" ? ADMIN_PERMISSIONS : r.role_permissions.map((p) => p.permission),
    users: r.user_roles[0]?.count ?? 0,
  }));
}

type Actor = { roleIds: string[]; permissions: Permission[] };

// Nobody hands out, or takes away, more than they hold. Only an admin touches the admin role.
export const mayAssign = (actor: Actor, role: { id: string; permissions: Permission[] }) =>
  actor.roleIds.includes("admin") || (role.id !== "admin" && role.permissions.every((p) => actor.permissions.includes(p)));
