"use client";

import { useState } from "react";
import Link from "next/link";
import { Calculator, Plus, Sparkles } from "lucide-react";
import { useEmber, useHydrated } from "@/lib/store";
import { todayKey } from "@/lib/dates";
import { Button } from "@/components/ui/Button";
import { Badge, PageHeader, ProgressRing } from "@/components/ui/misc";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { TopicSheet } from "@/components/learn/TopicSheet";
import { BUILTIN_TOPICS, examLabel, knownShare, type LearnTopic } from "@/lib/learn/topics";
import { QUIZ, SORT_CARDS } from "@/lib/learn/controlling";

/** an Arbeit coming up first (soonest on top), then the topic touched last */
const byUrgency = (today: string) => (a: LearnTopic, b: LearnTopic) => {
  const ua = a.examDate && a.examDate >= today ? a.examDate : "9999";
  const ub = b.examDate && b.examDate >= today ? b.examDate : "9999";
  return ua.localeCompare(ub) || b.updatedAt.localeCompare(a.updatedAt);
};

/**
 * Lernen: every topic as a card. The user's own topics come from photos or
 * notes (the AI writes Spickzettel, Karteikarten and Quiz) or are typed by
 * hand; Controlling is built in, with its calculator drill. German like the
 * school it is for.
 */
export default function LernenPage() {
  const hydrated = useHydrated();
  const topics = useEmber((s) => s.learn);
  // every opening mounts a fresh sheet; 0 means never opened
  const [sheetKey, setSheetKey] = useState(0);
  const [open, setOpen] = useState(false);
  const openSheet = () => { setSheetKey((k) => k + 1); setOpen(true); };

  if (!hydrated) return <div className="skeleton h-[70vh]" style={{ borderRadius: 18 }} />;

  const today = todayKey();
  const sorted = [...topics].sort(byUrgency(today));
  const builtin = BUILTIN_TOPICS[0];

  return (
    <div lang="de">
      <PageHeader
        title="Lernen"
        sub={topics.length ? `${topics.length + 1} Themen` : "Fotos von Folien rein, Spickzettel, Karteikarten und Quiz raus"}
        actions={<Button variant="primary" onClick={openSheet}><Plus size={16} /> Neues Thema</Button>}
      />

      <div className="stagger grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {sorted.map((t) => <TopicCard key={t.id} topic={t} today={today} />)}

        <Link href={`/lernen/${builtin.id}`} className="panel panel-hover flex flex-col p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold leading-snug">{builtin.title}</h2>
              <p className="mt-1 text-[13px] leading-relaxed text-muted">{builtin.blurb}</p>
            </div>
            <span className="icon-tile flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border border-white/[0.10] bg-white/[0.06]">
              <Calculator size={20} strokeWidth={1.8} />
            </span>
          </div>
          <p className="num mt-auto pt-4 text-xs text-faint">{QUIZ.length} Fragen · {SORT_CARDS.length} Zuordnungen · Rechentrainer</p>
        </Link>

        <button type="button" onClick={openSheet}
          className="tile flex min-h-36 flex-col items-start justify-center gap-1.5 rounded-[var(--radius-card)] p-5 text-left hover:bg-white/[0.07]">
          <span className="flex items-center gap-2 text-[15px] font-semibold"><Sparkles size={17} className="text-accent" /> Neues Thema</span>
          <span className="text-[13px] leading-relaxed text-muted">
            Fotografier die Folien oder füg Notizen ein. Die KI macht daraus Spickzettel, Karteikarten und Quiz.
          </span>
        </button>
      </div>

      {sheetKey > 0 && <TopicSheet key={sheetKey} mode={{ kind: "new" }} open={open} onClose={() => setOpen(false)} />}
    </div>
  );
}

function TopicCard({ topic, today }: { topic: LearnTopic; today: string }) {
  const exam = examLabel(topic.examDate, today);
  const share = knownShare(topic);
  return (
    <Link href={`/lernen/${topic.id}`} className="panel panel-hover flex flex-col p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold leading-snug">{topic.title}</h2>
          {topic.subject && <p className="mt-1 text-[13px] text-muted">{topic.subject}</p>}
          {exam && <Badge color={exam.endsWith("heute") || exam.endsWith("morgen") ? "rose" : "amber"} className="mt-2">{exam}</Badge>}
        </div>
        {topic.cards.length > 0 && (
          <ProgressRing value={share} size={48} stroke={4}>
            <AnimatedNumber value={share * 100} from={0} spring="fill" format={(n) => `${Math.round(n)}%`} className="num text-[11px] font-semibold" />
          </ProgressRing>
        )}
      </div>
      <p className="num mt-auto pt-4 text-xs text-faint">{topic.cards.length} Karten · {topic.quiz.length} Fragen</p>
    </Link>
  );
}
