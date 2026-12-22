"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export async function saveDailyMenu(serviceDate: string, formData: FormData) {
  await requirePermission("kitchen.menu");

  // Only rows the chef changed are written, so saving doesn't undo stock that orders have used up meanwhile.
  const rows = formData.getAll("item").flatMap((id) => {
    const available = formData.get(`available_${id}`) === "on";
    const units = String(formData.get(`units_${id}`) ?? "").trim();
    if (available === (formData.get(`was_available_${id}`) === "true") && units === formData.get(`was_units_${id}`)) return [];
    return [{ service_date: serviceDate, menu_item_id: Number(id), available, units_left: units === "" ? null : Number(units) }];
  });
  if (!rows.length) return;

  const supabase = await createClient();
  const { error } = await supabase.from("daily_menu").upsert(rows);
  if (error) throw new Error(`Could not save the menu: ${error.message}`);
  revalidatePath("/kitchen");
}

// Chefs can't write menu_items under RLS, so only this column is written with the service role.
export async function savePlanFoods(formData: FormData) {
  await requirePermission("kitchen.plan_foods");
  const ids = formData.getAll("on_plan").map(Number).filter(Number.isInteger);
  const db = createAdminClient();
  const list = `(${ids.join(",")})`;

  const off = db.from("menu_items").update({ on_plan: false }).eq("on_plan", true);
  const { error: offError } = await (ids.length ? off.not("id", "in", list) : off);
  const { error: onError } = ids.length
    ? await db.from("menu_items").update({ on_plan: true }).in("id", ids)
    : { error: null };
  const error = offError ?? onError;
  if (error) throw new Error(`Could not save plan foods: ${error.message}`);
  revalidatePath("/kitchen");
}

// Credits every plan meal on that day and cancels those already on the board.
export async function cancelPlanDay(date: string) {
  await requirePermission("kitchen.cancel_plan");
  const { error } = await createAdminClient().rpc("cancel_plan_day", { p_date: date });
  if (error) throw new Error(`Could not cancel the plan meals: ${error.message}`);
  revalidatePath("/kitchen", "layout");
}

export async function setShopOpen(open: boolean) {
  await requirePermission("kitchen.shop");
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_accepting_orders", { p_open: open });
  if (error) throw new Error(`Could not update the shop: ${error.message}`);
  revalidatePath("/kitchen");
}
