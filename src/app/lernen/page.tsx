"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Flame, GraduationCap, Play, Target } from "lucide-react";
import { useEmber, useHydrated } from "@/lib/store";
import { todayKey } from "@/lib/dates";
import { Button } from "@/components/ui/Button";
import { PageHeader, ProgressRing } from "@/components/ui/misc";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { ActivityBars, ExamBadge, StageBar } from "@/components/learn/bits";
import { GoalSheet } from "@/components/learn/sheets";
import { PACKS } from "@/lib/learn/packs";
import { buildSession, byExam, daysBetween, examOf, lastDays, packStats, streak } from "@/lib/learn/srs";
import type { LearnPack } from "@/lib/learn/types";

/**
 * Lernen: today's goal and streak, what is due across all topics, the next
 * Arbeiten and every topic with how far it is. Topics are packs in the code
 * (Claude adds them from slides and notes); progress is the user's.
 */
export default function LernenPage() {
  const router = useRouter();
  const hydrated = useHydrated();
  const learn = useEmber((s) => s.learn);
  const [goalKey, setGoalKey] = useState(0);
  const [goalOpen, setGoalOpen] = useState(false);

  if (!hydrated) return <div className="skeleton h-[70vh]" style={{ borderRadius: 18 }} />;

  const today = todayKey();
  const packs = byExam(PACKS, learn, today);
  const stats = new Map(packs.map((p) => [p.id, packStats(p, learn, today)]));
  const session = buildSession(packs, learn, today);
  const due = [...stats.values()].reduce((a, s) => a + s.due, 0);
  const fresh = session.length - Math.min(due, session.length);
  const done = learn.days[today]?.answers ?? 0;
  const run = streak(learn.days, today);
  const week = lastDays(learn.days, today, 7);
  const weekAnswers = week.reduce((a, d) => a + d.answers, 0);
  const weekCorrect = week.reduce((a, d) => a + d.correct, 0);
  const exams = packs
    .map((p) => ({ p, exam: examOf(p, learn) }))
    .filter((x): x is { p: LearnPack; exam: string } => !!x.exam && x.exam >= today);

  return (
    <div lang="de">
      <PageHeader
        title="Lernen"
        sub={`${PACKS.length} ${PACKS.length === 1 ? "Thema" : "Themen"} · ${due} Karten fällig`}
        actions={
          <Button onClick={() => { setGoalKey((k) => k + 1); setGoalOpen(true); }}>
            <Target size={16} /> Tagesziel
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="panel flex flex-col gap-5 p-5 sm:flex-row sm:items-center" aria-label="Heute">
          <ProgressRing value={Math.min(1, done / learn.goal)} size={104} stroke={8}>
            <div className="text-center leading-tight">
              <AnimatedNumber value={done} from={0} spring="fill" className="num block text-2xl font-semibold" />
              <span className="num text-[11px] text-muted">von {learn.goal}</span>
            </div>
          </ProgressRing>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold">
              {done >= learn.goal ? "Tagesziel geschafft" : done > 0 ? `Noch ${learn.goal - done} bis zum Tagesziel` : "Heute noch nichts gelernt"}
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-[13px] text-muted">
              <Flame size={15} className={run > 0 ? "text-accent" : ""} />
              {run > 0 ? `${run} ${run === 1 ? "Tag" : "Tage"} in Folge` : "Noch keine Serie"}
            </p>
            <p className="num mt-1 text-[13px] text-muted">{due} fällig · {fresh} neu für heute</p>
            <Button variant="primary" className="mt-4" disabled={session.length === 0} onClick={() => router.push("/lernen/heute")}>
              <Play size={15} /> {session.length ? `Jetzt lernen (${session.length})` : "Für heute alles gelernt"}
            </Button>
          </div>
        </section>

        <section className="panel p-5" aria-label="Die letzten zwei Wochen">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-[15px] font-semibold">Letzte 14 Tage</h2>
            <span className="num text-xs text-muted">
              {weekAnswers ? `diese Woche ${weekAnswers} · ${Math.round((weekCorrect / weekAnswers) * 100)} % richtig` : "diese Woche noch nichts"}
            </span>
          </div>
          <div className="mt-4"><ActivityBars days={learn.days} today={today} goal={learn.goal} /></div>
        </section>
      </div>

      {exams.length > 0 && (
        <section className="panel mt-4 p-5" aria-labelledby="lernen-arbeiten">
          <h2 id="lernen-arbeiten" className="text-[15px] font-semibold">Anstehende Arbeiten</h2>
          <ul className="mt-3 flex flex-col gap-3">
            {exams.map(({ p, exam }) => {
              const s = stats.get(p.id)!;
              const days = daysBetween(today, exam);
              return (
                <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_auto]">
                  <Link href={`/lernen/${p.id}`} className="min-w-0 text-sm font-medium hover:text-accent">{p.title}</Link>
                  <span className="num text-right text-[13px] text-muted sm:order-last">{days === 0 ? "heute" : days === 1 ? "morgen" : `in ${days} Tagen`}</span>
                  <div className="col-span-2 flex items-center gap-3 sm:col-span-1">
                    <div className="min-w-0 flex-1"><StageBar stages={s.stages} total={s.total} /></div>
                    <span className="num w-10 shrink-0 text-right text-xs text-muted">{Math.round(s.ready * 100)} %</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <h2 className="mb-3 mt-7 text-[13px] font-medium text-muted">Themen</h2>
      <div className="stagger grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {packs.map((p) => {
          const s = stats.get(p.id)!;
          const exam = examOf(p, learn);
          return (
            <Link key={p.id} href={`/lernen/${p.id}`} className="panel panel-hover flex flex-col p-5">
              <p className="text-xs text-muted">{p.subject}</p>
              <h3 className="mt-0.5 text-[17px] font-semibold leading-snug tracking-tight">{p.title}</h3>
              <p className="mt-1 text-[13px] leading-relaxed text-muted">{p.blurb}</p>
              <ExamBadge exam={exam} today={today} className="mt-3 self-start" />
              <div className="mt-auto pt-4">
                <StageBar stages={s.stages} total={s.total} />
                <p className="num mt-2 flex justify-between gap-2 text-xs text-faint">
                  <span>{p.cards.length} Karten · {p.quiz.length} Fragen</span>
                  <span className={s.due ? "font-medium text-accent" : ""}>{s.due ? `${s.due} fällig` : `${Math.round(s.ready * 100)} % gefestigt`}</span>
                </p>
              </div>
            </Link>
          );
        })}

        <div className="tile flex flex-col justify-center gap-1.5 rounded-[var(--radius-card)] p-5">
          <span className="flex items-center gap-2 text-[15px] font-semibold"><GraduationCap size={17} className="text-accent" /> Neues Thema?</span>
          <span className="text-[13px] leading-relaxed text-muted">
            Schick Claude die Folien oder deine Notizen. Dann kommt das Thema hier dazu, mit Spickzettel, Karteikarten, Quiz und Probearbeit.
          </span>
        </div>
      </div>

      {goalKey > 0 && <GoalSheet key={goalKey} open={goalOpen} onClose={() => setGoalOpen(false)} />}
    </div>
  );
}
