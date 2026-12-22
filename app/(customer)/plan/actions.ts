"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { startPlanPayment, syncPlanPayment } from "@/lib/plan-payments";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

type Meal = { date: string; slot: number; time: string; items: number[] };

const email = async () => (await (await createClient()).auth.getClaims()).data!.claims.email as string;

export async function savePlan(planName: string, meals: Meal[], addressId: string | number) {
  const profile = await requirePermission("plan.create");
  const name = String(planName).trim().slice(0, 40);
  if (!name) return { error: "Give your plan a name." };
  // The cookie client only returns the person's own addresses.
  const address = await (await createClient()).from("addresses").select("lat, lng, landmark").eq("id", addressId).single();
  if (address.error) return { error: "Choose a delivery location." };

  const db = createAdminClient();
  const { data: id, error } = await db.rpc("create_meal_plan", {
    p_user: profile.id,
    p_meals: meals,
    p_lat: address.data.lat,
    p_lng: address.data.lng,
    p_landmark: address.data.landmark ?? "",
  });
  if (error) return { error: error.code === "P0001" ? error.message : "Could not save the plan. Try again." };

  // A plan that fails to take its name still shows its code.
  const named = await db.from("meal_plans").update({ name }).eq("id", id);
  if (named.error) console.error("Plan name not saved:", named.error.message);

  const plan = await db.from("meal_plans").select("code").eq("id", id).single();
  if (plan.error) return { error: "Your plan was saved but could not be opened. Refresh the page." };
  // If this fails, the plan page offers to try again.
  await startPlanPayment(id, await email()).catch((e) => console.error("Payment setup failed:", e));
  redirect(`/plan/${plan.data.code}`);
}

export async function skipMeals(mealIds: number[]) {
  const profile = await requirePermission("plan.skip");
  // The database checks that the meals are this person's and that it is not too late.
  const { error } = await createAdminClient().rpc("skip_meals", { p_user: profile.id, p_meals: mealIds });
  if (error && error.code !== "P0001") throw new Error(`Could not skip the meal: ${error.message}`);
  revalidatePath("/plan", "layout");
}

export async function payOrCheckPlan(planId: number, intent: "start" | "check") {
  await requirePermission("orders.pay");
  // Row-level security limits this to the person's own plans.
  const own = await (await createClient()).from("meal_plans").select("id").eq("id", planId).maybeSingle();
  if (!own.data) return { error: "Plan not found." };
  try {
    if (intent === "start") await startPlanPayment(planId, await email());
    else await syncPlanPayment(planId);
  } catch (e) {
    console.error("Plan payment failed:", e);
    return { error: "Could not reach the payment service. Try again." };
  }
  revalidatePath("/plan", "layout");
  return { error: "" };
}
