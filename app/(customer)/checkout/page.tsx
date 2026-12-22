import { getCredit } from "@/components/credit-balance";
import { LiveRefresh } from "@/components/live-refresh";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/roles";
import { getTodayMenu } from "@/lib/menu";
import { photoUrl } from "@/lib/photos";
import { createClient } from "@/lib/supabase/server";
import { Checkout } from "./checkout";

export const instant = false;

export default async function CheckoutPage() {
  const me = await requirePermission("checkout.view");
  const { open, items } = await getTodayMenu();
  const supabase = await createClient();
  const [saved, settings] = await Promise.all([
    supabase.from("addresses").select("id, lat, lng, name, landmark").order("created_at", { ascending: false }).limit(5),
    supabase.from("settings").select("delivery_fee").single(),
  ]);
  const error = saved.error ?? settings.error;
  if (error) throw new Error(`Could not load checkout: ${error.message}`);
  const credit = await getCredit();

  return (
    <>
      <LiveRefresh />
      {open ? (
        <Checkout mayOrder={can(me, "orders.place")} items={items.filter((i) => i.available).map((i) => ({ ...i, image: i.imagePath ? photoUrl(i.imagePath) : null }))} saved={saved.data!} fee={settings.data!.delivery_fee} credit={credit} />
      ) : (
        <p className="text-center">The kitchen is closed right now.</p>
      )}
    </>
  );
}
