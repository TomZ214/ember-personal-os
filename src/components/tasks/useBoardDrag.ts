"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { useMotionValue, type MotionValue } from "framer-motion";
import { playCue } from "@/lib/sound";
import { cardBefore, edgeStep, nearestColumn, sameTarget, type BoardTarget } from "./boardDrop";

/**
 * Carrying a card across the task board, by finger and by mouse.
 *
 * The board used the browser's HTML drag and drop. On iPhone and iPad that
 * starts only from a long press with a system preview, never scrolls the
 * board sideways to the next column and fights the swipe between columns, so
 * cards could not be moved by touch at all. This carries the card itself:
 *
 * - Finger (or Pencil): rest on a card for a moment and it lifts. Moving
 *   before that is an ordinary swipe or scroll and leaves the card alone.
 * - Mouse or trackpad: the card lifts as soon as it is dragged a few pixels.
 * - Held at the side of the board, the board turns one column, the way the
 *   iPhone home screen turns a page under a carried app. Near the top or
 *   bottom the page scrolls along.
 *
 * Cards carry `data-board-card={id}`, columns `data-board-col={status}`.
 */

/** How long a finger rests on a card before it lifts. */
const HOLD_MS = 350;
/** Movement allowed during that hold. More is a swipe, and the card stays. */
const HOLD_SLOP = 6;
/** A mouse lifts the card once it moves this far with the button down. */
const MOUSE_SLOP = 4;
/** Width of the zones at the sides of the board that turn it a column. */
const SIDE = 40;
/** A card resting at a side turns the board after this long, */
const TURN_AFTER_MS = 450;
/** and keeps turning it at this pace while it stays there. */
const TURN_EVERY_MS = 750;
/** Height of the zones at the top and bottom that scroll the page. */
const EDGE = 56;
/** Room the floating tab bar or dock takes at the bottom of the screen. */
const BOTTOM_BAR = 96;
/** The click that ends a carry arrives just after it and must not open the card. */
const CLICK_GRACE_MS = 400;

interface Session {
  id: string;
  card: HTMLElement;
  /** the finger carrying the card; null for a mouse */
  touchId: number | null;
  startX: number;
  startY: number;
  x: number;
  y: number;
  /** where on the card it was grabbed, so it stays under the finger */
  offsetX: number;
  offsetY: number;
  active: boolean;
  /** the side of the board the pointer rests at (-1 left, 1 right) and since when */
  side: -1 | 0 | 1;
  sideSince: number;
  /** scroll positions in the last frame, to notice the columns moving */
  scrollLeft: number;
  scrollTop: number;
  timer?: ReturnType<typeof setTimeout>;
  frame?: number;
  target: BoardTarget | null;
}

export interface CarriedCard {
  id: string;
  width: number;
  /** top-left corner of the floating copy, in viewport pixels */
  x: MotionValue<number>;
  y: MotionValue<number>;
}

