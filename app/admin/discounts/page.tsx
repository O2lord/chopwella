import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Tabs } from "@/components/tabs";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { Companies } from "./companies";
import { KitchenPin } from "./kitchen-pin";
import { CreatePromo } from "./promos";

export const instant = false;

async function save(form: FormData) {
  "use server";
  const text = (k: string) => String(form.get(k) ?? "").trim();
  const num = (k: string) => (text(k) ? Number(text(k)) : null);
  const what = text("what");
  await requirePermission(what === "fee" ? "delivery.edit" : "promos.toggle");
  const db = createAdminClient();
  let result: { error: { message: string } | null } = { error: null };

  if (what === "fee") result = await db.from("settings").update({ delivery_fee: num("fee"), delivery_km: num("km"), kitchen_lat: num("lat"), kitchen_lng: num("lng") }).eq("id", true);
  if (what === "stop" || what === "start")
    result = await db.from("promo_codes").update({ active: what === "start" }).eq("id", num("id")!);

  // Return to the tab the form was on.
  const tab = what === "fee" ? "delivery" : "promos";
  if (result.error) redirect(`/admin/discounts?tab=${tab}&error=${encodeURIComponent(result.error.message)}`);
  revalidatePath("/admin/discounts");
  redirect(`/admin/discounts?tab=${tab}`);
}

const field = "h-11 w-full rounded-md border px-3";
const primary = "h-11 rounded-md bg-primary px-4 font-semibold text-background";
const plain = "h-11 rounded-md border px-4";
const row = "flex items-center justify-between gap-3 border-b py-2";
const label = "block space-y-1";

export default async function Discounts({ searchParams }: { searchParams: Promise<{ error?: string; tab?: string }> }) {
  const me = await requirePermission("delivery.view", "companies.view", "promos.view");
  const mayFee = can(me, "delivery.edit");
  const mayToggle = can(me, "promos.toggle");
  const { error, tab } = await searchParams;
  const db = createAdminClient();
  const [settings, companies, members, promos] = await Promise.all([
    db.from("settings").select("delivery_fee, delivery_km, kitchen_lat, kitchen_lng").single(),
    db.from("companies").select("id, name, discount_percent, active").order("name"),
    db.from("company_members").select("company_id, user_id, status, profiles(full_name, phone)"),
    db.from("promo_codes").select("id, code, percent, amount, active").order("code"),
  ]);
  const failed = settings.error ?? companies.error ?? members.error;
  if (failed) throw new Error(`Could not load discounts: ${failed.message}`);

  // Without the permission, nothing about companies or their staff is sent to the browser.
  const seesCompanies = can(me, "companies.view");
  const list = (seesCompanies ? companies.data! : []).map((c) => ({
    id: c.id,
    name: c.name,
    percent: c.discount_percent,
    active: c.active,
    members: members.data!.filter((m) => m.company_id === c.id).map((m) => {
      const person = [m.profiles].flat()[0];
      return { userId: m.user_id, name: person?.full_name ?? "No name", phone: person?.phone ?? "", status: m.status };
    }),
  }));

  const delivery = (
    <form action={save} className="space-y-3">
      <input type="hidden" name="what" value="fee" />
      <fieldset disabled={!mayFee} className="space-y-3">
      <label className={label}>
        <span>Delivery fee (₦)</span>
        <input name="fee" type="number" min="0" required defaultValue={settings.data!.delivery_fee} className={field} />
      </label>
      <label className={label}>
        <span>For every (km) from the kitchen</span>
        <input name="km" type="number" min="1" required defaultValue={settings.data!.delivery_km} className={field} />
      </label>
      <KitchenPin
        initial={settings.data!.kitchen_lat === null ? null : { lat: settings.data!.kitchen_lat, lng: settings.data!.kitchen_lng }}
      />
      {mayFee && <button className={primary}>Save delivery fee</button>}
      </fieldset>
    </form>
  );

  // Stopped codes stay listed so they can be turned on again.
  const codes = (active: boolean) =>
    promos.data?.filter((p) => p.active === active).map((p) => (
      <form key={p.id} action={save} className={row}>
        <input type="hidden" name="what" value={active ? "stop" : "start"} />
        <input type="hidden" name="id" value={p.id} />
        <span className="min-w-0 break-words">{p.code}: {p.percent ? `${p.percent}%` : `₦${p.amount}`} off</span>
        {mayToggle && <button className={plain}>{active ? "Stop" : "Activate"}</button>}
      </form>
    ));

  const promo = (
    <>
      <section>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">Active codes</h2>
          {can(me, "promos.create") && <CreatePromo />}
        </div>
        {!promos.data?.some((p) => p.active) && <p className="text-sm opacity-70">No active codes.</p>}
        {codes(true)}
      </section>
      {promos.data?.some((p) => !p.active) && (
        <section>
          <h2 className="font-semibold">Stopped codes</h2>
          {codes(false)}
        </section>
      )}
    </>
  );

  const waiting = seesCompanies ? members.data!.filter((m) => m.status === "pending").length : 0;

  return (
    <div className="mx-auto max-w-xl space-y-6">
      {error && <p role="alert" className="rounded-md border p-2 text-red-400">{error}</p>}
      <Tabs
        initial={tab}
        tabs={[
          ...(can(me, "delivery.view") ? [{ id: "delivery", label: "Delivery", content: delivery }] : []),
          ...(seesCompanies
            ? [{ id: "companies", label: waiting ? `Companies (${waiting})` : "Companies", content: <Companies companies={list} mayEdit={can(me, "companies.edit")} /> }]
            : []),
          ...(can(me, "promos.view") ? [{ id: "promos", label: "Promo codes", content: promo }] : []),
        ]}
      />
    </div>
  );
}
