"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ChevronLeft, Pencil, Plus, SearchX } from "lucide-react";
import { useEmber, useHydrated } from "@/lib/store";
import { todayKey } from "@/lib/dates";
import { Button } from "@/components/ui/Button";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { ControllingTopic } from "@/components/learn/ControllingTopic";
import { TopicView } from "@/components/learn/TopicView";
import { TopicSheet, type SheetMode } from "@/components/learn/TopicSheet";
import { BUILTIN_TOPICS, examLabel } from "@/lib/learn/topics";

function Back() {
  return (
    <Link href="/lernen" className="mb-2 inline-flex items-center gap-1 text-[13px] text-muted hover:text-ink">
      <ChevronLeft size={15} /> Lernen
    </Link>
  );
}

/** one topic: Controlling is built in, everything else is the user's own */
export default function LernThemaPage() {
  const { id } = useParams<{ id: string }>();
  const hydrated = useHydrated();
  const topic = useEmber((s) => s.learn.find((t) => t.id === id));
  const [sheet, setSheet] = useState<{ key: number; mode: SheetMode } | null>(null);
  const [open, setOpen] = useState(false);
  const show = (mode: SheetMode) => { setSheet((s) => ({ key: (s?.key ?? 0) + 1, mode })); setOpen(true); };

  const builtin = BUILTIN_TOPICS.find((b) => b.id === id);
  if (builtin) {
    return (
      <div lang="de">
        <Back />
        <PageHeader title={builtin.title} sub={builtin.blurb} />
        <ControllingTopic />
      </div>
    );
  }

  if (!hydrated) return <div className="skeleton h-[70vh]" style={{ borderRadius: 18 }} />;

  if (!topic) {
    return (
      <div lang="de">
        <Back />
        <div className="panel">
          <EmptyState icon={<SearchX />} title="Dieses Thema gibt es nicht (mehr)"
            hint="Vielleicht wurde es gelöscht oder ist auf diesem Gerät noch nicht synchronisiert."
            action={<Link href="/lernen" className="text-sm font-medium text-accent">Zu allen Themen</Link>} />
        </div>
      </div>
    );
  }

  const exam = examLabel(topic.examDate, todayKey());
  const sub = [topic.subject, exam, `${topic.cards.length} Karten · ${topic.quiz.length} Fragen`].filter(Boolean).join(" · ");

  return (
    <div lang="de">
      <Back />
      <PageHeader
        title={topic.title}
        sub={sub}
        actions={
          <>
            <Button onClick={() => show({ kind: "add", topic })}><Plus size={16} /> Material ergänzen</Button>
            <Button variant="ghost" onClick={() => show({ kind: "edit", topic })} aria-label="Thema bearbeiten" className="w-10 px-0">
              <Pencil size={16} />
            </Button>
          </>
        }
      />
      <TopicView topic={topic} />
      {sheet && <TopicSheet key={sheet.key} mode={sheet.mode} open={open} onClose={() => setOpen(false)} />}
    </div>
  );
}
