import "server-only";
import { randomUUID } from "node:crypto";
import { getTodayMenu } from "@/lib/menu";
import { startPayment, syncPayment } from "@/lib/payments";
import { createAdminClient } from "@/lib/supabase/admin";
import type { McpUser } from "../auth";
import { ORDER_CARD_URI } from "../cards/order";
import { answer, describe, naira, ORDER_FIELDS, problem, type Order, type Result } from "./customer";

// Ordering and paying. Admin-client calls always use user.id, never an ID from Claude.
const card = { ui: { resourceUri: ORDER_CARD_URI }, "ui/resourceUri": ORDER_CARD_URI };
// Only the card may call these, so an order needs a tap on Confirm.
const cardOnly = { ui: { resourceUri: ORDER_CARD_URI, visibility: ["app"] }, "ui/resourceUri": ORDER_CARD_URI };

const items = {
  type: "array",
  items: {
    type: "object",
    properties: { variant_id: { type: "integer" }, qty: { type: "integer", minimum: 1, maximum: 20 } },
    required: ["variant_id", "qty"],
  },
};
const codeInput = {
  type: "object",
  properties: { code: { type: "string", description: "The 8-character order code." } },
  required: ["code"],
};
const orderInput = { items, address_id: { type: "integer" }, promo: { type: "string" } };

