import type { ReactNode } from "react";
import { RoleGate } from "@/components/role-gate";

export default function CustomerLayout({ children }: { children: ReactNode }) {
  return <RoleGate>{children}</RoleGate>;
}
