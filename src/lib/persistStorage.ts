import type { PersistStorage, StorageValue } from "zustand/middleware";

/**
 * localStorage for the store, written in bursts instead of on every set().
 *
 * zustand's default storage serialises the whole store and writes it
 * synchronously on each change. With months of tasks, notes, meals and
 * learning progress that is a long JSON.stringify plus a blocking disk write
 * on every keystroke in a note and every tick of a checkbox: exactly the
 * input delay INP measures.
 *
 * Here the newest state waits in memory (as the object, not yet a string)
 * and goes to disk once things are quiet: after `delay` ms without a change,
 * and at the latest `maxWait` ms after the first unsaved one. When the page
 * is hidden or closed (app switch, tab close, reload) it is written at once,
 * so nothing is lost. Reads see the pending state first.
 *
 * Returns undefined where there is no localStorage (server, locked-down
 * browsers); persist then simply does not save, as with the default.
 */
export function createIdleStorage<S>({ delay = 300, maxWait = 1500 } = {}): PersistStorage<S> | undefined {
  let store: Storage;
  try {
    store = window.localStorage;
    if (!store) return undefined;
  } catch {
    return undefined;
  }

  let pending: { name: string; value: StorageValue<S> } | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let since = 0;

  const flush = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    if (!pending) return;
    const { name, value } = pending;
    pending = null;
    try {
      store.setItem(name, JSON.stringify(value));
    } catch {
      // quota exceeded or private mode: keep running on what is in memory
    }
  };

  if (typeof window.addEventListener === "function" && typeof document !== "undefined") {
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flush();
    });
  }

  return {
    getItem: (name) => {
      if (pending?.name === name) return pending.value;
      const raw = store.getItem(name);
      if (!raw) return null;
      try {
        return JSON.parse(raw) as StorageValue<S>;
      } catch {
        return null;
      }
    },
    setItem: (name, value) => {
      const now = Date.now();
      if (!pending) since = now;
      pending = { name, value };
      if (timer) clearTimeout(timer);
      // a long stretch of changes still lands on disk every maxWait
      timer = setTimeout(flush, now - since >= maxWait ? 0 : delay);
    },
    removeItem: (name) => {
      if (pending?.name === name) pending = null;
      store.removeItem(name);
    },
  };
}
