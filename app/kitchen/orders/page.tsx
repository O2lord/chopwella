import Link from "next/link";
import { LiveRefresh } from "@/components/live-refresh";
import { Tabs } from "@/components/tabs";
import { requirePermission } from "@/lib/auth";
import { advance } from "@/lib/order-actions";
import { can } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";
import { columns } from "./columns";
import { NewOrderSound } from "./new-order-sound";
import { Waited } from "./queue";

export const instant = false;

const button = "rounded-md bg-primary px-4 py-2 font-semibold text-background";
const when = new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" });

export default async function BoardPage() {
  const me = await requirePermission("board.view", "board.completed");
  const [mayView, mayPrepare, mayDispatch] = [can(me, "board.view"), can(me, "board.prepare"), can(me, "board.dispatch")];
  const supabase = await createClient();
  const [orders, riders, done] = await Promise.all([
    supabase
      .from("orders")
      .select("id, daily_no, code, status, phone, landmark, created_at, deliver_at, order_items(id, name, qty)")
      .in("status", ["paid", "preparing", "ready", "en_route"])
      .order("id"),
    supabase.rpc("list_riders"),
    supabase
      .from("orders")
      .select("id, code, phone, landmark, created_at, order_items(id, name, qty)")
      .eq("status", "delivered")
      .order("id", { ascending: false })
      .limit(50),
  ]);
  const error = orders.error ?? riders.error ?? done.error;
  if (error) throw new Error(`Could not load orders: ${error.message}`);
  const riderList = (riders.data ?? []) as { id: string; full_name: string | null }[];

  const active = (
    <div className="flex snap-x gap-4 overflow-x-auto pb-4">
      {columns.map((column) => {
        const cards = orders.data!.filter((o) => o.status === column.status);
        return (
          <section key={column.status} className="w-[85%] shrink-0 snap-start sm:w-64 lg:w-auto lg:flex-1">
            <h2 className={`border-t-4 pt-2 text-xl font-bold ${column.colour}`}>{column.title} ({cards.length})</h2>
            {cards.length === 0 && <p className="py-4 opacity-70">No orders.</p>}
            {cards.map((o) => (
        <article key={o.id} className="border-b py-4">
          <p className="flex items-baseline justify-between"><span className="text-3xl font-extrabold">#{o.daily_no}</span>{o.deliver_at ? <span className="font-semibold text-brand">Plan, deliver {o.deliver_at.slice(0, 5)}</span> : <Waited since={o.created_at} />}</p>
          <p className="text-sm opacity-70">{o.code}</p>
          <p className="text-lg">{o.order_items.map((i) => `${i.qty} × ${i.name}`).join(", ")}</p>
          <p className="text-sm opacity-70">{o.phone} {o.landmark}</p>
          {o.status === "paid" && mayPrepare && (
            <form action={advance.bind(null, o.id, "preparing")}><button className={`mt-2 ${button}`}>Start preparing</button></form>
          )}
          {o.status === "preparing" && mayPrepare && (
            <form action={advance.bind(null, o.id, "ready")}><button className={`mt-2 ${button}`}>Mark ready</button></form>
          )}
          {o.status === "ready" && mayDispatch && (
            <form action={advance.bind(null, o.id, "en_route")} className="mt-2 flex flex-wrap items-center gap-3">
              {riderList.length === 0 && <span>No riders yet.</span>}
              {riderList.map((r, index) => (
                <label key={r.id} className="flex items-center gap-1">
                  <input type="radio" name="rider" value={r.id} required defaultChecked={index === 0} />
                  {r.full_name ?? "Unnamed rider"}
                </label>
              ))}
              <button className={button} disabled={!riderList.length}>Send with rider</button>
            </form>
          )}
        </article>
            ))}
          </section>
        );
      })}
    </div>
  );

  const completed = (
    <div>
      {done.data!.length === 0 && <p>No completed orders yet.</p>}
      {done.data!.map((o) => (
        <article key={o.id} className="border-b py-4">
          <p className="font-semibold">{o.code}, ordered {when.format(new Date(o.created_at))}</p>
          <p className="text-lg">{o.order_items.map((i) => `${i.qty} × ${i.name}`).join(", ")}</p>
          <p className="text-sm opacity-70">{o.phone} {o.landmark}</p>
        </article>
      ))}
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl">
      <LiveRefresh />
      <h1 className="text-3xl font-extrabold text-primary">Orders</h1>
      <p className="my-3 flex items-center gap-4">
        {mayView && <NewOrderSound ids={orders.data!.filter((o) => o.status === "paid").map((o) => o.id)} />}
        {can(me, "kitchen.view") && <Link href="/kitchen" className="underline">Today’s menu</Link>}
        {mayView && <Link href="/kitchen/display" className="underline">Wall screen</Link>}
      </p>
      <Tabs
        tabs={[
          ...(mayView ? [{ id: "active", label: "Active", content: active }] : []),
          ...(can(me, "board.completed") ? [{ id: "completed", label: "Completed", content: completed }] : []),
        ]}
      />
    </div>
  );
}
