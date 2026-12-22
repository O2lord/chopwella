import { Tabs } from "@/components/tabs";
import { requireSignedIn } from "@/lib/auth";
import { can } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";
import { CompanyClaim } from "./company-claim";
import { ConnectedApps } from "./connected-apps";
import { AvatarForm, DetailsForm, Locations } from "./profile-forms";

export const instant = false;

export default async function ProfilePage() {
  const profile = await requireSignedIn();
  const supabase = await createClient();
  const [extra, saved, auth, companies, claims] = await Promise.all([
    supabase.from("profiles").select("username, avatar_path").eq("id", profile.id).single(),
    supabase.from("addresses").select("id, lat, lng, name, landmark").order("created_at", { ascending: false }),
    supabase.auth.getClaims(),
    supabase.from("companies").select("id, name, discount_percent").eq("active", true).order("name"),
    supabase.from("company_members").select("company_id, status").eq("user_id", profile.id),
  ]);
  const error = extra.error ?? saved.error ?? companies.error ?? claims.error;
  if (error) throw new Error(`Could not load your profile: ${error.message}`);

  const avatar = extra.data!.avatar_path
    ? supabase.storage.from("avatars").getPublicUrl(extra.data!.avatar_path).data.publicUrl
    : null;

  return (
    <div className="mx-auto max-w-xl space-y-8">
      <h1 className="text-2xl font-semibold">Your profile</h1>
      {can(profile, "profile.edit") && <AvatarForm userId={profile.id} url={avatar} />}
      <Tabs
        tabs={[
          {
            id: "details",
            label: "Details",
            content: (
              <DetailsForm
                fullName={profile.full_name!}
                username={extra.data!.username ?? ""}
                email={(auth.data?.claims.email as string | undefined) ?? ""}
                phone={profile.phone!}
                editable={can(profile, "profile.edit")}
              />
            ),
          },
          ...(can(profile, "profile.locations") ? [{ id: "locations", label: "Locations", content: <Locations saved={saved.data!} /> }] : []),
          ...(can(profile, "profile.discount") ? [{ id: "discount", label: "Discount", content: <CompanyClaim companies={companies.data!} claims={claims.data!} /> }] : []),
          ...(can(profile, "profile.apps") ? [{ id: "apps", label: "Connected apps", content: <ConnectedApps /> }] : []),
        ]}
      />
    </div>
  );
}
