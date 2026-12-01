/**
 * Lernen: the progress slice. Pure updaters the store calls, and the
 * cleaner every stored or synced copy goes through, whatever an older
 * version or another device wrote.
 */
import { isDay, review } from "./srs";
import type { CardState, DayStat, Grade, LearnProgress, QuizStat, TestResult } from "./types";

export const DEFAULT_GOAL = 20;
const KEEP_DAYS = 400;
const KEEP_TESTS = 60;

export const emptyProgress = (): LearnProgress => ({ cards: {}, quiz: {}, days: {}, goal: DEFAULT_GOAL, exams: {}, tests: [] });

const KEY = /^[a-z0-9-]{1,60}:[A-Za-z0-9_-]{1,80}$/;
const PACK = /^[a-z0-9-]{1,60}$/;
const obj = (v: unknown): [string, unknown][] => (v && typeof v === "object" && !Array.isArray(v) ? Object.entries(v) : []);
const count = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);

function cleanCard(v: unknown): CardState | null {
  if (!v || typeof v !== "object") return null;
  const c = v as Record<string, unknown>;
  if (!isDay(c.due)) return null;
  const ease = typeof c.ease === "number" && Number.isFinite(c.ease) ? Math.min(2.8, Math.max(1.3, c.ease)) : 2.5;
  return {
    interval: Math.min(60, count(c.interval)),
    ease,
    due: c.due,
    reps: count(c.reps),
    lapses: count(c.lapses),
    last: isDay(c.last) ? c.last : "",
  };
}

function cleanQuiz(v: unknown): QuizStat | null {
  if (!v || typeof v !== "object") return null;
  const q = v as Record<string, unknown>;
  return { right: count(q.right), wrong: count(q.wrong), lastRight: q.lastRight === true, last: isDay(q.last) ? q.last : "" };
}

function cleanTest(v: unknown): TestResult | null {
  if (!v || typeof v !== "object") return null;
  const t = v as Record<string, unknown>;
  const total = count(t.total);
  const right = Math.min(total, count(t.right));
  if (typeof t.packId !== "string" || !PACK.test(t.packId) || !isDay(t.date) || total === 0) return null;
  const grade = count(t.grade);
  return { packId: t.packId, date: t.date, right, total, grade: grade >= 1 && grade <= 6 ? grade : 6 };
}

export function cleanProgress(raw: unknown): LearnProgress {
  const out = emptyProgress();
  if (!raw || typeof raw !== "object") return out;
  const r = raw as Record<string, unknown>;
  for (const [k, v] of obj(r.cards)) {
    const c = KEY.test(k) ? cleanCard(v) : null;
    if (c) out.cards[k] = c;
  }
  for (const [k, v] of obj(r.quiz)) {
    const q = KEY.test(k) ? cleanQuiz(v) : null;
    if (q) out.quiz[k] = q;
  }
  const days = obj(r.days).filter(([k]) => isDay(k)).sort(([a], [b]) => b.localeCompare(a)).slice(0, KEEP_DAYS);
  for (const [k, v] of days) {
    const d = v as Record<string, unknown> | null;
    const answers = count(d?.answers);
    if (answers > 0) out.days[k] = { answers, correct: Math.min(answers, count(d?.correct)) };
  }
  const goal = count(r.goal);
  out.goal = goal >= 5 && goal <= 300 ? goal : DEFAULT_GOAL;
  for (const [k, v] of obj(r.exams)) {
    if (PACK.test(k) && (v === "" || isDay(v))) out.exams[k] = v as string;
  }
  out.tests = (Array.isArray(r.tests) ? r.tests : []).map(cleanTest).filter((t): t is TestResult => !!t).slice(0, KEEP_TESTS);
  return out;
}

function bump(days: Record<string, DayStat>, today: string, answers: number, correct: number): Record<string, DayStat> {
  const d = days[today] ?? { answers: 0, correct: 0 };
  const next = { ...days, [today]: { answers: d.answers + answers, correct: d.correct + correct } };
  const keys = Object.keys(next);
  if (keys.length <= KEEP_DAYS) return next;
  const keep = new Set(keys.sort().slice(-KEEP_DAYS));
  return Object.fromEntries(Object.entries(next).filter(([k]) => keep.has(k)));
}

export function withCardReview(p: LearnProgress, key: string, grade: Grade, today: string, exam?: string): LearnProgress {
  return {
    ...p,
    cards: { ...p.cards, [key]: review(p.cards[key], grade, today, exam) },
    days: bump(p.days, today, 1, grade > 0 ? 1 : 0),
  };
}

const answerQuiz = (prev: QuizStat | undefined, right: boolean, today: string): QuizStat => ({
  right: (prev?.right ?? 0) + (right ? 1 : 0),
  wrong: (prev?.wrong ?? 0) + (right ? 0 : 1),
  lastRight: right,
  last: today,
});

export function withQuizAnswer(p: LearnProgress, key: string, right: boolean, today: string): LearnProgress {
  return { ...p, quiz: { ...p.quiz, [key]: answerQuiz(p.quiz[key], right, today) }, days: bump(p.days, today, 1, right ? 1 : 0) };
}

/** an answer that belongs to no card or question (Zuordnen, Rechnen): counts for the day */
export function withActivity(p: LearnProgress, right: boolean, today: string): LearnProgress {
  return { ...p, days: bump(p.days, today, 1, right ? 1 : 0) };
}

/** a finished Probearbeit: every answer counts for its question, the result goes on the list */
export function withTest(
  p: LearnProgress,
  packId: string,
  answers: { id: string; right: boolean }[],
  grade: number,
  today: string,
): LearnProgress {
  const quiz = { ...p.quiz };
  for (const a of answers) quiz[`${packId}:${a.id}`] = answerQuiz(quiz[`${packId}:${a.id}`], a.right, today);
  const right = answers.filter((a) => a.right).length;
  const test: TestResult = { packId, date: today, right, total: answers.length, grade };
  return { ...p, quiz, days: bump(p.days, today, answers.length, right), tests: [test, ...p.tests].slice(0, KEEP_TESTS) };
}

/** forget everything about one pack, the activity log stays */
export function withoutPack(p: LearnProgress, packId: string): LearnProgress {
  const mine = (k: string) => k.startsWith(`${packId}:`);
  return {
    ...p,
    cards: Object.fromEntries(Object.entries(p.cards).filter(([k]) => !mine(k))),
    quiz: Object.fromEntries(Object.entries(p.quiz).filter(([k]) => !mine(k))),
    tests: p.tests.filter((t) => t.packId !== packId),
  };
}
