import "server-only";
import { createClient } from "@supabase/supabase-js";

export function supabaseAuthMode() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (url && key) return "configured";
  return url || key || process.env.SUPABASE_SERVICE_ROLE_KEY ? "misconfigured" : "disabled";
}

export async function verifiedSupabaseSession(req: Request) {
  const token = /^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization") ?? "")?.[1];
  if (!token || supabaseAuthMode() !== "configured") return null;

  try {
    const sb = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: `Bearer ${token}` } },
      },
    );
    const { data, error } = await sb.auth.getUser(token);
    return !error && data.user ? { sb, user: data.user } : null;
  } catch {
    return null;
  }
}
