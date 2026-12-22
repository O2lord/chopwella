import { createClient } from "@/lib/supabase/server";
import { savePlanFoods } from "./actions";
import { SaveButton } from "./save-button";

export async function PlanFoods() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("menu_items").select("id, name, on_plan").eq("active", true).order("id");
  if (error) throw new Error(`Could not load plan foods: ${error.message}`);

  return (
    <section className="mt-8">
      <h2 className="ribbon text-lg">Meal plan foods</h2>
      <p className="my-2 text-sm opacity-70">Customers can put these on a plan, so the kitchen must be able to cook them.</p>
      {/* The key resets the boxes when the saved values change. */}
      <form key={data.map((i) => Number(i.on_plan)).join("")} action={savePlanFoods}>
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {data.map((item) => (
            <li key={item.id}>
              <label className="flex items-center gap-2 rounded-lg border p-3">
                <input type="checkbox" name="on_plan" value={item.id} defaultChecked={item.on_plan} className="size-5" />
                {item.name}
              </label>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex justify-end">
          <SaveButton />
        </div>
      </form>
    </section>
  );
}
