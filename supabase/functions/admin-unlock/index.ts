// Admin unlock. Checks the ADMIN_PASSWORD secret on the server and, if it matches,
// issues a random admin token. Only a hash of the token is stored.
// The browser keeps the token in sessionStorage, so it is forgotten when the tab closes.
import { createClient } from "jsr:@supabase/supabase-js@2";

const ALLOWED_ORIGINS = ["https://fliqp.qemvix.xyz", "https://qemvix.github.io"];
const MAX_FAILED_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;
// Server-side backstop. The browser normally forgets the token before this.
const SESSION_MS = 24 * 60 * 60 * 1000;

function corsHeaders(origin: string | null): Record<string, string> {
  const allowed = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function json(body: unknown, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json" },
  });
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Both inputs are fixed-length hex digests, so this compare takes the same time either way.
function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// Newer Supabase projects provide SUPABASE_SECRET_KEYS (JSON); older ones use SUPABASE_SERVICE_ROLE_KEY.
function serviceKey(): string {
  const list = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (list) {
    try {
      const keys = JSON.parse(list) as Record<string, string>;
      const key = keys.default ?? Object.values(keys)[0];
      if (key) return key;
    } catch {
      // Not JSON: fall back to the older variable.
    }
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");

  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders(origin) });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405, origin);

  const adminPassword = Deno.env.get("ADMIN_PASSWORD");
  if (!adminPassword) return json({ error: "not_configured" }, 500, origin);

  // Only a signed-in account can unlock admin. The password alone is not enough.
  const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    serviceKey(),
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const { data: userData, error: userError } = await admin.auth.getUser(jwt);
  if (userError || !userData.user) return json({ error: "sign_in_required" }, 401, origin);
  const userId = userData.user.id;

  let password = "";
  try {
    const body = await req.json();
    password = typeof body?.password === "string" ? body.password : "";
  } catch {
    return json({ error: "bad_request" }, 400, origin);
  }
  if (!password) return json({ error: "bad_request" }, 400, origin);

  // Rate limit: too many failed tries from this account or this IP, in the last 15 minutes.
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || null;
  const since = new Date(Date.now() - WINDOW_MS).toISOString();
  const { count: byUser, error: userCountError } = await admin
    .from("admin_unlock_attempts")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("succeeded", false)
    .gte("attempted_at", since);
  const { count: byIp, error: ipCountError } = ip
    ? await admin
      .from("admin_unlock_attempts")
      .select("id", { count: "exact", head: true })
      .eq("ip", ip)
      .eq("succeeded", false)
      .gte("attempted_at", since)
    : { count: 0, error: null };
  if (userCountError || ipCountError) {
    const detail = (userCountError ?? ipCountError)!.message;
    return json({ error: "server_error", step: "count_attempts", detail }, 500, origin);
  }
  if ((byUser ?? 0) >= MAX_FAILED_ATTEMPTS || (byIp ?? 0) >= MAX_FAILED_ATTEMPTS) {
    return json({ error: "too_many_attempts", retry_after_minutes: 15 }, 429, origin);
  }

  const [given, expected] = await Promise.all([sha256Hex(password), sha256Hex(adminPassword)]);
  const ok = constantTimeEqual(given, expected);

  const { error: logError } = await admin
    .from("admin_unlock_attempts")
    .insert({ user_id: userId, ip, succeeded: ok });
  if (logError) return json({ error: "server_error", step: "log_attempt", detail: logError.message }, 500, origin);

  if (!ok) return json({ error: "wrong_password" }, 403, origin);

  const token = randomToken();
  const expiresAt = new Date(Date.now() + SESSION_MS).toISOString();
  const { error: sessionError } = await admin.from("admin_sessions").insert({
    user_id: userId,
    token_hash: await sha256Hex(token),
    expires_at: expiresAt,
  });
  if (sessionError) return json({ error: "server_error", step: "save_session", detail: sessionError.message }, 500, origin);

  return json({ token, expires_at: expiresAt }, 200, origin);
});
