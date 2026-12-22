import type { ReactNode } from "react";
import { RoleGate } from "@/components/role-gate";

export default function UsersLayout({ children }: { children: ReactNode }) {
  return <RoleGate any={["users.view"]}>{children}</RoleGate>;
}
