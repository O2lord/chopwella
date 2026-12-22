import { requirePermission } from "@/lib/auth";
import { photoUrl } from "@/lib/photos";
import { can } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";
import type { Item } from "./actions";
import { CategoryDialog } from "./category-dialog";
import { ItemDialog } from "./item-dialog";

export default async function AdminPage() {
  const me = await requirePermission("menu_admin.view");
  const mayItems = can(me, "menu_admin.items");
  const supabase = await createClient();
  const [categories, items] = await Promise.all([
    supabase.from("categories").select("id, name").order("sort_order"),
    supabase
      .from("menu_items")
      .select("id, category_id, name, image_path, active, menu_variants(id, name, price, stock_units, active)")
      .order("category_id")
      .order("name")
      .order("price", { referencedTable: "menu_variants" }),
  ]);
  const error = categories.error ?? items.error;
  if (error) throw new Error(`Could not load the catalogue: ${error.message}`);

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Menu items</h1>
        <div className="flex gap-2">
          {can(me, "menu_admin.categories") && (
            <CategoryDialog
              categories={categories.data!.map((c) => ({ ...c, count: items.data!.filter((i) => i.category_id === c.id).length }))}
            />
          )}
          {mayItems && <ItemDialog categories={categories.data!} />}
        </div>
      </div>
      <ul className="mt-4 grid gap-x-8 md:grid-cols-2">
        {(items.data as Item[]).map((item) => (
          <li key={item.id} className="flex items-center gap-3 border-b py-3">
            {item.image_path && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photoUrl(item.image_path)} alt="" className="size-14 rounded-md object-cover" />
            )}
            <div className="min-w-0 flex-1">
              <p className="font-semibold">
                {item.name}
                {!item.active && <span className="font-normal opacity-60"> (hidden)</span>}
              </p>
              <p className="text-sm opacity-70">
                {item.menu_variants.map((v) => `${v.name} ₦${v.price.toLocaleString("en-NG")}`).join(", ")}
              </p>
            </div>
            {mayItems && <ItemDialog item={item} categories={categories.data!} />}
          </li>
        ))}
      </ul>
    </>
  );
}
