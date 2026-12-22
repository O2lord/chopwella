// Creates the admin account, or promotes an existing one.
// ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='...' npm run seed:admin
import { createClient } from "@supabase/supabase-js";

const { NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_EMAIL, ADMIN_PASSWORD } =
  process.env;

if (!NEXT_PUBLIC_SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !ADMIN_EMAIL) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and ADMIN_EMAIL.");
  process.exit(1);
}

const supabase = createClient(NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const email = ADMIN_EMAIL.trim().toLowerCase();

async function findUserId() {
  for (let page = 1; ; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const user = data.users.find((u) => u.email === email);
    if (user) return user.id;
    if (data.users.length < 200) return null;
  }
}

let id = await findUserId();

if (!id) {
  if (!ADMIN_PASSWORD || ADMIN_PASSWORD.length < 8) {
    console.error("Set ADMIN_PASSWORD (at least 8 characters) to create the account.");
    process.exit(1);
  }
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password: ADMIN_PASSWORD,
    email_confirm: true,
  });
  if (error) throw error;
  id = data.user.id;
  console.log("Account created.");
} else {
  console.log("Account already exists; its password is unchanged.");
}

const { error } = await supabase.from("user_roles").upsert({ user_id: id, role_id: "admin" });
if (error) throw new Error(`Could not give the admin role. Apply the migrations first. ${error.message}`);

console.log(`${email} is now an admin.`);
