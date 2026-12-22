"use server";

import { redirect } from "next/navigation";
import { requirePermission, requireSignedIn } from "@/lib/auth";
import { startPayment } from "@/lib/payments";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export async function quoteDiscount(items: { variant_id: number; qty: number }[], promo: string) {
  const profile = await requirePermission("checkout.view");
  const { data, error } = await createAdminClient().rpc("quote_discount", { p_user: profile.id, p_items: items, p_promo: promo });
  if (error) return { discount: 0, error: error.code === "P0001" ? error.message : "Could not check the discount." };
  return { discount: data as number, error: "" };
}

// null means the fee could not be worked out. Checkout and the plan builder both ask.
export async function quoteFee(lat: number, lng: number) {
  await requireSignedIn();
  const { data, error } = await createAdminClient().rpc("delivery_fee_for", { p_lat: lat, p_lng: lng });
  return error ? null : (data as number);
}

export async function placeOrder(
  items: { variant_id: number; qty: number }[],
  lat: number,
  lng: number,
  landmark: string,
  saveLocation: boolean,
  promo: string,
) {
  const profile = await requirePermission("orders.place");

  const db = createAdminClient();
  const { data: code, error } = await db.rpc("place_order", {
    p_user: profile.id,
    p_items: items,
    p_lat: lat,
    p_lng: lng,
    p_landmark: landmark,
    p_promo: promo,
  });
  // P0001 is a message raised on purpose by place_order().
  if (error) return { error: error.code === "P0001" ? error.message : "Could not place the order. Try again." };

  if (saveLocation) {
    const supabase = await createClient();
    const { error: saveError } = await supabase.from("addresses").insert({ lat, lng, landmark: landmark.trim() });
    if (saveError) console.error("Could not save location:", saveError.message);
  }
  const { data: order, error: findError } = await db.from("orders").select("id").eq("code", code).single();
  if (findError) redirect("/orders");

  // If this fails, the order page offers to try again.
  const { data: auth } = await (await createClient()).auth.getClaims();
  await startPayment(order.id, auth!.claims.email as string).catch((e) => console.error("Payment setup failed:", e));
  redirect(`/orders/${code}`);
}
