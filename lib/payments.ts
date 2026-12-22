import "server-only";
import { createPaymentAccount, queryPayment } from "@/lib/monnify";
import { createAdminClient } from "@/lib/supabase/admin";

// Callers must check that the person may act on this order.
export async function startPayment(orderId: number, email: string) {
  const db = createAdminClient();
  const [order, existing] = await Promise.all([
    db.from("orders").select("code, total, status, profiles!orders_user_id_fkey(full_name)").eq("id", orderId).single(),
    db.from("payments").select("order_id").eq("order_id", orderId).maybeSingle(),
  ]);
  const error = order.error ?? existing.error;
  if (error) throw new Error(error.message);
  if (existing.data || order.data!.status !== "awaiting_payment") return;
  // Credit is spent first. Nothing is left to transfer if it covers the order.
  const { data: due, error: creditError } = await db.rpc("apply_credit", { p_kind: "order", p_id: orderId });
  if (creditError) throw new Error(creditError.message);
  if (!due) return;

  const reference = `${order.data!.code}-${Date.now()}`;
  const account = await createPaymentAccount({
    reference,
    amount: due,
    name: (order.data!.profiles as unknown as { full_name: string }).full_name,
    email,
  });
  const { error: saveError } = await db.from("payments").insert({
    order_id: orderId,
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

// Asks Monnify what really happened, then marks the order paid or expires it.
export async function syncPayment(orderId: number) {
  const db = createAdminClient();
  const { data, error } = await db
    .from("payments")
    .select("payment_reference, expires_at")
    .eq("order_id", orderId)
    .maybeSingle();
  if (error) throw new Error(error.message);

  let overdue = true; // no account was ever issued
  if (data) {
    const result = await queryPayment(data.payment_reference); // throws, so nothing expires on doubt
    const paid = Number(result.amountPaid ?? 0);
    if (paid > 0 && ["PAID", "OVERPAID", "PARTIALLY_PAID"].includes(result.paymentStatus)) {
      const marked = await db.rpc("mark_order_paid", { p_ref: data.payment_reference, p_amount: paid });
      if (marked.error) throw new Error(marked.error.message);
      return;
    }
    overdue = Date.now() > Date.parse(data.expires_at);
  }
  if (overdue) {
    const expired = await db.rpc("expire_order", { p_order: orderId });
    if (expired.error) throw new Error(expired.error.message);
  }
}
