"use client";

import { supabase } from "./cloud";
import type { Translator } from "./i18n";

/** JSON headers plus the signed-in user's token, which the AI routes require */
export async function authenticatedJsonHeaders(): Promise<Record<string, string>> {
  const sb = await supabase();
  const token = (await sb?.auth.getSession())?.data.session?.access_token;
  return {
    "Content-Type": "application/json",
    ...(token && { Authorization: `Bearer ${token}` }),
  };
}

/** what to tell the user when an AI route says no, in their language */
export function aiErrorText(body: { error?: unknown } | null | undefined, t: Translator, fallback: string): string {
  switch (body?.error) {
    case "unauthorized":
      return t("ai.signIn");
    case "rate_limited":
      return t("ai.rateLimited");
    case "auth_not_configured":
      return t("ai.notConfigured");
    case "rate_limit_unavailable":
      return t("ai.unavailable");
    default:
      return typeof body?.error === "string" && body.error ? body.error : fallback;
  }
}
