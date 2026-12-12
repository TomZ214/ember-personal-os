"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { VAULT_STORAGE_KEY } from "./crypto";
import { useEmber, type CloudData } from "./store";
import type { RepeatRule } from "./types";

/**
 * Cloud sync via Supabase — optional, env-gated like every integration.
 * One row per user in `os_state` (JSONB snapshot of the syncable slices),
 * guarded by row-level security (user_id = auth.uid()), with Supabase
 * Realtime pushing changes to other signed-in devices instantly.
 *
 * Deliberately NOT synced: OAuth/bank tokens (httpOnly cookies, per device),
 * file blobs (IndexedDB, can be large), bank cache (refetchable). The vault
 * travels as its existing AES-256 ciphertext — the cloud never sees
 * plaintext secrets.
 */

export const DEVICE_ID_KEY = "ember-device-id";
export const LAST_SYNC_KEY = "ember-cloud-last-sync";
export const SYNC_OWNER_KEY = "ember-cloud-owner";
export const SYNC_DIRTY_KEY = "ember-cloud-dirty";

export function cloudConfigured(): boolean {
  return !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
}

let client: Promise<SupabaseClient> | null = null;

/**
 * The Supabase client, loaded on first use. The library is ~200 KB of
 * JavaScript; start-up should not have to parse it before the first frame.
 * Everything that talks to the cloud is async anyway.
 */
export function supabase(): Promise<SupabaseClient | null> {
  if (!cloudConfigured()) return Promise.resolve(null);
  if (!client) {
    const loading = import("@supabase/supabase-js").then(({ createClient }) =>
      createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!),
    );
    // a chunk that failed to load (offline) must not poison every later attempt
    loading.catch(() => {
      if (client === loading) client = null;
    });
    client = loading;
  }
  return client;
}

export function deviceId(): string {
  let id = localStorage.getItem(DEVICE_ID_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(DEVICE_ID_KEY, id);
  }
  return id;
}

/** current syncable snapshot of this device */
export function collectCloudData(): CloudData {
  return storeSnapshot(useEmber.getState(), localStorage.getItem(VAULT_STORAGE_KEY));
}

function storeSnapshot(s: ReturnType<typeof useEmber.getState>, vaultBlob: string | null): CloudData {
  return {
    tasks: s.tasks,
    events: s.events,
    folders: s.folders,
    notes: s.notes,
    habits: s.habits,
    goals: s.goals,
    txns: s.txns,
    subs: s.subs,
    mails: s.mails,
    alarms: s.alarms,
    nutrition: s.nutrition,
    pet: s.pet,
    learn: s.learn,
    settings: s.settings,
    completionLog: s.completionLog,
    vaultBlob,
  };
}

export function emptyCloudData(): CloudData {
  return storeSnapshot(useEmber.getInitialState(), null);
}

/** Detect local data even for installations predating the account marker. */
export function hasLocalCloudData(): boolean {
  const { pet, ...local } = collectCloudData();
  const { pet: initialPet, ...initial } = emptyCloudData();
  const petContent = (p: typeof pet) => p && ({
    ...p, lastSeen: 0, updatedAt: 0, adoptedAt: 0,
  });
  return JSON.stringify(local) !== JSON.stringify(initial) ||
    JSON.stringify(petContent(pet)) !== JSON.stringify(petContent(initialPet));
}

/** apply a remote snapshot to this device */
export function applyCloudData(data: CloudData) {
  useEmber.getState().applyCloudState(data);
  if (data.vaultBlob) localStorage.setItem(VAULT_STORAGE_KEY, data.vaultBlob);
  else if (data.vaultBlob === null) localStorage.removeItem(VAULT_STORAGE_KEY);
}

export interface CloudRow {
  user_id: string;
  device_id: string;
  data: CloudData;
  updated_at: string;
}

export async function pushCloud(
  userId: string, data: CloudData, previous: string | null, isCurrent: () => boolean,
  expectedOwner: string | null = userId,
): Promise<string | null> {
  const sb = await supabase();
  if (!sb) throw new Error("cloud not configured");
  if (!isCurrent() || localStorage.getItem(SYNC_OWNER_KEY) !== expectedOwner) return null;

  // A different device may write between the pull and this request.
  const updated_at = new Date(Math.max(Date.now(), previous ? Date.parse(previous) + 1 : 0)).toISOString();
  const row = { user_id: userId, device_id: deviceId(), data, updated_at };
  if (previous === null) {
    const { error } = await sb.from("os_state").insert(row);
    if (error?.code === "23505") return null;
    if (error) throw new Error(error.message);
  } else {
    const { data: updated, error } = await sb.from("os_state").update(row)
      .eq("user_id", userId).eq("updated_at", previous).select("updated_at").maybeSingle();
    if (error) throw new Error(error.message);
    if (!updated) return null;
  }
  return updated_at;
}

