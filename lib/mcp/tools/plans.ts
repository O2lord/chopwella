import "server-only";
import { randomUUID } from "node:crypto";
import { splitCredit } from "@/lib/credit";
import { getTodayMenu } from "@/lib/menu";
import { addDays, firstPlanDate } from "@/lib/plan";
import { startPlanPayment, syncPlanPayment } from "@/lib/plan-payments";
import { can } from "@/lib/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import type { McpUser } from "../auth";
import { PLAN_CARD_URI } from "../cards/plan";
import { answer, naira, problem, type Result } from "./customer";

// Meal plans. Admin-client calls always use user.id, never an ID from Claude.
const card = { ui: { resourceUri: PLAN_CARD_URI }, "ui/resourceUri": PLAN_CARD_URI };
// Only the card may call these, so creating a plan or skipping a meal needs a tap.
const cardOnly = { ui: { resourceUri: PLAN_CARD_URI, visibility: ["app"] }, "ui/resourceUri": PLAN_CARD_URI };
const noInput = { type: "object", properties: {} };
const readOnly = { readOnlyHint: true };
const codeInput = {
  type: "object",
  properties: { code: { type: "string", description: "The plan code, starting with MP." } },
  required: ["code"],
};
const planInput = {
  name: { type: "string", description: "A short name, such as Work lunches. 40 characters at most." },
  address_id: { type: "integer" },
  meals: {
    type: "array",
    description: "Each entry is one meal repeated on several dates. At most two meals on a date.",
    items: {
      type: "object",
      properties: {
        dates: { type: "array", items: { type: "string", description: "YYYY-MM-DD" } },
        time: { type: "string", description: "Delivery time, HH:MM in Lagos." },
        items: {
          type: "array",
          items: {
            type: "object",
            properties: { variant_id: { type: "integer" }, qty: { type: "integer", minimum: 1, maximum: 10 } },
            required: ["variant_id", "qty"],
          },
        },
      },
      required: ["dates", "time", "items"],
    },
  },
};

export const planTools = [
  {
    name: "list_plan_foods",
    title: "Foods for meal plans",
    description:
      "Foods and variant ids that can go on a meal plan, the first date a plan can start, and the person's discount and credit. Call this before preview_meal_plan.",
    inputSchema: noInput,
    annotations: readOnly,
  },
  {
    name: "preview_meal_plan",
    title: "Preview a meal plan",
    description:
      "Shows the days, meals and total of a meal plan. Saves nothing. The person creates it by tapping Confirm on the card. Get foods from list_plan_foods and address_id from list_addresses. Ask for the days, times and foods if the person has not said.",
    inputSchema: { type: "object", properties: planInput, required: ["name", "address_id", "meals"] },
    annotations: readOnly,
    _meta: card,
  },
  {
    name: "create_meal_plan",
    title: "Create meal plan",
    description: "Creates the previewed plan and its payment account.",
    inputSchema: {
      type: "object",
      properties: { ...planInput, request_id: { type: "string" }, expected_total: { type: "integer" } },
      required: ["name", "address_id", "meals", "request_id", "expected_total"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
    _meta: cardOnly,
  },
  {
    name: "list_meal_plans",
    title: "My meal plans",
    description: "The person's 10 most recent meal plans.",
    inputSchema: noInput,
    annotations: readOnly,
  },
  {
    name: "get_meal_plan",
    title: "One of my meal plans",
    description: "Meals, status and payment details of one of the person's plans. The card has the buttons for skipping a meal.",
    inputSchema: codeInput,
    annotations: readOnly,
    _meta: card,
  },
  {
    name: "check_plan_payment",
    title: "I have paid for my plan",
    description: "For an unpaid plan: asks the payment provider whether the transfer arrived, or creates the payment account if none was issued.",
    inputSchema: codeInput,
    annotations: { readOnlyHint: false, destructiveHint: false },
    _meta: card,
  },
  {
    name: "skip_meal",
    title: "Skip a meal",
    description: "Skips one meal and returns its value as credit.",
    inputSchema: {
      type: "object",
      properties: { ...codeInput.properties, meal_id: { type: "integer" } },
      required: ["code", "meal_id"],
    },
    annotations: { readOnlyHint: false, destructiveHint: true },
    _meta: cardOnly,
  },
];

type Meal = { date: string; slot: number; time: string; items: number[] };

// Turns the compact input into one row per delivery, as create_meal_plan() expects.
function readMeals(input: unknown): Meal[] | string {
  const bad = "Give each meal its dates (YYYY-MM-DD), a time (HH:MM) and 1 to 10 foods.";
  if (!Array.isArray(input) || !input.length) return bad;
  const first = firstPlanDate();
  const last = addDays(first, 90);
  const rows: Omit<Meal, "slot">[] = [];
  for (const meal of input) {
    const { dates, time, items } = meal ?? {};
    if (!Array.isArray(dates) || !dates.length || !Array.isArray(items) || !items.length) return bad;
    if (typeof time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return bad;
    const ids: number[] = [];
    for (const { variant_id, qty } of items) {
      if (!Number.isInteger(variant_id) || !Number.isInteger(qty) || qty < 1 || qty > 10) return bad;
      for (let i = 0; i < qty; i++) ids.push(variant_id);
    }
    if (ids.length > 10) return "Each meal takes 10 foods at most.";
    for (const date of dates) {
      if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)) || addDays(date, 0) !== date) return bad;
      if (date < first || date > last) return `Plan dates must be from ${first} to ${last}.`;
      rows.push({ date, time, items: ids });
      if (rows.length > 168) return "That plan is too long.";
    }
  }
  rows.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
  const meals: Meal[] = [];
  for (const row of rows) {
    const slot = meals.filter((m) => m.date === row.date).length;
    if (slot > 1) return `${row.date} has more than two meals.`;
    meals.push({ ...row, slot });
  }
  return meals;
}

