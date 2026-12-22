import "server-only";
import { getTodayMenu } from "@/lib/menu";
import { photoUrl } from "@/lib/photos";
import type { McpUser } from "../auth";
import { MENU_CARD_URI } from "../cards/menu";

// Read-only tools every role can use. Chefs and admins can see all orders under RLS,
// so each query also filters by the signed-in user.
const noInput = { type: "object", properties: {} };
const readOnly = { readOnlyHint: true };
export const naira = (n: number) => `₦${n.toLocaleString("en-NG")}`;

export const customerTools = [
  {
    name: "get_menu",
    title: "Today's menu",
    description: "Today's Chopwella menu: items, sizes, prices, what is sold out and whether the kitchen is open.",
    inputSchema: noInput,
    annotations: readOnly,
    _meta: { ui: { resourceUri: MENU_CARD_URI }, "ui/resourceUri": MENU_CARD_URI },
  },
  {
    name: "list_addresses",
    title: "My saved locations",
    description: "The person's saved delivery locations. New ones are added on the website.",
    inputSchema: noInput,
    annotations: readOnly,
  },
  {
    name: "list_orders",
    title: "My orders",
    description: "The person's 20 most recent orders, newest first.",
    inputSchema: noInput,
    annotations: readOnly,
  },
  {
    name: "my_credit",
    title: "My credit",
    description: "The person's credit balance and recent credit history.",
    inputSchema: noInput,
    annotations: readOnly,
  },
];

export type Result = { content: { type: "text"; text: string }[]; structuredContent?: object; isError?: boolean };
export const answer = (text: string, structuredContent?: object): Result => ({ content: [{ type: "text", text }], structuredContent });
export const problem = (text: string): Result => ({ content: [{ type: "text", text }], isError: true });

export const ORDER_FIELDS = "code, daily_no, status, total, credit_used, delivery_fee, landmark, service_date, order_items(name, qty)";
export type Order = {
  code: string;
  daily_no: number | null;
  status: string;
  total: number;
  credit_used: number;
  delivery_fee: number;
  landmark: string;
  service_date: string;
  order_items: { name: string; qty: number }[];
};

export const describe = (o: Order) =>
  `Order ${o.code}${o.daily_no ? ` (#${o.daily_no})` : ""}, ${o.service_date}: ${o.status.replaceAll("_", " ")}. ` +
  `${o.order_items.map((i) => `${i.qty} × ${i.name}`).join(", ")}. Total ${naira(o.total)}${o.landmark ? `, to ${o.landmark}` : ""}.`;

export async function callCustomerTool(name: string, user: McpUser): Promise<Result> {
  if (name === "get_menu") {
    const menu = await getTodayMenu(user.supabase);
    const items = menu.items
      .filter((item) => item.available && item.variants.length)
      .map((item) => ({
        name: item.name,
        category: item.category,
        image: item.imagePath ? photoUrl(item.imagePath) : null,
        sizes: item.variants.map((v) => ({
          variantId: v.id as number,
          name: v.name as string,
          price: v.price as number,
          soldOut: item.unitsLeft !== null && item.unitsLeft < v.stock_units,
        })),
      }));
    const lines = items.map(
      (i) => `${i.name}: ${i.sizes.map((s) => `${s.name} [variant_id ${s.variantId}] ${naira(s.price)}${s.soldOut ? " (sold out)" : ""}`).join(", ")}`,
    );
    const head = `${menu.open ? "The kitchen is open." : "The kitchen is closed."} Menu for ${menu.today}:`;
    return answer([head, ...(lines.length ? lines : ["Nothing is on the menu yet."])].join("\n"), {
      open: menu.open,
      today: menu.today,
      items,
    });
  }

  if (name === "list_addresses") {
    const { data, error } = await user.supabase
      .from("addresses")
      .select("id, name, landmark")
      .eq("user_id", user.id)
      .order("id");
    if (error) throw new Error(`Could not load addresses: ${error.message}`);
    if (!data.length) return answer("No saved locations. Add one at checkout on the website.", { addresses: [] });
    // A landmark is optional: every saved location has a map pin.
    const line = (a: { id: number; name: string; landmark: string }) =>
      `${a.name || "Location"} [address_id ${a.id}]: ${a.landmark || "saved as a map pin, with no landmark note"}`;
    return answer(data.map(line).join("\n"), { addresses: data });
  }

  if (name === "my_credit") {
    const { data, error } = await user.supabase
      .from("credits")
      .select("amount, reason, created_at")
      .eq("user_id", user.id)
      .order("id", { ascending: false });
    if (error) throw new Error(`Could not load credit: ${error.message}`);
    const balance = data.reduce((sum, c) => sum + c.amount, 0);
    const lines = data.slice(0, 10).map((c) => `${c.created_at.slice(0, 10)}: ${c.amount > 0 ? "+" : "−"}${naira(Math.abs(c.amount))}, ${c.reason}`);
    return answer([`Credit balance: ${naira(balance)}.`, ...lines].join("\n"));
  }

  if (name === "list_orders") {
    const { data, error } = await user.supabase
      .from("orders")
      .select(ORDER_FIELDS)
      .eq("user_id", user.id)
      .order("id", { ascending: false })
      .limit(20);
    if (error) throw new Error(`Could not load orders: ${error.message}`);
    const orders = data as unknown as Order[];
    return answer(orders.length ? orders.map(describe).join("\n") : "You have no orders yet.", { orders });
  }

  return problem("Unknown tool.");
}
