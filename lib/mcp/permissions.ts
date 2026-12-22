import type { Permission } from "@/lib/permissions";
import { can } from "@/lib/roles";

// What each tool needs, any one of these. A tool that is not listed is refused, apart from whoami.
const TOOLS: Record<string, Permission[]> = {
  get_menu: ["menu.view"],
  list_addresses: ["checkout.view"],
  list_orders: ["orders.view"],
  preview_order: ["orders.place"],
  place_order: ["orders.place"],
  get_order: ["orders.view"],
  check_payment: ["orders.pay"],
  confirm_delivery: ["orders.confirm"],
  kitchen_orders: ["board.view"],
  advance_order: ["board.prepare", "board.dispatch"],
  list_riders: ["board.dispatch"],
  kitchen_menu: ["kitchen.view"],
  set_today_item: ["kitchen.menu"],
  set_shop_open: ["kitchen.shop"],
  sales_summary: ["reports.view"],
  payments_to_review: ["reports.view"],
  list_prices: ["menu_admin.view"],
  list_discounts: ["delivery.view", "companies.view", "promos.view"],
  preview_change: ["menu_admin.items", "delivery.edit", "promos.create", "promos.toggle", "companies.edit", "companies.members"],
  apply_change: ["menu_admin.items", "delivery.edit", "promos.create", "promos.toggle", "companies.edit", "companies.members"],
};

// preview_change and apply_change need the permission for the kind of change asked.
export const CHANGES: Record<string, Permission> = {
  price: "menu_admin.items",
  delivery: "delivery.edit",
  new_promo: "promos.create",
  promo_active: "promos.toggle",
  company: "companies.edit",
  company_staff: "companies.members",
};

export const allows = (user: { permissions: Permission[] }, tool: string) => tool === "whoami" || can(user, ...(TOOLS[tool] ?? []));
