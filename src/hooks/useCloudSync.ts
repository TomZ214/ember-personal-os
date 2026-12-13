"use client";

import { useEffect } from "react";
import { create } from "zustand";
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import {
  acknowledgeInboxTasks, applyCloudData, cloudConfigured, collectCloudData, deviceId,
  emptyCloudData, hasLocalCloudData, LAST_SYNC_KEY, pullCloud, pushCloud, readInboxTasks,
  reconcileSharedTasks, supabase, SYNC_DIRTY_KEY, SYNC_OWNER_KEY, type CloudRow,
} from "@/lib/cloud";
import { useEmber, type CloudData } from "@/lib/store";
import { sanitizeRepeatRule } from "@/lib/recurrence";
import { cleanCloudImports, equal, mergeCloudData } from "@/lib/cloudMerge";
import { subscribeToVaultWrites } from "@/lib/crypto";
import { refreshPushSubscription } from "@/lib/push";
import { toast } from "@/components/ui/toast";

/**
 * Device↔cloud sync engine (Supabase, optional).
 *
 *   local change ──debounce──▶ push (conditional write to own row)
 *   other device's push ──realtime──▶ applied here instantly
 *   sign-in / manual sync ──▶ pull and merge pending changes
 *
 * `<CloudSyncEngine/>` mounts the machinery exactly once (in the Shell);
 * everything else reads `useCloudStatus()` and calls the exported actions.
 */

interface CloudStatus {
  configured: boolean;
  authLoading: boolean;
  signedIn: boolean;
  email: string | null;
  syncing: boolean;
  error: string | null;
  lastSync: string | null;
  accountChoice: {
    kind: "foreign-local-data";
    previousAccountId: string | null;
    accountId: string;
    hasCloudData: boolean;
    canMerge: boolean;
  } | null;
}

export const useCloudStatus = create<CloudStatus>(() => ({
  configured: false,
  authLoading: false,
  signedIn: false,
  email: null,
  syncing: false,
  error: null,
  lastSync: null,
  accountChoice: null,
}));

type AccountDecision = "keep" | "merge" | "fresh";

const set = useCloudStatus.setState;
let active: {
  uid: string;
  sync: () => Promise<void>;
  choose: (decision: AccountDecision) => Promise<void>;
} | null = null;

/* ---------------- actions ---------------- */

