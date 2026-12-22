import Link from "next/link";
import { getCredit } from "@/components/credit-balance";
import { requirePermission } from "@/lib/auth";
import { getTodayMenu } from "@/lib/menu";
import { photoUrl } from "@/lib/photos";
import { firstPlanDate } from "@/lib/plan";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { PlanBuilder } from "../plan-builder";

export const instant = false;

export default async function CreatePlanPage() {
  const profile = await requirePermission("plan.create");
  const { items } = await getTodayMenu();
  const supabase = await createClient();
  const [plan, saved, memberships] = await Promise.all([
    supabase.from("menu_items").select("id").eq("on_plan", true),
    supabase.from("addresses").select("id, lat, lng, name, landmark").order("created_at", { ascending: false }).limit(5),
    createAdminClient().from("company_members").select("companies(discount_percent, active)").eq("user_id", profile.id).eq("status", "approved"),
  ]);
  const error = plan.error ?? saved.error ?? memberships.error;
  if (error) throw new Error(`Could not load the plan builder: ${error.message}`);

  // Today's stock does not matter here, only whether the kitchen offers the food on plans.
  const onPlan = new Set(plan.data!.map((i) => i.id));
  const foods = items
    .filter((i) => onPlan.has(i.id))
    .flatMap((i) =>
      i.variants.map((v) => ({
        id: v.id,
        itemId: i.id,
        item: i.name,
        variant: v.name,
        name: `${i.name} (${v.name})`,
        price: v.price,
        main: i.category === "Food",
        image: i.imagePath ? photoUrl(i.imagePath) : null,
      })),
    );
  const discountPercent = Math.max(
    0,
    ...(memberships.data as unknown as { companies: { discount_percent: number; active: boolean } }[])
      .filter((m) => m.companies.active)
      .map((m) => m.companies.discount_percent),
  );

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <Link href="/plan" className="inline-block px-4 py-2 underline">Back to meal plans</Link>
      <PlanBuilder foods={foods} saved={saved.data!} discountPercent={discountPercent} start={firstPlanDate()} credit={await getCredit()} />
    </div>
  );
}
