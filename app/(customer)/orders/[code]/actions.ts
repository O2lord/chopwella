"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth";
import { startPayment, syncPayment } from "@/lib/payments";
import { createClient } from "@/lib/supabase/server";

async function ownOrder(orderId: number) {
  const profile = await requirePermission("orders.pay");
  const supabase = await createClient();
  const { data } = await supabase.from("orders").select("id").eq("id", orderId).eq("user_id", profile.id).maybeSingle();
  if (!data) throw new Error("Order not found.");
  const { data: auth } = await supabase.auth.getClaims();
  return auth!.claims.email as string;
}

export async function payOrCheck(orderId: number, intent: "start" | "check") {
  const email = await ownOrder(orderId);
  try {
    if (intent === "start") await startPayment(orderId, email);
    else await syncPayment(orderId);
  } catch (e) {
    console.error("Payment failed:", e);
    return { error: "We could not reach the payment service. Try again." };
  }
  revalidatePath("/orders/[code]", "page");
  return { error: "" };
}
