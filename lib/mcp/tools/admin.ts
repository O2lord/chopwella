import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { McpUser } from "../auth";
import { allows, CHANGES } from "../permissions";
import { CHANGE_CARD_URI } from "../cards/change";
import { answer, naira, problem, type Result } from "./customer";

// Management tools. App tokens cannot write these tables directly, so writes use the admin client after the permission check.
// Every change is previewed first and applied only by the card's Confirm button.

const card = { ui: { resourceUri: CHANGE_CARD_URI }, "ui/resourceUri": CHANGE_CARD_URI };
const cardOnly = { ui: { resourceUri: CHANGE_CARD_URI, visibility: ["app"] }, "ui/resourceUri": CHANGE_CARD_URI };
const read = { readOnlyHint: true };
const noInput = { type: "object", properties: {} };
const date = { type: "string", description: "YYYY-MM-DD, Lagos time." };

const changeInput = {
  type: "object",
  properties: {
    change: { type: "string", enum: ["price", "delivery", "new_promo", "promo_active", "company", "company_staff"] },
    variant_id: { type: "integer", description: "price: from list_prices." },
    price: { type: "integer", description: "price: new price in naira." },
    active: { type: "boolean", description: "price: size on sale. promo_active and company: on or off." },
    fee: { type: "integer", description: "delivery: fee in naira for each distance step." },
    km: { type: "integer", description: "delivery: size of the step in km." },
    code: { type: "string", description: "new_promo: the code." },
    percent: { type: "integer", description: "new_promo: percent off. company: discount percent." },
    amount: { type: "integer", description: "new_promo: naira off, instead of percent." },
    ends: { ...date, description: "new_promo: last day, YYYY-MM-DD." },
    max_uses: { type: "integer" },
    per_person: { type: "integer" },
    min_order: { type: "integer" },
    promo_id: { type: "integer", description: "promo_active: from list_discounts." },
    company_id: { type: "integer", description: "company (omit to create) and company_staff: from list_discounts." },
    name: { type: "string", description: "company: its name." },
    emails: { type: "array", items: { type: "string" }, description: "company_staff: emails to approve." },
  },
  required: ["change"],
};

export const adminTools = [
  {
    name: "sales_summary",
    title: "Sales",
    description: "Number of paid orders and takings for a date or range. Defaults to today.",
    inputSchema: { type: "object", properties: { from: date, to: date } },
    annotations: read,
  },
  { name: "payments_to_review", title: "Payments to check", description: "Payments marked as needing review.", inputSchema: noInput, annotations: read },
  { name: "list_prices", title: "Prices", description: "Every size with its variant id, price and whether it is on sale.", inputSchema: noInput, annotations: read },
  { name: "list_discounts", title: "Delivery and discounts", description: "Delivery fee, promo codes and companies, with their ids.", inputSchema: noInput, annotations: read },
  {
    name: "preview_change",
    title: "Preview a change",
    description:
      "Shows old and new values for a price, delivery fee, promo code or company change. Saves nothing. The person applies it by tapping Confirm on the card.",
    inputSchema: changeInput,
    annotations: read,
    _meta: card,
  },
  {
    name: "apply_change",
    title: "Apply a change",
    description: "Applies the previewed change.",
    inputSchema: changeInput,
    annotations: { readOnlyHint: false, destructiveHint: false },
    _meta: cardOnly,
  },
];

function check(error: { message: string } | null, what: string) {
  if (error) throw new Error(`Could not ${what}: ${error.message}`);
}

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());

async function sales(args: Record<string, unknown>): Promise<Result> {
  const from = String(args.from ?? today());
  const to = String(args.to ?? args.from ?? today());
  if (![from, to].every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)))) return problem("Give dates as YYYY-MM-DD.");

  const db = createAdminClient();
  let count = 0;
  let total = 0;
  // Read in pages, as one request returns at most 1,000 rows.
  for (let start = 0; ; start += 1000) {
    const { data, error } = await db
      .from("orders")
      .select("total")
      .in("status", ["paid", "preparing", "ready", "en_route", "delivered"])
      .gte("created_at", `${from}T00:00:00+01:00`)
      .lte("created_at", `${to}T23:59:59.999+01:00`)
      .order("id")
      .range(start, start + 999);
    check(error, "load sales");
    count += data!.length;
    total += data!.reduce((sum, o) => sum + o.total, 0);
    if (data!.length < 1000) break;
  }
  return answer(`${from === to ? from : `${from} to ${to}`}: ${count} paid orders, ${naira(total)} including delivery.`);
}

async function review(): Promise<Result> {
  const { data, error } = await createAdminClient()
    .from("payments")
    .select("amount_due, amount_paid, payment_reference, orders(code)")
    .eq("status", "needs_review")
    .limit(50);
  check(error, "load payments");
  const lines = data!.map((p) => {
    const order = [p.orders].flat()[0];
    return `Order ${order?.code}: due ${naira(p.amount_due)}, paid ${naira(Number(p.amount_paid))}, reference ${p.payment_reference}`;
  });
  return answer(lines.join("\n") || "No payments need checking.");
}

