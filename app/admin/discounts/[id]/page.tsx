import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { CompanyView } from "../companies";

export const instant = false;

export default async function CompanyPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requirePermission("companies.view");
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const db = createAdminClient();
  const [company, members] = await Promise.all([
    db.from("companies").select("id, name, discount_percent, active").eq("id", id).maybeSingle(),
    db.rpc("company_staff", { p_company: id }),
  ]);
  const error = company.error ?? members.error;
  if (error) throw new Error(`Could not load the company: ${error.message}`);
  if (!company.data) notFound();

  return (
    <CompanyView
      mayEdit={can(me, "companies.edit")}
      mayMembers={can(me, "companies.members")}
      company={{
        id,
        name: company.data.name,
        percent: company.data.discount_percent,
        active: company.data.active,
        members: (members.data as { user_id: string; full_name: string | null; email: string; phone: string | null; status: string }[]).map((m) => (
          { userId: m.user_id, name: m.full_name ?? "No name", email: m.email, phone: m.phone ?? "", status: m.status }
        )),
      }}
    />
  );
}
