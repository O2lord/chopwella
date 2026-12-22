import { createClient } from "@/lib/supabase/server";
import { disconnectApp } from "./apps-actions";

export async function ConnectedApps() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.oauth.listGrants();
  // Do not break the profile page if this cannot load.
  if (error) return <p>Connected apps could not be loaded.</p>;
  if (!data.length) return <p>No apps are connected to your account.</p>;

  return (
    <ul className="space-y-3">
      {data.map((grant) => (
        <li key={grant.client.id} className="flex items-center justify-between gap-3">
          <span>{grant.client.name}</span>
          <form action={disconnectApp}>
            <input type="hidden" name="client_id" value={grant.client.id} />
            <button className="h-11 rounded-md border px-3">Disconnect</button>
          </form>
        </li>
      ))}
    </ul>
  );
}
