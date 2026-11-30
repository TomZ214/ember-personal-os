"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ImagePlus, Loader2, Sparkles, Trash2, X } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input, Label, Textarea } from "@/components/ui/inputs";
import { toast } from "@/components/ui/toast";
import { useEmber } from "@/lib/store";
import { LIMITS, cleanCards, cleanQuiz, type LearnTopic } from "@/lib/learn/topics";
import { fitPhotos, generatePart, learnAiConfigured, type Generated, type Part } from "@/lib/learn/generate";

export type SheetMode = { kind: "new" } | { kind: "add"; topic: LearnTopic } | { kind: "edit"; topic: LearnTopic };

const PARTS: Part[] = ["summary", "cards", "quiz"];
const PART_LABEL: Record<Part, string> = { summary: "Spickzettel", cards: "Karteikarten", quiz: "Quiz" };
type PartState = "wait" | "done" | "fail";
const MAX_PHOTOS = 8;
const uid = () => crypto.randomUUID();

/** headings of a Spickzettel, so an addition does not repeat what is there */
const headings = (md: string) => md.split("\n").filter((l) => /^#{1,3}\s/.test(l)).map((l) => l.replace(/^#+\s*/, ""));

/**
 * New topic, more material for a topic, or its details. Photos and notes go
 * to the AI, which writes the three parts side by side; a part that fails
 * is reported and can be asked for again with "Material ergänzen".
 * Remount it (a new `key`) for every opening: each starts empty.
 */
export function TopicSheet({ mode, open, onClose }: { mode: SheetMode; open: boolean; onClose: () => void }) {
  const router = useRouter();
  const addTopic = useEmber((s) => s.addLearnTopic);
  const update = useEmber((s) => s.updateLearnTopic);
  const remove = useEmber((s) => s.deleteLearnTopic);
  const current = mode.kind === "new" ? null : mode.topic;

  const [title, setTitle] = useState(current?.title ?? "");
  const [subject, setSubject] = useState(current?.subject ?? "");
  const [examDate, setExamDate] = useState(current?.examDate ?? "");
  const [photos, setPhotos] = useState<{ file: File; url: string }[]>([]);
  const [notes, setNotes] = useState("");
  const [ai, setAi] = useState(false);
  const [busy, setBusy] = useState(false);
  const [parts, setParts] = useState<Record<Part, PartState> | null>(null);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const urls = useRef<string[]>([]);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    void learnAiConfigured().then(setAi);
    const held = urls.current;
    return () => {
      abort.current?.abort();
      held.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const close = () => {
    abort.current?.abort();
    onClose();
  };

  const pick = (list: FileList | null) => {
    if (!list) return;
    const room = MAX_PHOTOS - photos.length;
    const chosen = [...list].filter((f) => f.type.startsWith("image/")).slice(0, room);
    if (list.length > room) toast(`Höchstens ${MAX_PHOTOS} Fotos auf einmal`, "info");
    const next = chosen.map((file) => ({ file, url: URL.createObjectURL(file) }));
    urls.current.push(...next.map((n) => n.url));
    setPhotos((p) => [...p, ...next]);
  };
  const unpick = (url: string) => {
    URL.revokeObjectURL(url);
    setPhotos((p) => p.filter((x) => x.url !== url));
  };

  const hasMaterial = photos.length > 0 || notes.trim().length > 0;

  const generate = async () => {
    const ctl = new AbortController();
    abort.current = ctl;
    setBusy(true);
    setError("");
    setParts({ summary: "wait", cards: "wait", quiz: "wait" });
    try {
      const fitted = await fitPhotos(photos.map((p) => p.file));
      const input = { title: title.trim() || current?.title || "", notes: notes.trim(), photos: fitted };
      const existing: Record<Part, string[] | undefined> = current
        ? { summary: headings(current.summary), cards: current.cards.map((c) => c.front), quiz: current.quiz.map((q) => q.prompt) }
        : { summary: undefined, cards: undefined, quiz: undefined };
      const results = await Promise.allSettled(
        PARTS.map(async (part) => {
          try {
            const r = await generatePart(part, { ...input, existing: existing[part] }, ctl.signal);
            setParts((s) => (s ? { ...s, [part]: "done" } : s));
            return r;
          } catch (e) {
            setParts((s) => (s ? { ...s, [part]: "fail" } : s));
            throw e;
          }
        }),
      );
      if (ctl.signal.aborted) return;
      const failed = PARTS.filter((_, i) => results[i].status === "rejected");
      if (failed.length === PARTS.length) {
        const reason = (results[0] as PromiseRejectedResult).reason;
        throw reason instanceof Error ? reason : new Error(String(reason));
      }
      const got: Generated = Object.assign({}, ...results.map((r) => (r.status === "fulfilled" ? r.value : {})));

      if (current) {
        const cards = cleanCards(got.cards, uid, current.cards);
        const quiz = cleanQuiz(got.quiz, uid, current.quiz);
        update(current.id, {
          summary: [current.summary, got.summary ?? ""].filter(Boolean).join("\n\n").slice(0, LIMITS.summary),
          cards: [...current.cards, ...cards],
          quiz: [...current.quiz, ...quiz],
        });
        toast(`${cards.length} Karten und ${quiz.length} Fragen dazu`);
      } else {
        const now = new Date().toISOString();
        const topic: LearnTopic = {
          id: uid(),
          title: (title.trim() || got.title || "Neues Thema").slice(0, LIMITS.title),
          subject: subject.trim().slice(0, LIMITS.subject) || undefined,
          examDate: examDate || undefined,
          createdAt: now,
          updatedAt: now,
          summary: got.summary ?? "",
          cards: cleanCards(got.cards, uid),
          quiz: cleanQuiz(got.quiz, uid),
          progress: {},
        };
        addTopic(topic);
        router.push(`/lernen/${topic.id}`);
      }
      if (failed.length) {
        toast(`${failed.map((p) => PART_LABEL[p]).join(" und ")} hat nicht geklappt. Mit „Material ergänzen“ geht es nochmal.`, "info");
      }
      onClose();
    } catch (e) {
      if (!ctl.signal.aborted) setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (abort.current === ctl) abort.current = null;
      setBusy(false);
    }
  };

  /** without AI: the topic with whatever was typed as its Spickzettel */
  const createByHand = () => {
    const now = new Date().toISOString();
    const topic: LearnTopic = {
      id: uid(),
      title: (title.trim() || "Neues Thema").slice(0, LIMITS.title),
      subject: subject.trim().slice(0, LIMITS.subject) || undefined,
      examDate: examDate || undefined,
      createdAt: now,
      updatedAt: now,
      summary: notes.trim().slice(0, LIMITS.summary),
      cards: [],
      quiz: [],
      progress: {},
    };
    addTopic(topic);
    router.push(`/lernen/${topic.id}`);
    onClose();
  };

  const saveDetails = () => {
    if (!current || !title.trim()) return;
    update(current.id, {
      title: title.trim().slice(0, LIMITS.title),
      subject: subject.trim().slice(0, LIMITS.subject) || undefined,
      examDate: examDate || undefined,
    });
    toast("Gespeichert");
    onClose();
  };

  const deleteTopic = () => {
    if (!current) return;
    remove(current.id);
    toast("Thema gelöscht", "info");
    onClose();
    router.push("/lernen");
  };

  const heading = mode.kind === "new" ? "Neues Thema" : mode.kind === "add" ? "Material ergänzen" : "Thema bearbeiten";

  return (
    <Modal open={open} onClose={close} title={heading}>
      <div lang="de" className="flex flex-col gap-4">
        {mode.kind !== "add" && (
          <>
            <label>
              <Label>Titel</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={LIMITS.title}
                placeholder={mode.kind === "new" ? "Leer lassen: die KI schlägt einen vor" : ""} />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label>
                <Label>Fach</Label>
                <Input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={LIMITS.subject} placeholder="z. B. Bankwirtschaft" />
              </label>
              <label>
                <Label>Arbeit am</Label>
                <Input type="date" value={examDate} onChange={(e) => setExamDate(e.target.value)} />
              </label>
            </div>
          </>
        )}

        {mode.kind !== "edit" && (
          <>
            <div>
              <Label>Fotos von Folien, Tafel oder Mitschrift</Label>
              <div className="grid grid-cols-4 gap-2">
                {photos.map((p, i) => (
                  <div key={p.url} className="relative aspect-square overflow-hidden rounded-xl border border-white/[0.1]">
                    {/* eslint-disable-next-line @next/next/no-img-element -- a local blob preview, nothing to optimise */}
                    <img src={p.url} alt={`Foto ${i + 1}`} className="h-full w-full object-cover" />
                    <button type="button" onClick={() => unpick(p.url)} disabled={busy} aria-label={`Foto ${i + 1} entfernen`}
                      className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-[#fff]">
                      <X size={14} />
                    </button>
                  </div>
                ))}
                {photos.length < MAX_PHOTOS && (
                  <label className="tile flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-xl text-[11px] text-muted hover:text-ink">
                    <ImagePlus size={20} strokeWidth={1.8} />
                    Fotos
                    <input type="file" accept="image/*" multiple className="sr-only" disabled={busy}
                      onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />
                  </label>
                )}
              </div>
            </div>
            <label>
              <Label>{mode.kind === "new" && !ai ? "Spickzettel oder Notizen" : "Notizen (optional)"}</Label>
              <Textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} disabled={busy}
                placeholder="Text einfügen: Stichpunkte, abgetippte Folien, was der Lehrer gesagt hat" />
            </label>
          </>
        )}

        {parts && (
          <ul className="tile flex flex-col gap-1.5 rounded-xl px-3.5 py-3 text-sm" aria-live="polite">
            {PARTS.map((part) => (
              <li key={part} className="flex items-center gap-2">
                {parts[part] === "wait" && <Loader2 size={15} className="animate-spin text-muted" />}
                {parts[part] === "done" && <Check size={15} className="text-success" />}
                {parts[part] === "fail" && <X size={15} className="text-danger" />}
                <span className={parts[part] === "wait" ? "text-muted" : ""}>{PART_LABEL[part]}</span>
              </li>
            ))}
            <li className="mt-1 text-xs text-faint">Dauert meist 20 bis 40 Sekunden.</li>
          </ul>
        )}

        {error && <p className="text-[13px] text-danger">{error}</p>}
        {mode.kind !== "edit" && !ai && (
          <p className="text-[13px] text-muted">
            Die KI ist auf dem Server nicht eingerichtet (ANTHROPIC_API_KEY bei Netlify). Du kannst das Thema trotzdem anlegen und Karten selbst schreiben.
          </p>
        )}

        {mode.kind === "edit" ? (
          <>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={close}>Abbrechen</Button>
              <Button variant="primary" onClick={saveDetails} disabled={!title.trim()}>Speichern</Button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] pt-4">
              {confirmDelete ? (
                <>
                  <span className="text-[13px] text-muted">Mit allen Karten und Fragen löschen?</span>
                  <div className="flex gap-2">
                    <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>Nein</Button>
                    <Button size="sm" variant="danger" onClick={deleteTopic}>Ja, löschen</Button>
                  </div>
                </>
              ) : (
                <Button size="sm" variant="danger" onClick={() => setConfirmDelete(true)}><Trash2 size={14} /> Thema löschen</Button>
              )}
            </div>
          </>
        ) : (
          <div className="flex flex-wrap justify-end gap-2">
            {mode.kind === "new" && (
              <Button variant={ai ? "ghost" : "primary"} onClick={createByHand} disabled={busy || (!title.trim() && !notes.trim())}>
                {ai ? "Ohne KI anlegen" : "Anlegen"}
              </Button>
            )}
            {ai && (
              <Button variant="primary" onClick={generate} disabled={busy || !hasMaterial}>
                {busy ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
                {mode.kind === "new" ? "Mit KI erstellen" : "Mit KI ergänzen"}
              </Button>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
