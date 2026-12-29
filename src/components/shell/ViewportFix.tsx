"use client";

import { useEffect } from "react";
import { registerWorker } from "@/lib/push";

/**
 * iOS home-screen apps: when the on-screen keyboard closes, WKWebView
 * sometimes fails to restore the window height — the whole app stays shifted
 * up and a black band is left above the home indicator until the app is
 * force-quit. A tiny scroll nudge after the keyboard goes away makes iOS
 * recompute the viewport and snap the page back into place.
 *
 * The nudge has to move the page for real. On a short page (the task board)
 * or at the very bottom of a long one, scrolling one pixel further did
 * nothing, so the band stayed. The page gets two pixels of temporary scroll
 * room when it has none, and the nudge goes up when it cannot go down.
 */
export function ViewportFix() {
  // the push service worker must already be installed when the user flips the
  // switch in Settings, so register it quietly on every load
  useEffect(() => {
    const t = setTimeout(() => void registerWorker()?.catch(() => {}), 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;

    const typing = () => {
      const el = document.activeElement;
      return (
        el instanceof HTMLElement &&
        (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)
      );
    };

    // The on-screen keyboard shrinks only the *visual* viewport; fixed dialogs
    // are laid out against the full window, so on an iPad their lower half
    // (and the Save button) ended up behind the keyboard. Publish the visible
    // area so dialogs can fit into it.
    const root = document.documentElement.style;
    let frame = 0;
    const publish = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        root.setProperty("--vv-height", `${Math.round(vv.height)}px`);
        root.setProperty("--vv-top", `${Math.round(vv.offsetTop)}px`);
      });
    };
    publish();
    vv.addEventListener("resize", publish);
    vv.addEventListener("scroll", publish);

    let t: ReturnType<typeof setTimeout> | undefined;
    let restore = 0;
    const nudge = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        if (typing()) return;
        const body = document.body.style;
        const page = document.scrollingElement ?? document.documentElement;
        const y = window.scrollY;
        const padded = page.scrollHeight <= page.clientHeight + 1;
        // No transition: with Reduce Motion every element animates for a moment,
        // and the extra room would only arrive after the nudge.
        if (padded) Object.assign(body, { transition: "none", minHeight: `${page.clientHeight + 2}px` });
        const room = page.scrollHeight - page.clientHeight;
        window.scrollTo(0, y < room ? y + 1 : Math.max(0, y - 1));
        cancelAnimationFrame(restore);
        restore = requestAnimationFrame(() => {
          window.scrollTo(0, y);
          if (padded) Object.assign(body, { transition: "", minHeight: "" });
        });
      }, 120);
    };
    const back = () => { if (document.visibilityState === "visible") nudge(); };

    vv.addEventListener("resize", nudge);
    document.addEventListener("focusout", nudge);
    document.addEventListener("visibilitychange", back);
    return () => {
      clearTimeout(t);
      cancelAnimationFrame(frame);
      cancelAnimationFrame(restore);
      Object.assign(document.body.style, { transition: "", minHeight: "" });
      document.removeEventListener("visibilitychange", back);
      vv.removeEventListener("resize", publish);
      vv.removeEventListener("scroll", publish);
      vv.removeEventListener("resize", nudge);
      document.removeEventListener("focusout", nudge);
    };
  }, []);

  return null;
}
