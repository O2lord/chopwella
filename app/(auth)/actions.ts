"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getProfile } from "@/lib/auth";
import { homeFor } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";

export type LoginState = { email?: string; error?: string; message?: string };
export type RegisterState = { error?: string };

export async function login(
  _state: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const supabase = await createClient();

  if (formData.get("mode") === "signup") {
    if (password.length < 8) {
      return { email, error: "Use at least 8 characters for your password." };
    }
    const origin = (await headers()).get("origin");
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: `${origin}/auth/callback` },
    });
    if (error) return { email, error: error.message };
    // No session means Supabase is waiting for the email to be confirmed.
    if (!data.session) {
      return { email, message: "Check your email for a link to confirm your account." };
    }
  } else {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      return {
        email,
        error:
          error.code === "email_not_confirmed"
            ? "Confirm your email first, using the link we sent you."
            : "Wrong email or password.",
      };
    }
  }

  const profile = await getProfile();
  // Only the consent page may ask to be returned to, so this cannot send anyone off site.
  const next = String(formData.get("next") ?? "");
  const back = /^\/oauth\/consent\?authorization_id=[\w-]+$/.test(next) ? next : null;
  redirect(profile?.full_name && profile.phone ? (back ?? homeFor(profile)) : "/register");
}

export async function saveProfile(
  _state: RegisterState,
  formData: FormData,
): Promise<RegisterState> {
  const profile = await getProfile();
  if (!profile) redirect("/login");

  const fullName = String(formData.get("full_name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "")
    .replace(/[\s-]/g, "")
    .replace(/^0/, "+234");

  if (fullName.length < 2 || fullName.length > 80) {
    return { error: "Enter your full name." };
  }
  if (!/^\+234\d{10}$/.test(phone)) {
    return { error: "Enter a Nigerian phone number, like 0803 123 4567." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: fullName, phone })
    .eq("id", profile.id);
  if (error) return { error: "We could not save your details. Try again." };

  redirect(homeFor(profile));
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
