import "server-only";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { SupabaseClient } from "@supabase/supabase-js";

// Pages use the cookie client. MCP passes in the client for the token's user.
export async function getTodayMenu(client?: SupabaseClient) {
  await connection(); // today's date must be read at request time, not while prerendering
  const supabase = client ?? (await createClient());
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());

  const [items, daily, settings] = await Promise.all([
    supabase
      .from("menu_items")
      .select("id, name, image_path, categories(name, sort_order), menu_variants(id, name, price, stock_units, active)")
      .eq("active", true)
      .order("id"),
    supabase.from("daily_menu").select("menu_item_id, available, units_left").eq("service_date", today),
    supabase.from("settings").select("accepting_orders").single(),
  ]);
  const error = items.error ?? daily.error ?? settings.error;
  if (error) throw new Error(`Could not load the menu: ${error.message}`);

  const byItem = new Map(daily.data!.map((d) => [d.menu_item_id, d]));
  const sortOrder = (c: unknown) => (c as { sort_order: number }).sort_order;

  return {
    today,
    open: settings.data!.accepting_orders as boolean,
    items: items.data!
      .sort((a, b) => sortOrder(a.categories) - sortOrder(b.categories))
      .map((item) => ({
        id: item.id as number,
        name: item.name as string,
        category: (item.categories as unknown as { name: string }).name,
        imagePath: item.image_path as string | null,
        available: byItem.get(item.id)?.available ?? false,
        unitsLeft: (byItem.get(item.id)?.units_left ?? null) as number | null,
        variants: item.menu_variants.filter((v) => v.active).sort((a, b) => a.price - b.price),
      })),
  };
}
