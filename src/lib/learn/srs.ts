/**
 * Lernen: the spaced-repetition plan and the numbers around it. A small
 * SM-2: a card answered right comes back after 1, then 3 days, then its
 * interval times its ease; a card forgotten starts over and comes back the
 * same day. With an Arbeit ahead, cards are due by the day before the exam
 * unless they have already been reviewed on or after that day.
 *
 * Pure functions on yyyy-MM-dd strings, so the tests can walk through time.
 */
import type { CardState, DayStat, Grade, LearnCard, LearnPack, LearnProgress } from "./types";

export const START_EASE = 2.5;
const MIN_EASE = 1.3;
const MAX_INTERVAL = 60;

const dayNo = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
};
export const isDay = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(dayNo(v));
export const addDays = (day: string, n: number) => new Date((dayNo(day) + n) * 86_400_000).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => Math.round(dayNo(to) - dayNo(from));

/** one answer on a card: its next state */
export function review(prev: CardState | undefined, grade: Grade, today: string, exam?: string): CardState {
  const s = prev ?? { interval: 0, ease: START_EASE, due: today, reps: 0, lapses: 0, last: "" };
  let interval: number;
  let ease = s.ease;
  let reps = s.reps;
  let lapses = s.lapses;
  if (grade === 0) {
    if (s.reps > 0) lapses += 1;
    reps = 0;
    interval = 0;
    ease = Math.max(MIN_EASE, ease - 0.2);
  } else if (grade === 1) {
    interval = reps === 0 ? 1 : Math.max(s.interval + 1, Math.round(s.interval * 1.2));
    ease = Math.max(MIN_EASE, ease - 0.15);
    reps += 1;
  } else {
    interval = reps === 0 ? 1 : reps === 1 ? 3 : Math.max(s.interval + 1, Math.round(s.interval * ease));
    reps += 1;
  }
  interval = Math.min(MAX_INTERVAL, interval);
  let due = addDays(today, interval);
  if (interval > 0 && exam && isDay(exam) && exam > today) {
    // back by the day before the Arbeit, but never earlier than tomorrow
    const eve = addDays(exam, -1);
    const latest = eve > today ? eve : addDays(today, 1);
    if (due > latest) due = latest;
  }
  return { interval, ease: Math.round(ease * 100) / 100, due, reps, lapses, last: today };
}

/** the label on a grade button: when the card would come back */
export function nextLabel(prev: CardState | undefined, grade: Grade, today: string, exam?: string): string {
  const n = daysBetween(today, review(prev, grade, today, exam).due);
  if (n <= 0) return "gleich nochmal";
  if (n === 1) return "morgen";
  return `in ${n} Tagen`;
}

export type Stage = "neu" | "lernen" | "gefestigt" | "sitzt";
export const STAGES: Stage[] = ["neu", "lernen", "gefestigt", "sitzt"];

export const stageOf = (s: CardState | undefined): Stage =>
  !s ? "neu" : s.reps === 0 || s.interval < 3 ? "lernen" : s.interval < 10 ? "gefestigt" : "sitzt";

export const cardKey = (packId: string, cardId: string) => `${packId}:${cardId}`;

/** the Arbeit for a pack: the user's date wins, "" means they cleared it */
export function examOf(pack: LearnPack, progress: LearnProgress): string | undefined {
  const own = progress.exams[pack.id];
  if (own !== undefined) return own || undefined;
  return pack.examDate;
}

/** topics with an Arbeit coming up first, soonest on top; the rest in catalogue order */
export function byExam(packs: LearnPack[], progress: LearnProgress, today: string): LearnPack[] {
  const key = (p: LearnPack) => {
    const e = examOf(p, progress);
    return e && e >= today ? e : "9999";
  };
  return packs.map((p, i) => ({ p, i })).sort((a, b) => key(a.p).localeCompare(key(b.p)) || a.i - b.i).map(({ p }) => p);
}

function examCutoff(pack: LearnPack, progress: LearnProgress, today: string): string | undefined {
  const exam = examOf(pack, progress);
  return exam && isDay(exam) && exam >= today ? addDays(exam, -1) : undefined;
}

function effectiveDue(card: CardState, cutoff: string | undefined): string {
  return cutoff && card.last < cutoff && card.due > cutoff ? cutoff : card.due;
}

