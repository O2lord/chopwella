import "server-only";
import { createPaymentAccount, queryPayment } from "@/lib/monnify";
import { createAdminClient } from "@/lib/supabase/admin";

// Callers must check that the person owns this plan.
export async function startPlanPayment(planId: number, email: string) {
  const db = createAdminClient();
  const [plan, existing] = await Promise.all([
    db.from("meal_plans").select("code, total, status, profiles(full_name)").eq("id", planId).single(),
    db.from("plan_payments").select("plan_id").eq("plan_id", planId).maybeSingle(),
  ]);
  const error = plan.error ?? existing.error;
  if (error) throw new Error(error.message);
  if (existing.data || plan.data!.status !== "awaiting_payment") return;
  // Credit is spent first. Nothing is left to transfer if it covers the plan.
  const { data: due, error: creditError } = await db.rpc("apply_credit", { p_kind: "plan", p_id: planId });
  if (creditError) throw new Error(creditError.message);
  if (!due) return;

  const reference = `${plan.data!.code}-${Date.now()}`;
  const account = await createPaymentAccount({
    reference,
    amount: due,
    name: (plan.data!.profiles as unknown as { full_name: string }).full_name,
    email,
  });
  const { error: saveError } = await db.from("plan_payments").insert({
    plan_id: planId,
    payment_reference: reference,
    transaction_reference: account.transactionReference,
    account_number: account.accountNumber,
    account_name: account.accountName,
    bank_name: account.bankName,
    amount_due: due,
    expires_at: new Date(Date.now() + account.accountDurationSeconds * 1000).toISOString(),
  });
  if (saveError) throw new Error(saveError.message);
}

// Asks Monnify what really happened, then activates the plan or expires it.
export async function syncPlanPayment(planId: number) {
  const db = createAdminClient();
  const { data, error } = await db.from("plan_payments").select("payment_reference, expires_at").eq("plan_id", planId).maybeSingle();
  if (error) throw new Error(error.message);

  let overdue = true; // no account was ever issued
  if (data) {
    const result = await queryPayment(data.payment_reference); // throws, so nothing expires on doubt
    const paid = Number(result.amountPaid ?? 0);
    if (paid > 0 && ["PAID", "OVERPAID", "PARTIALLY_PAID"].includes(result.paymentStatus)) {
      const marked = await db.rpc("mark_plan_paid", { p_ref: data.payment_reference, p_amount: paid });
      if (marked.error) throw new Error(marked.error.message);
      return;
    }
    overdue = Date.now() > Date.parse(data.expires_at);
  }
  if (overdue) {
    const expired = await db.rpc("expire_plan", { p_plan: planId });
    if (expired.error) throw new Error(expired.error.message);
  }
}
