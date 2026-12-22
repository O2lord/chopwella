import { connection } from "next/server";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/roles";
import { addDays } from "@/lib/plan";
import { createAdminClient } from "@/lib/supabase/admin";
import { cancelPlanDay } from "./actions";

export async function PlanDue() {
  const me = await requirePermission("kitchen.view");
  await connection();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
  const days = [{ date: today, title: "Today" }, { date: addDays(today, 1), title: "Tomorrow" }];
  // Chefs can't read other people's plans under RLS, so only the food totals are read here.
  const { data, error } = await createAdminClient()
    .from("plan_meals")
    .select("meal_date, items, meal_plans!inner(status)")
    .eq("meal_plans.status", "active")
    .is("skipped_at", null)
    .in("meal_date", days.map((d) => d.date));
  if (error) throw new Error(`Could not load plan meals: ${error.message}`);

  return (
    <section className="mt-4 grid gap-3 sm:grid-cols-2">
      {days.map((day) => {
        const totals = new Map<string, number>();
        for (const meal of data.filter((m) => m.meal_date === day.date)) {
          for (const item of meal.items as { name: string; qty: number }[]) totals.set(item.name, (totals.get(item.name) ?? 0) + item.qty);
        }
        return (
          <div key={day.date} className="rounded-lg border p-4">
            <h2 className="font-semibold">Plan meals: {day.title}</h2>
            {!totals.size && <p className="text-sm opacity-70">None.</p>}
            <ul>
              {[...totals].map(([name, qty]) => (
                <li key={name}>{qty} × {name}</li>
              ))}
            </ul>
            {totals.size > 0 && can(me, "kitchen.cancel_plan") && (
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer underline">Can&apos;t deliver {day.title.toLowerCase()}?</summary>
                <p className="mt-2">This cancels every plan meal for {day.title.toLowerCase()} not yet out for delivery, and gives customers credit. It can&apos;t be undone.</p>
                <form action={cancelPlanDay.bind(null, day.date)}>
                  <button className="mt-2 rounded-md border border-brand px-3 py-2 font-semibold">Yes, cancel these meals</button>
                </form>
              </details>
            )}
          </div>
        );
      })}
    </section>
  );
}
