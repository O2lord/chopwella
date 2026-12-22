import type { ReactNode } from "react";
import { RoleGate } from "@/components/role-gate";

export default function KitchenLayout({ children }: { children: ReactNode }) {
  return <RoleGate any={["kitchen.view", "board.view", "board.completed"]}>{children}</RoleGate>;
}
