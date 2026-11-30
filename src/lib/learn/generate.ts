"use client";

/**
 * The page's side of the AI route: shrinks photos so a handful of slides fits
 * one request, then asks for the three parts side by side. A part that fails
 * does not take the others down; the caller decides what to keep.
 */

export type Part = "summary" | "cards" | "quiz";

export interface Photo {
  /** base64 JPEG without the data: prefix */
  data: string;
  preview: string;
}

export interface Generated {
  title?: string;
  summary?: string;
  cards?: { front: string; back: string }[];
  quiz?: { prompt: string; options: string[]; explain: string }[];
}

/** asked once per page load */
let configured: Promise<boolean> | null = null;
export const learnAiConfigured = () =>
  (configured ??= fetch("/api/ai/learn")
    .then((r) => (r.ok ? r.json() : { configured: false }))
    .then((d: { configured?: boolean }) => !!d.configured)
    .catch(() => false));

/** slides need sharper text than a plate of food: ~1600 px on the long edge */
export async function photoToJpeg(file: File, edge = 1600, quality = 0.8): Promise<Photo> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Das Bild ließ sich nicht öffnen."));
      el.src = url;
    });
    const scaleBy = Math.min(1, edge / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scaleBy));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scaleBy));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Das Bild ließ sich nicht verkleinern.");
    // white under transparent screenshots, or JPEG turns them black
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const preview = canvas.toDataURL("image/jpeg", quality);
    return { data: preview.slice(preview.indexOf(",") + 1), preview };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** keeps a request under Netlify's 6 MB: re-encodes smaller until the photos fit */
export async function fitPhotos(files: File[], budget = 4_800_000): Promise<Photo[]> {
  for (const [edge, quality] of [[1600, 0.8], [1400, 0.7], [1200, 0.62], [1000, 0.55]] as const) {
    const photos = await Promise.all(files.map((f) => photoToJpeg(f, edge, quality)));
    if (photos.reduce((a, p) => a + p.data.length, 0) <= budget) return photos;
  }
  throw new Error("Zu viele oder zu große Fotos auf einmal. Nimm weniger Fotos.");
}

const MESSAGES: Record<string, string> = {
  not_configured: "Die KI ist auf dem Server nicht eingerichtet.",
  rate_limited: "Die KI ist gerade ausgelastet. Versuch es in einer Minute nochmal.",
  too_many_images: "Zu viele Fotos auf einmal. Höchstens acht.",
  text_too_long: "Die Notizen sind zu lang.",
  refused: "Die KI wollte dazu nichts erstellen.",
  too_long: "Das Material war zu umfangreich. Teil es auf zwei Themen auf.",
};

export async function generatePart(
  part: Part,
  input: { title: string; notes: string; photos: Photo[]; existing?: string[] },
  signal?: AbortSignal,
): Promise<Generated> {
  const res = await fetch("/api/ai/learn", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal,
    body: JSON.stringify({
      part,
      title: input.title,
      notes: input.notes,
      images: input.photos.map((p) => ({ data: p.data, mediaType: "image/jpeg" })),
      existing: input.existing,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as Generated & { error?: string };
  if (!res.ok) throw new Error(MESSAGES[data.error ?? ""] ?? "Die KI hat gerade nicht geantwortet. Versuch es nochmal.");
  return data;
}
