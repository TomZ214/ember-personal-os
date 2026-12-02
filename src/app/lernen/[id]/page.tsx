"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Calculator, CalendarDays, FileText, Layers, ListChecks, Play, RotateCcw, Shapes, SearchX, Shuffle, Trophy,
} from "lucide-react";
import { useEmber, useHydrated } from "@/lib/store";
import { todayKey } from "@/lib/dates";
import { Button } from "@/components/ui/Button";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { toast } from "@/components/ui/toast";
import { Back, ExamBadge, StageBar } from "@/components/learn/bits";
import { ExamSheet } from "@/components/learn/sheets";
import { packById } from "@/lib/learn/packs";
import { buildSession, examOf, packStats } from "@/lib/learn/srs";

const MODE_ICON = { rechnen: Calculator, abrechnung: Calculator } as const;

/** one topic: where it stands, and every way to learn it */
export default function LernThemaPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const hydrated = useHydrated();
  const learn = useEmber((s) => s.learn);
  const reset = useEmber((s) => s.resetLearnPack);
  const [examKey, setExamKey] = useState(0);
  const [examOpen, setExamOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const pack = packById(id);

  if (!pack) {
    return (
      <div lang="de">
        <Back href="/lernen" label="Lernen" />
        <div className="panel">
          <EmptyState icon={<SearchX />} title="Dieses Thema gibt es nicht"
            action={<Link href="/lernen" className="text-sm font-medium text-accent">Zu allen Themen</Link>} />
        </div>
      </div>
    );
  }
  if (!hydrated) return <div className="skeleton h-[70vh]" style={{ borderRadius: 18 }} />;

  const today = todayKey();
  const exam = examOf(pack, learn);
  const s = packStats(pack, learn, today);
  const session = buildSession([pack], learn, today);
  const lastTest = learn.tests.find((t) => t.packId === pack.id);
  const quizAnswered = s.quizRight + s.quizWrong;

  const modes = [
    { href: "spick", icon: FileText, title: "Spickzettel", text: "Alles Wichtige auf einen Blick" },
    { href: "alle", icon: Shuffle, title: "Alle Karten", text: "Alle Karten durchgehen, die wackligen zuerst" },
    { href: "quiz", icon: ListChecks, title: "Quiz", text: `${pack.quiz.length} Fragen mit Erklärung` },
    { href: "probe", icon: Trophy, title: "Probearbeit", text: lastTest ? `Zuletzt Note ${lastTest.grade}` : "Mit Uhr und Note" },
    ...(pack.sort ? [{ href: "zuordnen", icon: Shapes, title: "Zuordnen", text: `${pack.sort.items.length} Begriffe einsortieren` }] : []),
    ...(pack.modes ?? []).map((m) => ({ href: m.id, icon: MODE_ICON[m.id], title: m.label, text: m.blurb })),
    ...(s.quizWrong > 0 ? [{ href: "fehler", icon: RotateCcw, title: "Fehler üben", text: `${s.quizWrong} Fragen zuletzt falsch` }] : []),
  ];

  return (
    <div lang="de">
      <Back href="/lernen" label="Lernen" />
      <PageHeader
        title={pack.title}
        sub={`${pack.subject} · ${pack.cards.length} Karten · ${pack.quiz.length} Fragen`}
        actions={
          <Button onClick={() => { setExamKey((k) => k + 1); setExamOpen(true); }}>
            <CalendarDays size={16} /> {exam && exam >= today ? "Arbeit ändern" : "Arbeit eintragen"}
          </Button>
        }
      />

      <section className="panel p-5" aria-label="Karteikarten">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[15px] font-semibold">Karteikarten</h2>
              <ExamBadge exam={exam} today={today} />
            </div>
            <p className="num mt-1 text-[13px] text-muted">
              {s.due} fällig · {session.length - Math.min(s.due, session.length)} neu in dieser Runde · {Math.round(s.ready * 100)} % gefestigt
            </p>
          </div>
          <Button variant="primary" disabled={!session.length} onClick={() => router.push(`/lernen/${pack.id}/karten`)}>
            <Play size={15} /> {session.length ? `Lernen (${session.length})` : "Nichts fällig"}
          </Button>
        </div>
        <div className="mt-4"><StageBar stages={s.stages} total={s.total} legend /></div>
        {quizAnswered > 0 && (
          <p className="num mt-3 text-[13px] text-muted">
            Quiz: {s.quizRight} von {s.quizTotal} Fragen zuletzt richtig{lastTest ? ` · Probearbeit am ${lastTest.date.slice(8, 10)}.${lastTest.date.slice(5, 7)}.: Note ${lastTest.grade}` : ""}
          </p>
        )}
      </section>

      <div className="stagger mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {modes.map((m) => (
          <Link key={m.href} href={`/lernen/${pack.id}/${m.href}`} className="panel panel-hover flex flex-col gap-2 p-4">
            <m.icon size={20} strokeWidth={1.8} className="text-accent" />
            <span className="text-sm font-semibold">{m.title}</span>
            <span className="text-xs leading-relaxed text-muted">{m.text}</span>
          </Link>
        ))}
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-end gap-2 text-[13px]">
        {confirm ? (
          <>
            <span className="text-muted">Alle Karten wieder auf neu, Quiz und Probearbeiten vergessen?</span>
            <Button size="sm" variant="ghost" onClick={() => setConfirm(false)}>Nein</Button>
            <Button size="sm" variant="danger" onClick={() => { reset(pack.id); setConfirm(false); toast("Fortschritt zurückgesetzt", "info"); }}>
              Ja, zurücksetzen
            </Button>
          </>
        ) : (
          <Button size="sm" variant="ghost" onClick={() => setConfirm(true)}><Layers size={14} /> Fortschritt zurücksetzen</Button>
        )}
      </div>

      {examKey > 0 && (
        <ExamSheet key={examKey} packId={pack.id} title={pack.title} current={exam && exam >= today ? exam : undefined}
          today={today} open={examOpen} onClose={() => setExamOpen(false)} />
      )}
    </div>
  );
}
