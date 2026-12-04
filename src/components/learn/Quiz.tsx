"use client";

import { useState } from "react";
import { ArrowRight, Check, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ProgressBar, ProgressRing } from "@/components/ui/misc";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { useEmber } from "@/lib/store";
import { seeded, shuffle } from "@/lib/learn/controlling";
import type { QuizQuestion } from "@/lib/learn/types";

/** a question with its options in the order shown; option 0 of the question is the right one */
interface Dealt {
  q: QuizQuestion;
  order: number[];
}

const deal = (questions: readonly QuizQuestion[], seed: number): Dealt[] => {
  const rand = seeded(seed);
  return shuffle(questions, rand).map((q) => ({ q, order: shuffle([0, 1, 2, 3], rand) }));
};

/**
 * Multiple choice with the explanation right after each answer. Every answer
 * is kept per question, so "Fehler üben" knows what went wrong last time.
 * The first deal is fixed (the same on the server and in the browser), every
 * later one is fresh. Give it a new `key` when the questions change.
 */
export function Quiz({ packId, questions, seed = 2611 }: { packId: string; questions: readonly QuizQuestion[]; seed?: number }) {
  const record = useEmber((s) => s.answerLearnQuiz);
  const [deck, setDeck] = useState<Dealt[]>(() => deal(questions, seed));
  const [index, setIndex] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const [missed, setMissed] = useState<QuizQuestion[]>([]);
  const [right, setRight] = useState(0);

  const card = deck[index];
  const restart = (list: readonly QuizQuestion[]) => {
    setDeck(deal(list, Math.floor(Math.random() * 2 ** 31)));
    setIndex(0); setChosen(null); setMissed([]); setRight(0);
  };
  const choose = (option: number) => {
    if (chosen !== null || !card) return;
    setChosen(option);
    record(packId, card.q.id, option === 0);
    if (option === 0) setRight((n) => n + 1);
    else setMissed((m) => [...m, card.q]);
  };

  if (!card) {
    const share = deck.length ? right / deck.length : 0;
    return (
      <div className="panel view-turn flex flex-col items-center gap-2 px-6 py-10 text-center">
        <ProgressRing value={share} size={88} stroke={7} color={share >= 0.8 ? "var(--success)" : share >= 0.5 ? "var(--warning)" : "var(--danger)"}>
          <AnimatedNumber value={share * 100} from={0} spring="fill" format={(n) => `${Math.round(n)}%`} className="num text-lg font-semibold" />
        </ProgressRing>
        <p className="num mt-2 text-2xl font-semibold tracking-tight">{right} von {deck.length} richtig</p>
        <p className="max-w-[40ch] text-[13px] text-muted">
          {missed.length === 0 ? "Fehlerfrei. Das sitzt." : `${missed.length} daneben. Nimm dir genau die noch einmal vor.`}
        </p>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {missed.length > 0 && <Button variant="primary" onClick={() => restart(missed)}>Falsche wiederholen ({missed.length})</Button>}
          <Button onClick={() => restart(questions)}><RotateCcw size={15} /> Alle neu mischen</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="panel p-5">
      <div className="flex items-center justify-between gap-3 text-[13px] text-muted">
        <span className="num">Frage {index + 1} von {deck.length}</span>
        <span className="num">{right} richtig</span>
      </div>
      <div className="mt-2"><ProgressBar value={index / deck.length} /></div>

      <div key={`${index}-${card.q.id}`} className="view-turn" style={{ "--turn-x": 1 } as React.CSSProperties}>
        <p className="mt-6 whitespace-pre-line text-lg font-semibold leading-snug tracking-tight sm:text-xl">{card.q.prompt}</p>

        <div className="mt-4 flex flex-col gap-2">
          {card.order.map((o, i) => {
            const isRight = chosen !== null && o === 0;
            const isWrong = chosen === o && o !== 0;
            return (
              <button
                key={o}
                type="button"
                onClick={() => choose(o)}
                disabled={chosen !== null && !isRight && !isWrong}
                aria-pressed={chosen === o}
                className={`tile flex min-h-12 items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm transition-colors disabled:opacity-45 ${
                  isRight ? "text-success ring-1 ring-success/60" : isWrong ? "text-danger ring-1 ring-danger/60" : "hover:bg-white/[0.08]"
                }`}
              >
                <span className="num flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/[0.14] text-xs text-muted">
                  {"ABCD"[i]}
                </span>
                <span className="min-w-0 flex-1">{card.q.options[o]}</span>
                {isRight && <Check size={16} strokeWidth={2.4} aria-label="richtig" />}
                {isWrong && <X size={16} strokeWidth={2.4} aria-label="falsch" />}
              </button>
            );
          })}
        </div>

        {chosen !== null && (
          <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
            <p className="min-w-0 flex-1 basis-64 text-[13px] leading-relaxed text-muted" aria-live="polite">
              <span className={`font-semibold ${chosen === 0 ? "text-success" : "text-danger"}`}>{chosen === 0 ? "Richtig. " : "Nicht ganz. "}</span>
              {card.q.explain}
            </p>
            <Button variant="primary" onClick={() => { setIndex((i) => i + 1); setChosen(null); }} autoFocus>
              {index + 1 < deck.length ? "Weiter" : "Auswertung"} <ArrowRight size={15} />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
