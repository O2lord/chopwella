"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth";
import { complete } from "@/lib/permissions";
import { loadRoles } from "@/lib/role-data";
import { createAdminClient } from "@/lib/supabase/admin";

type Result = { error?: string };

export async function saveRole(id: string | null, name: string, permissions: string[]): Promise<Result> {
  const me = await requirePermission("roles.manage");
  const trimmed = String(name).trim();
  if (trimmed.length < 2 || trimmed.length > 40) return { error: "Use 2 to 40 characters for the name." };
  if (id === "admin") return { error: "The admin role cannot be changed." };

  const old = id ? (await loadRoles()).find((r) => r.id === id) : undefined;
  if (id && !old) return { error: "That role no longer exists." };

  const next = complete(permissions);
  if (!me.roleIds.includes("admin")) {
    // Only what the editor holds may be added or removed.
    const before: string[] = old?.permissions ?? [];
    const changed = [...next.filter((p) => !before.includes(p)), ...before.filter((p) => !(next as string[]).includes(p))];
    if (changed.some((p) => !(me.permissions as string[]).includes(p))) {
      return { error: "You can only add or remove permissions that you have yourself." };
    }
  }

  const { error } = await createAdminClient().rpc("save_role", { p_id: id, p_name: trimmed, p_permissions: next });
  if (error) return { error: error.code === "23505" ? "A role with that name already exists." : "Could not save the role." };
  revalidatePath("/", "layout");
  return {};
}

export async function deleteRole(id: string): Promise<Result> {
  const me = await requirePermission("roles.manage");
  const role = (await loadRoles()).find((r) => r.id === id);
  if (!role) return { error: "That role no longer exists." };
  if (role.builtIn) return { error: "This role cannot be deleted." };
  if (!me.roleIds.includes("admin") && !role.permissions.every((p) => me.permissions.includes(p))) {
    return { error: "This role has permissions that you do not have." };
  }
  const { error } = await createAdminClient().from("roles").delete().eq("id", id).eq("built_in", false);
  if (error) return { error: "Could not delete the role." };
  revalidatePath("/", "layout");
  return {};
}
