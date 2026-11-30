"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input, Label, Textarea } from "@/components/ui/inputs";
import { toast } from "@/components/ui/toast";
import { useEmber } from "@/lib/store";
import { cleanCards, cleanQuiz, type LearnCard, type LearnTopic } from "@/lib/learn/topics";

const uid = () => crypto.randomUUID();

/**
 * Karten bearbeiten: every card as two fields, edited as a draft and saved
 * together, so a half-typed card never lands in the drill.
 */
export function CardEditor({ topic, onDone }: { topic: LearnTopic; onDone: () => void }) {
  const update = useEmber((s) => s.updateLearnTopic);
  // the empty first row gets a real id only when it is saved
  const [rows, setRows] = useState<LearnCard[]>(() => [{ id: "new", front: "", back: "" }, ...topic.cards]);

  const set = (id: string, patch: Partial<LearnCard>) => setRows((r) => r.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  const save = () => {
    const cards = cleanCards(rows.map((c) => (c.id === "new" ? { ...c, id: uid() } : c)), uid);
    const ids = new Set(cards.map((c) => c.id));
    const progress = Object.fromEntries(Object.entries(topic.progress).filter(([k]) => ids.has(k)));
    update(topic.id, { cards, progress });
    toast(`${cards.length} Karten gespeichert`);
    onDone();
  };

  return (
    <div className="panel p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold">Karten bearbeiten</h2>
        <Button size="sm" onClick={() => setRows((r) => [{ id: uid(), front: "", back: "" }, ...r])}>
          <Plus size={14} /> Karte
        </Button>
      </div>
      <p className="mt-1 text-[13px] text-muted">Leere Karten fallen beim Speichern weg.</p>
      <ul className="mt-3 flex flex-col gap-3">
        {rows.map((c, i) => (
          <li key={c.id} className="tile flex gap-2 rounded-xl p-3">
            <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
              <Textarea aria-label={`Vorderseite ${i + 1}`} rows={2} value={c.front} placeholder="Vorderseite: Frage oder Begriff"
                onChange={(e) => set(c.id, { front: e.target.value })} />
              <Textarea aria-label={`Rückseite ${i + 1}`} rows={2} value={c.back} placeholder="Rückseite: Antwort"
                onChange={(e) => set(c.id, { back: e.target.value })} />
            </div>
            <button type="button" onClick={() => setRows((r) => r.filter((x) => x.id !== c.id))} aria-label={`Karte ${i + 1} löschen`}
              className="self-start rounded-lg p-2 text-faint hover:text-danger">
              <Trash2 size={15} />
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>Abbrechen</Button>
        <Button variant="primary" onClick={save}>Speichern</Button>
      </div>
    </div>
  );
}

/** Fragen bearbeiten: remove a bad one, add your own with three wrong answers */
export function QuizEditor({ topic, onDone }: { topic: LearnTopic; onDone: () => void }) {
  const update = useEmber((s) => s.updateLearnTopic);
  const [prompt, setPrompt] = useState("");
  const [right, setRight] = useState("");
  const [wrong, setWrong] = useState(["", "", ""]);
  const [explain, setExplain] = useState("");

  const draft = [{ prompt, correct: right, wrong, explain }];
  const valid = cleanQuiz(draft, () => "", topic.quiz).length > 0;
  const add = () => {
    const added = cleanQuiz(draft, uid, topic.quiz);
    if (!added.length) return;
    update(topic.id, { quiz: [...topic.quiz, ...added] });
    setPrompt(""); setRight(""); setWrong(["", "", ""]); setExplain("");
    toast("Frage hinzugefügt");
  };

  return (
    <div className="panel p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold">Fragen bearbeiten</h2>
        <Button size="sm" variant="ghost" onClick={onDone}>Fertig</Button>
      </div>

      <div className="mt-3 grid gap-3">
        <label>
          <Label>Frage</Label>
          <Textarea rows={2} value={prompt} onChange={(e) => setPrompt(e.target.value)} />
        </label>
        <label>
          <Label>Richtige Antwort</Label>
          <Input value={right} onChange={(e) => setRight(e.target.value)} />
        </label>
        <div className="grid gap-2 sm:grid-cols-3">
          {wrong.map((w, i) => (
            <label key={i}>
              <Label>Falsche Antwort {i + 1}</Label>
              <Input value={w} onChange={(e) => setWrong((list) => list.map((x, j) => (j === i ? e.target.value : x)))} />
            </label>
          ))}
        </div>
        <label>
          <Label>Erklärung (optional)</Label>
          <Input value={explain} onChange={(e) => setExplain(e.target.value)} />
        </label>
        <div className="flex justify-end">
          <Button variant="primary" onClick={add} disabled={!valid}><Plus size={15} /> Frage hinzufügen</Button>
        </div>
      </div>

      {topic.quiz.length > 0 && (
        <ul className="mt-5 flex flex-col gap-2 border-t border-white/[0.08] pt-4">
          {topic.quiz.map((q, i) => (
            <li key={q.id} className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{i + 1}. {q.prompt}</p>
                <p className="mt-0.5 text-[13px] text-success">{q.options[0]}</p>
              </div>
              <button type="button" aria-label={`Frage ${i + 1} löschen`} className="rounded-lg p-2 text-faint hover:text-danger"
                onClick={() => update(topic.id, { quiz: topic.quiz.filter((x) => x.id !== q.id) })}>
                <Trash2 size={15} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
