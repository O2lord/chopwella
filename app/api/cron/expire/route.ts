import { syncPayment } from "@/lib/payments";
import { syncPlanPayment } from "@/lib/plan-payments";
import { createAdminClient } from "@/lib/supabase/admin";

// Call every minute with the header "Authorization: Bearer <CRON_SECRET>".
export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Not allowed", { status: 401 });
  }
  const { data, error } = await createAdminClient()
    .from("orders")
    .select("id")
    .eq("status", "awaiting_payment")
    .lt("created_at", new Date(Date.now() - 30 * 60 * 1000).toISOString())
    .order("id")
    .limit(50);
  if (error) return new Response("Failed", { status: 500 });
  const confirmed = await createAdminClient().rpc("auto_confirm");
  if (confirmed.error) console.error("Auto-confirm failed:", confirmed.error.message);
  for (const order of data) {
    await syncPayment(order.id).catch((e) => console.error("Expiry check failed:", order.id, e));
  }
  const plans = await createAdminClient()
    .from("meal_plans")
    .select("id")
    .eq("status", "awaiting_payment")
    .lt("created_at", new Date(Date.now() - 30 * 60 * 1000).toISOString())
    .order("id")
    .limit(50);
  if (plans.error) console.error("Plan expiry failed:", plans.error.message);
  for (const plan of plans.data ?? []) {
    await syncPlanPayment(plan.id).catch((e) => console.error("Plan expiry check failed:", plan.id, e));
  }
  return Response.json({ checked: data.length });
}
