import { requirePermission } from "@/lib/auth";
import { getTodayMenu } from "@/lib/menu";
import { can } from "@/lib/roles";
import { saveDailyMenu, setShopOpen } from "./actions";
import { PlanDue } from "./plan-due";
import { PlanFoods } from "./plan-foods";
import { SaveButton } from "./save-button";
import { SelectAll } from "./select-all";

export const instant = false;

export default async function KitchenPage() {
  const me = await requirePermission("kitchen.view");
  const mayStock = can(me, "kitchen.menu");
  const { today, open, items } = await getTodayMenu();

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Kitchen</h1>
        <form action={setShopOpen.bind(null, !open)} className="flex items-center gap-3">
          <span>{open ? "Open for orders" : "Closed"}</span>
          {can(me, "kitchen.shop") && (
            <button className="h-11 rounded-md bg-primary px-4 font-semibold text-background">
              {open ? "Close shop" : "Open shop"}
            </button>
          )}
        </form>
      </div>
      <PlanDue />
      <p className="mt-3 text-sm opacity-70">Units you enter are for walk-in orders. Plan meals are extra.</p>
      <form action={saveDailyMenu.bind(null, today)} className="mt-4">
        <fieldset disabled={!mayStock}>
        {mayStock && <SelectAll />}
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <li key={item.id} className="rounded-lg border p-4">
              {/* The key resets this card only when its saved values change. */}
              <div key={`${item.available}-${item.unitsLeft}`} className="space-y-3">
                <input type="hidden" name="item" value={item.id} />
                <input type="hidden" name={`was_available_${item.id}`} value={String(item.available)} />
                <input type="hidden" name={`was_units_${item.id}`} value={item.unitsLeft ?? ""} />
                <label className="flex items-center gap-2 font-semibold">
                  <input type="checkbox" name={`available_${item.id}`} defaultChecked={item.available} className="size-5" />
                  {item.name}
                </label>
                <input
                  name={`units_${item.id}`}
                  type="number"
                  min={0}
                  defaultValue={item.unitsLeft ?? ""}
                  placeholder="No limit"
                  aria-label={`Units left for ${item.name}`}
                  className="h-11 w-full rounded-md border px-3"
                />
              </div>
            </li>
          ))}
        </ul>
        {mayStock && (
          <div className="sticky bottom-[calc(5rem+var(--badge-space,0px))] mt-4 flex justify-end md:bottom-4">
            <SaveButton />
          </div>
        )}
        </fieldset>
      </form>
      {can(me, "kitchen.plan_foods") && <PlanFoods />}
    </>
  );
}