export const orderingTools = [
  {
    name: "preview_order",
    title: "Preview an order",
    description:
      "Shows items, discount, delivery fee and total before ordering. Saves nothing. The person places the order by tapping Confirm on the card. Get variant ids from get_menu and address_id from list_addresses.",
    inputSchema: { type: "object", properties: orderInput, required: ["items", "address_id"] },
    annotations: { readOnlyHint: true },
    _meta: card,
  },
  {
    name: "place_order",
    title: "Place order",
    description: "Places the previewed order and creates its payment account.",
    inputSchema: {
      type: "object",
      properties: { ...orderInput, request_id: { type: "string" }, expected_total: { type: "integer" } },
      required: ["items", "address_id", "request_id", "expected_total"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
    _meta: cardOnly,
  },
  {
    name: "get_order",
    title: "One of my orders",
    description: "Status, items, total and payment details of one of the person's own orders.",
    inputSchema: codeInput,
    annotations: { readOnlyHint: true },
    _meta: card,
  },
  {
    name: "check_payment",
    title: "I have paid",
    description: "For an unpaid order: asks the payment provider whether the transfer arrived, or creates the payment account if none was issued.",
    inputSchema: codeInput,
    annotations: { readOnlyHint: false, destructiveHint: false },
    _meta: card,
  },
  {
    name: "confirm_delivery",
    title: "I have received my food",
    description: "Marks the person's own order as delivered. Use only when they say the food has arrived.",
    inputSchema: codeInput,
    annotations: { readOnlyHint: false },
    _meta: card,
  },
];

type Line = { variant_id: number; qty: number };

function readOrder(args: Record<string, unknown>) {
  const lines = args.items;
  const whole = (n: unknown) => Number.isInteger(n) && (n as number) > 0;
  if (!Array.isArray(lines) || !lines.length || lines.length > 30) return null;
  if (!lines.every((l) => whole(l?.variant_id) && whole(l?.qty) && l.qty <= 20)) return null;
  if (new Set(lines.map((l) => l.variant_id)).size !== lines.length || !whole(args.address_id)) return null;
  return {
    items: lines.map((l) => ({ variant_id: l.variant_id, qty: l.qty }) as Line),
    addressId: args.address_id as number,
    promo: String(args.promo ?? "").trim().slice(0, 40),
  };
}

async function ownAddress(user: McpUser, id: number) {
  const { data, error } = await user.supabase
    .from("addresses")
    .select("name, landmark, lat, lng")
    .eq("user_id", user.id)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Could not load the address: ${error.message}`);
  return data;
}

async function preview(args: Record<string, unknown>, user: McpUser): Promise<Result> {
  const order = readOrder(args);
  if (!order) return problem("Give each size once with a quantity from 1 to 20, and an address_id.");
  const address = await ownAddress(user, order.addressId);
  if (!address) return problem("You have no saved location with that ID.");
  const menu = await getTodayMenu(user.supabase);
  if (!menu.open) return problem("The kitchen is closed right now.");

  const lines = [];
  const used = new Map<number, number>();
  for (const { variant_id, qty } of order.items) {
    const item = menu.items.find((i) => i.available && i.variants.some((v) => v.id === variant_id));
    if (!item) return problem("Something in that order is not on today's menu.");
    const size = item.variants.find((v) => v.id === variant_id)!;
    const need = (used.get(item.id) ?? 0) + qty * size.stock_units;
    used.set(item.id, need);
    if (item.unitsLeft !== null && need > item.unitsLeft) return problem(`${item.name} is sold out or has too few left.`);
    lines.push({ name: `${item.name} (${size.name})`, qty, price: (size.price as number) * qty });
  }

  const db = createAdminClient();
  const [discount, fee] = await Promise.all([
    db.rpc("quote_discount", { p_user: user.id, p_items: order.items, p_promo: order.promo }),
    db.rpc("delivery_fee_for", { p_lat: address.lat, p_lng: address.lng }),
  ]);
  // P0001 is a message raised on purpose by the database.
  if (discount.error?.code === "P0001") return problem(discount.error.message);
  const error = discount.error ?? fee.error;
  if (error) throw new Error(`Could not price the order: ${error.message}`);

  const subtotal = lines.reduce((sum, l) => sum + l.price, 0);
  const total = subtotal - (discount.data as number) + (fee.data as number);
  const to = address.landmark || address.name || "your map pin";
  return answer(
    `Not ordered yet. ${lines.map((l) => `${l.qty} × ${l.name}`).join(", ")} to ${to}. ` +
      `Discount ${naira(discount.data as number)}, delivery ${naira(fee.data as number)}, total ${naira(total)}. ` +
      "The person must tap Confirm on the card to place it.",
    {
      preview: {
        lines,
        to,
        discount: discount.data,
        fee: fee.data,
        total,
        confirm: { items: order.items, address_id: order.addressId, promo: order.promo, request_id: randomUUID(), expected_total: total },
      },
    },
  );
}

async function findOrder(code: unknown, user: McpUser) {
  const value = String(code ?? "").trim().toUpperCase();
  if (!/^[0-9A-F]{8}$/.test(value)) return null;
  const { data, error } = await user.supabase
    .from("orders")
    .select(`id, ${ORDER_FIELDS}`)
    .eq("user_id", user.id)
    .eq("code", value)
    .maybeSingle();
  if (error) throw new Error(`Could not load the order: ${error.message}`);
  return data as unknown as (Order & { id: number }) | null;
}

async function show(code: unknown, user: McpUser, note = ""): Promise<Result> {
  const order = await findOrder(code, user);
  if (!order) return problem("You have no order with that code.");
  const { data: payment, error } = await user.supabase
    .from("payments")
    .select("account_number, account_name, bank_name, expires_at, status")
    .eq("order_id", order.id)
    .maybeSingle();
  if (error) throw new Error(`Could not load the payment: ${error.message}`);
  const pay =
    order.status !== "awaiting_payment"
      ? ""
      : payment?.status === "pending"
        ? ` Transfer exactly ${naira(order.total - order.credit_used)} to ${payment.account_number}, ${payment.bank_name}, ${payment.account_name}.`
        : payment?.status === "needs_review"
          ? " A payment needs checking: contact Chopwella."
          : " No payment account yet: use check_payment to create one.";
  return answer(`${note}${describe(order)}${pay}`, { order: { ...order, payment } });
}

async function place(args: Record<string, unknown>, user: McpUser): Promise<Result> {
  const order = readOrder(args);
  const request = String(args.request_id ?? "");
  if (!order || !/^[0-9a-f-]{36}$/i.test(request) || !Number.isInteger(args.expected_total)) {
    return problem("Ask for a new preview.");
  }
  const address = await ownAddress(user, order.addressId);
  if (!address) return problem("You have no saved location with that ID.");

  const db = createAdminClient();
  const { data: code, error } = await db.rpc("place_order_once", {
    p_request: request,
    p_expected_total: args.expected_total,
    p_user: user.id,
    p_items: order.items,
    p_lat: address.lat,
    p_lng: address.lng,
    p_landmark: address.landmark,
    p_promo: order.promo,
  });
  if (error) {
    if (error.code === "P0001") return problem(error.message);
    throw new Error(`Could not place the order: ${error.message}`);
  }

  const placed = await findOrder(code, user);
  if (placed) await startPayment(placed.id, user.email).catch((e) => console.error("Payment setup failed:", e));
  return show(code, user);
}

export async function callOrderingTool(name: string, args: Record<string, unknown>, user: McpUser): Promise<Result> {
  if (name === "preview_order") return preview(args, user);
  if (name === "place_order") return place(args, user);
  if (name === "get_order") return show(args.code, user);

  const order = await findOrder(args.code, user);
  if (!order) return problem("You have no order with that code.");

  if (name === "check_payment") {
    if (order.status !== "awaiting_payment") return show(order.code, user);
    const { data, error } = await user.supabase.from("payments").select("order_id").eq("order_id", order.id).maybeSingle();
    if (error) throw new Error(`Could not load the payment: ${error.message}`);
    try {
      // syncPayment expires an order with no account, so create the account first.
      if (data) await syncPayment(order.id);
      else await startPayment(order.id, user.email);
    } catch (e) {
      console.error("Payment failed:", e);
      return problem("Could not reach the payment service. Try again.");
    }
    return show(order.code, user);
  }

  if (name === "confirm_delivery") {
    if (order.status !== "en_route") return problem("That order is not on the way.");
    const { error } = await user.supabase.rpc("advance_order", { p_order: order.id, p_to: "delivered", p_rider: null });
    if (error) throw new Error(`Could not update the order: ${error.message}`);
    return show(order.code, user, "Marked as delivered. ");
  }

  return problem("Unknown tool.");
}
