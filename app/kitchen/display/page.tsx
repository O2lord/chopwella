import Link from "next/link";
import { LiveRefresh } from "@/components/live-refresh";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { columns } from "../orders/columns";

export const instant = false;

// Shown on a wall screen, so it carries order numbers only: no phone numbers or addresses.
export default async function DisplayPage() {
  await requirePermission("board.view");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("orders")
    .select("id, daily_no, status")
    .in("status", columns.map((c) => c.status))
    .order("id");
  if (error) throw new Error(`Could not load orders: ${error.message}`);

  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-auto bg-background p-4">
      <LiveRefresh />
      <Link href="/kitchen/orders" className="self-end text-sm underline opacity-60">Back to board</Link>
      <div className="mt-2 grid flex-1 grid-cols-2 gap-4 lg:grid-cols-4">
        {columns.map((column) => (
          <section key={column.status} className={`border-t-8 pt-3 text-center ${column.colour}`}>
            <h2 className="text-2xl font-bold lg:text-3xl">{column.title}</h2>
            {data.filter((o) => o.status === column.status).map((o) => (
              <p key={o.id} className="py-2 text-5xl font-extrabold lg:text-7xl">#{o.daily_no}</p>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
