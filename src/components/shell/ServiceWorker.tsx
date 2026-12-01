"use client";

import { useEffect } from "react";

/**
 * Registers /sw.js (offline start, instant repeat loads, push) once the
 * page has settled, so it never competes with the first load. Production
 * only: in development a cache-first worker would serve stale chunks.
 * Where workers are not allowed (some desktop webviews) this does nothing.
 */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const register = () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    };
    // Safari has no requestIdleCallback; a few seconds after load is idle enough
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(register, { timeout: 5000 });
      return () => window.cancelIdleCallback(id);
    }
    const t = setTimeout(register, 3000);
    return () => clearTimeout(t);
  }, []);
  return null;
}
