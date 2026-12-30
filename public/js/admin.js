// Admin page: staff-only. Unlock with the admin password, edit site text, and use the staff chat.
import { supabase, applyAuthNav, currentMember, RENDER_EVENTS, STAFF_ROLES } from "./client.js";

const TOKEN_KEY = "fliqps-admin-unlock";
const MAX_CHARS = 2000;
const $ = (id) => document.getElementById(id);

let member = null;     // { session, profile }
let adminToken = null; // lives in sessionStorage only; the server keeps a hash
let chatChannel = null;
const shownMessages = new Set();

// ---------- Unlock token ----------

function loadStoredToken() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(TOKEN_KEY) || "null");
    if (!saved || saved.user_id !== member?.session?.user?.id) return null;
    if (Date.parse(saved.expires_at) <= Date.now()) return null;
    return saved.token;
  } catch {
    return null;
  }
}

function storeToken(token, expiresAt) {
  sessionStorage.setItem(TOKEN_KEY, JSON.stringify({
    token,
    expires_at: expiresAt,
    user_id: member.session.user.id,
  }));
}

function forgetToken() {
  adminToken = null;
  sessionStorage.removeItem(TOKEN_KEY);
}

// Database errors with code 42501 mean the unlock has expired or was never valid.
function isExpired(error) {
  return error?.code === "42501";
}

// ---------- Screens ----------

function showGate(text, showSignIn = false) {
  $("gate-text").textContent = text;
  $("gate-signin").hidden = !showSignIn;
  $("admin-gate").hidden = false;
  $("unlock-panel").hidden = true;
  $("admin-panel").hidden = true;
}

function showUnlock() {
  $("admin-gate").hidden = true;
  $("unlock-panel").hidden = false;
  $("admin-panel").hidden = true;
  $("unlock-password").focus();
}

function showPanel() {
  $("admin-gate").hidden = true;
  $("unlock-panel").hidden = true;
  $("admin-panel").hidden = false;
}

// ---------- Unlock ----------

const UNLOCK_MESSAGES = {
  wrong_password: "That password is not right.",
  too_many_attempts: "Too many wrong tries. Wait 15 minutes and try again.",
  sign_in_required: "Your sign-in has ended. Sign in again.",
  not_configured: "Admin unlock is not set up yet.",
  timeout: "The admin check took too long to answer. Try again in a moment.",
};

