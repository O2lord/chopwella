"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Permission } from "@/lib/permissions";

const ICONS = {
  menu: "M4 3v7a3 3 0 0 0 6 0V3M7 3v18M17 3c-2 2-3 5-3 9h4v9V3",
  plan: "M4 6h16v15H4zM4 10h16M8 3v4M16 3v4",
  cart: "M3 4h2l2 12h11l2-8H6M9 20h.01M17 20h.01",
  orders: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
  kitchen: "M7 14a4 4 0 1 1 1-8 4 4 0 0 1 8 0 4 4 0 1 1 1 8v6H7zM7 17h10",
  board: "M4 4h16v16H4zM9 4v16M15 4v16",
  rider: "M5 19a3 3 0 1 0 0-6 3 3 0 0 0 0 6M19 19a3 3 0 1 0 0-6 3 3 0 0 0 0 6M5 16l4-7h6l4 7M13 5h3l1 4",
  admin: "M4 7h10M18 7h2M4 17h2M10 17h10M16 4v6M8 14v6",
  tag: "M3 12V3h9l9 9-9 9zM8 8h.01",
  users: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M2 21a7 7 0 0 1 14 0M17 11a3 3 0 1 0-1-6M18 14a6 6 0 0 1 4 6",
  roles: "M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM9 12l2 2 4-4",
  profile: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21a8 8 0 0 1 16 0",
};

// A link shows with any one of its permissions. No list means everyone.
const LINKS: { href: string; label: string; icon: keyof typeof ICONS; any?: Permission[] }[] = [
  { href: "/menu", label: "Menu", icon: "menu", any: ["menu.view"] },
  { href: "/plan", label: "Meal plan", icon: "plan", any: ["plan.view"] },
  { href: "/checkout", label: "Checkout", icon: "cart", any: ["checkout.view"] },
  { href: "/orders", label: "My orders", icon: "orders", any: ["orders.view"] },
  { href: "/kitchen", label: "Kitchen", icon: "kitchen", any: ["kitchen.view"] },
  { href: "/kitchen/orders", label: "Order board", icon: "board", any: ["board.view", "board.completed"] },
  { href: "/rider", label: "Deliveries", icon: "rider", any: ["deliveries.view", "deliveries.history", "deliveries.view_all"] },
  { href: "/admin", label: "Manage menu", icon: "admin", any: ["menu_admin.view"] },
  { href: "/admin/discounts", label: "Discounts", icon: "tag", any: ["delivery.view", "companies.view", "promos.view"] },
  { href: "/admin/reports", label: "Sales", icon: "board", any: ["reports.view"] },
  { href: "/users", label: "Users", icon: "users", any: ["users.view"] },
  { href: "/role", label: "Roles", icon: "roles", any: ["roles.view"] },
  { href: "/profile", label: "Profile", icon: "profile" },
];

// Bottom tab bar on phones, sidebar from md up.
export function AppNav({ permissions }: { permissions: Permission[] }) {
  const path = usePathname();
  const links = LINKS.filter((l) => !l.any || l.any.some((p) => permissions.includes(p)));
  // The longest match wins, so /kitchen/orders does not also light up /kitchen.
  const active = links
    .filter((l) => path === l.href || path.startsWith(`${l.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-20 flex overflow-x-auto border-t bg-surface pb-[calc(env(safe-area-inset-bottom)+var(--badge-space,0px))] md:sticky md:inset-x-auto md:bottom-auto md:top-16 md:h-[calc(100dvh-4rem)] md:w-56 md:shrink-0 md:flex-col md:gap-1 md:overflow-y-auto md:border-r md:border-t-0 md:p-3"
    >
      {links.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          aria-current={l.href === active ? "page" : undefined}
          className={`flex min-w-[4.75rem] flex-1 flex-col items-center gap-1 whitespace-nowrap px-2 py-2 text-xs md:flex-none md:flex-row md:gap-3 md:rounded-md md:px-3 md:text-sm ${
            l.href === active ? "font-semibold text-brand md:bg-primary md:text-background" : "opacity-80"
          }`}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d={ICONS[l.icon]} />
          </svg>
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