async function prices(): Promise<Result> {
  const { data, error } = await createAdminClient().from("menu_variants").select("id, name, price, active, menu_items(name)").order("id");
  check(error, "load prices");
  return answer(
    data!.map((v) => `${[v.menu_items].flat()[0]?.name} ${v.name} [variant_id ${v.id}]: ${naira(v.price)}${v.active ? "" : " (off)"}`).join("\n"),
  );
}

async function discounts(user: McpUser): Promise<Result> {
  const db = createAdminClient();
  const [settings, promos, companies] = await Promise.all([
    db.from("settings").select("delivery_fee, delivery_km").single(),
    db.from("promo_codes").select("id, code, percent, amount, active").order("code"),
    db.from("companies").select("id, name, discount_percent, active").order("name"),
  ]);
  check(settings.error ?? promos.error ?? companies.error, "load discounts");
  return answer(
    [
      ...(user.permissions.includes("delivery.view") ? [`Delivery: ${naira(settings.data!.delivery_fee)} for every ${settings.data!.delivery_km} km.`] : []),
      ...(user.permissions.includes("promos.view") ? promos.data! : []).map((p) => `Code ${p.code} [promo_id ${p.id}]: ${p.percent ? `${p.percent}%` : naira(p.amount)} off, ${p.active ? "active" : "stopped"}`),
      ...(user.permissions.includes("companies.view") ? companies.data! : []).map((c) => `${c.name} [company_id ${c.id}]: ${c.discount_percent}%, ${c.active ? "active" : "off"}`),
    ].join("\n"),
  );
}

type Row = { label: string; old: string | null; new: string };
type Plan = { title: string; rows: Row[]; confirm: Record<string, unknown>; save: () => PromiseLike<{ error: { message: string } | null }> };

const whole = (n: unknown, min = 0): n is number => Number.isInteger(n) && (n as number) >= min;
const onOff = (on: boolean) => (on ? "on" : "off");

