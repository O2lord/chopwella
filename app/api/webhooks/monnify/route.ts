import { createHmac, timingSafeEqual } from "node:crypto";
import { syncPayment } from "@/lib/payments";
import { syncPlanPayment } from "@/lib/plan-payments";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const raw = await request.text();
  const expected = createHmac("sha512", process.env.MONNIFY_SECRET_KEY!).update(raw).digest("hex");
  const given = request.headers.get("monnify-signature") ?? "";
  if (given.length !== expected.length || !timingSafeEqual(Buffer.from(given), Buffer.from(expected))) {
    return new Response("Bad signature", { status: 401 });
  }

  const reference = JSON.parse(raw)?.eventData?.paymentReference;
  if (!reference) return new Response("Ignored");
  const plan = await createAdminClient().from("plan_payments").select("plan_id").eq("payment_reference", reference).maybeSingle();
  if (plan.error) return new Response("Try again", { status: 500 });
  if (plan.data) {
    await syncPlanPayment(plan.data.plan_id);
    return new Response("OK");
  }
  const { data, error } = await createAdminClient()
    .from("payments")
    .select("order_id")
    .eq("payment_reference", reference)
    .maybeSingle();
  if (error) return new Response("Try again", { status: 500 });
  // The amount is taken from Monnify's status query, not from this message.
  if (data) await syncPayment(data.order_id);
  return new Response("OK");
}
