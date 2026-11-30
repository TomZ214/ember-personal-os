import { NextResponse, type NextRequest } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { LIMITS, cleanCards, cleanQuiz } from "@/lib/learn/topics";

/**
 * Lernen: turns photos of slides or notes, and typed notes, into learning
 * material. One part per request (Spickzettel, Karteikarten, Quiz), which the
 * page asks for side by side: three short answers finish well inside the
 * function's time limit, one long one would not.
 *
 * Optional like every AI feature: needs ANTHROPIC_API_KEY on the server; the
 * page offers manual topics when GET reports it is not configured. The key
 * never reaches the browser, and every answer is cleaned before it goes back.
 */

export const maxDuration = 60;

const MODEL = "claude-opus-5-5";
const MEDIA_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
type MediaType = (typeof MEDIA_TYPES)[number];
const MAX_IMAGES = 8;
/** the page downsizes photos to ~1600 px JPEG; Netlify takes 6 MB per request */
const MAX_IMAGE_BASE64 = 3_000_000;
const MAX_TOTAL_BASE64 = 5_200_000;
const MAX_NOTES = 30_000;
const MAX_EXISTING = 6_000;

type Part = "summary" | "cards" | "quiz";
const PARTS: Part[] = ["summary", "cards", "quiz"];

const BASE = `Du hilfst einem Azubi, sich auf eine Klassenarbeit in der Berufsschule vorzubereiten. Du bekommst Fotos oder Screenshots von Unterrichtsfolien, Tafelbildern oder Mitschriften und/oder getippte Notizen.
Halte dich an das Material: übernimm Begriffe, Formeln, Schemata und Zahlenbeispiele genau so, wie sie dort stehen. Ergänze nur Standardwissen zum Thema, das sicher stimmt, und nichts, was dem Material widerspricht.
Schreib locker und natürlich, so wie ein guter Mitschüler etwas erklärt, nicht steif und ohne Floskeln.
Sprache: Deutsch. Ist das Material eindeutig in einer anderen Sprache (zum Beispiel im Englischunterricht), schreib in dieser Sprache.`;

const TASK: Record<Part, string> = {
  summary: `Schreib einen Spickzettel in Markdown: Abschnitte mit ## Überschrift, darunter kurze Stichpunkte mit "- ", wichtige Begriffe **fett**. Formeln und Rechenschemata als eigene Stichpunkte, dazu ein Rechenbeispiel aus dem Material, wenn es eins gibt. Zum Schluss ein Abschnitt "## Typische Fallen" mit 3 bis 5 Punkten.
So kurz wie möglich und so vollständig wie nötig: alles, was in der Arbeit drankommen kann. Keine Einleitung, kein Fazit.
Gib außerdem einen kurzen Titel für das Thema zurück (höchstens fünf Wörter).`,
  cards: `Erstelle 15 bis 30 Karteikarten. Vorderseite: eine kurze Frage oder ein Begriff. Rückseite: die Antwort in ein bis drei Sätzen, bei Formeln die Formel mit einem kurzen Beispiel.
Jede Karte fragt genau eine Sache ab. Zusammen decken die Karten alle wichtigen Begriffe, Formeln und Zusammenhänge des Materials ab.`,
  quiz: `Erstelle 10 bis 15 Multiple-Choice-Fragen, wie sie in einer Klassenarbeit vorkommen: Verständnisfragen und, wenn das Material Rechnungen enthält, auch Rechenaufgaben mit neuen Zahlen.
Jede Frage hat genau eine richtige Antwort und genau drei falsche, die plausibel klingen (typische Denkfehler) und ähnlich lang sind wie die richtige. Dazu eine kurze Erklärung in ein bis zwei Sätzen, warum die richtige Antwort stimmt, bei Rechenaufgaben mit Rechenweg.`,
};

const str = { type: "string" as const };
const SCHEMA: Record<Part, Record<string, unknown>> = {
  summary: {
    type: "object",
    properties: { title: str, summary: str },
    required: ["title", "summary"],
    additionalProperties: false,
  },
  cards: {
    type: "object",
    properties: {
      cards: {
        type: "array",
        items: {
          type: "object",
          properties: { front: str, back: str },
          required: ["front", "back"],
          additionalProperties: false,
        },
      },
    },
    required: ["cards"],
    additionalProperties: false,
  },
  quiz: {
    type: "object",
    properties: {
      quiz: {
        type: "array",
        items: {
          type: "object",
          properties: { prompt: str, correct: str, wrong: { type: "array", items: str }, explain: str },
          required: ["prompt", "correct", "wrong", "explain"],
          additionalProperties: false,
        },
      },
    },
    required: ["quiz"],
    additionalProperties: false,
  },
};

