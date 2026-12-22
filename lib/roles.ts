import { ADMIN_PERMISSIONS, type Permission } from "@/lib/permissions";

export type Access = { roleIds: string[]; roleNames: string[]; permissions: Permission[] };

type Raw = { role_ids: string[]; role_names: string[]; permissions: string[] };

// Turns the answer of my_access() into what the app checks against.
export function toAccess(raw: Raw): Access {
  const permissions = raw.permissions as Permission[];
  return {
    roleIds: raw.role_ids,
    roleNames: raw.role_names,
    permissions: raw.role_ids.includes("admin") ? [...new Set([...ADMIN_PERMISSIONS, ...permissions])] : permissions,
  };
}

export const can = (who: { permissions: readonly Permission[] }, ...any: Permission[]) =>
  any.some((p) => who.permissions.includes(p));

// Staff pages come first. /profile is open to everyone, so a redirect can never loop.
const HOMES: [Permission, string][] = [
  ["menu_admin.view", "/admin"],
  ["kitchen.view", "/kitchen"],
  ["board.view", "/kitchen/orders"],
  ["board.completed", "/kitchen/orders"],
  ["deliveries.view", "/rider"],
  ["deliveries.history", "/rider"],
  ["menu.view", "/menu"],
];

export const homeFor = (who: { permissions: readonly Permission[] }) =>
  HOMES.find(([p]) => who.permissions.includes(p))?.[1] ?? "/profile";
