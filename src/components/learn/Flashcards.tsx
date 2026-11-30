"use client";

import { useState } from "react";
import { Check, RotateCcw, Shuffle, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ProgressBar } from "@/components/ui/misc";
import { useEmber } from "@/lib/store";
import { seeded, shuffle } from "@/lib/learn/controlling";
import { orderCards, type LearnCard, type LearnTopic } from "@/lib/learn/topics";

/**
 * Karteikarten: the front, a tap to see the back, then an honest "wusste ich"
 * or "nochmal". Every answer is saved, so the next round starts with the
 * cards that are still shaky. Give it a new `key` when the cards change.
 */
export function Flashcards({ topic }: { topic: LearnTopic }) {
  const mark = useEmber((s) => s.markLearnCard);
  const [deck, setDeck] = useState<LearnCard[]>(() => orderCards(topic.cards, topic.progress));
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [missed, setMissed] = useState<LearnCard[]>([]);
  const [known, setKnown] = useState(0);

  const card = deck[index];
  const restart = (cards: LearnCard[]) => {
    setDeck(cards);
    setIndex(0); setFlipped(false); setMissed([]); setKnown(0);
  };
  const answer = (ok: boolean) => {
    if (!card) return;
    mark(topic.id, card.id, ok);
    if (ok) setKnown((n) => n + 1);
    else setMissed((m) => [...m, card]);
    setIndex((i) => i + 1);
    setFlipped(false);
  };

  if (!card) {
    return (
      <div className="panel view-turn flex flex-col items-center gap-2 px-6 py-10 text-center">
        <p className="text-sm text-muted">Stapel durch</p>
        <p className="num text-4xl font-semibold tracking-tight">{known} von {deck.length}</p>
        <p className="max-w-[40ch] text-[13px] text-muted">
          {missed.length === 0 ? "Alles gewusst." : `${missed.length} saßen noch nicht. Geh genau die nochmal durch.`}
        </p>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {missed.length > 0 && <Button variant="primary" onClick={() => restart(missed)}>Nochmal die {missed.length}</Button>}
          <Button onClick={() => restart(orderCards(topic.cards, topic.progress))}><RotateCcw size={15} /> Schwierigste zuerst</Button>
          <Button variant="ghost" onClick={() => restart(shuffle(topic.cards, seeded(Math.floor(Math.random() * 2 ** 31))))}>
            <Shuffle size={15} /> Gemischt
          </Button>
        </div>
      </div>
    );
  }

  const p = topic.progress[card.id];
  return (
    <div className="panel p-5">
      <div className="flex items-center justify-between gap-3 text-[13px] text-muted">
        <span className="num">Karte {index + 1} von {deck.length}</span>
        <span className="num">{known} gewusst</span>
      </div>
      <div className="mt-2"><ProgressBar value={index / deck.length} /></div>

      <div key={`${index}-${card.id}`} className="view-turn" style={{ "--turn-x": 1 } as React.CSSProperties}>
        <button
          type="button"
          onClick={() => setFlipped(true)}
          disabled={flipped}
          aria-label={flipped ? undefined : "Karte umdrehen"}
          className="tile mt-5 flex min-h-44 w-full flex-col justify-center rounded-2xl px-5 py-6 text-left [--press-scale:0.99] disabled:cursor-default"
        >
          <span className="text-xs font-medium text-faint">
            {p ? `${p.ok}× gewusst · ${p.miss}× nicht` : "Neu"}
          </span>
          <span className="mt-2 whitespace-pre-line text-xl font-semibold leading-snug tracking-tight sm:text-2xl">{card.front}</span>
          {flipped ? (
            <span className="mt-4 whitespace-pre-line border-t border-white/[0.1] pt-4 text-[15px] leading-relaxed" aria-live="polite">
              {card.back}
            </span>
          ) : (
            <span className="mt-4 text-[13px] text-muted">Tippen zum Umdrehen</span>
          )}
        </button>

        <div className="mt-4 flex flex-wrap justify-end gap-2">
          {flipped ? (
            <>
              <Button onClick={() => answer(false)}><Undo2 size={15} /> Nochmal</Button>
              <Button variant="primary" onClick={() => answer(true)} autoFocus><Check size={15} /> Wusste ich</Button>
            </>
          ) : (
            <Button variant="primary" onClick={() => setFlipped(true)}>Umdrehen</Button>
          )}
        </div>
      </div>
    </div>
  );
}