export async function pullCloud(userId: string): Promise<CloudRow | null> {
  const sb = await supabase();
  if (!sb) throw new Error("cloud not configured");
  const { data, error } = await sb
    .from("os_state")
    .select("user_id, device_id, data, updated_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as CloudRow | null) ?? null;
}

/* ---------------- family quick-add ---------------- */

export interface ShareLink {
  token: string;
  label: string;
  created_at: string;
}

export async function listShareLinks(): Promise<ShareLink[]> {
  const sb = await supabase();
  if (!sb) throw new Error("cloud not configured");
  const { data, error } = await sb
    .from("share_links")
    .select("token, label, created_at")
    .order("created_at");
  if (error) throw new Error(error.message);
  return (data as ShareLink[]) ?? [];
}

export async function createShareLink(userId: string, label: string): Promise<ShareLink> {
  const sb = await supabase();
  if (!sb) throw new Error("cloud not configured");
  const { data, error } = await sb
    .from("share_links")
    .insert({ user_id: userId, label })
    .select("token, label, created_at")
    .single();
  if (error) throw new Error(error.message);
  return data as ShareLink;
}

export async function deleteShareLink(token: string): Promise<void> {
  const sb = await supabase();
  if (!sb) throw new Error("cloud not configured");
  const { error } = await sb.from("share_links").delete().eq("token", token);
  if (error) throw new Error(error.message);
}

export interface InboxTask {
  id: string;
  title: string;
  notes: string | null;
  sender: string | null;
  priority: string | null;
  due: string | null;
  time: string | null;
  recurrence: string | null;
  repeat: RepeatRule | null;
}

export async function readInboxTasks(userId: string): Promise<InboxTask[]> {
  const sb = await supabase();
  if (!sb) throw new Error("cloud not configured");
  const pageSize = 1000;
  const pending: InboxTask[] = [];
  let lastId: string | undefined;
  for (;;) {
    const query = sb
      .from("task_inbox")
      .select("id, title, notes, sender, priority, due, time, recurrence, repeat")
      .eq("user_id", userId)
      .order("id");
    // Other devices can delete earlier rows while we page through the inbox.
    if (lastId) query.gt("id", lastId);
    const { data, error } = await query.range(0, pageSize - 1);
    if (error) throw new Error(error.message);
    const page = (data as InboxTask[]) ?? [];
    if (page.length === 0) return pending;
    pending.push(...page);
    lastId = page[page.length - 1].id;
  }
}

export async function acknowledgeInboxTasks(userId: string, ids: string[], isCurrent: () => boolean): Promise<void> {
  const sb = await supabase();
  if (!sb) throw new Error("cloud not configured");
  const batchSize = 100; // UUIDs are sent in the URL.
  for (let offset = 0; offset < ids.length; offset += batchSize) {
    if (!isCurrent()) return;
    const batch = ids.slice(offset, offset + batchSize);
    const { error } = await sb.from("task_inbox").delete().eq("user_id", userId).in("id", batch);
    if (error) throw new Error(error.message);
  }
}

/**
 * Push the completion status of family-submitted tasks back to shared_tasks,
 * so the sender's /add/<token> page shows whether they were done. Idempotent:
 * we fetch current statuses and only write the ones that changed.
 */
export async function reconcileSharedTasks(
  userId: string,
  tasks: { sharedId?: string; status: string; completedAt?: string }[],
): Promise<void> {
  const sb = await supabase();
  if (!sb) return;
  const mine = tasks.filter((t) => t.sharedId);
  if (mine.length === 0) return;

  const { data, error } = await sb
    .from("shared_tasks")
    .select("id, status")
    .eq("user_id", userId);
  if (error) return; // table may not exist yet (family.sql not run)
  const remote = new Map((data as { id: string; status: string }[]).map((r) => [r.id, r.status]));

  for (const t of mine) {
    const want = t.status === "done" ? "done" : "open";
    if (remote.get(t.sharedId!) === want) continue;
    if (!remote.has(t.sharedId!)) continue; // no record to update (older task)
    await sb
      .from("shared_tasks")
      .update({ status: want, done_at: want === "done" ? t.completedAt ?? new Date().toISOString() : null })
      .eq("id", t.sharedId!);
  }
}

export interface SharedTaskView {
  title: string;
  status: string;
  sender: string | null;
  created_at: string;
  done_at: string | null;
}

/** family member reads back the tasks they submitted through a link + status */
export async function listSharedTasks(token: string): Promise<SharedTaskView[]> {
  const sb = await supabase();
  if (!sb) throw new Error("cloud not configured");
  const { data, error } = await sb.rpc("inbox_list_tasks", { share_token: token });
  if (error) throw new Error(error.message);
  return (data as SharedTaskView[]) ?? [];
}
