import { LiveRefresh } from "@/components/live-refresh";
import { Tabs } from "@/components/tabs";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

export default async function RiderPage() {
  const me = await requirePermission("deliveries.view", "deliveries.history", "deliveries.view_all");
  const all = can(me, "deliveries.view_all");
  const supabase = await createClient();

  const toDeliver = supabase
    .from("orders")
    .select("id, code, rider_id, phone, landmark, lat, lng, order_items(id, name, qty)")
    .eq("status", "en_route")
    .not("rider_id", "is", null)
    .order("id");
  // No phone or map pin: there is no reason to contact the customer afterwards.
  const delivered = supabase
    .from("orders")
    .select("id, code, rider_id, landmark, en_route_at, order_items(id, name, qty)")
    .eq("status", "delivered")
    .not("rider_id", "is", null)
    .order("en_route_at", { ascending: false })
    .limit(50);
  const [current, past] = await Promise.all([
    all ? toDeliver : toDeliver.eq("rider_id", me.id),
    all ? delivered : delivered.eq("rider_id", me.id),
  ]);
  const error = current.error ?? past.error;
  if (error) throw new Error(`Could not load deliveries: ${error.message}`);

  // Only someone who sees every rider needs their names, which row-level security may hide.
  const names = new Map<string, string>();
  const ids = all ? [...new Set([...current.data!, ...past.data!].map((o) => o.rider_id as string))] : [];
  if (ids.length) {
    const riders = await createAdminClient().from("profiles").select("id, full_name").in("id", ids);
    if (riders.error) throw new Error(`Could not load riders: ${riders.error.message}`);
    for (const r of riders.data) names.set(r.id, r.full_name ?? "Unnamed rider");
  }

  const button = "rounded-md border px-4 py-3";
  const day = new Intl.DateTimeFormat("en-NG", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" });
  const items = (list: { name: string; qty: number }[]) => list.map((i) => `${i.qty} × ${i.name}`).join(", ");
  const rider = (id: string) => all && <p className="text-sm font-semibold">{names.get(id)}</p>;

  const active = (
    <>
      {current.data!.length === 0 && <p className="mt-4">Nothing to deliver right now.</p>}
      {current.data!.map((o) => (
        <article key={o.id} className="border-b py-4">
          <p className="font-semibold">{o.code} {o.landmark}</p>
          <p>{items(o.order_items)}</p>
          {rider(o.rider_id)}
          <p className="mt-3 flex gap-3">
            <a className={button} href={`tel:${o.phone}`}>Call</a>
            <a className={button} target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${o.lat},${o.lng}`}>Directions</a>
          </p>
        </article>
      ))}
    </>
  );

  const history = (
    <>
      {past.data!.length === 0 && <p className="mt-4">No past deliveries yet.</p>}
      {past.data!.map((o) => (
        <article key={o.id} className="border-b py-4">
          <p className="font-semibold">{o.code} {o.landmark}</p>
          <p>{items(o.order_items)}</p>
          {rider(o.rider_id)}
          {o.en_route_at && <p className="text-sm opacity-70">Sent out {day.format(new Date(o.en_route_at))}</p>}
        </article>
      ))}
    </>
  );

  return (
    <div className="mx-auto max-w-xl">
      <LiveRefresh />
      <h1 className="text-3xl font-extrabold text-primary">{all ? "Deliveries" : "Your deliveries"}</h1>
      <Tabs
        tabs={[
          ...(can(me, "deliveries.view", "deliveries.view_all") ? [{ id: "current", label: "To deliver", content: active }] : []),
          ...(can(me, "deliveries.history", "deliveries.view_all") ? [{ id: "delivered", label: "Delivered", content: history }] : []),
        ]}
      />
    </div>
  );
}
