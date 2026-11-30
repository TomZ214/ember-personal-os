/**
 * Lernen: the user's own topics. Each holds a Spickzettel (markdown),
 * Karteikarten and quiz questions, made by the AI from photos of slides or
 * notes, or typed by hand. Pure data helpers, no React and no browser APIs,
 * so the store, the AI route and the tests share them.
 */

export interface QuizQuestion {
  id: string;
  prompt: string;
  /** the first option is the right one; the quiz shuffles them */
  options: [string, string, string, string];
  explain: string;
}

export interface LearnCard {
  id: string;
  front: string;
  back: string;
}

export interface CardProgress {
  ok: number;
  miss: number;
  /** ISO time of the last answer */
  seen: string;
}

export interface LearnTopic {
  id: string;
  title: string;
  subject?: string;
  /** yyyy-MM-dd of the Arbeit, if there is one */
  examDate?: string;
  createdAt: string;
  updatedAt: string;
  /** Spickzettel in markdown (##, -, **) */
  summary: string;
  cards: LearnCard[];
  quiz: QuizQuestion[];
  /** card id → how often it was known and not known */
  progress: Record<string, CardProgress>;
}

/** topics that ship with the app; their pages are built by hand */
export const BUILTIN_TOPICS = [
  {
    id: "controlling",
    title: "Controlling",
    subject: "Berufsschule",
    blurb: "Betriebsergebnis, Spannen und kalkulatorische Abschreibungen, mit Rechentrainer",
  },
] as const;

export const LIMITS = {
  title: 80,
  subject: 60,
  summary: 40_000,
  cards: 400,
  side: 800,
  quiz: 200,
  option: 400,
  explain: 1000,
} as const;

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** cards from anywhere (AI, storage, another device): two non-empty sides, no repeats */
export function cleanCards(raw: unknown, id: () => string, keep: LearnCard[] = []): LearnCard[] {
  const seen = new Set(keep.map((c) => c.front.toLowerCase()));
  const out: LearnCard[] = [];
  for (const c of Array.isArray(raw) ? raw : []) {
    if (!c || typeof c !== "object") continue;
    const r = c as Record<string, unknown>;
    const front = text(r.front, LIMITS.side);
    const back = text(r.back, LIMITS.side);
    if (!front || !back || seen.has(front.toLowerCase())) continue;
    seen.add(front.toLowerCase());
    out.push({ id: typeof r.id === "string" && r.id ? r.id : id(), front, back });
    if (keep.length + out.length >= LIMITS.cards) break;
  }
  return out;
}

/**
 * Quiz questions: stored ones carry `options` (right one first); the AI sends
 * `correct` and `wrong`. Either way: a prompt, four different answers.
 */
export function cleanQuiz(raw: unknown, id: () => string, keep: QuizQuestion[] = []): QuizQuestion[] {
  const seen = new Set(keep.map((q) => q.prompt.toLowerCase()));
  const out: QuizQuestion[] = [];
  for (const q of Array.isArray(raw) ? raw : []) {
    if (!q || typeof q !== "object") continue;
    const r = q as Record<string, unknown>;
    const prompt = text(r.prompt, LIMITS.option);
    const answers = Array.isArray(r.options)
      ? r.options.map((o) => text(o, LIMITS.option))
      : [text(r.correct, LIMITS.option), ...(Array.isArray(r.wrong) ? r.wrong : []).map((o) => text(o, LIMITS.option))];
    const options = answers.filter(Boolean).slice(0, 4);
    if (!prompt || options.length < 4 || new Set(options.map((o) => o.toLowerCase())).size < 4) continue;
    if (seen.has(prompt.toLowerCase())) continue;
    seen.add(prompt.toLowerCase());
    out.push({
      id: typeof r.id === "string" && r.id ? r.id : id(),
      prompt,
      options: options as QuizQuestion["options"],
      explain: text(r.explain, LIMITS.explain),
    });
    if (keep.length + out.length >= LIMITS.quiz) break;
  }
  return out;
}

function cleanProgress(raw: unknown, cards: LearnCard[]): Record<string, CardProgress> {
  const out: Record<string, CardProgress> = {};
  if (!raw || typeof raw !== "object") return out;
  const ids = new Set(cards.map((c) => c.id));
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!ids.has(k) || !v || typeof v !== "object") continue;
    const p = v as Record<string, unknown>;
    const n = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0);
    out[k] = { ok: n(p.ok), miss: n(p.miss), seen: typeof p.seen === "string" ? p.seen : "" };
  }
  return out;
}

/** a stored topic, whatever an older version or another device wrote */
export function cleanTopic(raw: unknown, id: () => string): LearnTopic | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const title = text(r.title, LIMITS.title);
  if (typeof r.id !== "string" || !r.id || !title) return null;
  const cards = cleanCards(r.cards, id);
  const now = new Date().toISOString();
  return {
    id: r.id,
    title,
    subject: text(r.subject, LIMITS.subject) || undefined,
    examDate: isDay(r.examDate) ? r.examDate : undefined,
    createdAt: typeof r.createdAt === "string" ? r.createdAt : now,
    updatedAt: typeof r.updatedAt === "string" ? r.updatedAt : now,
    summary: text(r.summary, LIMITS.summary),
    cards,
    quiz: cleanQuiz(r.quiz, id),
    progress: cleanProgress(r.progress, cards),
  };
}

export function cleanTopics(raw: unknown, id: () => string): LearnTopic[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: LearnTopic[] = [];
  for (const t of raw) {
    const topic = cleanTopic(t, id);
    if (topic && !seen.has(topic.id)) {
      seen.add(topic.id);
      out.push(topic);
    }
  }
  return out;
}

/** hardest first: missed most, then never seen, then the ones that sit */
export function orderCards(cards: LearnCard[], progress: Record<string, CardProgress>): LearnCard[] {
  const score = (c: LearnCard) => {
    const p = progress[c.id];
    if (!p || p.ok + p.miss === 0) return 0.5;
    return p.miss * 2 - p.ok;
  };
  return cards.map((c, i) => ({ c, i, s: score(c) })).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.c);
}

/** share of cards answered right more often than wrong */
export function knownShare(topic: Pick<LearnTopic, "cards" | "progress">): number {
  if (!topic.cards.length) return 0;
  const known = topic.cards.filter((c) => {
    const p = topic.progress[c.id];
    return p && p.ok > p.miss;
  }).length;
  return known / topic.cards.length;
}

const dayNumber = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
};

/** "Arbeit heute", "Arbeit morgen", "Arbeit in 3 Tagen"; null once it is past or when there is none */
export function examLabel(examDate: string | undefined, today: string): string | null {
  if (!examDate || !isDay(examDate)) return null;
  const days = dayNumber(examDate) - dayNumber(today);
  if (days < 0) return null;
  if (days === 0) return "Arbeit heute";
  if (days === 1) return "Arbeit morgen";
  return `Arbeit in ${days} Tagen`;
}