async function ownAddress(user: McpUser, id: unknown) {
  if (!Number.isInteger(id)) return null;
  const { data, error } = await user.supabase
    .from("addresses")
    .select("name, landmark, lat, lng")
    .eq("user_id", user.id)
    .eq("id", id as number)
    .maybeSingle();
  if (error) throw new Error(`Could not load the address: ${error.message}`);
  return data;
}

// Foods the kitchen offers on plans. Today's stock does not matter.
async function planFoods(user: McpUser) {
  const [menu, onPlan] = await Promise.all([
    getTodayMenu(user.supabase),
    user.supabase.from("menu_items").select("id").eq("on_plan", true),
  ]);
  if (onPlan.error) throw new Error(`Could not load plan foods: ${onPlan.error.message}`);
  const ids = new Set(onPlan.data.map((i) => i.id));
  return menu.items
    .filter((item) => ids.has(item.id))
    .flatMap((item) => item.variants.map((v) => ({ id: v.id as number, name: `${item.name} (${v.name})`, price: v.price as number })));
}

async function moneyOff(user: McpUser) {
  const [members, credits] = await Promise.all([
    createAdminClient().from("company_members").select("companies(discount_percent, active)").eq("user_id", user.id).eq("status", "approved"),
    user.supabase.from("credits").select("amount").eq("user_id", user.id),
  ]);
  const error = members.error ?? credits.error;
  if (error) throw new Error(`Could not load discount and credit: ${error.message}`);
  const percent = Math.max(
    0,
    ...(members.data as unknown as { companies: { discount_percent: number; active: boolean } }[])
      .filter((m) => m.companies.active)
      .map((m) => m.companies.discount_percent),
  );
  return { percent, credit: credits.data!.reduce((sum, c) => sum + c.amount, 0) };
}

async function listFoods(user: McpUser): Promise<Result> {
  const [foods, { percent, credit }] = await Promise.all([planFoods(user), moneyOff(user)]);
  const lines = foods.map((f) => `${f.name} [variant_id ${f.id}] ${naira(f.price)}`);
  return answer(
    [
      `Plans can start on ${firstPlanDate()} and run up to 90 days after it.`,
      `Company discount: ${percent}%. Credit: ${naira(credit)}. Delivery is charged for every meal.`,
      ...(lines.length ? lines : ["No foods are available for plans yet."]),
    ].join("\n"),
  );
}

