import { NextResponse, type NextRequest } from "next/server";
import { pushReady, sendPush } from "@/lib/server/push";
import { verifiedSupabaseSession } from "@/lib/server/supabase-auth";

/** Sends a single notification to the calling device, to verify the setup. */
export async function POST(req: NextRequest) {
  const session = await verifiedSupabaseSession(req);
  if (!session) {
    return NextResponse.json({ error: "Sign in to send a test notification." }, { status: 401 });
  }
  if (!pushReady()) {
    return NextResponse.json({ error: "Push is not configured on the server." }, { status: 503 });
  }

  const body = (await req.json().catch(() => null)) as { endpoint?: unknown } | null;
  const endpoint = body?.endpoint;
  if (typeof endpoint !== "string" || !endpoint) {
    return NextResponse.json({ error: "Invalid subscription." }, { status: 400 });
  }

  const { data: target, error } = await session.sb
    .from("push_subscriptions")
    .select("endpoint, p256dh, auth")
    .eq("user_id", session.user.id)
    .eq("endpoint", endpoint)
    .maybeSingle();
  if (error) {
    return NextResponse.json({ error: "Could not look up this device's subscription." }, { status: 502 });
  }
  if (!target) {
    return NextResponse.json({ error: "This device is not subscribed for your account." }, { status: 404 });
  }

  const result = await sendPush(
    target,
    {
      title: "Ember works 🔥",
      body: "Notifications are live. You'll get your daily summary and event reminders here.",
      url: "/",
      tag: "ember-test",
    },
  );

  if (result === "sent") return NextResponse.json({ ok: true });
  return NextResponse.json(
    { error: result === "gone" ? "This subscription expired — turn notifications off and on again." : "Push delivery failed." },
    { status: 502 },
  );
}
