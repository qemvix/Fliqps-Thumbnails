// Admin unlock. Checks the ADMIN_PASSWORD secret on the server and, if it matches,
// issues a random admin token. Only a hash of the token is stored.
// The browser keeps the token in sessionStorage, so it is forgotten when the tab closes.
const ALLOWED_ORIGINS = ["https://fliqp.qemvix.xyz", "https://qemvix.github.io"];
const MAX_FAILED_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;
// Server-side backstop. The browser normally forgets the token before this.
const SESSION_MS = 24 * 60 * 60 * 1000;
// Every call to Supabase must answer within this time, so the page never waits forever.
const TIMEOUT_MS = 7000;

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

// SUPABASE_SECRET_KEYS may be an object of named keys, an array, or a plain string.
function pickKey(raw: unknown): string {
  if (typeof raw === "string") return raw;
  if (Array.isArray(raw)) {
    for (const item of raw) {
      const key = pickKey(item);
      if (key) return key;
    }
    return "";
  }
  if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    if (typeof obj.default === "string") return obj.default;
    for (const value of Object.values(obj)) {
      const key = pickKey(value);
      if (key) return key;
    }
  }
  return "";
}

function serviceKey(): string {
  const list = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (list) {
    try {
      const key = pickKey(JSON.parse(list));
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

function describe(err: unknown): string {
  const e = err as Error;
  if (e?.name === "TimeoutError") return `no answer after ${TIMEOUT_MS / 1000}s`;
  return e?.message || String(err);
}

async function call(url: string, init: RequestInit): Promise<Response> {
  return await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
}

async function handle(req: Request, origin: string | null, base: string, key: string, adminPassword: string): Promise<Response> {
  // Only a signed-in account can unlock admin. The password alone is not enough.
  const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!jwt) return json({ error: "sign_in_required" }, 401, origin);

  let userRes: Response;
  try {
    userRes = await call(`${base}/auth/v1/user`, {
      headers: { apikey: key, Authorization: `Bearer ${jwt}` },
    });
  } catch (err) {
    return json({ error: "server_error", step: "verify_user", detail: describe(err) }, 500, origin);
  }
  if (userRes.status === 401 || userRes.status === 403) return json({ error: "sign_in_required" }, 401, origin);
  if (!userRes.ok) {
    const text = await userRes.text().catch(() => "");
    return json({ error: "server_error", step: "verify_user", detail: `HTTP ${userRes.status}: ${text.slice(0, 160)}` }, 500, origin);
  }
  const user = await userRes.json().catch(() => null);
  const userId = user?.id;
  if (typeof userId !== "string" || !userId) {
    return json({ error: "server_error", step: "verify_user", detail: "No account id in the reply" }, 500, origin);
  }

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

  const countFailed = async (extra: string): Promise<number> => {
    const url = `${base}/rest/v1/admin_unlock_attempts?select=id&succeeded=eq.false&attempted_at=gte.${encodeURIComponent(since)}${extra}`;
    const res = await call(url, {
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        Prefer: "count=exact",
        Range: "0-0",
      },
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`HTTP ${res.status}: ${text.slice(0, 160)}`);
    }
    const range = res.headers.get("content-range") ?? "";
    const total = Number(range.split("/")[1]);
    return Number.isFinite(total) ? total : 0;
  };

  let byUser = 0;
  let byIp = 0;
  try {
    const checks: Promise<number>[] = [countFailed(`&user_id=eq.${encodeURIComponent(userId)}`)];
    if (ip) checks.push(countFailed(`&ip=eq.${encodeURIComponent(ip)}`));
    [byUser, byIp] = await Promise.all([checks[0], checks[1] ?? Promise.resolve(0)]);
  } catch (err) {
    return json({ error: "server_error", step: "count_attempts", detail: describe(err) }, 500, origin);
  }
  if (byUser >= MAX_FAILED_ATTEMPTS || byIp >= MAX_FAILED_ATTEMPTS) {
    return json({ error: "too_many_attempts", retry_after_minutes: 15 }, 429, origin);
  }

  const [given, expected] = await Promise.all([sha256Hex(password), sha256Hex(adminPassword)]);
  const ok = constantTimeEqual(given, expected);

  const insertRow = async (table: string, row: Record<string, unknown>): Promise<string | null> => {
    const res = await call(`${base}/rest/v1/${table}`, {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify(row),
    });
    if (res.ok) return null;
    const text = await res.text().catch(() => "");
    return `HTTP ${res.status}: ${text.slice(0, 160)}`;
  };

  let logError: string | null = null;
  try {
    logError = await insertRow("admin_unlock_attempts", { user_id: userId, ip, succeeded: ok });
  } catch (err) {
    logError = describe(err);
  }
  if (logError) return json({ error: "server_error", step: "log_attempt", detail: logError }, 500, origin);

  if (!ok) return json({ error: "wrong_password" }, 403, origin);

  const token = randomToken();
  const expiresAt = new Date(Date.now() + SESSION_MS).toISOString();
  let sessionError: string | null = null;
  try {
    sessionError = await insertRow("admin_sessions", {
      user_id: userId,
      token_hash: await sha256Hex(token),
      expires_at: expiresAt,
    });
  } catch (err) {
    sessionError = describe(err);
  }
  if (sessionError) return json({ error: "server_error", step: "save_session", detail: sessionError }, 500, origin);

  return json({ token, expires_at: expiresAt }, 200, origin);
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");

  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders(origin) });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405, origin);

  const adminPassword = Deno.env.get("ADMIN_PASSWORD");
  if (!adminPassword) return json({ error: "not_configured", detail: "ADMIN_PASSWORD is missing" }, 500, origin);

  const base = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/+$/, "");
  const key = serviceKey();
  if (!base) return json({ error: "not_configured", detail: "SUPABASE_URL is missing" }, 500, origin);
  if (!key) return json({ error: "not_configured", detail: "No server key is set" }, 500, origin);

  try {
    return await handle(req, origin, base, key, adminPassword);
  } catch (err) {
    return json({ error: "server_error", step: "unexpected", detail: describe(err) }, 500, origin);
  }
});
