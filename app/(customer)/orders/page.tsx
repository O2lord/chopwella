import Link from "next/link";
import { Tabs } from "@/components/tabs";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

export default async function OrdersPage() {
  const profile = await requirePermission("orders.view");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("orders")
    .select("id, code, status, total, landmark, order_items(id, name, qty)")
    .eq("user_id", profile.id)
    .order("id", { ascending: false })
    .limit(50);
  if (error) throw new Error(`Could not load your orders: ${error.message}`);

  const closed = ["expired", "cancelled"];
  const pending = data.filter((o) => o.status !== "delivered" && !closed.includes(o.status));
  const delivered = data.filter((o) => o.status === "delivered");
  const cancelled = data.filter((o) => closed.includes(o.status));

  const list = (orders: typeof data, empty: string) =>
    orders.length === 0 ? (
      <p>{empty}</p>
    ) : (
      orders.map((order) => (
        <article key={order.id} className="border-b py-4">
          <p className="flex justify-between font-semibold">
            <Link href={`/orders/${order.code}`} className="underline">Order {order.code}</Link>
            <span>₦{order.total.toLocaleString("en-NG")}</span>
          </p>
          <p>{order.order_items.map((i) => `${i.qty} × ${i.name}`).join(", ")}</p>
          <p className="text-sm opacity-70">
            {order.status.replaceAll("_", " ")}{order.landmark && `, to ${order.landmark}`}
          </p>
        </article>
      ))
    );

  const tabs = [
    { id: "pending", label: "Pending", content: list(pending, "You have no pending orders.") },
    { id: "delivered", label: "Delivered", content: list(delivered, "Nothing has been delivered yet.") },
  ];
  if (cancelled.length > 0) tabs.push({ id: "cancelled", label: "Cancelled", content: list(cancelled, "") });

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="text-3xl font-extrabold text-primary">Your orders</h1>
      <Link href="/menu" className="mb-4 block underline">Back to the menu</Link>
      <Tabs tabs={tabs} />
    </div>
  );
}
