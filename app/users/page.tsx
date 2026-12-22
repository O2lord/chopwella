import { requirePermission } from "@/lib/auth";
import { loadRoles, mayAssign } from "@/lib/role-data";
import { can } from "@/lib/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { UsersView, type User } from "./users-view";

export const instant = false;

const PAGE = 1000; // Supabase returns at most this many rows at once.

async function loadUsers(): Promise<User[]> {
  const db = createAdminClient();

  const accounts = new Map<string, Pick<User, "email" | "joined" | "lastSignIn" | "temporary">>();
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: PAGE });
    if (error) throw new Error(`Could not load users: ${error.message}`);
    for (const u of data.users) {
      accounts.set(u.id, {
        email: u.email ?? "",
        joined: u.created_at,
        lastSignIn: u.last_sign_in_at ?? null,
        temporary: u.app_metadata?.must_change_password === true,
      });
    }
    if (data.users.length < PAGE) break;
  }

  const users: User[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from("profiles")
      .select("id, full_name, username, phone, user_roles(role_id)")
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`Could not load users: ${error.message}`);
    users.push(
      ...(data as unknown as { id: string; full_name: string | null; username: string | null; phone: string | null; user_roles: { role_id: string }[] }[]).map(
        ({ user_roles, ...p }) => ({
          ...p,
          roles: user_roles.map((r) => r.role_id),
          ...(accounts.get(p.id) ?? { email: "", joined: null, lastSignIn: null, temporary: false }),
        }),
      ),
    );
    if (data.length < PAGE) break;
  }
  return users;
}

export default async function UsersPage() {
  const me = await requirePermission("users.view");
  const [users, roles] = await Promise.all([loadUsers(), loadRoles()]);
  return (
    <UsersView
      users={users}
      myId={me.id}
      roles={roles.map((r) => ({ id: r.id, name: r.name, assignable: mayAssign(me, r) }))}
      may={{ create: can(me, "users.create"), edit: can(me, "users.edit"), roles: can(me, "users.roles") }}
    />
  );
}
