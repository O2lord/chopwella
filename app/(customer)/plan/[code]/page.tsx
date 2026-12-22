import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";
import { firstPlanDate } from "@/lib/plan";
import { photoUrl } from "@/lib/photos";
import { PayButton } from "../../orders/[code]/pay-button";
import { payOrCheckPlan } from "../actions";
import { SkipButton } from "./skip-button";

export const instant = false;

const naira = (n: number) => `₦${n.toLocaleString("en-NG")}`;
const dayLabel = new Intl.DateTimeFormat("en-NG", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export default async function SavedPlanPage({ params }: { params: Promise<{ code: string }> }) {
  const me = await requirePermission("plan.view");
  const supabase = await createClient();
  const plan = await supabase
    .from("meal_plans")
    .select("id, code, name, status, discount, delivery_fee, total, credit_used, plan_meals(id, meal_date, slot, delivery_time, items, skipped_at, order_id, orders(code, status)), plan_payments(account_number, account_name, bank_name, expires_at, status)")
    .eq("code", (await params).code.toUpperCase())
    .maybeSingle();
  if (plan.error) throw new Error(`Could not load the plan: ${plan.error.message}`);
  if (!plan.data) notFound();

  const { id, code, name, status, discount, delivery_fee, total, credit_used } = plan.data;
  const meals = (plan.data.plan_meals as { id: number; meal_date: string; slot: number; delivery_time: string; items: { variant_id: number; name: string; qty: number }[]; skipped_at: string | null; order_id: number | null; orders: unknown }[])
    .sort((a, b) => a.meal_date.localeCompare(b.meal_date) || a.slot - b.slot);
  // One payment per plan, which the untyped client may give as an object or a list.
  const p = [plan.data.plan_payments].flat()[0];
  const first = firstPlanDate();
  const variants = await supabase
    .from("menu_variants")
    .select("id, menu_items(image_path)")
    .in("id", [...new Set(meals.flatMap((m) => m.items.map((i) => i.variant_id)))]);
  if (variants.error) throw new Error(`Could not load the photos: ${variants.error.message}`);
  // Each variant has one menu item, but the untyped client infers an array.
  const photos = new Map(
    (variants.data as unknown as { id: number; menu_items: { image_path: string | null } | null }[]).map((v) => [v.id, v.menu_items?.image_path]),
  );
  const canSkip = (m: (typeof meals)[number]) => can(me, "plan.skip") && status === "active" && !m.skipped_at && !m.order_id && m.meal_date >= first;

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="break-words text-3xl font-extrabold text-primary">{name || `Plan ${code}`}</h1>
      {name && <p className="text-sm opacity-70">Plan {code}</p>}
      <p>Status: <span className="font-semibold capitalize">{status.replaceAll("_", " ")}</span></p>
      {status === "awaiting_payment" && p?.status === "pending" && (
        <div className="rounded-md border bg-surface p-4">
          <p>Transfer exactly</p>
          <p className="text-3xl font-bold">{naira(total - credit_used)}</p>
          <p className="mt-3 text-2xl font-semibold select-all">{p.account_number}</p>
          <p>{p.bank_name}, {p.account_name}</p>
        </div>
      )}
      {p?.status === "needs_review" && (
        <p className="rounded-md border border-brand p-3">We received a payment that needs checking. Contact ChopWella and quote {code}.</p>
      )}
      {status === "awaiting_payment" && p?.status !== "needs_review" && can(me, "orders.pay") && (
        <div>
          <PayButton action={payOrCheckPlan.bind(null, id)} intent={p ? "check" : "start"} expiresAt={p?.expires_at} />
        </div>
      )}
      <ul>
        {meals.map((m) => {
          const order = m.orders as { code: string; status: string } | null;
          const delivered = order?.status === "delivered";
          // Delivered and skipped meals are both finished with, so both are struck out.
          const done = delivered || Boolean(m.skipped_at);
          const foodList = (
              <ul className="space-y-2">
                {m.items.map((i) => (
                  <li key={i.variant_id} className="flex items-center gap-3">
                    {photos.get(i.variant_id) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={photoUrl(photos.get(i.variant_id)!)} alt="" className={`h-14 w-16 shrink-0 rounded-md object-cover ${done ? "opacity-50" : ""}`} />
                    ) : (
                      <span className="flex h-14 w-16 shrink-0 items-center justify-center rounded-md bg-surface text-xs opacity-60">No photo</span>
                    )}
                    <span className={done ? "line-through opacity-60" : ""}>{i.qty > 1 ? `${i.qty} × ${i.name}` : i.name}</span>
                  </li>
                ))}
              </ul>
          );
          return (
            <li key={m.id} className="border-b py-3">
              <p className={`font-semibold ${done ? "line-through" : ""}`}>{dayLabel.format(new Date(`${m.meal_date}T00:00:00Z`))}, {m.delivery_time.slice(0, 5)}</p>
              <div className="mt-1 flex items-center justify-between gap-3">
                {order ? <Link href={`/orders/${order.code}`} className="min-w-0">{foodList}</Link> : foodList}
                <div className="shrink-0 text-right text-sm">
                  {order && (
                    <Link href={`/orders/${order.code}`} className="block font-semibold underline">
                      {delivered ? "Delivered" : "View order"}
                      {!delivered && <span className="block font-normal">{order.status.replaceAll("_", " ")}</span>}
                    </Link>
                  )}
                  {canSkip(m) && <SkipButton mealId={m.id} day={`${dayLabel.format(new Date(`${m.meal_date}T00:00:00Z`))}, ${m.delivery_time.slice(0, 5)}`} />}
                </div>
              </div>
              {m.skipped_at && <p className="text-sm font-semibold">Skipped, value added to your credit</p>}
            </li>
          );
        })}
      </ul>
      <p className="text-sm">Delivery {naira(delivery_fee)} × {meals.length}{discount > 0 && `, discount −${naira(discount)}`}</p>
      <p className="text-lg font-semibold">Total: {naira(total)}</p>
      {credit_used > 0 && <p>Paid with credit: {naira(credit_used)}</p>}
      {status === "active" && <p className="text-sm">You can skip a meal until 8 pm the day before.</p>}
      <Link href="/plan" className="block underline">Back to meal plans</Link>
    </div>
  );
}
