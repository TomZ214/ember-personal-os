import "server-only";
import { NextResponse } from "next/server";
import { supabaseAuthMode, verifiedSupabaseSession } from "./supabase-auth";

const LIMIT = 10;
const WINDOW_MS = 60_000;
// Best-effort in serverless: warm instances share this only within their own process.
const requests = new Map<string, { count: number; expires: number }>();
let nextCleanup = 0;

export async function checkAiAccess(req: Request): Promise<Response | null> {
  const mode = supabaseAuthMode();
  if (mode === "disabled" && process.env.NODE_ENV !== "production") return null;
  if (mode !== "configured") {
    return NextResponse.json(
      { error: "auth_not_configured", message: "AI sign-in is not configured on the server." },
      { status: 503 },
    );
  }

  const session = await verifiedSupabaseSession(req);
  if (!session) {
    return NextResponse.json({ error: "unauthorized", message: "Sign in to use AI." }, { status: 401 });
  }

  const now = Date.now();
  if (now >= nextCleanup) {
    for (const [id, entry] of requests) {
      if (entry.expires <= now) requests.delete(id);
    }
    nextCleanup = now + WINDOW_MS;
  }
  const id = session.user.id;
  const entry = requests.get(id);
  if (!entry || entry.expires <= now) {
    requests.set(id, { count: 1, expires: now + WINDOW_MS });
  } else if (entry.count >= LIMIT) {
    return NextResponse.json(
      { error: "rate_limited", message: "Too many AI requests. Try again shortly." },
      { status: 429, headers: { "Retry-After": String(Math.ceil((entry.expires - now) / 1000)) } },
    );
  } else {
    entry.count++;
  }
  return null;
}
