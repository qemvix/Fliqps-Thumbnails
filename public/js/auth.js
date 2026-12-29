// Sign-in helpers shared by every page. Uses Supabase Auth with OAuth providers.
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/+esm";

const config = window.FLIQPS_CONFIG;

export const supabase = createClient(config.supabaseUrl, config.supabasePublishableKey, {
  auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true }
});

// Supabase provider names. Microsoft is called "azure" in Supabase.
const providers = { discord: "discord", google: "google", microsoft: "azure" };

export async function signIn(name) {
  const provider = providers[name];
  if (!provider) throw new Error("Unknown sign-in option.");
  // Must match an allowed redirect URL in Supabase (Authentication > URL Configuration).
  const redirectTo = new URL("account.html", location.href).href;
  const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo } });
  if (error) throw error;
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

// Header link shows "Sign in" or "Account" depending on the session.
export function renderNav(session) {
  document.querySelectorAll("[data-auth-link]").forEach((link) => {
    link.textContent = session ? "Account" : "Sign in";
    link.setAttribute("href", session ? "account.html" : "signin.html");
    link.classList.remove("muted");
  });
}

supabase.auth.onAuthStateChange((_event, session) => renderNav(session));