export function useBoardDrag(
  board: RefObject<HTMLElement | null>,
  onDrop: (id: string, target: BoardTarget, at: { x: number; y: number }) => void,
) {
  const [carried, setCarried] = useState<{ id: string; width: number } | null>(null);
  const [target, setTarget] = useState<BoardTarget | null>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const drop = useRef(onDrop);
  const clickBlockedUntil = useRef(0);

  useEffect(() => {
    drop.current = onDrop;
  });

  useEffect(() => {
    const root = board.current;
    if (!root) return;
    let session: Session | null = null;

    const cardAt = (node: EventTarget | null) => {
      const card = node instanceof Element ? node.closest<HTMLElement>("[data-board-card]") : null;
      return card && root.contains(card) ? card : null;
    };

    const begin = (card: HTMLElement, px: number, py: number, touchId: number | null) => {
      const id = card.dataset.boardCard;
      if (!id) return null;
      session = {
        id, card, touchId, startX: px, startY: py, x: px, y: py,
        offsetX: 0, offsetY: 0, active: false, side: 0, sideSince: 0, scrollLeft: 0, scrollTop: 0, target: null,
      };
      return session;
    };

    // The copy follows the pointer through motion values: no re-render per move.
    const place = (s: Session) => {
      x.set(s.x - s.offsetX);
      y.set(s.y - s.offsetY);
    };

    const retarget = (s: Session) => {
      const columns = Array.from(root.querySelectorAll<HTMLElement>("[data-board-col]"), (el) => ({
        el, box: el.getBoundingClientRect(),
      }));
      const column = nearestColumn(columns, s.x, s.y);
      if (!column) return;
      const cards = Array.from(column.el.querySelectorAll<HTMLElement>("[data-board-card]"), (el) => ({
        id: el.dataset.boardCard ?? "", box: el.getBoundingClientRect(),
      }));
      const next: BoardTarget = { column: column.el.dataset.boardCol ?? "", beforeId: cardBefore(cards, s.y, s.id) };
      if (sameTarget(s.target, next)) return;
      s.target = next;
      setTarget(next);
    };

    // One column further along: the distance between two columns' left edges.
    const columnStep = () => {
      const columns = root.querySelectorAll<HTMLElement>("[data-board-col]");
      return columns.length > 1 ? columns[1].offsetLeft - columns[0].offsetLeft : root.clientWidth;
    };

    // Every frame while carrying: turn the board or scroll the page when the
    // pointer rests near an edge, and retarget whenever the columns moved.
    const step = () => {
      const s = session;
      if (!s?.active) return;
      const now = performance.now();
      if (root.scrollWidth > root.clientWidth + 1) {
        const box = root.getBoundingClientRect();
        const left = Math.max(box.left, 0) + SIDE;
        const right = Math.min(box.right, window.innerWidth) - SIDE;
        const side = s.x > right ? 1 : s.x < left ? -1 : 0;
        if (side !== s.side) {
          s.side = side;
          s.sideSince = now;
        } else if (side && now - s.sideSince >= TURN_AFTER_MS) {
          root.scrollBy({ left: side * columnStep(), behavior: "smooth" });
          s.sideSince = now + TURN_EVERY_MS - TURN_AFTER_MS;
        }
      }
      const page = document.scrollingElement ?? document.documentElement;
      if (page.scrollHeight > page.clientHeight + 1) {
        const top = (document.querySelector(".topbar")?.getBoundingClientRect().bottom ?? 0) + EDGE;
        const bottom = window.innerHeight - BOTTOM_BAR - EDGE;
        const dy = s.y > bottom ? edgeStep(s.y - bottom, EDGE, 14) : s.y < top ? -edgeStep(top - s.y, EDGE, 14) : 0;
        if (dy) window.scrollBy({ top: dy, behavior: "instant" });
      }
      if (root.scrollLeft !== s.scrollLeft || window.scrollY !== s.scrollTop) {
        s.scrollLeft = root.scrollLeft;
        s.scrollTop = window.scrollY;
        retarget(s);
      }
      s.frame = requestAnimationFrame(step);
    };

    const activate = () => {
      const s = session;
      if (!s || s.active) return;
      clearTimeout(s.timer);
      if (!s.card.isConnected) {
        session = null;
        return;
      }
      const box = s.card.getBoundingClientRect();
      s.active = true;
      s.offsetX = s.startX - box.left;
      s.offsetY = s.startY - box.top;
      s.scrollLeft = root.scrollLeft;
      s.scrollTop = window.scrollY;
      place(s);
      setCarried({ id: s.id, width: box.width });
      document.documentElement.classList.add("board-carrying");
      window.getSelection()?.removeAllRanges();
      playCue("tap");
      navigator.vibrate?.(8);
      retarget(s);
      s.frame = requestAnimationFrame(step);
    };

    const finish = (commit: boolean) => {
      const s = session;
      if (!s) return;
      session = null;
      clearTimeout(s.timer);
      if (s.frame !== undefined) cancelAnimationFrame(s.frame);
      if (!s.active) return;
      clickBlockedUntil.current = performance.now() + CLICK_GRACE_MS;
      document.documentElement.classList.remove("board-carrying");
      setCarried(null);
      setTarget(null);
      if (commit && s.target) drop.current(s.id, s.target, { x: s.x, y: s.y });
    };

    /* ---- finger ---- */

    const touchOf = (e: TouchEvent) => {
      const id = session?.touchId;
      return id === null || id === undefined ? undefined : Array.from(e.changedTouches).find((t) => t.identifier === id);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (session) {
        // a second finger means pinch or two-finger scroll, never a carry
        if (!session.active) finish(false);
        return;
      }
      if (e.touches.length !== 1) return;
      const card = cardAt(e.target);
      const touch = e.changedTouches[0];
      if (!card || !touch) return;
      const s = begin(card, touch.clientX, touch.clientY, touch.identifier);
      if (s) s.timer = setTimeout(activate, HOLD_MS);
    };

    const onTouchMove = (e: TouchEvent) => {
      const s = session;
      if (!s || s.touchId === null) return;
      // the page must not scroll or zoom under a carried card
      if (s.active && e.cancelable) e.preventDefault();
      const touch = touchOf(e);
      if (!touch) return;
      s.x = touch.clientX;
      s.y = touch.clientY;
      if (s.active) {
        place(s);
        retarget(s);
      } else if (Math.hypot(s.x - s.startX, s.y - s.startY) > HOLD_SLOP) {
        finish(false); // a swipe or scroll, not a hold
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      const s = session;
      if (!s || s.touchId === null || !touchOf(e)) return;
      // no click and no emulated mouse events after a carry
      if (s.active && e.cancelable) e.preventDefault();
      finish(e.type === "touchend");
    };

    /* ---- mouse and trackpad ---- */

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0 || session) return;
      const card = cardAt(e.target);
      if (card) begin(card, e.clientX, e.clientY, null);
    };

    const onPointerMove = (e: PointerEvent) => {
      const s = session;
      if (!s || s.touchId !== null || e.pointerType !== "mouse") return;
      if (s.active && e.buttons === 0) {
        finish(false); // released outside the window
        return;
      }
      s.x = e.clientX;
      s.y = e.clientY;
      if (!s.active) {
        if (Math.hypot(s.x - s.startX, s.y - s.startY) < MOUSE_SLOP) return;
        activate();
        return;
      }
      place(s);
      retarget(s);
    };

    const onPointerUp = (e: PointerEvent) => {
      const s = session;
      if (!s || s.touchId !== null || e.pointerType !== "mouse") return;
      finish(s.active);
    };

    const onPointerCancel = (e: PointerEvent) => {
      if (session?.touchId === null && e.pointerType === "mouse") finish(false);
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && session?.active) {
        e.preventDefault();
        finish(false);
      }
    };

    const onContextMenu = (e: Event) => {
      // Android opens a menu on a long press; the press is lifting the card
      if (session && session.touchId !== null) e.preventDefault();
    };

    const onLeave = () => finish(false);
    const onVisibility = () => {
      if (document.visibilityState === "hidden") finish(false);
    };

    // iOS honours preventDefault() on touchmove only if a non-passive listener
    // was already in place when the touch began, so these live as long as the
    // board does, not just while a card is carried.
    root.addEventListener("touchstart", onTouchStart, { passive: true });
    root.addEventListener("contextmenu", onContextMenu);
    root.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("touchend", onTouchEnd, { passive: false });
    window.addEventListener("touchcancel", onTouchEnd, { passive: false });
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerCancel);
    window.addEventListener("keydown", onKey);
    window.addEventListener("blur", onLeave);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      finish(false);
      root.removeEventListener("touchstart", onTouchStart);
      root.removeEventListener("contextmenu", onContextMenu);
      root.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchEnd);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("blur", onLeave);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [board, x, y]);

  return {
    carried: carried ? ({ ...carried, x, y } satisfies CarriedCard) : null,
    target,
    /** true for the click that ends a carry: it must not open the card */
    clickBlocked: () => performance.now() < clickBlockedUntil.current,
  };
}
