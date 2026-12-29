import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { supabaseAuthMode, verifiedSupabaseSession } from "./supabase-auth";

const LIMIT = 10;
const WINDOW_SECONDS = 60;

// One service client per server instance, rebuilt only if the env changes.
let limiter: { url: string; key: string; client: SupabaseClient } | null = null;
function limiterClient(url: string, key: string): SupabaseClient {
  if (limiter?.url !== url || limiter.key !== key) {
    limiter = { url, key, client: createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) };
  }
  return limiter.client;
}

const notConfigured = () => NextResponse.json(
  { error: "auth_not_configured", message: "AI sign-in is not configured on the server." },
  { status: 503 },
);

function aiAccessSettings() {
  const mode = supabaseAuthMode();
  // Without Supabase the routes stay open only in local development. In
  // production a forgotten env var must not open them to everyone.
  return {
    mode,
    local: mode === "disabled" && process.env.NODE_ENV !== "production",
    key: mode === "configured" ? process.env.SUPABASE_SERVICE_ROLE_KEY : undefined,
  };
}

export function aiAccessConfigured(): boolean {
  const { local, key } = aiAccessSettings();
  return local || !!key;
}

export async function checkAiAccess(req: Request): Promise<Response | null> {
  const { mode, local, key } = aiAccessSettings();
  if (local) return null;
  if (mode !== "configured") return notConfigured();

  const session = await verifiedSupabaseSession(req);
  if (!session) {
    return NextResponse.json({ error: "unauthorized", message: "Sign in to use AI." }, { status: 401 });
  }

  // Without the service key the global limit cannot run at all. That is a
  // lasting setup error, not a brief outage, so say so (and stay closed).
  if (!key) {
    console.error("[ai] SUPABASE_SERVICE_ROLE_KEY is missing; the AI rate limit cannot run");
    return notConfigured();
  }

  try {
    const { data, error } = await limiterClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key)
      .rpc("consume_ai_request", {
        p_user: session.user.id,
        p_limit: LIMIT,
        p_window_seconds: WINDOW_SECONDS,
      })
      .single<{ allowed: boolean; window_end: string }>();
    const windowEnd = data ? Date.parse(data.window_end) : NaN;
    if (error || !data || !Number.isFinite(windowEnd) || typeof data.allowed !== "boolean") {
      console.error("[ai] rate limit check failed:", error?.message ?? "unexpected response");
    } else if (data.allowed) {
      return null;
    } else {
      return NextResponse.json(
        { error: "rate_limited", message: "Too many AI requests. Try again shortly." },
        {
          status: 429,
          headers: { "Retry-After": String(Math.max(1, Math.ceil((windowEnd - Date.now()) / 1000))) },
        },
      );
    }
  } catch (e) {
    console.error("[ai] rate limit check failed:", e instanceof Error ? e.message : String(e));
  }

  // Fail closed: a per-instance fallback would let requests bypass the global quota.
  return NextResponse.json(
    { error: "rate_limit_unavailable", message: "AI is temporarily unavailable. Try again shortly." },
    { status: 503 },
  );
}