export interface PackStats {
  total: number;
  stages: Record<Stage, number>;
  due: number;
  /** cards at least "gefestigt", as a share of all */
  ready: number;
  quizTotal: number;
  quizRight: number;
  quizWrong: number;
}

export function packStats(pack: LearnPack, progress: LearnProgress, today: string): PackStats {
  const stages: Record<Stage, number> = { neu: 0, lernen: 0, gefestigt: 0, sitzt: 0 };
  let due = 0;
  const cutoff = examCutoff(pack, progress, today);
  for (const c of pack.cards) {
    const s = progress.cards[cardKey(pack.id, c.id)];
    stages[stageOf(s)] += 1;
    if (s && effectiveDue(s, cutoff) <= today) due += 1;
  }
  let quizRight = 0;
  let quizWrong = 0;
  for (const q of pack.quiz) {
    const st = progress.quiz[cardKey(pack.id, q.id)];
    if (st?.lastRight) quizRight += 1;
    else if (st) quizWrong += 1;
  }
  const total = pack.cards.length;
  return {
    total, stages, due,
    ready: total ? (stages.gefestigt + stages.sitzt) / total : 0,
    quizTotal: pack.quiz.length, quizRight, quizWrong,
  };
}

export interface SessionItem {
  packId: string;
  card: LearnCard;
}

/** due cards first (longest overdue on top), then a few new ones */
export function buildSession(
  packs: LearnPack[],
  progress: LearnProgress,
  today: string,
  { fresh = 10, max = 40 }: { fresh?: number; max?: number } = {},
): SessionItem[] {
  const due: (SessionItem & { at: string })[] = [];
  const unseen: SessionItem[] = [];
  for (const pack of packs) {
    const cutoff = examCutoff(pack, progress, today);
    for (const card of pack.cards) {
      const s = progress.cards[cardKey(pack.id, card.id)];
      if (!s) unseen.push({ packId: pack.id, card });
      else {
        const at = effectiveDue(s, cutoff);
        if (at <= today) due.push({ packId: pack.id, card, at });
      }
    }
  }
  due.sort((a, b) => a.at.localeCompare(b.at));
  return [...due.map(({ packId, card }) => ({ packId, card })), ...unseen.slice(0, fresh)].slice(0, max);
}

/** every card of a pack, the shakiest first: for the last evening before an Arbeit */
export function cramOrder(pack: LearnPack, progress: LearnProgress): SessionItem[] {
  const rank: Record<Stage, number> = { lernen: 0, neu: 1, gefestigt: 2, sitzt: 3 };
  return pack.cards
    .map((card, i) => {
      const s = progress.cards[cardKey(pack.id, card.id)];
      return { card, i, r: rank[stageOf(s)], l: s?.lapses ?? 0 };
    })
    .sort((a, b) => a.r - b.r || b.l - a.l || a.i - b.i)
    .map(({ card }) => ({ packId: pack.id, card }));
}

/** days in a row with at least one answer; today counts once something is done, until then yesterday's run holds */
export function streak(days: Record<string, DayStat>, today: string): number {
  let d = (days[today]?.answers ?? 0) > 0 ? today : addDays(today, -1);
  let n = 0;
  while ((days[d]?.answers ?? 0) > 0) {
    n += 1;
    d = addDays(d, -1);
  }
  return n;
}

/** the last `n` days, oldest first, for the activity bars */
export function lastDays(days: Record<string, DayStat>, today: string, n: number): { day: string; answers: number; correct: number }[] {
  return Array.from({ length: n }, (_, i) => {
    const day = addDays(today, i - n + 1);
    return { day, answers: days[day]?.answers ?? 0, correct: days[day]?.correct ?? 0 };
  });
}

/** IHK-Notenschlüssel (100-Punkte-Schlüssel) */
const IHK: [number, number, string][] = [
  [92, 1, "sehr gut"],
  [81, 2, "gut"],
  [67, 3, "befriedigend"],
  [50, 4, "ausreichend"],
  [30, 5, "mangelhaft"],
  [0, 6, "ungenügend"],
];

export function ihkGrade(right: number, total: number): { grade: number; label: string; percent: number } {
  const percent = total > 0 ? (right / total) * 100 : 0;
  const [, grade, label] = IHK.find(([min]) => percent >= min) ?? IHK[IHK.length - 1];
  return { grade, label, percent };
}
