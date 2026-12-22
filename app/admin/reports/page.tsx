import { requirePermission } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export const instant = false;

const DAYS = 14;
const naira = (n: number) => `₦${n.toLocaleString("en-NG")}`;
const dayIn = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(d);

async function salesByDay() {
  const db = createAdminClient();
  const days = Array.from({ length: DAYS }, (_, i) => dayIn(new Date(Date.now() - i * 86_400_000)));
  const totals = new Map(days.map((d) => [d, { count: 0, total: 0 }]));
  // Read in pages, as one request returns at most 1,000 rows.
  for (let start = 0; ; start += 1000) {
    const { data, error } = await db
      .from("orders")
      .select("total, created_at")
      .in("status", ["paid", "preparing", "ready", "en_route", "delivered"])
      .gte("created_at", `${days[DAYS - 1]}T00:00:00+01:00`)
      .order("id")
      .range(start, start + 999);
    if (error) throw new Error(`Could not load sales: ${error.message}`);
    for (const order of data) {
      const day = totals.get(dayIn(new Date(order.created_at)));
      if (day) {
        day.count += 1;
        day.total += order.total;
      }
    }
    if (data.length < 1000) break;
  }
  return [...totals];
}

async function toReview() {
  const { data, error } = await createAdminClient()
    .from("payments")
    .select("amount_due, amount_paid, payment_reference, orders(code, phone)")
    .eq("status", "needs_review")
    .order("order_id", { ascending: false })
    .limit(50);
  if (error) throw new Error(`Could not load payments: ${error.message}`);
  return data;
}

export default async function Reports() {
  await requirePermission("reports.view");
  const [days, payments] = await Promise.all([salesByDay(), toReview()]);
  const [, today] = days[0];

  return (
    <div className="mx-auto max-w-xl space-y-8">
      <h1 className="text-3xl font-extrabold text-primary">Sales and payments</h1>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Payments to check</h2>
        {!payments.length && <p className="opacity-70">No payments need checking.</p>}
        {payments.map((p) => {
          const order = [p.orders].flat()[0];
          return (
            <div key={p.payment_reference} className="border-b py-2">
              <p className="font-semibold">Order {order?.code}</p>
              <p>Due {naira(p.amount_due)}, paid {naira(Number(p.amount_paid))}</p>
              <p className="text-sm break-all opacity-70">
                {order?.phone && <a href={`tel:${order.phone}`} className="underline">{order.phone}</a>} Reference {p.payment_reference}
              </p>
            </div>
          );
        })}
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Daily sales</h2>
        <p>Today: <strong>{naira(today.total)}</strong> from {today.count} paid orders.</p>
        <table className="w-full text-left">
          <thead>
            <tr className="border-b">
              <th className="py-2">Date</th>
              <th className="py-2 text-right">Orders</th>
              <th className="py-2 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {days.map(([day, { count, total }]) => (
              <tr key={day} className="border-b">
                <td className="py-2">{day}</td>
                <td className="py-2 text-right">{count}</td>
                <td className="py-2 text-right">{naira(total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-sm opacity-70">Totals include delivery fees. Last {DAYS} days, Lagos time.</p>
      </section>
    </div>
  );
}
