// Shared Supabase client. Every page imports this one file, so each page has one client.
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/+esm";

const config = window.FLIQPS_CONFIG;

export const supabase = createClient(config.supabaseUrl, config.supabasePublishableKey, {
  auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true }
});

export const ROLE_LABELS = { member: "Member", co_owner: "Co-owner", owner: "Owner" };
export const STAFF_ROLES = ["owner", "co_owner"];
export const PROVIDER_LABELS = { discord: "Discord", google: "Google", email: "Email and password" };

export function avatarUrl(path) {
  if (!path) return "";
  return supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
}

// Shows sign-in-only links to signed-in visitors and sign-in links to everyone else.
export function applyAuthNav(session) {
  const signedIn = !!session;
  document.querySelectorAll("[data-auth-only]").forEach((el) => { el.hidden = !signedIn; });
  document.querySelectorAll("[data-guest-only]").forEach((el) => { el.hidden = signedIn; });
  document.querySelectorAll("[data-auth-link]").forEach((link) => {
    link.textContent = signedIn ? "Account" : "Sign in";
  });
}

export async function getProfile(userId) {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, display_name, avatar_path, role")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

// Auth events that should trigger a page update. Token refreshes are skipped.
export const RENDER_EVENTS = ["INITIAL_SESSION", "SIGNED_IN", "SIGNED_OUT", "USER_UPDATED"];

// The signed-in visitor and their profile, or nulls when signed out.
export async function currentMember() {
  const { data } = await supabase.auth.getSession();
  const session = data.session;
  if (!session) return { session: null, profile: null };
  return { session, profile: await getProfile(session.user.id) };
}
