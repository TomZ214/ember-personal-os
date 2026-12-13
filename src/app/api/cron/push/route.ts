import { NextResponse, type NextRequest } from "next/server";
import { createHash, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { pushReady, sendPush } from "@/lib/server/push";
import { dayNumber, planNotifications } from "@/lib/server/reminders";
import { DEFAULT_NOTIFICATIONS, type EventItem, type NotificationSettings, type Task } from "@/lib/types";

/**
 * The scheduled job behind push notifications. Netlify calls this every 2
 * minutes; it decides — per user, in their own timezone — what is worth a ping:
 *
 *   • a daily summary at their chosen hour (skipped when nothing is due)
 *   • a task reminder, at each task's chosen offset before its due time
 *   • an event reminder, at each event's chosen offset before it starts
 *
 * Matching is CATCH-UP, not a fixed window: a reminder fires on the first run
 * at or after its fire moment (up to a short grace past the due time), so a
 * skipped or delayed run can still deliver. `push_log` reserves each device's
 * delivery before the request so parallel runs share the same send decision.
 */

export const maxDuration = 60;

interface SubRow {
  endpoint: string;
  user_id: string;
  p256dh: string;
  auth: string;
  tz: string;
}

interface StateRow {
  user_id: string;
  tasks?: Task[];
  events?: EventItem[];
  notifications?: NotificationSettings;
}

function admin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  );
}

/** today's date, clock-minutes, and an absolute wall-clock minute scalar, in a tz */
function localNow(tz: string, userId: string): { date: string; minutes: number; scalar: number } {
  const formatter = (timeZone: string) => new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });
  let clock;
  try {
    clock = formatter(tz);
  } catch {
    console.warn("[push] invalid timezone, using UTC", userId.slice(0, 8));
    clock = formatter("UTC");
  }
  const parts = Object.fromEntries(clock.formatToParts(new Date()).map((p) => [p.type, p.value]));
  const date = `${parts.year}-${parts.month}-${parts.day}`;
  const minutes = Number(parts.hour) * 60 + Number(parts.minute);
  return { date, minutes, scalar: dayNumber(date) * 1440 + minutes };
}

function logFailures(failedIds: string[]) {
  if (failedIds.length) console.error("[push] user processing failed", failedIds.length, failedIds.join(", "));
}

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const given = req.headers.get("authorization")?.replace("Bearer ", "") ?? req.nextUrl.searchParams.get("key");
  if (!secret || given !== secret) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!pushReady() || !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "push not configured" }, { status: 503 });
  }

  const sb = admin();

  const byUser = new Map<string, SubRow[]>();
  const pageSize = 1000;
  let lastEndpoint: string | undefined;
  for (;;) {
    // keyset pagination: rows added or removed during the run cannot shift later pages
    const ordered = sb
      .from("push_subscriptions")
      .select("endpoint, user_id, p256dh, auth, tz")
      .order("endpoint");
    const page = lastEndpoint === undefined ? ordered : ordered.gt("endpoint", lastEndpoint);
    const { data: subs, error } = await page.limit(pageSize);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!subs?.length) break;
    for (const sub of subs) {
      const devices = byUser.get(sub.user_id);
      if (devices) devices.push(sub);
      else byUser.set(sub.user_id, [sub]);
    }
    if (subs.length < pageSize) break;
    lastEndpoint = subs[subs.length - 1].endpoint;
  }
  if (!byUser.size) return NextResponse.json({ users: 0, sent: 0, failed: 0 });

  let sent = 0;
  const failedIds: string[] = [];
  let writeFailures = 0;

  async function deliver(state: StateRow, devices: SubRow[]) {
    const userId = state.user_id;
    const prefs = { ...DEFAULT_NOTIFICATIONS, ...state.notifications };
    // devices without a stored zone keep the old default; only a broken zone falls back to UTC
    const now = localNow(devices[0].tz || "Europe/Berlin", userId);
    const pending = planNotifications(state, prefs, now);

    for (const item of pending) {
      const payload = { title: item.title, body: item.body, url: item.url, tag: item.tag };
      for (const d of devices) {
        // Keep the existing ledger key for this occurrence and subscription.
        const key = "delivery-" + createHash("sha256").update(JSON.stringify([item.key, d.endpoint])).digest("hex");
        const claimId = randomUUID();
        const { data: claimed, error: claimErr } = await sb.rpc("claim_push_delivery", {
          p_user_id: userId,
          p_notification_key: item.key,
          p_delivery_key: key,
          p_claim_id: claimId,
        });
        if (claimErr) {
          console.error("[push] claim failed", claimErr.code);
          return NextResponse.json({ error: "push ledger unavailable", sent, failed: failedIds.length }, { status: 500 });
        }
        if (!claimed) continue;

        const result = await sendPush(d, payload);
        // A lost response may follow acceptance. Keep the durable claim in
        // that case, even if it means missing a reminder when delivery is unclear.
        if (result === "unknown") continue;
        if (result === "gone") {
          const { error } = await sb.from("push_subscriptions").delete().eq("user_id", userId).eq("endpoint", d.endpoint);
          if (error) writeFailures++;
        }

        if (result === "sent") sent++;
        const ledger = sb.from("push_log");
        // The claim already set sent_at. On success this only records the
        // actual send time and clears the claim ID; a write failure is safe.
        const finish = result === "sent"
          ? ledger.update({ sent_at: new Date().toISOString(), claim_id: null, claim_until: null })
          : ledger.delete();
        const { error } = await finish.eq("user_id", userId).eq("key", key).eq("claim_id", claimId);
        if (error) {
          console.error("[push] could not finish delivery claim", error.code);
          writeFailures++;
        }
      }
    }
  }

  const userIds = [...byUser.keys()];
  const batchSize = 100;
  for (let i = 0; i < userIds.length; i += batchSize) {
    const { data: states, error } = await sb
      .from("os_state")
      .select("user_id, tasks:data->tasks, events:data->events, notifications:data->settings->notifications")
      .in("user_id", userIds.slice(i, i + batchSize))
      .overrideTypes<StateRow[], { merge: false }>();
    if (error) {
      logFailures(failedIds);
      return NextResponse.json({ error: "could not load reminder states", sent, failed: failedIds.length }, { status: 500 });
    }

    for (const state of states ?? []) {
      const devices = byUser.get(state.user_id);
      if (!devices) continue;
      try {
        const failure = await deliver(state, devices);
        if (failure) {
          logFailures(failedIds);
          return failure;
        }
      } catch {
        failedIds.push(state.user_id.slice(0, 8));
      }
    }
  }

  const failed = failedIds.length;
  logFailures(failedIds);

  // Keep claims for the full reminder window (up to one day plus grace).
  // claim_until is only used here for rows left by the previous cron.
  const cutoff = new Date(Date.now() - 3 * 86_400_000).toISOString();
  await sb.from("push_log").delete().or(`sent_at.lt.${cutoff},claim_until.lt.${cutoff}`);

  if (writeFailures) {
    return NextResponse.json({ error: "push records could not be updated", users: byUser.size, sent, failed }, { status: 500 });
  }
  return NextResponse.json({ users: byUser.size, sent, failed });
}