async function preview(args: Record<string, unknown>, user: McpUser): Promise<Result> {
  const name = String(args.name ?? "").trim().slice(0, 40);
  if (!name) return problem("Give the plan a name.");
  const meals = readMeals(args.meals);
  if (typeof meals === "string") return problem(meals);
  const address = await ownAddress(user, args.address_id);
  if (!address) return problem("You have no saved location with that ID.");

  const [foods, { percent, credit }, fee] = await Promise.all([
    planFoods(user),
    moneyOff(user),
    createAdminClient().rpc("delivery_fee_for", { p_lat: address.lat, p_lng: address.lng }),
  ]);
  if (fee.error) throw new Error(`Could not price delivery: ${fee.error.message}`);
  const byId = new Map(foods.map((f) => [f.id, f]));
  if (!meals.every((m) => m.items.every((id) => byId.has(id)))) return problem("A food in that plan is not offered on meal plans.");

  const rows = meals.map((m) => {
    const counts = new Map<number, number>();
    for (const id of m.items) counts.set(id, (counts.get(id) ?? 0) + 1);
    return { date: m.date, time: m.time, food: [...counts].map(([id, qty]) => `${qty} × ${byId.get(id)!.name}`).join(", ") };
  });
  const subtotal = meals.flatMap((m) => m.items).reduce((sum, id) => sum + byId.get(id)!.price, 0);
  const discount = Math.floor((subtotal * percent) / 100);
  const delivery = (fee.data as number) * meals.length;
  const total = subtotal - discount + delivery;
  const { due } = splitCredit(credit, total);
  const to = address.landmark || address.name || "your map pin";

  return answer(
    `Not created yet. "${name}": ${meals.length} meals from ${rows[0].date} to ${rows[rows.length - 1].date}, to ${to}. ` +
      `Food ${naira(subtotal)}, discount ${naira(discount)}, delivery ${naira(delivery)}, total ${naira(total)}, to transfer ${naira(due)}. ` +
      "The person must tap Confirm on the card to create it.",
    {
      preview: {
        name,
        to,
        rows,
        discount,
        delivery,
        total,
        due,
        confirm: { name, address_id: args.address_id, meals: args.meals, request_id: randomUUID(), expected_total: total },
      },
    },
  );
}

type PlanRow = {
  id: number;
  code: string;
  name: string;
  status: string;
  total: number;
  credit_used: number;
};

async function findPlan(code: unknown, user: McpUser) {
  const value = String(code ?? "").trim().toUpperCase();
  if (!/^MP[0-9A-F]{6}$/.test(value)) return null;
  const { data, error } = await user.supabase
    .from("meal_plans")
    .select("id, code, name, status, total, credit_used")
    .eq("user_id", user.id)
    .eq("code", value)
    .maybeSingle();
  if (error) throw new Error(`Could not load the plan: ${error.message}`);
  return data as PlanRow | null;
}

async function show(code: unknown, user: McpUser, note = ""): Promise<Result> {
  const plan = await findPlan(code, user);
  if (!plan) return problem("You have no plan with that code.");
  const [meals, payment] = await Promise.all([
    user.supabase
      .from("plan_meals")
      .select("id, meal_date, delivery_time, items, skipped_at, order_id, orders(code, status)")
      .eq("plan_id", plan.id)
      .order("meal_date")
      .order("slot"),
    user.supabase
      .from("plan_payments")
      .select("account_number, account_name, bank_name, expires_at, status")
      .eq("plan_id", plan.id)
      .maybeSingle(),
  ]);
  const error = meals.error ?? payment.error;
  if (error) throw new Error(`Could not load the plan: ${error.message}`);

  const first = firstPlanDate();
  const maySkip = can(user, "plan.skip") && plan.status === "active";
  const rows = meals.data!.map((m) => {
    const order = [m.orders].flat()[0] as { code: string; status: string } | null | undefined;
    return {
      id: m.id as number,
      date: m.meal_date as string,
      time: (m.delivery_time as string).slice(0, 5),
      food: (m.items as { name: string; qty: number }[]).map((i) => `${i.qty} × ${i.name}`).join(", "),
      state: m.skipped_at ? "skipped" : order ? `order ${order.code}, ${order.status.replaceAll("_", " ")}` : "",
      canSkip: maySkip && !m.skipped_at && !m.order_id && (m.meal_date as string) >= first,
    };
  });

  const p = payment.data;
  const due = plan.total - plan.credit_used;
  const pay =
    plan.status !== "awaiting_payment"
      ? ""
      : p?.status === "pending"
        ? ` Transfer exactly ${naira(due)} to ${p.account_number}, ${p.bank_name}, ${p.account_name}.`
        : p?.status === "needs_review"
          ? " A payment needs checking: contact Chopwella."
          : " No payment account yet: use check_plan_payment to create one.";
  const lines = rows.map((r) => `${r.date} ${r.time}: ${r.food}${r.state ? ` (${r.state})` : ""}`);
  return answer(
    `${note}Plan ${plan.code}${plan.name ? ` "${plan.name}"` : ""}: ${plan.status.replaceAll("_", " ")}. Total ${naira(plan.total)}.${pay}\n${lines.join("\n")}`,
    { plan: { code: plan.code, name: plan.name, status: plan.status, total: plan.total, due, payment: p, meals: rows } },
  );
}

