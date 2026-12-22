import { redirect } from "next/navigation";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { decide } from "./actions";

export const instant = false;

function Notice({ text }: { text: string }) {
  return <main className="mx-auto w-full max-w-sm p-6">{text}</main>;
}

export default async function ConsentPage({
  searchParams,
}: {
  searchParams: Promise<{ authorization_id?: string }>;
}) {
  const { authorization_id: id } = await searchParams;
  if (!id || !/^[\w-]+$/.test(id)) return <Notice text="Start linking from Claude." />;

  const profile = await getProfile();
  if (!profile) redirect(`/login?next=${encodeURIComponent(`/oauth/consent?authorization_id=${id}`)}`);
  if (profile.mustChangePassword) return <Notice text="Change your temporary password first, then link again." />;
  if (!profile.full_name || !profile.phone) return <Notice text="Finish your profile first, then link again." />;

  if (!profile.permissions.includes("profile.apps")) return <Notice text="Your role does not allow linking apps." />;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(id);
  if (error) return <Notice text="This link request has expired. Start again from Claude." />;
  // Already allowed before.
  if (!("authorization_id" in data)) redirect(data.redirect_url);

  return (
    <main className="mx-auto w-full max-w-sm space-y-4 p-6">
      <h1 className="text-2xl font-semibold">Link {data.client.name} to Chopwella?</h1>
      <p>It will be able to act as you ({profile.full_name}, {profile.roleNames.join(", ")}).</p>
      <p className="text-sm break-all">After this you will be sent to {data.redirect_uri}</p>
      <p className="text-sm">Only allow this if you started it yourself.</p>
      <form action={decide} className="flex gap-3">
        <input type="hidden" name="authorization_id" value={data.authorization_id} />
        <button name="decision" value="allow" className="h-11 flex-1 rounded-md bg-primary font-semibold text-background">
          Allow
        </button>
        <button name="decision" value="deny" className="h-11 flex-1 rounded-md border">
          Cancel
        </button>
      </form>
    </main>
  );
}
