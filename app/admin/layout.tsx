import type { ReactNode } from "react";
import { RoleGate } from "@/components/role-gate";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <RoleGate any={["menu_admin.view", "delivery.view", "companies.view", "promos.view", "reports.view"]}>
      {children}
    </RoleGate>
  );
}
