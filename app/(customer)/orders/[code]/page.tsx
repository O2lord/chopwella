import Link from "next/link";
import { notFound } from "next/navigation";
import { LiveRefresh } from "@/components/live-refresh";
import { requirePermission } from "@/lib/auth";
import { advance } from "@/lib/order-actions";
import { can } from "@/lib/roles";
import { photoUrl } from "@/lib/photos";
import { createClient } from "@/lib/supabase/server";
import { payOrCheck } from "./actions";
import { PayButton } from "./pay-button";

export const instant = false;

export default async function OrderPage({ params }: { params: Promise<{ code: string }> }) {
  const me = await requirePermission("orders.view");
  const supabase = await createClient();
  const order = await supabase
    .from("orders")
    .select("id, user_id, daily_no, code, status, total, credit_used, order_items(id, name, qty, menu_variants(menu_items(image_path)))")
    .eq("code", (await params).code.toUpperCase())
    .maybeSingle();
  if (order.error) throw new Error(`Could not load the order: ${order.error.message}`);
  if (!order.data) notFound();

  const { id, user_id, daily_no, code, status, total, credit_used } = order.data;
  const payment = await supabase.from("payments").select("account_number, account_name, bank_name, expires_at, status").eq("order_id", id).maybeSingle();
  if (payment.error) throw new Error(`Could not load the order: ${payment.error.message}`);
  // Each item has one variant and each variant one menu item, but the untyped client infers arrays.
  const order_items = order.data.order_items as unknown as {
    id: number;
    name: string;
    qty: number;
    menu_variants: { menu_items: { image_path: string | null } | null } | null;
  }[];
  const p = payment.data;

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="text-3xl font-extrabold text-primary">Order {code}</h1>
      <LiveRefresh />
      {daily_no && status !== "cancelled" && (
        <p className="text-4xl font-extrabold">#{daily_no}</p>
      )}
      <p>Status: <span className="font-semibold capitalize">{status.replaceAll("_", " ")}</span></p>
      <ul className="my-4 border-y py-3">
        {order_items.map((i) => (
          <li key={i.id} className="flex items-center gap-3 py-1">
            {i.menu_variants?.menu_items?.image_path && (
              <img src={photoUrl(i.menu_variants.menu_items.image_path)} alt="" className="size-14 rounded-md object-cover" />
            )}
            {i.qty} × {i.name}
          </li>
        ))}
      </ul>
      <p className="font-semibold">Total: ₦{total.toLocaleString("en-NG")}</p>
      {credit_used > 0 && <p>Paid with credit: ₦{credit_used.toLocaleString("en-NG")}</p>}
      {status === "en_route" && user_id === me.id && can(me, "orders.confirm") && (
        <form action={advance.bind(null, id, "delivered")}>
          <button className="mt-4 w-full rounded-md bg-primary p-3 font-semibold text-background">I have received my food</button>
        </form>
      )}
      {status === "awaiting_payment" && p?.status === "pending" && (
        <div className="my-4 rounded-md border bg-surface p-4">
          <p>Transfer exactly</p>
          <p className="text-3xl font-bold">₦{(total - credit_used).toLocaleString("en-NG")}</p>
          <p className="mt-3 text-2xl font-semibold select-all">{p.account_number}</p>
          <p>{p.bank_name}, {p.account_name}</p>
          <p className="mt-3 text-sm">A different amount will not be accepted.</p>
        </div>
      )}
      {p?.status === "needs_review" && (
        <p className="my-4 rounded-md border border-brand p-3">
          We received a payment that needs checking. Contact ChopWella and quote {code}.
        </p>
      )}
      {status === "awaiting_payment" && p?.status !== "needs_review" && user_id === me.id && can(me, "orders.pay") && (
        <PayButton action={payOrCheck.bind(null, id)} intent={p ? "check" : "start"} expiresAt={p?.expires_at} />
      )}
      <Link href="/orders" className="mt-6 block underline">Your orders</Link>
    </div>
  );
}
