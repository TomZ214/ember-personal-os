import "server-only";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { supabaseAuthMode, verifiedSupabaseSession } from "./supabase-auth";

const LIMIT = 10;
const WINDOW_SECONDS = 60;

export async function checkAiAccess(req: Request): Promise<Response | null> {
  const mode = supabaseAuthMode();
  if (mode === "disabled") return null;
  if (mode === "misconfigured") {
    return NextResponse.json(
      { error: "auth_not_configured", message: "AI sign-in is not configured on the server." },
      { status: 503 },
    );
  }

  const session = await verifiedSupabaseSession(req);
  if (!session) {
    return NextResponse.json({ error: "unauthorized", message: "Sign in to use AI." }, { status: 401 });
  }

  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (key) {
    try {
      const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await sb.rpc("consume_ai_request", {
        p_user: session.user.id,
        p_limit: LIMIT,
        p_window_seconds: WINDOW_SECONDS,
      }).single<{ allowed: boolean; window_end: string }>();
      if (!error && data) {
        const windowEnd = Date.parse(data.window_end);
        if (Number.isFinite(windowEnd)) {
          if (data.allowed === true) return null;
          if (data.allowed === false) {
            return NextResponse.json(
              { error: "rate_limited", message: "Too many AI requests. Try again shortly." },
              {
                status: 429,
                headers: { "Retry-After": String(Math.max(1, Math.ceil((windowEnd - Date.now()) / 1000))) },
              },
            );
          }
        }
      }
    } catch {
      // A client or transport failure uses the same response as an RPC error.
    }
  }

  // Fail closed: a per-instance fallback would let requests bypass the global quota.
  return NextResponse.json(
    { error: "rate_limit_unavailable", message: "AI is temporarily unavailable. Try again shortly." },
    { status: 503 },
  );
}
