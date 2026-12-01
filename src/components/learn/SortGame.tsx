"use client";

import { useState } from "react";
import { ArrowRight, Check, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ProgressBar } from "@/components/ui/misc";
import { useEmber } from "@/lib/store";
import { seeded, shuffle } from "@/lib/learn/controlling";
import type { SortBucket, SortItem } from "@/lib/learn/types";

/**
 * Zuordnen: one posting at a time, tap where it belongs. The answer and the
 * reason show at once, because the reason is what sticks. At the end the
 * missed ones can be drilled on their own.
 */
export function SortGame({ buckets, items }: { buckets: SortBucket[]; items: SortItem[] }) {
  const note = useEmber((s) => s.noteLearnAnswer);
  const [deck, setDeck] = useState<SortItem[]>(items);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [missed, setMissed] = useState<SortItem[]>([]);
  const [right, setRight] = useState(0);

  const card = deck[index];
  const restart = (cards: SortItem[]) => {
    setDeck(shuffle(cards, seeded(Math.floor(Math.random() * 2 ** 31))));
    setIndex(0); setPicked(null); setMissed([]); setRight(0);
  };
  const pick = (b: string) => {
    if (picked || !card) return;
    setPicked(b);
    note(b === card.bucket);
    if (b === card.bucket) setRight((n) => n + 1);
    else setMissed((m) => [...m, card]);
  };

  if (!card) {
    return (
      <div className="panel view-turn flex flex-col items-center gap-2 px-6 py-10 text-center">
        <p className="text-sm text-muted">Runde geschafft</p>
        <p className="num text-4xl font-semibold tracking-tight">{right} von {deck.length}</p>
        <p className="max-w-[40ch] text-[13px] text-muted">
          {missed.length === 0 ? "Alles richtig zugeordnet." : `${missed.length} daneben. Übe genau die noch einmal, bis sie sitzen.`}
        </p>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {missed.length > 0 && <Button variant="primary" onClick={() => restart(missed)}>Falsche üben ({missed.length})</Button>}
          <Button onClick={() => restart(items)}><RotateCcw size={15} /> Alle neu mischen</Button>
        </div>
      </div>
    );
  }

  const correct = buckets.find((b) => b.id === card.bucket);
  return (
    <div className="panel p-5">
      <div className="flex items-center justify-between gap-3 text-[13px] text-muted">
        <span className="num">Karte {index + 1} von {deck.length}</span>
        <span className="num">{right} richtig</span>
      </div>
      <div className="mt-2"><ProgressBar value={index / deck.length} /></div>

      <div key={`${index}-${card.id}`} className="view-turn" style={{ "--turn-x": 1 } as React.CSSProperties}>
        <p className="mt-6 text-xs font-medium text-faint">Wohin gehört das?</p>
        <p className="mt-1.5 min-h-[3.5rem] text-xl font-semibold leading-snug tracking-tight sm:text-2xl">{card.text}</p>

        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {buckets.map((b) => {
            const isRight = picked && b.id === card.bucket;
            const isWrong = picked === b.id && b.id !== card.bucket;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => pick(b.id)}
                disabled={!!picked && !isRight && !isWrong}
                aria-pressed={picked === b.id}
                // long German compounds (Provisionsüberschuss) hyphenate instead of running out of a half-width tile
                className={`tile flex min-h-12 items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-[13px] font-medium hyphens-auto break-words transition-colors disabled:opacity-45 ${
                  isRight ? "text-success ring-1 ring-success/60" : isWrong ? "text-danger ring-1 ring-danger/60" : "hover:bg-white/[0.08]"
                }`}
              >
                <span className="min-w-0">{b.label}</span>
                {isRight && <Check size={16} strokeWidth={2.4} aria-label="richtig" />}
                {isWrong && <X size={16} strokeWidth={2.4} aria-label="falsch" />}
              </button>
            );
          })}
        </div>

        {picked && (
          <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
            <p className="min-w-0 flex-1 basis-64 text-[13px] leading-relaxed text-muted" aria-live="polite">
              <span className={`font-semibold ${picked === card.bucket ? "text-success" : "text-danger"}`}>
                {picked === card.bucket ? "Richtig. " : `Gehört zu: ${correct?.label ?? card.bucket}. `}
              </span>
              {card.why}
            </p>
            <Button variant="primary" onClick={() => { setIndex((i) => i + 1); setPicked(null); }} autoFocus>
              Weiter <ArrowRight size={15} />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
