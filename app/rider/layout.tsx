import type { ReactNode } from "react";
import { RoleGate } from "@/components/role-gate";

export default function RiderLayout({ children }: { children: ReactNode }) {
  return <RoleGate any={["deliveries.view", "deliveries.history", "deliveries.view_all"]}>{children}</RoleGate>;
}