async function unlock(password) {
  const { data } = await supabase.auth.getSession();
  const jwt = data.session?.access_token;
  if (!jwt) throw new Error("sign_in_required");

  const { supabaseUrl, supabasePublishableKey } = window.FLIQPS_CONFIG;
  const response = await fetch(`${supabaseUrl}/functions/v1/admin-unlock`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${jwt}`,
      "apikey": supabasePublishableKey,
    },
    body: JSON.stringify({ password }),
    signal: AbortSignal.timeout(20000),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(body.error || `http_${response.status}`);
    err.detail = body.detail;
    throw err;
  }
  return body;
}

$("unlock-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const password = $("unlock-password").value;
  const status = $("unlock-status");
  if (!password) {
    status.textContent = "Enter the admin password.";
    return;
  }
  const button = $("unlock-submit");
  button.disabled = true;
  status.textContent = "Checking...";
  try {
    const { token, expires_at } = await unlock(password);
    adminToken = token;
    storeToken(token, expires_at);
    $("unlock-password").value = "";
    status.textContent = "";
    openPanel();
  } catch (err) {
    console.error(err);
    const code = err.name === "TimeoutError" ? "timeout" : err.message;
    const known = UNLOCK_MESSAGES[code];
    const detail = err.detail ? `: ${err.detail}` : "";
    status.textContent = known
      ? `${known}${err.detail ? ` (${err.detail})` : ""}`
      : `Admin unlock could not be checked (${code}${detail}). Please try again later.`;
  } finally {
    button.disabled = false;
  }
});

// ---------- Site text ----------

const EDIT_KEYS = ["hero_lead", "pricing_note", "gallery_empty"];
const valueBox = $("edit-value");

function updateCount() {
  $("edit-count").textContent = `${valueBox.value.length.toLocaleString("en-GB")} / ${MAX_CHARS.toLocaleString("en-GB")} characters`;
}

function setEditStatus(message, isError = false) {
  const el = $("edit-status");
  el.textContent = message;
  el.style.color = isError ? "var(--accent)" : "";
}

async function loadCurrentText() {
  const key = $("edit-key").value;
  const { data, error } = await supabase.from("site_content").select("value").eq("key", key).maybeSingle();
  if (error) {
    setEditStatus("The current text could not be loaded.", true);
    return;
  }
  valueBox.value = data?.value ?? "";
  updateCount();
  setEditStatus("");
  await loadVersions();
}

async function loadVersions() {
  const list = $("versions");
  list.replaceChildren();
  const key = $("edit-key").value;
  const { data, error } = await supabase.rpc("admin_list_versions", { p_token: adminToken, p_key: key });
  if (error) {
    if (isExpired(error)) return expireAdmin();
    setEditStatus("Earlier versions could not be loaded.", true);
    return;
  }
  if (!data?.length) {
    const empty = document.createElement("li");
    empty.className = "muted";
    empty.textContent = "No saved versions yet.";
    list.appendChild(empty);
    return;
  }
  data.forEach((row) => {
    const item = document.createElement("li");
    const when = document.createElement("span");
    when.className = "muted";
    when.textContent = new Date(row.version_saved_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
    const preview = document.createElement("span");
    preview.textContent = row.version_value ? row.version_value.slice(0, 80) + (row.version_value.length > 80 ? "..." : "") : "(empty: original wording)";
    const restore = document.createElement("button");
    restore.type = "button";
    restore.className = "btn-text";
    restore.textContent = "Restore";
    restore.addEventListener("click", () => {
      valueBox.value = row.version_value;
      updateCount();
      setEditStatus("Version loaded. Save text to publish it.");
    });
    item.append(when, preview, restore);
    list.appendChild(item);
  });
}

$("edit-key").addEventListener("change", loadCurrentText);
valueBox.addEventListener("input", updateCount);

$("edit-save").addEventListener("click", async () => {
  const value = valueBox.value.trim();
  if (value.length > MAX_CHARS) {
    setEditStatus("That text is longer than 2,000 characters.", true);
    return;
  }
  const button = $("edit-save");
  button.disabled = true;
  setEditStatus("Saving...");
  const { error } = await supabase.rpc("admin_save_content", {
    p_token: adminToken,
    p_key: $("edit-key").value,
    p_value: value,
  });
  button.disabled = false;
  if (error) {
    if (isExpired(error)) return expireAdmin();
    setEditStatus("The text could not be saved. Please try again.", true);
    return;
  }
  valueBox.value = value;
  updateCount();
  setEditStatus("Saved. The home page shows this text now.");
  await loadVersions();
});

// ---------- Staff chat ----------

function renderMessage(row) {
  if (shownMessages.has(row.id)) return;
  shownMessages.add(row.id);
  const log = $("chat-log");
  const item = document.createElement("article");
  item.className = "chat-msg";

  const head = document.createElement("header");
  const author = document.createElement("strong");
  author.textContent = row.author_name || "Staff";
  const time = document.createElement("span");
  time.textContent = new Date(row.created_at).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" });
  head.append(author, time);

  const body = document.createElement("p");
  body.textContent = row.body;
  item.append(head, body);
  log.appendChild(item);
  log.scrollTop = log.scrollHeight;
}

async function loadChat() {
  const { data, error } = await supabase
    .from("admin_messages")
    .select("id, author_name, body, created_at")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) {
    $("chat-status").textContent = "Messages could not be loaded.";
    return;
  }
  [...(data || [])].reverse().forEach(renderMessage);
}

function startChat() {
  if (chatChannel) return;
  chatChannel = supabase
    .channel("admin-chat")
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "admin_messages" }, (payload) => {
      renderMessage(payload.new);
    })
    .subscribe();
  loadChat();
}

function stopChat() {
  if (chatChannel) supabase.removeChannel(chatChannel);
  chatChannel = null;
  shownMessages.clear();
  $("chat-log").replaceChildren();
}

$("chat-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const box = $("chat-body");
  const body = box.value.trim();
  const status = $("chat-status");
  if (!body) {
    status.textContent = "Write a message first.";
    return;
  }
  if (body.length > MAX_CHARS) {
    status.textContent = "Messages can be up to 2,000 characters.";
    return;
  }
  $("chat-send").disabled = true;
  const { error } = await supabase.rpc("admin_post_message", { p_token: adminToken, p_body: body });
  $("chat-send").disabled = false;
  if (error) {
    if (isExpired(error)) return expireAdmin();
    status.textContent = "The message could not be sent. Please try again.";
    return;
  }
  box.value = "";
  status.textContent = "";
});

// ---------- Open and close ----------

async function openPanel() {
  showPanel();
  await loadCurrentText();
  startChat();
}

function expireAdmin() {
  forgetToken();
  stopChat();
  showUnlock();
  $("unlock-status").textContent = "Your admin unlock has ended. Enter the password again.";
}

async function render() {
  try {
    member = await currentMember();
  } catch (err) {
    console.error(err);
    forgetToken();
    stopChat();
    showGate(`Could not load your account (${err.message || err}). Refresh the page and try again.`);
    return;
  }
  applyAuthNav(member.session);
  if (!member.session) {
    forgetToken();
    stopChat();
    showGate("Sign in with a staff account to open this page.", true);
    return;
  }
  const isStaff = STAFF_ROLES.includes(member.profile?.role);
  if (!isStaff) {
    forgetToken();
    stopChat();
    showGate("This page is for staff only.");
    return;
  }
  const stored = loadStoredToken();
  if (stored) {
    adminToken = stored;
    openPanel();
  } else {
    forgetToken();
    stopChat();
    showUnlock();
  }
}

supabase.auth.onAuthStateChange(async (event) => {
  if (!RENDER_EVENTS.includes(event)) return;
  await render();
});