// Checks the request and reads the old values. Used by both preview and apply.
async function plan(args: Record<string, unknown>): Promise<Plan | string> {
  const db = createAdminClient();
  const { change } = args;

  if (change === "price") {
    const { variant_id, price, active } = args;
    if (!whole(variant_id, 1)) return "Give variant_id from list_prices.";
    if (price !== undefined && !whole(price, 1)) return "The price must be a whole number above 0.";
    if (price === undefined && typeof active !== "boolean") return "Say the new price, or whether it is on sale.";
    const { data, error } = await db.from("menu_variants").select("name, price, active, menu_items(name)").eq("id", variant_id).maybeSingle();
    check(error, "load the size");
    if (!data) return "There is no size with that ID.";
    const values = { price: (price as number | undefined) ?? data.price, active: typeof active === "boolean" ? active : data.active };
    return {
      title: `${[data.menu_items].flat()[0]?.name} (${data.name})`,
      rows: [
        { label: "Price", old: naira(data.price), new: naira(values.price) },
        { label: "On sale", old: onOff(data.active), new: onOff(values.active) },
      ],
      confirm: { change, variant_id, ...values },
      save: () => db.from("menu_variants").update(values).eq("id", variant_id),
    };
  }

  if (change === "delivery") {
    const { data, error } = await db.from("settings").select("delivery_fee, delivery_km").single();
    check(error, "load the delivery fee");
    const fee = args.fee ?? data!.delivery_fee;
    const km = args.km ?? data!.delivery_km;
    if (!whole(fee) || !whole(km, 1)) return "Give a fee of 0 or more and a distance of at least 1 km.";
    return {
      title: "Delivery fee",
      rows: [
        { label: "Fee", old: naira(data!.delivery_fee), new: naira(fee) },
        { label: "For every", old: `${data!.delivery_km} km`, new: `${km} km` },
      ],
      confirm: { change, fee, km },
      save: () => db.from("settings").update({ delivery_fee: fee, delivery_km: km }).eq("id", true),
    };
  }

  if (change === "new_promo") {
    const code = String(args.code ?? "").trim().toUpperCase().slice(0, 40);
    const { percent, amount, ends, max_uses, per_person = 1, min_order = 0 } = args;
    if (!code) return "Give the code.";
    if ((percent === undefined) === (amount === undefined)) return "Give either percent off or amount off, not both.";
    if (percent !== undefined && (!whole(percent, 1) || percent > 100)) return "Percent off must be from 1 to 100.";
    if (amount !== undefined && !whole(amount, 1)) return "Amount off must be above 0.";
    if (ends !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(ends))) return "Give the last day as YYYY-MM-DD.";
    if ((max_uses !== undefined && !whole(max_uses, 1)) || !whole(per_person, 1) || !whole(min_order)) return "Check the limits.";
    const values = {
      code,
      percent: (percent as number | undefined) ?? null,
      amount: (amount as number | undefined) ?? null,
      ends_at: ends ? `${ends}T23:59:59+01:00` : null,
      max_uses: (max_uses as number | undefined) ?? null,
      per_user_limit: per_person,
      min_order,
    };
    const row = (label: string, value: string) => ({ label, old: null, new: value });
    return {
      title: `New code ${code}`,
      rows: [
        row("Discount", percent ? `${percent}%` : naira(amount as number)),
        row("Last day", ends ? String(ends) : "no end"),
        row("Total uses", max_uses ? String(max_uses) : "no limit"),
        row("Uses per person", String(per_person)),
        row("Minimum order", naira(min_order)),
      ],
      confirm: { change, code, percent, amount, ends, max_uses, per_person, min_order },
      save: () => db.from("promo_codes").insert(values),
    };
  }

  if (change === "promo_active") {
    const { promo_id, active } = args;
    if (!whole(promo_id, 1) || typeof active !== "boolean") return "Give promo_id and active.";
    const { data, error } = await db.from("promo_codes").select("code, active").eq("id", promo_id).maybeSingle();
    check(error, "load the code");
    if (!data) return "There is no code with that ID.";
    return {
      title: `Code ${data.code}`,
      rows: [{ label: "Active", old: onOff(data.active), new: onOff(active) }],
      confirm: { change, promo_id, active },
      save: () => db.from("promo_codes").update({ active }).eq("id", promo_id),
    };
  }

  if (change === "company" || change === "company_staff") {
    const id = args.company_id;
    if (id !== undefined && !whole(id, 1)) return "Give company_id from list_discounts.";
    let old: { name: string; discount_percent: number; active: boolean } | null = null;
    if (id !== undefined) {
      const { data, error } = await db.from("companies").select("name, discount_percent, active").eq("id", id).maybeSingle();
      check(error, "load the company");
      if (!data) return "There is no company with that ID.";
      old = data;
    }

    if (change === "company_staff") {
      const given = Array.isArray(args.emails) ? args.emails : [];
      const emails = [...new Set(given.map((e) => String(e).trim().toLowerCase()))].filter((e) => /^\S+@\S+\.\S+$/.test(e));
      if (!old) return "Give company_id from list_discounts.";
      if (!emails.length || emails.length > 200) return "Give 1 to 200 email addresses. Add larger lists on the website.";
      return {
        title: `Add staff to ${old.name}`,
        rows: emails.map((email) => ({ label: email, old: null, new: `${old.discount_percent}% off` })),
        confirm: { change, company_id: id, emails },
        save: () => db.rpc("add_company_staff", { p_company: id, p_emails: emails }),
      };
    }

    const values = {
      name: String(args.name ?? old?.name ?? "").trim(),
      discount_percent: args.percent ?? old?.discount_percent,
      active: typeof args.active === "boolean" ? args.active : (old?.active ?? true),
    };
    if (!values.name) return "Give the company name.";
    if (!whole(values.discount_percent, 1) || values.discount_percent > 100) return "Give a discount from 1 to 100.";
    return {
      title: old ? old.name : `New company ${values.name}`,
      rows: [
        { label: "Name", old: old?.name ?? null, new: values.name },
        { label: "Discount", old: old ? `${old.discount_percent}%` : null, new: `${values.discount_percent}%` },
        { label: "Active", old: old ? onOff(old.active) : null, new: onOff(values.active) },
      ],
      confirm: { change, company_id: id, name: values.name, percent: values.discount_percent, active: values.active },
      save: () => (id === undefined ? db.from("companies").insert(values) : db.from("companies").update(values).eq("id", id)),
    };
  }

  return "Unknown change.";
}

export async function callAdminTool(name: string, args: Record<string, unknown>, user: McpUser): Promise<Result> {
  if (!allows(user, name)) return problem("Your role does not allow that.");
  if (name === "sales_summary") return sales(args);
  if (name === "payments_to_review") return review();
  if (name === "list_prices") return prices();
  if (name === "list_discounts") return discounts(user);

  const needed = CHANGES[String(args.change)];
  if (!needed || !user.permissions.includes(needed)) return problem("Your role does not allow that change.");

  const next = await plan(args);
  if (typeof next === "string") return problem(next);
  const summary = next.rows.map((r) => `${r.label}: ${r.old === null ? "" : `${r.old} → `}${r.new}`).join("; ");

  if (name === "preview_change") {
    return answer(`Not saved yet. ${next.title}. ${summary}. The person must tap Confirm on the card.`, {
      title: next.title,
      rows: next.rows,
      confirm: next.confirm,
    });
  }
  if (name === "apply_change") {
    console.log(`MCP staff change: ${new Date().toISOString()} user=${user.id} tool=${name} change=${String(args.change)}`);
    const { error } = await next.save();
    if (error) return problem("Could not save the change. A name or code may already be taken.");
    return answer(`Saved. ${next.title}.`);
  }
  return problem("Unknown tool.");
}
