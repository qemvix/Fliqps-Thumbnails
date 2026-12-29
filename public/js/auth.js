// Sign-in with Supabase Auth (Discord and Google, PKCE). Runs on the home page only.
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/+esm";

const config = window.FLIQPS_CONFIG;

export const supabase = createClient(config.supabaseUrl, config.supabasePublishableKey, {
  auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true }
});

const RETURN_FLAG = "fliqps-return-to-account";
const PROVIDER_LABELS = { discord: "Discord", google: "Google" };
const $ = (id) => document.getElementById(id);
const status = $("account-status");

export async function signIn(provider) {
  if (!PROVIDER_LABELS[provider]) throw new Error("Unknown sign-in option.");
  // account.html is already an allowed redirect URL in Supabase. It forwards to the home page.
  const redirectTo = new URL("account.html", location.href).href;
  sessionStorage.setItem(RETURN_FLAG, "1");
  const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo } });
  if (error) {
    sessionStorage.removeItem(RETURN_FLAG);
    throw error;
  }
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

function showSession(session) {
  const user = session?.user;
  document.querySelectorAll("[data-auth-link]").forEach((link) => {
    link.textContent = user ? "Account" : "Sign in";
  });
  $("account-title").textContent = user ? "Your account" : "Sign in";
  $("account-signed-in").hidden = !user;
  $("account-signed-out").hidden = !!user;
  if (!user) return;
  $("acc-name").textContent = user.user_metadata?.full_name || user.user_metadata?.name || "Not provided";
  $("acc-email").textContent = user.email || "Not provided";
  $("acc-provider").textContent = PROVIDER_LABELS[user.app_metadata?.provider] || "Unknown";
}

document.querySelectorAll("[data-provider]").forEach((button) => {
  button.addEventListener("click", async () => {
    status.textContent = "Opening sign-in...";
    try {
      await signIn(button.dataset.provider);
    } catch (err) {
      console.error(err);
      status.textContent = "That sign-in option is not available right now. Please try again later.";
    }
  });
});

$("sign-out").addEventListener("click", async () => {
  try {
    await signOut();
    status.textContent = "You have signed out.";
  } catch (err) {
    console.error(err);
    status.textContent = "Sign-out failed. Please try again.";
  }
});

// Sign-in errors come back in the URL. Show them once, then tidy the address bar.
const params = new URLSearchParams(location.search);
if (params.get("error_description")) {
  status.textContent = "Sign-in did not finish: " + params.get("error_description");
  history.replaceState(null, "", location.pathname + location.hash);
}

supabase.auth.onAuthStateChange((event, session) => {
  showSession(session);
  if (event === "SIGNED_IN" && sessionStorage.getItem(RETURN_FLAG)) {
    sessionStorage.removeItem(RETURN_FLAG);
    $("account").scrollIntoView({ behavior: "smooth" });
  }
});
