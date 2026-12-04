"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, useRef, useState, type ReactNode } from "react";
import type { PetSceneProps } from "./PetScene";
import { Placeholder } from "./Placeholder";

/**
 * The 3D room, loaded only in the browser and only when it is wanted.
 *
 * three.js and the scene are a separate chunk (next/dynamic, ssr: false),
 * fetched once the room is near the screen and the browser has a quiet
 * moment — so neither start-up nor the dashboard's first paint waits for
 * it. Without WebGL, or if the scene fails, a still drawing stands in.
 */

const Scene = dynamic(() => import("./PetScene"), { ssr: false, loading: () => <Placeholder /> });

function webgl(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") ?? c.getContext("webgl"));
  } catch {
    return false;
  }
}

export function LazyPetScene({ eager = false, ...props }: PetSceneProps & { eager?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"waiting" | "ready" | "nogl">("waiting");

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let idle = 0;
    let timer = 0;
    const go = () => setState(webgl() ? "ready" : "nogl");
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        if (eager) go();
        else if (typeof window.requestIdleCallback === "function") idle = window.requestIdleCallback(go, { timeout: 1500 });
        else timer = window.setTimeout(go, 300);
      },
      { rootMargin: "200px" },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      if (idle) window.cancelIdleCallback(idle);
      window.clearTimeout(timer);
    };
  }, [eager]);

  return (
    <div ref={ref} className="absolute inset-0">
      {state === "ready" ? (
        <Boundary fallback={<Placeholder still />}>
          <Scene {...props} />
        </Boundary>
      ) : (
        <Placeholder still={state === "nogl"} />
      )}
    </div>
  );
}

class Boundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
