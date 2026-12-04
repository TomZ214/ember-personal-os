/**
 * Lernen: what a topic (Lernpaket) is made of, and what the app remembers
 * about learning it.
 *
 * Topics are content in the code (src/lib/learn/packs/), added on request
 * from the user's slides and notes; see docs/LERNEN.md. Progress is user
 * data in the store, synced like everything else, and keyed by
 * "<packId>:<itemId>": ids in a pack never change once it has shipped, or
 * the progress behind them is lost.
 */

export interface LearnCard {
  id: string;
  front: string;
  back: string;
}

export interface QuizQuestion {
  id: string;
  prompt: string;
  /** the first option is the right one; the quiz shuffles them */
  options: [string, string, string, string];
  explain: string;
}

export interface SortBucket {
  id: string;
  label: string;
}

export interface SortItem {
  id: string;
  text: string;
  /** a SortBucket id */
  bucket: string;
  why: string;
}

/** hand-built parts a pack can bring along; the UI maps them to components */
export type PackSheet = "controlling";
export type PackMode = "rechnen" | "abrechnung";

export interface LearnPack {
  /** slug, stable forever: progress hangs on it */
  id: string;
  title: string;
  /** Fach or Lernfeld, e.g. "Steuerung und Kontrolle" */
  subject: string;
  /** one line on the topic card */
  blurb: string;
  /** yyyy-MM-dd the pack was added */
  added: string;
  /** yyyy-MM-dd of the Arbeit, if known when adding; the user can set their own */
  examDate?: string;
  /** Spickzettel in markdown (##, -, **, tables); optional when `sheet` brings a hand-built one */
  summary?: string;
  sheet?: PackSheet;
  cards: LearnCard[];
  quiz: QuizQuestion[];
  sort?: { buckets: SortBucket[]; items: SortItem[] };
  /** extra exercise modes with their own UI */
  modes?: { id: PackMode; label: string; blurb: string }[];
}

/* ---- progress --------------------------------------------------------- */

/** 0 nochmal, 1 schwer, 2 gewusst */
export type Grade = 0 | 1 | 2;

/** where a card stands in the spaced-repetition plan */
export interface CardState {
  /** days until it comes back after a right answer; grows while it is known */
  interval: number;
  ease: number;
  /** yyyy-MM-dd it is due again; can be earlier than interval, so it comes back before an Arbeit */
  due: string;
  /** right answers in a row */
  reps: number;
  /** times it was forgotten after having been known */
  lapses: number;
  /** yyyy-MM-dd of the last answer */
  last: string;
}

export interface QuizStat {
  right: number;
  wrong: number;
  /** was the last answer right */
  lastRight: boolean;
  /** yyyy-MM-dd */
  last: string;
}

export interface DayStat {
  /** cards and questions answered */
  answers: number;
  correct: number;
}

export interface TestResult {
  packId: string;
  /** yyyy-MM-dd */
  date: string;
  right: number;
  total: number;
  /** IHK grade 1 to 6 */
  grade: number;
}

export interface LearnProgress {
  /** "<packId>:<cardId>" → plan */
  cards: Record<string, CardState>;
  /** "<packId>:<questionId>" → answers */
  quiz: Record<string, QuizStat>;
  /** yyyy-MM-dd → what was done that day */
  days: Record<string, DayStat>;
  /** answers per day to aim for */
  goal: number;
  /** packId → yyyy-MM-dd of the Arbeit, set by the user */
  exams: Record<string, string>;
  /** Probearbeiten, newest first */
  tests: TestResult[];
}