export async function cloudSignIn(email: string): Promise<string | null> {
  const sb = await supabase();
  if (!sb) return "Cloud sync is not configured";
  const { error } = await sb.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${window.location.origin}/settings/connections` },
  });
  return error ? error.message : null;
}

/**
 * Sign in with the 6-digit code from the same email as the magic link.
 * Needed on iOS home-screen apps: links open in Safari, whose sign-in the
 * standalone app can't see — a code typed inside the app works everywhere.
 */
export async function cloudVerifyCode(email: string, code: string): Promise<string | null> {
  const sb = await supabase();
  if (!sb) return "Cloud sync is not configured";
  const { error } = await sb.auth.verifyOtp({
    email: email.trim(),
    token: code.replace(/\s/g, ""),
    type: "email",
  });
  return error ? error.message : null;
}

export async function cloudSignOut(): Promise<void> {
  await (await supabase())?.auth.signOut();
  set({ lastSync: null });
}

export async function cloudSyncNow(): Promise<void> {
  await active?.sync();
}

export async function keepLocalData(): Promise<void> {
  await active?.choose("keep");
}

export async function mergeLocalData(): Promise<void> {
  await active?.choose("merge");
}

export async function startFresh(): Promise<void> {
  await active?.choose("fresh");
}

const INBOX_PRIORITIES = ["low", "medium", "high", "urgent"] as const;
const INBOX_RECURRENCES = ["none", "daily", "weekly", "monthly"] as const;
const INBOX_BATCH_SIZE = 200; // Stay below the store's receipt limit.

/** Persist the import and its receipt before acknowledging the inbox rows. */
async function drainInbox(uid: string, isCurrent: () => boolean): Promise<void> {
  let added = 0;
  try {
    const pending = await readInboxTasks(uid);
    if (!isCurrent()) return;
    const offered = new Set(pending.map((t) => t.id));
    const receipts = Object.entries(useEmber.getState().importedInboxIds);
    const stillOffered = receipts.filter(([id]) => offered.has(id));
    if (stillOffered.length !== receipts.length) {
      useEmber.setState({ importedInboxIds: Object.fromEntries(stillOffered) });
    }
    const { storage, name } = useEmber.persist.getOptions();
    if (!storage || !name) return;
    // Clear existing receipts first so imports cannot evict receipts for later batches.
    const { addTask, tasks, importedInboxIds } = useEmber.getState();
    const ordered = [
      ...pending.filter((t) => importedInboxIds[t.id]),
      ...pending.filter((t) => !importedInboxIds[t.id]),
    ];
    const imported = new Set([...Object.keys(importedInboxIds), ...tasks.map((t) => t.sharedId)]);
    for (let offset = 0; offset < ordered.length; offset += INBOX_BATCH_SIZE) {
      const batch = ordered.slice(offset, offset + INBOX_BATCH_SIZE);
      for (const t of batch) {
        const priority = INBOX_PRIORITIES.find((p) => p === t.priority) ?? "medium";
        const recurrence = INBOX_RECURRENCES.find((r) => r === t.recurrence) ?? "none";
        addTask({
          title: t.title,
          notes: [t.notes, t.sender ? `Von ${t.sender}` : null].filter(Boolean).join("\n") || undefined,
          tags: ["family"],
          priority,
          due: t.due ?? undefined,
          time: t.time ?? undefined,
          repeat: sanitizeRepeatRule(t.repeat),
          recurrence: t.repeat != null ? "none" : recurrence,
          sharedId: t.id,
        });
      }

      const stored = await storage.getItem(name);
      const ids = batch.map((t) => t.id);
      if (!ids.every((id) => stored?.state.importedInboxIds?.[id]) || !isCurrent()) break;
      await acknowledgeInboxTasks(uid, ids, isCurrent);
      if (!isCurrent()) return;
      const confirmed = new Set(ids);
      useEmber.setState((s) => ({
        importedInboxIds: Object.fromEntries(Object.entries(s.importedInboxIds).filter(([id]) => !confirmed.has(id))),
      }));
      added += batch.filter((t) => !imported.has(t.id)).length;
    }
  } catch {
    // Leave rows available for retry if the inbox or local storage failed.
  }
  if (added && isCurrent()) {
    toast(added === 1 ? "1 neue Aufgabe von der Familie" : `${added} neue Aufgaben von der Familie`);
  }
}

export function cloudItemCount(): number {
  const d = collectCloudData();
  return d.tasks.length + d.events.length + d.notes.length + d.habits.length +
    d.goals.length + d.txns.length + d.mails.length + (d.nutrition?.entries.length ?? 0);
}

/* ---------------- engine ---------------- */

export function CloudSyncEngine() {
  useEffect(() => {
    const configured = cloudConfigured();

    const boot = setTimeout(() => {
      set({ configured, authLoading: configured, lastSync: localStorage.getItem(LAST_SYNC_KEY) });
    }, 0);
    if (!configured) return () => clearTimeout(boot);

    const teardown = startEngine();
    return () => {
      clearTimeout(boot);
      teardown();
    };
  }, []);

  return null;
}

/** Subscribe to auth, realtime and local changes. */
function startEngine(): () => void {
  let stopSession: (() => void) | undefined;
  let scheduleUpload: (() => void) | undefined;
  let disposed = false;
  let applyingRemote = false;
  let revision = 0;
  let observed = collectCloudData();
  let baseline = localStorage.getItem(SYNC_DIRTY_KEY) ? undefined : observed;

  const dirty = () => revision !== 0 || !!localStorage.getItem(SYNC_DIRTY_KEY);
  const markDirty = () => {
    revision++;
    // Keep the in-memory dirty revision if storage is full.
    try { localStorage.setItem(SYNC_DIRTY_KEY, "1"); } catch { /* local storage unavailable */ }
  };
  const localChange = () => {
    if (applyingRemote) return;
    const next = collectCloudData();
    if (!Object.keys(next).some((key) => next[key as keyof CloudData] !== observed[key as keyof CloudData])) return;
    observed = next;
    markDirty();
    scheduleUpload?.();
  };
  const unsubStore = useEmber.subscribe(localChange);
  const unsubVault = subscribeToVaultWrites(localChange);

  function apply(data: CloudData) {
    applyingRemote = true;
    try {
      applyCloudData(data);
    } finally {
      observed = collectCloudData();
      applyingRemote = false;
    }
  }

  function startSync(sb: SupabaseClient, uid: string) {
    if (disposed || active?.uid === uid) return;
    stopSession?.();
    set({ accountChoice: null, lastSync: null, syncing: false, error: null });
    let ready = false;
    let lastSync: string | null = null;
    let newest: CloudRow | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let running: Promise<void> | null = null;
    let choosing = false;
    const isCurrent = () => !disposed && active === session;
    const canSync = () => isCurrent() && ready && localStorage.getItem(SYNC_OWNER_KEY) === uid;
    // Serialize snapshot pruning with acknowledgement for this account.
    let inboxDrain = Promise.resolve();
    const syncInbox = () => {
      inboxDrain = inboxDrain.then(() => {
        if (canSync()) return drainInbox(uid, canSync);
      });
      return inboxDrain;
    };
    const setError = (error: unknown) => {
      if (isCurrent()) set({ error: error instanceof Error ? error.message : String(error) });
    };
    const setLastSync = (at: string) => {
      lastSync = at;
      localStorage.setItem(LAST_SYNC_KEY, at);
      set({ lastSync: at });
    };
    const replaceSnapshot = (incoming: CloudData) => {
      const data = cleanCloudImports(incoming);
      apply(data);
      baseline = observed;
      revision = 0;
      if (data !== incoming) markDirty();
      else if (localStorage.getItem(SYNC_DIRTY_KEY)) localStorage.removeItem(SYNC_DIRTY_KEY);
    };
    const receive = (row: CloudRow) => {
      const incomingTime = Date.parse(row.updated_at);
      const lastTime = lastSync ? Date.parse(lastSync) : -Infinity;
      if (incomingTime < lastTime) return false;
      if (incomingTime === lastTime) {
        // Hydration can repair an already synced snapshot. Upload that repair
        // without reapplying an old snapshot over unrelated local changes.
        if (dirty() || cleanCloudImports(row.data) === row.data) return false;
        const local = cleanCloudImports(observed);
        if (local !== observed) apply(local);
        markDirty();
        return true;
      }
      if (dirty()) {
        apply(mergeCloudData(collectCloudData(), row.data, baseline));
        // An in-flight upload only covers the snapshot it captured.
        revision++;
        baseline = { ...baseline, ...row.data };
      } else {
        replaceSnapshot(row.data);
      }
      setLastSync(row.updated_at);
      return true;
    };
    const schedule = () => {
      if (!canSync()) return;
      clearTimeout(timer);
      timer = setTimeout(() => { void sync(false); }, 2500);
    };

    async function upload(remote: CloudRow | null) {
      const version = revision;
      const snapshot = collectCloudData();
      const at = await pushCloud(uid, snapshot, remote?.updated_at ?? null, canSync);
      if (!canSync()) return;
      if (!at) {
        schedule();
        return;
      }
      if (!lastSync || Date.parse(at) >= Date.parse(lastSync)) {
        setLastSync(at);
        baseline = snapshot;
        if (revision === version) {
          revision = 0;
          localStorage.removeItem(SYNC_DIRTY_KEY);
        }
      }
      set({ error: null });
      if (dirty()) schedule();
      void reconcileSharedTasks(uid, snapshot.tasks).catch(() => {});
    }

    async function sync(manual: boolean) {
      if (!canSync()) {
        if (manual && isCurrent() && !useCloudStatus.getState().accountChoice) await initialize();
        return;
      }
      if (running) {
        if (!manual) schedule();
        return running;
      }
      clearTimeout(timer);
      if (manual) set({ syncing: true, error: null });
      running = (async () => {
        try {
          const remote = await pullCloud(uid);
          if (!canSync()) return;
          if (remote) receive(remote);
          if (manual) await syncInbox();
          if (canSync() && (manual || dirty() || !remote)) await upload(remote);
        } catch (error) {
          setError(error);
        } finally {
          running = null;
          if (isCurrent() && manual) set({ syncing: false });
        }
      })();
      return running;
    }

    function askAccount(previousAccountId: string | null, hasCloudData: boolean) {
      set({ accountChoice: {
        kind: "foreign-local-data", previousAccountId, accountId: uid, hasCloudData,
        canMerge: previousAccountId === null && hasCloudData,
      } });
    }

    async function initialize(choice?: AccountDecision) {
      if (choosing || !isCurrent()) return;
      choosing = true;
      try {
        const pulled = await pullCloud(uid);
        if (!isCurrent()) return;
        const remote = newest && (!pulled || Date.parse(newest.updated_at) > Date.parse(pulled.updated_at))
          ? newest : pulled;
        // Silently retain legacy data only with no pending edits and a cloud
        // row at least as recent as the last sync. Otherwise ask before using
        // local data. A clean snapshot can still be replaced by the cloud.
        const legacySync = localStorage.getItem(LAST_SYNC_KEY);
        let owner = localStorage.getItem(SYNC_OWNER_KEY);
        if (choice === undefined && owner === null && !dirty() && legacySync !== null && remote &&
          Date.parse(remote.updated_at) >= Date.parse(legacySync)) {
          localStorage.setItem(SYNC_OWNER_KEY, uid);
          owner = uid;
        }
        const different = owner !== uid;
        // Recheck ownership and the cloud row after the asynchronous pull.
        if (choice === "merge" && (owner !== null || !remote)) {
          askAccount(owner, !!remote);
          return;
        }
        if (different && (
          (choice === undefined && (dirty() || (!remote && (owner !== null || hasLocalCloudData())))) ||
          (choice === "keep" && remote)
        )) {
          askAccount(owner, !!remote);
          return;
        }
        let adoptedAt: string | null = null;
        if (different) {
          if (choice === "keep" && !remote) {
            // Claim the empty cloud row before relabeling local data. If another
            // device filled it first, the foreign snapshot must stay separate.
            const version = revision;
            const snapshot = collectCloudData();
            adoptedAt = await pushCloud(uid, snapshot, null, isCurrent, owner);
            if (!isCurrent() || localStorage.getItem(SYNC_OWNER_KEY) !== owner) return;
            if (!adoptedAt) {
              askAccount(owner, true);
              return;
            }
            baseline = snapshot;
            if (revision === version) {
              revision = 0;
              localStorage.removeItem(SYNC_DIRTY_KEY);
            }
          } else if (choice !== "merge" && (remote || choice === "fresh")) {
            // An interrupted replacement must not leave the new data labeled as the old account.
            localStorage.removeItem(SYNC_OWNER_KEY);
            replaceSnapshot({ ...emptyCloudData(), ...remote?.data });
          }
          // Inbox rows belong to their recipient. Retained tasks still deduplicate by sharedId.
          if (owner !== null || remote || choice === "fresh") {
            useEmber.setState({ importedInboxIds: {} });
          }
          localStorage.removeItem(LAST_SYNC_KEY);
          localStorage.setItem(SYNC_OWNER_KEY, uid);
          if (adoptedAt) {
            setLastSync(adoptedAt);
            if (newest) receive(newest);
          } else if (choice === "merge" && remote) {
            // The legacy timestamp belongs to an unknown account. Always
            // reconcile against this row, using the existing local baseline.
            revision++;
            receive(remote);
          } else if (remote) {
            setLastSync(remote.updated_at);
          }
        } else {
          lastSync = localStorage.getItem(LAST_SYNC_KEY);
          set({ lastSync });
          if (remote) receive(remote);
        }

        ready = true;
        set({ accountChoice: null, error: null });
        if (choice === "merge" || (!remote && !adoptedAt)) {
          // Even an empty account must retry its first upload after a conflict.
          if (!remote) revision++;
          running = upload(remote);
          try { await running; } finally { running = null; }
        }
        if (canSync()) {
          if (dirty()) schedule();
          await syncInbox();
          if (canSync()) void refreshPushSubscription(uid).catch(() => {});
        }
      } catch (error) {
        setError(error);
      } finally {
        choosing = false;
      }
    }

    const session = {
      uid,
      sync: () => sync(true),
      choose: async (decision: AccountDecision) => {
        const choice = useCloudStatus.getState().accountChoice;
        if (choice?.accountId !== uid) return;
        if (decision === "keep" && choice.hasCloudData) return;
        if (decision === "merge" && !choice.canMerge) return;
        await initialize(decision);
      },
    };
    active = session;
    const channel: RealtimeChannel = sb.channel(`os_state_${uid}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "task_inbox", filter: `user_id=eq.${uid}` },
        () => { if (canSync()) void syncInbox(); },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "os_state", filter: `user_id=eq.${uid}` },
        (payload) => {
          const row = payload.new as CloudRow;
          if (!isCurrent() || !row?.data || row.device_id === deviceId()) return;
          if (!canSync()) {
            if (!newest || Date.parse(row.updated_at) > Date.parse(newest.updated_at)) newest = row;
            return;
          }
          try {
            const previous = observed;
            if (receive(row)) {
              if (dirty()) schedule();
              if (!equal(cleanCloudImports(previous), observed)) toast("Synced from another device", "info");
            }
          } catch (error) {
            setError(error);
          }
        },
      )
      .subscribe();
    scheduleUpload = schedule;
    stopSession = () => {
      active = null;
      stopSession = undefined;
      scheduleUpload = undefined;
      clearTimeout(timer);
      void sb.removeChannel(channel);
    };
    void initialize();
  }

  function connect(sb: SupabaseClient) {
    const updateSession = (s: Awaited<ReturnType<typeof sb.auth.getSession>>["data"]["session"]) => {
      if (disposed) return;
      set({ authLoading: false, signedIn: !!s, email: s?.user.email ?? null });
      if (s) startSync(sb, s.user.id);
      else {
        stopSession?.();
        set({ accountChoice: null, lastSync: null, syncing: false });
      }
    };

    let authChanged = false;
    const init = setTimeout(async () => {
      const { data } = await sb.auth.getSession();
      if (!authChanged) updateSession(data.session);
    }, 0);
    const { data: authSub } = sb.auth.onAuthStateChange((_evt, s) => {
      authChanged = true;
      updateSession(s);
    });

    return () => {
      clearTimeout(init);
      authSub.subscription.unsubscribe();
    };
  }

  // Observe edits throughout the import, even before auth can start.
  let disconnect: (() => void) | undefined;
  void supabase()
    .then((sb) => {
      if (sb && !disposed) disconnect = connect(sb);
    })
    .catch((e) => {
      if (!disposed) set({ authLoading: false, error: e instanceof Error ? e.message : String(e) });
    });

  return () => {
    disposed = true;
    disconnect?.();
    stopSession?.();
    unsubStore();
    unsubVault();
  };
}
