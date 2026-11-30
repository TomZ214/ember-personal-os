"use client";

import { useState } from "react";
import { Layers, ListChecks, NotebookText, Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Segmented } from "@/components/ui/Segmented";
import { EmptyState } from "@/components/ui/misc";
import { Textarea } from "@/components/ui/inputs";
import { toast } from "@/components/ui/toast";
import { useEmber } from "@/lib/store";
import { renderMarkdown } from "@/lib/markdown";
import { LIMITS, type LearnTopic } from "@/lib/learn/topics";
import { Flashcards } from "./Flashcards";
import { Quiz } from "./Quiz";
import { CardEditor, QuizEditor } from "./TopicEditors";

type Tab = "spick" | "karten" | "quiz";

/**
 * One of the user's own topics: Spickzettel, Karteikarten and Quiz, each
 * editable by hand. The drills remount when their content changes, so an
 * edit never leaves a stale card on screen.
 */
export function TopicView({ topic }: { topic: LearnTopic }) {
  const update = useEmber((s) => s.updateLearnTopic);
  const [tab, setTab] = useState<Tab>(topic.cards.length ? "karten" : "spick");
  const [editing, setEditing] = useState<Tab | null>(null);
  const [draft, setDraft] = useState("");

  const tabs = [
    { id: "spick", label: "Spickzettel" },
    { id: "karten", label: `Karteikarten ${topic.cards.length}` },
    { id: "quiz", label: `Quiz ${topic.quiz.length}` },
  ] as const;

  const editSummary = () => { setDraft(topic.summary); setEditing("spick"); };
  const saveSummary = () => {
    update(topic.id, { summary: draft.trim().slice(0, LIMITS.summary) });
    setEditing(null);
    toast("Spickzettel gespeichert");
  };
  const cardsKey = topic.cards.map((c) => c.id).join();
  const quizKey = topic.quiz.map((q) => q.id).join();

  return (
    <div className="space-y-5">
      <div className="-mx-1 overflow-x-auto px-1 pb-1">
        <Segmented label="Lernmodus" value={tab} onChange={(t) => { setTab(t); setEditing(null); }} options={tabs} />
      </div>

      {tab === "spick" && (
        <div key="spick" className="view-turn">
          {editing === "spick" ? (
            <div className="panel p-5">
              <h2 className="text-[15px] font-semibold">Spickzettel bearbeiten</h2>
              <p className="mt-1 text-[13px] text-muted">## für Überschriften, - für Stichpunkte, **fett** für Begriffe.</p>
              <Textarea className="mt-3 min-h-[50vh] font-mono text-[13px]" value={draft} onChange={(e) => setDraft(e.target.value)} />
              <div className="mt-3 flex justify-end gap-2">
                <Button variant="ghost" onClick={() => setEditing(null)}>Abbrechen</Button>
                <Button variant="primary" onClick={saveSummary}>Speichern</Button>
              </div>
            </div>
          ) : topic.summary ? (
            <article className="panel p-5 sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[13px] font-medium text-muted">Spickzettel</h2>
                <Button size="sm" variant="ghost" onClick={editSummary}><Pencil size={14} /> Bearbeiten</Button>
              </div>
              {/* renderMarkdown escapes everything first: safe to inject */}
              <div className="prose-ember text-[15px]" dangerouslySetInnerHTML={{ __html: renderMarkdown(topic.summary) }} />
            </article>
          ) : (
            <div className="panel">
              <EmptyState icon={<NotebookText />} title="Noch kein Spickzettel"
                hint="Schreib ihn selbst, oder lass ihn mit „Material ergänzen“ aus Fotos erstellen."
                action={<Button onClick={editSummary}><Pencil size={15} /> Schreiben</Button>} />
            </div>
          )}
        </div>
      )}

      {tab === "karten" && (
        <div key="karten" className="view-turn space-y-4">
          {editing === "karten" ? (
            <CardEditor topic={topic} onDone={() => setEditing(null)} />
          ) : topic.cards.length ? (
            <>
              <Flashcards key={cardsKey} topic={topic} />
              <div className="flex justify-end">
                <Button size="sm" variant="ghost" onClick={() => setEditing("karten")}><Pencil size={14} /> Karten bearbeiten</Button>
              </div>
            </>
          ) : (
            <div className="panel">
              <EmptyState icon={<Layers />} title="Noch keine Karteikarten"
                hint="Schreib welche, oder lass sie mit „Material ergänzen“ aus Fotos erstellen."
                action={<Button onClick={() => setEditing("karten")}><Plus size={15} /> Karten schreiben</Button>} />
            </div>
          )}
        </div>
      )}

      {tab === "quiz" && (
        <div key="quiz" className="view-turn space-y-4">
          {editing === "quiz" ? (
            <QuizEditor topic={topic} onDone={() => setEditing(null)} />
          ) : topic.quiz.length ? (
            <>
              <Quiz key={quizKey} questions={topic.quiz} />
              <div className="flex justify-end">
                <Button size="sm" variant="ghost" onClick={() => setEditing("quiz")}><Pencil size={14} /> Fragen bearbeiten</Button>
              </div>
            </>
          ) : (
            <div className="panel">
              <EmptyState icon={<ListChecks />} title="Noch keine Quizfragen"
                hint="Schreib eigene, oder lass sie mit „Material ergänzen“ aus Fotos erstellen."
                action={<Button onClick={() => setEditing("quiz")}><Plus size={15} /> Frage schreiben</Button>} />
            </div>
          )}
        </div>
      )}

    </div>
  );
}
