"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type Variant = { id?: number; name: string; price: number; stock_units: number; active: boolean };
export type Item = {
  id?: number;
  category_id: number;
  name: string;
  image_path: string | null;
  active: boolean;
  menu_variants: Variant[];
};

export async function addCategory(name: string): Promise<{ error?: string }> {
  await requirePermission("menu_admin.categories");
  const trimmed = name.trim();
  if (!trimmed) return { error: "Enter the category name." };

  const supabase = await createClient();
  const last = await supabase.from("categories").select("sort_order").order("sort_order", { ascending: false }).limit(1).maybeSingle();
  if (last.error) return { error: "Could not add the category." };
  const { error } = await supabase.from("categories").insert({ name: trimmed, sort_order: (last.data?.sort_order ?? 0) + 1 });
  if (error) return { error: error.code === "23505" ? "That category already exists." : "Could not add the category." };
  revalidatePath("/admin");
  return {};
}

export async function removeCategory(id: number): Promise<{ error?: string }> {
  await requirePermission("menu_admin.categories");

  const supabase = await createClient();
  const { error } = await supabase.from("categories").delete().eq("id", id);
  // 23503: menu items still point at this category.
  if (error) return { error: error.code === "23503" ? "Move its items to another category first." : "Could not remove the category." };
  revalidatePath("/admin");
  return {};
}

export async function saveItem({ id, menu_variants, ...item }: Item): Promise<{ error?: string }> {
  await requirePermission("menu_admin.items");

  const whole = (n: number) => Number.isInteger(n) && n > 0;
  if (!item.name.trim()) return { error: "Enter the item name." };
  if (!item.category_id) return { error: "Please choose a category." };
  if (!menu_variants.every((v) => v.name.trim() && whole(v.price) && whole(v.stock_units))) {
    return { error: "Each size needs a name, a whole-naira price and at least 1 unit." };
  }

  const supabase = await createClient();
  // Delete removed sizes first, so a refusal leaves the item as it was.
  if (id) {
    const keep = menu_variants.flatMap((v) => v.id ?? []);
    const gone = supabase.from("menu_variants").delete().eq("menu_item_id", id);
    const { error: removeError } = await (keep.length ? gone.not("id", "in", `(${keep.join(",")})`) : gone);
    if (removeError) {
      return {
        error:
          removeError.code === "23503"
            ? "A size you removed is on past orders, so it can't be deleted. Close this, then switch off “On sale” for that size instead."
            : "Could not remove the size.",
      };
    }
  }
  // ids are identity columns, so update and insert separately rather than upsert
  const row = { ...item, name: item.name.trim() };
  const items = supabase.from("menu_items");
  const saved = await (id ? items.update(row).eq("id", id) : items.insert(row)).select("id").single();
  if (saved.error) {
    return {
      error: saved.error.code === "23505" ? "Another item already has that name." : "Could not save the item.",
    };
  }

  const results = await Promise.all(
    menu_variants.map(({ id: variantId, ...v }) => {
      const values = { ...v, name: v.name.trim(), menu_item_id: saved.data.id };
      const variants = supabase.from("menu_variants");
      return variantId ? variants.update(values).eq("id", variantId) : variants.insert(values);
    }),
  );
  const error = results.find((r) => r.error);
  revalidatePath("/admin");
  return error ? { error: "The item was saved but its sizes were not. Check for repeated size names." } : {};
}
