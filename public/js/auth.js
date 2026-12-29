// Sign-in on the home page: Discord, Google, or email and password.
import { supabase, applyAuthNav, PROVIDER_LABELS, RENDER_EVENTS } from "./client.js";

const RETURN_FLAG = "fliqps-return-to-account";
const MIN_PASSWORD = 8;
const $ = (id) => document.getElementById(id);
const status = $("account-status");

export async function signInWithProvider(provider) {
  if (!["discord", "google"].includes(provider)) throw new Error("Unknown sign-in option.");
  // account.html is already an allowed redirect URL in Supabase. It forwards to the home page.
  const redirectTo = new URL("account.html", location.href).href;
  sessionStorage.setItem(RETURN_FLAG, "1");
  const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo } });
  if (error) {
    sessionStorage.removeItem(RETURN_FLAG);
    throw error;
  }
}

function showSession(session) {
  const user = session?.user;
  document.querySelectorAll("[data-auth-link]").forEach((link) => {
    link.textContent = user ? "Account" : "Sign in";
  });
  applyAuthNav(session);
  $("account-title").textContent = user ? "Your account" : "Sign in";
  $("account-signed-in").hidden = !user;
  $("account-signed-out").hidden = !!user;
  if (!user) return;
  $("acc-name").textContent = user.user_metadata?.full_name || user.user_metadata?.name || "Not provided";
  $("acc-email").textContent = user.email || "Not provided";
  $("acc-provider").textContent = PROVIDER_LABELS[user.app_metadata?.provider] || "Unknown";
}

// Provider buttons
document.querySelectorAll("[data-provider]").forEach((button) => {
  button.addEventListener("click", async () => {
    status.textContent = "Opening sign-in...";
    try {
      await signInWithProvider(button.dataset.provider);
    } catch (err) {
      console.error(err);
      status.textContent = "That sign-in option is not available right now. Please try again later.";
    }
  });
});

// Email and password: create an account or sign in
let emailMode = "signin";
const emailForm = $("email-form");
const emailSubmit = $("email-submit");
const emailToggle = $("email-toggle");
const emailHelp = $("email-help");
const passwordInput = $("email-password");

function setEmailMode(mode) {
  emailMode = mode;
  const creating = mode === "create";
  $("email-name-field").hidden = !creating;
  emailSubmit.textContent = creating ? "Create account" : "Sign in";
  emailToggle.textContent = creating ? "I already have an account" : "Create an account instead";
  passwordInput.autocomplete = creating ? "new-password" : "current-password";
  emailHelp.textContent = creating ? `Use at least ${MIN_PASSWORD} characters.` : "";
}

emailToggle.addEventListener("click", () => setEmailMode(emailMode === "create" ? "signin" : "create"));

emailForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const email = $("email-address").value.trim();
  const password = passwordInput.value;
  const name = $("email-name").value.trim();

  if (!email || !password) {
    status.textContent = "Enter your email address and password.";
    return;
  }
  if (emailMode === "create" && password.length < MIN_PASSWORD) {
    status.textContent = `Your password needs at least ${MIN_PASSWORD} characters.`;
    return;
  }

  emailSubmit.disabled = true;
  status.textContent = emailMode === "create" ? "Creating your account..." : "Signing you in...";
  try {
    if (emailMode === "create") {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: name ? { full_name: name } : {} }
      });
      if (error) throw error;
      if (!data.session) {
        status.textContent = "Check your email and click the link to finish creating your account.";
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
    }
    passwordInput.value = "";
  } catch (err) {
    console.error(err);
    status.textContent = friendlyError(err, emailMode);
  } finally {
    emailSubmit.disabled = false;
  }
});

function friendlyError(err, mode) {
  const msg = (err?.message || "").toLowerCase();
  if (msg.includes("invalid login")) return "That email and password do not match. Try again.";
  if (msg.includes("already registered") || msg.includes("already been registered")) {
    return "That email already has an account. Sign in instead.";
  }
  if (msg.includes("rate limit") || msg.includes("too many")) return "Too many tries. Wait a few minutes and try again.";
  if (msg.includes("weak") || msg.includes("password")) return `Choose a stronger password (at least ${MIN_PASSWORD} characters).`;
  return mode === "create" ? "We could not create your account. Please try again." : "We could not sign you in. Please try again.";
}

$("sign-out").addEventListener("click", async () => {
  try {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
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

setEmailMode("signin");

supabase.auth.onAuthStateChange((event, session) => {
  if (!RENDER_EVENTS.includes(event)) return;
  showSession(session);
  if (event === "SIGNED_IN" && sessionStorage.getItem(RETURN_FLAG)) {
    sessionStorage.removeItem(RETURN_FLAG);
    $("account").scrollIntoView({ behavior: "smooth" });
  }
});
