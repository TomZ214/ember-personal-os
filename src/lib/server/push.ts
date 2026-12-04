import { setVapidDetails, sendNotification } from "web-push";

/** Server-side Web Push. Keys live in env and never reach the browser. */

export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

export function pushReady(): boolean {
  return !!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && !!process.env.VAPID_PRIVATE_KEY;
}

let configured = false;
function configure() {
  if (configured) return;
  setVapidDetails(
    process.env.VAPID_SUBJECT || "mailto:noreply@ember.app",
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!,
  );
  configured = true;
}

/**
 * Deliver one notification.
 * Returns "gone" when the subscription is dead (browser uninstalled / cleared),
 * so the caller can prune it instead of retrying forever.
 * Returns "unknown" when the request may have been accepted without a response.
 */
const NOT_CONNECTED = new Set(["ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED", "EHOSTUNREACH", "ENETUNREACH"]);

export async function sendPush(
  target: PushTarget,
  payload: PushPayload,
): Promise<"sent" | "gone" | "failed" | "unknown"> {
  if (typeof target.endpoint !== "string" || !URL.canParse(target.endpoint)) return "failed";
  const endpoint = new URL(target.endpoint);
  if (endpoint.protocol !== "https:" || endpoint.port ||
      endpoint.username || endpoint.password || endpoint.hash) return "failed";
  const host = endpoint.hostname;
  if (
    host !== "fcm.googleapis.com" &&
    host !== "updates.push.services.mozilla.com" &&
    !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:push\.apple\.com|notify\.windows\.com)$/.test(host)
  ) return "failed";

  try {
    configure();
  } catch {
    console.error("[push] could not configure VAPID");
    return "failed";
  }

  try {
    await sendNotification(
      { endpoint: endpoint.href, keys: { p256dh: target.p256dh, auth: target.auth } },
      JSON.stringify(payload),
      { TTL: 3600, timeout: 10_000 },
    );
    return "sent";
  } catch (e) {
    const { statusCode: status, code } = (e ?? {}) as { statusCode?: number; code?: string };
    if (status === 404 || status === 410) return "gone";
    console.error("[push] send failed", status ?? code);
    if (status !== undefined) return "failed";
    // The connection never reached the push service, so nothing was delivered
    // and a later run may retry. Anything else (timeout, reset) is unclear.
    if (code && NOT_CONNECTED.has(code)) return "failed";
    // makes a reminder that was skipped on purpose visible in the logs
    console.error("[push] outcome unknown, keeping claim", code ?? "no code");
    return "unknown";
  }
}
