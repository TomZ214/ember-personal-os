"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Timer, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Segmented } from "@/components/ui/Segmented";
import { ProgressBar } from "@/components/ui/misc";
import { useEmber } from "@/lib/store";
import { seeded, shuffle } from "@/lib/learn/controlling";
import { ihkGrade } from "@/lib/learn/srs";
import type { LearnPack, QuizQuestion } from "@/lib/learn/types";

interface Dealt {
  q: QuizQuestion;
  order: number[];
}

const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
const deDate = (day: string) => `${day.slice(8, 10)}.${day.slice(5, 7)}.`;

/**
 * Probearbeit: questions drawn at random, no help until it is handed in,
 * the clock running, then the grade on the IHK scale and every mistake with
 * its explanation. The result is kept, and each answer counts for its
 * question like in the quiz.
 */
export function ExamSim({ pack }: { pack: LearnPack }) {
  const router = useRouter();
  const finish = useEmber((s) => s.finishLearnTest);
  const tests = useEmber((s) => s.learn.tests);
  const sizes = [10, 15, 20].filter((n) => n < pack.quiz.length);
  const [count, setCount] = useState<number>(Math.min(15, pack.quiz.length));
  const [phase, setPhase] = useState<"start" | "run" | "done">("start");
  const [deck, setDeck] = useState<Dealt[]>([]);
  const [chosen, setChosen] = useState<(number | null)[]>([]);
  const [index, setIndex] = useState(0);
  const [started, setStarted] = useState(0);
  const [now, setNow] = useState(0);
  const [warn, setWarn] = useState(false);

  useEffect(() => {
    if (phase !== "run") return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [phase]);

  const begin = () => {
    const rand = seeded(Math.floor(Math.random() * 2 ** 31));
    const picked = shuffle(pack.quiz, rand).slice(0, count);
    setDeck(picked.map((q) => ({ q, order: shuffle([0, 1, 2, 3], rand) })));
    setChosen(picked.map(() => null));
    setIndex(0);
    setWarn(false);
    const t = Date.now();
    setStarted(t);
    setNow(t);
    setPhase("run");
  };

  const handIn = () => {
    const open = chosen.filter((c) => c === null).length;
    if (open > 0 && !warn) {
      setWarn(true);
      return;
    }
    const answers = deck.map((d, i) => ({ id: d.q.id, right: chosen[i] === 0 }));
    const { grade } = ihkGrade(answers.filter((a) => a.right).length, answers.length);
    finish(pack.id, answers, grade);
    setNow(Date.now());
    setPhase("done");
  };

  const mine = tests.filter((t) => t.packId === pack.id).slice(0, 5);

  if (phase === "start") {
    return (
      <div className="panel p-5 sm:p-6">
        <h2 className="text-[15px] font-semibold">Probearbeit</h2>
        <p className="mt-1 max-w-[60ch] text-[13px] leading-relaxed text-muted">
          Zufällige Fragen aus dem Thema, keine Hilfe bis zur Abgabe, die Uhr läuft mit. Danach bekommst du die Note nach dem IHK-Schlüssel und alle Fehler mit Erklärung.
        </p>
        {sizes.length > 0 && (
          <div className="mt-4">
            <p className="mb-1.5 text-xs font-medium text-muted">Fragen</p>
            <Segmented label="Anzahl Fragen" value={String(count)} onChange={(v) => setCount(Number(v))}
              options={[...sizes.map((n) => ({ id: String(n), label: String(n) })), { id: String(pack.quiz.length), label: `Alle ${pack.quiz.length}` }]} />
          </div>
        )}
        <Button variant="primary" className="mt-5" onClick={begin}>Starten</Button>
        {mine.length > 0 && (
          <div className="mt-6 border-t border-white/[0.08] pt-4">
            <p className="text-xs font-medium text-muted">Bisher</p>
            <ul className="mt-2 flex flex-col gap-1.5">
              {mine.map((t, i) => (
                <li key={`${t.date}-${i}`} className="num flex items-baseline justify-between gap-3 text-[13px]">
                  <span className="text-muted">{deDate(t.date)}</span>
                  <span>{t.right} von {t.total}</span>
                  <span className="font-semibold">Note {t.grade}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  }

  if (phase === "done") {
    const right = deck.filter((d, i) => chosen[i] === 0).length;
    const { grade, label, percent } = ihkGrade(right, deck.length);
    const wrong = deck.map((d, i) => ({ d, pick: chosen[i] })).filter(({ pick }) => pick !== 0);
    return (
      <div className="space-y-4">
        <div className="panel view-turn flex flex-col items-center gap-1 px-6 py-8 text-center">
          <p className="text-sm text-muted">Deine Note</p>
          <p className={`num text-6xl font-semibold tracking-tight ${grade <= 2 ? "text-success" : grade <= 4 ? "text-ink" : "text-danger"}`}>{grade}</p>
          <p className="text-[15px] font-medium">{label}</p>
          <p className="num mt-1 text-[13px] text-muted">
            {right} von {deck.length} richtig · {Math.round(percent)} % · {clock(now - started)} min
          </p>
          <p className="text-xs text-faint">nach dem IHK-Notenschlüssel</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Button variant="primary" onClick={begin}>Neue Probearbeit</Button>
            <Button variant="ghost" onClick={() => router.push(`/lernen/${pack.id}`)}>Zum Thema</Button>
          </div>
        </div>
        {wrong.length > 0 && (
          <div className="panel p-5">
            <h2 className="text-[15px] font-semibold">Das ging daneben</h2>
            <ul className="mt-3 flex flex-col gap-4">
              {wrong.map(({ d, pick }) => (
                <li key={d.q.id}>
                  <p className="whitespace-pre-line text-sm font-medium">{d.q.prompt}</p>
                  {pick !== null && (
                    <p className="mt-1 flex gap-1.5 text-[13px] text-danger"><X size={15} className="mt-0.5 shrink-0" />{d.q.options[pick]}</p>
                  )}
                  {pick === null && <p className="mt-1 text-[13px] text-faint">Nicht beantwortet</p>}
                  <p className="mt-0.5 flex gap-1.5 text-[13px] text-success"><Check size={15} className="mt-0.5 shrink-0" />{d.q.options[0]}</p>
                  {d.q.explain && <p className="mt-1 text-[13px] leading-relaxed text-muted">{d.q.explain}</p>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  }

  const card = deck[index];
  const answered = chosen.filter((c) => c !== null).length;
  return (
    <div className="panel p-5">
      <div className="flex items-center justify-between gap-3 text-[13px] text-muted">
        <span className="num">Frage {index + 1} von {deck.length}</span>
        <span className="num inline-flex items-center gap-1"><Timer size={14} /> {clock(now - started)}</span>
      </div>
      <div className="mt-2"><ProgressBar value={answered / deck.length} /></div>

      <div key={card.q.id} className="view-turn" style={{ "--turn-x": 1 } as React.CSSProperties}>
        <p className="mt-6 whitespace-pre-line text-lg font-semibold leading-snug tracking-tight sm:text-xl">{card.q.prompt}</p>
        <div className="mt-4 flex flex-col gap-2">
          {card.order.map((o, i) => (
            <button
              key={o}
              type="button"
              onClick={() => { setChosen((c) => c.map((v, j) => (j === index ? o : v))); setWarn(false); }}
              aria-pressed={chosen[index] === o}
              className={`tile flex min-h-12 items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm transition-colors ${
                chosen[index] === o ? "ring-1 ring-accent/70" : "hover:bg-white/[0.08]"
              }`}
            >
              <span className={`num flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs ${
                chosen[index] === o ? "border-accent bg-accent text-[#fff]" : "border-white/[0.14] text-muted"
              }`}>
                {"ABCD"[i]}
              </span>
              <span className="min-w-0 flex-1">{card.q.options[o]}</span>
            </button>
          ))}
        </div>
      </div>

      {warn && (
        <p className="mt-4 text-[13px] text-warning" aria-live="polite">
          {deck.length - answered} {deck.length - answered === 1 ? "Frage ist" : "Fragen sind"} noch offen und zählen als falsch. Nochmal „Abgeben“ tippen, wenn du sicher bist.
        </p>
      )}
      <div className="mt-5 flex items-center justify-between gap-2">
        <Button variant="ghost" onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0} aria-label="Vorherige Frage">
          <ArrowLeft size={15} />
        </Button>
        <div className="flex gap-2">
          {index + 1 < deck.length && (
            <Button onClick={() => setIndex((i) => i + 1)}>Weiter <ArrowRight size={15} /></Button>
          )}
          <Button variant={index + 1 === deck.length || answered === deck.length ? "primary" : "ghost"} onClick={handIn}>Abgeben</Button>
        </div>
      </div>
    </div>
  );
}