export async function GET() {
  return NextResponse.json({ configured: !!process.env.ANTHROPIC_API_KEY });
}

interface Body {
  part?: unknown;
  title?: unknown;
  notes?: unknown;
  images?: unknown;
  /** fronts or prompts that exist already, when material is added to a topic */
  existing?: unknown;
}

export async function POST(req: NextRequest) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ error: "not_configured" }, { status: 503 });
  }
  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  const part = body.part as Part;
  if (!PARTS.includes(part)) return NextResponse.json({ error: "invalid_part" }, { status: 400 });
  const title = typeof body.title === "string" ? body.title.trim().slice(0, LIMITS.title) : "";
  const notes = typeof body.notes === "string" ? body.notes.trim() : "";
  if (notes.length > MAX_NOTES) return NextResponse.json({ error: "text_too_long" }, { status: 413 });

  const images: { data: string; mediaType: MediaType }[] = [];
  let total = 0;
  for (const raw of Array.isArray(body.images) ? body.images : []) {
    const img = raw as { data?: unknown; mediaType?: unknown };
    const data = typeof img?.data === "string" ? img.data : "";
    const mediaType = img?.mediaType as MediaType;
    if (!data || data.length > MAX_IMAGE_BASE64 || !/^[A-Za-z0-9+/=]+$/.test(data) || !MEDIA_TYPES.includes(mediaType)) {
      return NextResponse.json({ error: "invalid_image" }, { status: 400 });
    }
    total += data.length;
    images.push({ data, mediaType });
  }
  if (images.length > MAX_IMAGES || total > MAX_TOTAL_BASE64) {
    return NextResponse.json({ error: "too_many_images" }, { status: 413 });
  }
  if (!notes && !images.length) return NextResponse.json({ error: "empty" }, { status: 400 });

  const existing = Array.isArray(body.existing)
    ? body.existing.filter((e): e is string => typeof e === "string").join("\n").slice(0, MAX_EXISTING)
    : "";

  const content: Anthropic.Beta.BetaContentBlockParam[] = images.map((img) => ({
    type: "image",
    source: { type: "base64", media_type: img.mediaType, data: img.data },
  }));
  const ask = [
    title && `Thema: ${title}`,
    notes && `Notizen:\n${notes}`,
    existing && (part === "summary"
      ? `Zu diesem Thema gibt es schon einen Spickzettel. Schreib nur, was das neue Material ergänzt, als eigene Abschnitte. Vorhanden sind schon:\n${existing}`
      : `Diese gibt es schon, wiederhole sie nicht:\n${existing}`),
    images.length ? `${images.length === 1 ? "Ein Foto" : `${images.length} Fotos`} vom Material hängen an.` : "",
  ].filter(Boolean).join("\n\n");
  content.push({ type: "text", text: ask });

  try {
    const client = new Anthropic();
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: part === "summary" ? 6000 : 8000,
      system: `${BASE}\n\n${TASK[part]}`,
      messages: [{ role: "user", content }],
      // short, well-defined writing: low effort keeps each part well inside the time limit
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA[part] } },
      // if a safety classifier ever declines, retry on the previous Opus instead of failing
      betas: ["server-side-fallback-2026-06-01"],
      fallbacks: [{ model: "claude-opus-4-8" }],
    });
    if (response.stop_reason === "refusal") {
      return NextResponse.json({ error: "refused" }, { status: 422 });
    }
    if (response.stop_reason === "max_tokens") {
      return NextResponse.json({ error: "too_long" }, { status: 502 });
    }
    const out = response.content.find((b) => b.type === "text");
    const parsed = (out?.type === "text" ? JSON.parse(out.text) : {}) as Record<string, unknown>;
    // ids are the page's business; these only travel back to it
    const noId = () => "";
    if (part === "summary") {
      return NextResponse.json({
        title: typeof parsed.title === "string" ? parsed.title.trim().slice(0, LIMITS.title) : "",
        summary: typeof parsed.summary === "string" ? parsed.summary.trim().slice(0, LIMITS.summary) : "",
      });
    }
    if (part === "cards") {
      return NextResponse.json({ cards: cleanCards(parsed.cards, noId).map(({ front, back }) => ({ front, back })) });
    }
    return NextResponse.json({
      quiz: cleanQuiz(parsed.quiz, noId).map(({ prompt, options, explain }) => ({ prompt, options, explain })),
    });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) {
      return NextResponse.json({ error: "rate_limited" }, { status: 429 });
    }
    if (e instanceof Anthropic.APIError) {
      return NextResponse.json({ error: `ai_failed_${e.status ?? "unknown"}` }, { status: 502 });
    }
    console.error("[ai/learn]", e);
    return NextResponse.json({ error: "ai_failed" }, { status: 502 });
  }
}
