"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { Keyboard, PartyPopper, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge, ProgressBar } from "@/components/ui/misc";
import { Textarea } from "@/components/ui/inputs";
import { useEmber } from "@/lib/store";
import { todayKey } from "@/lib/dates";
import { cardKey, nextLabel, stageOf, streak, type SessionItem } from "@/lib/learn/srs";
import type { Grade } from "@/lib/learn/types";

const GRADES: { grade: Grade; label: string }[] = [
  { grade: 0, label: "Nochmal" },
  { grade: 1, label: "Schwer" },
  { grade: 2, label: "Gewusst" },
];

/**
 * Karteikarten with a plan: the front, a tap (or space) for the back, then
 * an honest "Nochmal", "Schwer" or "Gewusst" (or 1, 2, 3). A forgotten card
 * comes back a few cards later, until it is known; every answer moves the
 * card's next date. Optionally type the answer first, which sticks better.
 */
export function CardSession({
  items,
  exams,
  titles,
  more,
  cram,
  backHref,
}: {
  items: SessionItem[];
  /** packId → date of its Arbeit */
  exams: Record<string, string | undefined>;
  /** packId → title, shown when a session mixes topics */
  titles?: Record<string, string>;
  /** the next batch for "weiter lernen", computed when asked */
  more: () => SessionItem[];
  /** every card, for when nothing is due */
  cram?: () => SessionItem[];
  backHref: string;
}) {
  const router = useRouter();
  const review = useEmber((s) => s.reviewLearnCard);
  const states = useEmber((s) => s.learn.cards);
  const days = useEmber((s) => s.learn.days);
  const [queue, setQueue] = useState(items);
  const [shown, setShown] = useState(false);
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState("");
  const [done, setDone] = useState(0);
  const [sure, setSure] = useState(0);
  const [missed, setMissed] = useState<string[]>([]);
  const [size, setSize] = useState(items.length);
  const today = todayKey();
  const current = queue[0];

  const start = (next: SessionItem[]) => {
    setQueue(next); setSize(next.length); setDone(0); setSure(0); setMissed([]); setShown(false); setTyped("");
  };

  const grade = (g: Grade) => {
    if (!current || !shown) return;
    const key = cardKey(current.packId, current.card.id);
    review(current.packId, current.card.id, g, exams[current.packId]);
    if (g === 0) {
      setMissed((m) => (m.includes(key) ? m : [...m, key]));
      // back in a few cards, not right away
      setQueue((q) => {
        const rest = q.slice(1);
        const at = Math.min(3, rest.length);
        return [...rest.slice(0, at), q[0], ...rest.slice(at)];
      });
    } else {
      setQueue((q) => q.slice(1));
      setDone((n) => n + 1);
      if (!missed.includes(key)) setSure((n) => n + 1);
    }
    setShown(false);
    setTyped("");
  };

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (!current || e.metaKey || e.ctrlKey || e.altKey) return;
    if ((e.target as HTMLElement | null)?.closest("input, textarea, select, [contenteditable='true']")) return;
    if (!shown && (e.key === " " || e.key === "Enter")) {
      e.preventDefault();
      setShown(true);
    } else if (shown && (e.key === "1" || e.key === "2" || e.key === "3")) {
      e.preventDefault();
      grade((Number(e.key) - 1) as Grade);
    }
  });
  useEffect(() => {
    const handler = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  if (!current) {
    const next = more();
    const all = cram?.() ?? [];
    const run = streak(days, today);
    if (size === 0) {
      return (
        <div className="panel view-turn flex flex-col items-center gap-2 px-6 py-10 text-center">
          <p className="text-[15px] font-semibold">Hier ist gerade nichts fällig</p>
          <p className="max-w-[42ch] text-[13px] text-muted">Die Karten kommen wieder, wenn sie dran sind. Vor einer Arbeit kannst du trotzdem alle durchgehen.</p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {all.length > 0 && <Button variant="primary" onClick={() => start(all)}><RotateCcw size={15} /> Alle {all.length} Karten</Button>}
            <Button variant="ghost" onClick={() => router.push(backHref)}>Zurück</Button>
          </div>
        </div>
      );
    }
    return (
      <div className="panel view-turn flex flex-col items-center gap-2 px-6 py-10 text-center">
        <PartyPopper size={28} className="text-accent" />
        <p className="mt-1 text-sm text-muted">Runde geschafft</p>
        <p className="num text-4xl font-semibold tracking-tight">{done} Karten</p>
        <p className="num max-w-[42ch] text-[13px] text-muted">
          {sure} sofort gewusst{missed.length ? `, ${missed.length} brauchten einen zweiten Anlauf` : ""}.
          {run > 0 ? ` Serie: ${run} ${run === 1 ? "Tag" : "Tage"}.` : ""}
        </p>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {next.length > 0 && <Button variant="primary" onClick={() => start(next)}>Weiter lernen ({next.length})</Button>}
          <Button variant={next.length ? "ghost" : "primary"} onClick={() => router.push(backHref)}>Fertig</Button>
        </div>
      </div>
    );
  }

  const state = states[cardKey(current.packId, current.card.id)];
  const stage = stageOf(state);
  const exam = exams[current.packId];

  return (
    <div className="panel p-5">
      <div className="flex items-center justify-between gap-3 text-[13px] text-muted">
        <span className="num">{done} von {size} · noch {queue.length}</span>
        <button type="button" onClick={() => setTyping((t) => !t)} aria-pressed={typing}
          className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 ${typing ? "bg-white/[0.08] text-ink" : "hover:text-ink"}`}>
          <Keyboard size={14} /> Antwort tippen
        </button>
      </div>
      <div className="mt-2"><ProgressBar value={size ? done / size : 0} /></div>

      <div key={`${current.packId}:${current.card.id}:${done}:${queue.length}`} className="view-turn" style={{ "--turn-x": 1 } as React.CSSProperties}>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          {titles && <Badge color="sky">{titles[current.packId]}</Badge>}
          <span className="text-xs font-medium text-faint">
            {stage === "neu" ? "Neue Karte" : state && state.lapses > 0 ? `${state.lapses}× vergessen` : "Wiederholung"}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShown(true)}
          disabled={shown}
          className="mt-2 flex w-full flex-col rounded-2xl text-left disabled:cursor-default"
          aria-label={shown ? undefined : "Karte umdrehen"}
        >
          <span className="whitespace-pre-line text-xl font-semibold leading-snug tracking-tight sm:text-2xl">{current.card.front}</span>
        </button>

        {typing && !shown && (
          <Textarea
            className="mt-4"
            rows={3}
            value={typed}
            placeholder="Deine Antwort, dann Enter"
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); setShown(true); } }}
            aria-label="Deine Antwort"
          />
        )}

        {shown && (
          <div className="mt-4 border-t border-white/[0.1] pt-4" aria-live="polite">
            {typing && typed.trim() && (
              <p className="mb-3 whitespace-pre-line rounded-xl bg-white/[0.05] px-3 py-2 text-[13px] text-muted">
                <span className="font-medium text-ink">Du: </span>{typed.trim()}
              </p>
            )}
            <p className="whitespace-pre-line text-[15px] leading-relaxed">{current.card.back}</p>
          </div>
        )}

        <div className="mt-5">
          {shown ? (
            <div className="grid grid-cols-3 gap-2">
              {GRADES.map(({ grade: g, label }) => (
                <Button key={g} variant={g === 2 ? "primary" : "subtle"} onClick={() => grade(g)} autoFocus={g === 2}
                  className="h-auto min-h-12 flex-col gap-0 py-1.5">
                  <span>{label}</span>
                  <span className={`text-[11px] font-normal ${g === 2 ? "opacity-80" : "text-faint"}`}>{nextLabel(state, g, today, exam)}</span>
                </Button>
              ))}
            </div>
          ) : (
            <Button variant="primary" className="w-full" onClick={() => setShown(true)}>Umdrehen</Button>
          )}
          <p className="mt-2 hidden text-center text-[11px] text-faint pointer-fine:block">
            {shown ? "Tasten 1, 2, 3" : "Leertaste zum Umdrehen"}
          </p>
        </div>
      </div>
    </div>
  );
}
