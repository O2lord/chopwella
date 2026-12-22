import type { ReactNode } from "react";
import { RoleGate } from "@/components/role-gate";

export default function RoleLayout({ children }: { children: ReactNode }) {
  return <RoleGate any={["roles.view"]}>{children}</RoleGate>;
}
