// Every permission, grouped by page and then by tab. The /role page is drawn from this list.
// `needs` is the permission that must come with another, such as seeing a page to act on it.
type Entry = { key: string; label: string; needs?: string };
type Page = { page: string; tabs: { tab?: string; permissions: readonly Entry[] }[] };

export const PAGES = [
  { page: "Menu", tabs: [{ permissions: [{ key: "menu.view", label: "See the menu" }] }] },
  {
    page: "Meal plan",
    tabs: [{ permissions: [
      { key: "plan.view", label: "See their plans" },
      { key: "plan.create", label: "Create a plan", needs: "plan.view" },
      { key: "plan.skip", label: "Skip a meal", needs: "plan.view" },
    ] }],
  },
  {
    page: "Checkout",
    tabs: [{ permissions: [
      { key: "checkout.view", label: "Open checkout" },
      { key: "orders.place", label: "Place an order", needs: "checkout.view" },
    ] }],
  },
  {
    page: "My orders",
    tabs: [{ permissions: [
      { key: "orders.view", label: "See their orders" },
      { key: "orders.pay", label: "Pay for orders and plans", needs: "orders.view" },
      { key: "orders.confirm", label: "Confirm food received", needs: "orders.view" },
    ] }],
  },
  {
    page: "Profile",
    tabs: [
      { tab: "Details", permissions: [{ key: "profile.edit", label: "Change their details and photo" }] },
      { tab: "Locations", permissions: [{ key: "profile.locations", label: "Manage saved locations" }] },
      { tab: "Discount", permissions: [{ key: "profile.discount", label: "Ask for a company discount" }] },
      { tab: "Connected apps", permissions: [{ key: "profile.apps", label: "Link and manage apps" }] },
    ],
  },
  {
    page: "Kitchen",
    tabs: [{ permissions: [
      { key: "kitchen.view", label: "See the kitchen page" },
      { key: "kitchen.shop", label: "Open and close the shop", needs: "kitchen.view" },
      { key: "kitchen.menu", label: "Set today's menu and stock", needs: "kitchen.view" },
      { key: "kitchen.plan_foods", label: "Choose meal plan foods", needs: "kitchen.view" },
      { key: "kitchen.cancel_plan", label: "Cancel a day of plan meals", needs: "kitchen.view" },
    ] }],
  },
  {
    page: "Order board",
    tabs: [
      { tab: "Active", permissions: [
        { key: "board.view", label: "See open orders and the wall screen" },
        { key: "board.prepare", label: "Mark preparing and ready", needs: "board.view" },
        { key: "board.dispatch", label: "Send orders with a rider", needs: "board.view" },
      ] },
      { tab: "Completed", permissions: [{ key: "board.completed", label: "See completed orders" }] },
    ],
  },
  {
    page: "Deliveries",
    tabs: [
      { tab: "To deliver", permissions: [
        { key: "deliveries.view", label: "See orders to deliver" },
        { key: "deliveries.receive", label: "Be chosen as a rider", needs: "deliveries.view" },
      ] },
      { tab: "Delivered", permissions: [{ key: "deliveries.history", label: "See past deliveries" }] },
      { tab: "Both tabs", permissions: [{ key: "deliveries.view_all", label: "See every rider's deliveries" }] },
    ],
  },
  {
    page: "Manage menu",
    tabs: [{ permissions: [
      { key: "menu_admin.view", label: "See the page" },
      { key: "menu_admin.items", label: "Add and edit items, sizes and prices", needs: "menu_admin.view" },
      { key: "menu_admin.categories", label: "Add and remove categories", needs: "menu_admin.view" },
    ] }],
  },
  {
    page: "Discounts",
    tabs: [
      { tab: "Delivery", permissions: [
        { key: "delivery.view", label: "See the delivery fee" },
        { key: "delivery.edit", label: "Change the delivery fee and kitchen location", needs: "delivery.view" },
      ] },
      { tab: "Companies", permissions: [
        { key: "companies.view", label: "See companies and their staff" },
        { key: "companies.edit", label: "Add and edit companies", needs: "companies.view" },
        { key: "companies.members", label: "Add, approve and remove staff", needs: "companies.view" },
      ] },
      { tab: "Promo codes", permissions: [
        { key: "promos.view", label: "See promo codes" },
        { key: "promos.create", label: "Create a code", needs: "promos.view" },
        { key: "promos.toggle", label: "Stop and activate codes", needs: "promos.view" },
      ] },
    ],
  },
  { page: "Sales", tabs: [{ permissions: [{ key: "reports.view", label: "See sales and payments to check" }] }] },
  {
    page: "Users",
    tabs: [{ permissions: [
      { key: "users.view", label: "See users" },
      { key: "users.create", label: "Create staff accounts", needs: "users.view" },
      { key: "users.edit", label: "Edit user details", needs: "users.view" },
      { key: "users.roles", label: "Change which roles a user has", needs: "users.view" },
    ] }],
  },
  {
    page: "Roles",
    tabs: [{ permissions: [
      { key: "roles.view", label: "See roles" },
      { key: "roles.manage", label: "Create, edit and delete roles", needs: "roles.view" },
    ] }],
  },
] as const satisfies readonly Page[];

export type Permission = (typeof PAGES)[number]["tabs"][number]["permissions"][number]["key"];

const ENTRIES: readonly Entry[] = (PAGES as readonly Page[]).flatMap((p) => p.tabs.flatMap((t) => t.permissions));
export const ALL = ENTRIES.map((e) => e.key) as Permission[];

// Drops unknown keys and adds whatever each chosen one needs.
export function complete(keys: readonly string[]): Permission[] {
  const out = new Set<string>();
  const add = (key: string) => {
    const entry = ENTRIES.find((e) => e.key === key);
    if (!entry || out.has(key)) return;
    out.add(key);
    if (entry.needs) add(entry.needs);
  };
  keys.forEach(add);
  return [...out] as Permission[];
}

// The admin role holds everything except being sent out as a rider.
export const ADMIN_PERMISSIONS = ALL.filter((p) => p !== "deliveries.receive");
