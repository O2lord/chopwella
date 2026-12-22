import { requirePermission } from "@/lib/auth";
import { loadRoles } from "@/lib/role-data";
import { can } from "@/lib/roles";
import { RolesView } from "./roles-view";

export const instant = false;

export default async function RolePage() {
  const me = await requirePermission("roles.view");
  return (
    <RolesView
      roles={await loadRoles()}
      mine={me.permissions}
      isAdmin={me.roleIds.includes("admin")}
      manage={can(me, "roles.manage")}
    />
  );
}