async function create(args: Record<string, unknown>, user: McpUser): Promise<Result> {
  const name = String(args.name ?? "").trim().slice(0, 40);
  const meals = readMeals(args.meals);
  const request = String(args.request_id ?? "");
  if (!name || typeof meals === "string" || !/^[0-9a-f-]{36}$/i.test(request) || !Number.isInteger(args.expected_total)) {
    return problem("Ask for a new preview.");
  }
  const address = await ownAddress(user, args.address_id);
  if (!address) return problem("You have no saved location with that ID.");

  const db = createAdminClient();
  const { data: id, error } = await db.rpc("create_meal_plan_once", {
    p_request: request,
    p_expected_total: args.expected_total,
    p_name: name,
    p_user: user.id,
    p_meals: meals,
    p_lat: address.lat,
    p_lng: address.lng,
    p_landmark: address.landmark ?? "",
  });
  if (error) {
    if (error.code === "P0001") return problem(error.message);
    throw new Error(`Could not create the plan: ${error.message}`);
  }
  // If this fails, the card offers to try again.
  await startPlanPayment(id as number, user.email).catch((e) => console.error("Payment setup failed:", e));
  const made = await db.from("meal_plans").select("code").eq("id", id).single();
  if (made.error) throw new Error(`Could not load the new plan: ${made.error.message}`);
  return show(made.data.code, user);
}

export async function callPlanTool(name: string, args: Record<string, unknown>, user: McpUser): Promise<Result> {
  if (name === "list_plan_foods") return listFoods(user);
  if (name === "preview_meal_plan") return preview(args, user);
  if (name === "create_meal_plan") return create(args, user);
  if (name === "get_meal_plan") return show(args.code, user);

  if (name === "list_meal_plans") {
    const { data, error } = await user.supabase
      .from("meal_plans")
      .select("code, name, status, total")
      .eq("user_id", user.id)
      .order("id", { ascending: false })
      .limit(10);
    if (error) throw new Error(`Could not load plans: ${error.message}`);
    const lines = data.map((p) => `${p.code}${p.name ? ` "${p.name}"` : ""}: ${p.status.replaceAll("_", " ")}, ${naira(p.total)}`);
    return answer(lines.join("\n") || "You have no meal plans yet.");
  }

  const plan = await findPlan(args.code, user);
  if (!plan) return problem("You have no plan with that code.");

  if (name === "check_plan_payment") {
    if (plan.status !== "awaiting_payment") return show(plan.code, user);
    const { data, error } = await user.supabase.from("plan_payments").select("plan_id").eq("plan_id", plan.id).maybeSingle();
    if (error) throw new Error(`Could not load the payment: ${error.message}`);
    try {
      // syncPlanPayment expires a plan with no account, so create the account first.
      if (data) await syncPlanPayment(plan.id);
      else await startPlanPayment(plan.id, user.email);
    } catch (e) {
      console.error("Plan payment failed:", e);
      return problem("Could not reach the payment service. Try again.");
    }
    return show(plan.code, user);
  }

  if (name === "skip_meal") {
    if (plan.status !== "active") return problem("Only meals on an active plan can be skipped.");
    const meal = await user.supabase.from("plan_meals").select("id").eq("plan_id", plan.id).eq("id", Number(args.meal_id) || 0).maybeSingle();
    if (meal.error) throw new Error(`Could not load the meal: ${meal.error.message}`);
    if (!meal.data) return problem("That meal is not on this plan.");
    // The database checks the owner and that it is not too late.
    const { error } = await createAdminClient().rpc("skip_meals", { p_user: user.id, p_meals: [meal.data.id] });
    if (error) {
      if (error.code === "P0001") return problem(error.message);
      throw new Error(`Could not skip the meal: ${error.message}`);
    }
    return show(plan.code, user);
  }

  return problem("Unknown tool.");
}
