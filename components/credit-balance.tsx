import { createClient } from "@/lib/supabase/server";

export async function getCredit() {
  // Row-level security returns only the person's own credit.
  const { data, error } = await (await createClient()).from("credits").select("amount");
  if (error) throw new Error(`Could not load your credit: ${error.message}`);
  return data.reduce((sum, c) => sum + (c.amount as number), 0);
}

export async function CreditBalance() {
  const balance = await getCredit();
  if (balance <= 0) return null;
  return (
    <p className="rounded-md border bg-surface p-3">
      You have <strong>₦{balance.toLocaleString("en-NG")}</strong> credit. It is used automatically on your next payment.
    </p>
  );
}
