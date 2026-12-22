import Link from "next/link";
import { CreditBalance } from "@/components/credit-balance";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

export default async function PlanPage() {
  const profile = await requirePermission("plan.view");
  const supabase = await createClient();
  const mine = await supabase.from("meal_plans").select("code, name, status, total, plan_meals(meal_date)").eq("user_id", profile.id).in("status", ["active", "awaiting_payment"]).order("id", { ascending: false });
  if (mine.error) throw new Error(`Could not load meal plans: ${mine.error.message}`);

  // A plan whose last day has passed is finished.
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
  const plans = mine.data.filter((m) => m.plan_meals.some((meal) => meal.meal_date >= today));

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Your meal plans</h1>
        {can(profile, "plan.create") && (
          <Link href="/plan/create" className="flex h-11 items-center rounded-md bg-primary px-4 font-semibold text-background">+ Create plan</Link>
        )}
      </div>
      <CreditBalance />
      {!plans.length && <p>You have no active plans.</p>}
      <ul>
        {plans.map((m) => (
          <li key={m.code} className="flex items-center justify-between gap-3 border-b py-3">
            <span className="min-w-0 break-words">
              <span className="font-semibold">{m.name || `Plan ${m.code}`}</span>: {m.status.replaceAll("_", " ")}, ₦{m.total.toLocaleString("en-NG")}
            </span>
            <Link href={`/plan/${m.code}`} aria-label={`View ${m.name || `plan ${m.code}`}`} className="flex size-11 shrink-0 items-center justify-center rounded-md border">
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
