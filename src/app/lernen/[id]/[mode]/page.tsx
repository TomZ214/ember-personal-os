"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { SearchX } from "lucide-react";
import { useEmber, useHydrated } from "@/lib/store";
import { todayKey } from "@/lib/dates";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { Back, Markdown } from "@/components/learn/bits";
import { CardSession } from "@/components/learn/CardSession";
import { CheatSheet } from "@/components/learn/CheatSheet";
import { ExamSim } from "@/components/learn/ExamSim";
import { Practice } from "@/components/learn/Practice";
import { Quiz } from "@/components/learn/Quiz";
import { SortGame } from "@/components/learn/SortGame";
import { TaxPractice } from "@/components/learn/TaxPractice";
import { packById } from "@/lib/learn/packs";
import { buildSession, cardKey, cramOrder, examOf } from "@/lib/learn/srs";
import type { LearnPack } from "@/lib/learn/types";

const TITLES: Record<string, string> = {
  karten: "Karteikarten",
  alle: "Alle Karten",
  spick: "Spickzettel",
  quiz: "Quiz",
  probe: "Probearbeit",
  zuordnen: "Zuordnen",
  fehler: "Fehler üben",
};

/** hand-built Spickzettel, by the pack's `sheet` */
const SHEETS = { controlling: CheatSheet } as const;
/** hand-built exercise modes, by id */
const MODES = { rechnen: Practice, abrechnung: TaxPractice } as const;

function Missing({ pack }: { pack?: LearnPack }) {
  return (
    <div lang="de">
      <Back href={pack ? `/lernen/${pack.id}` : "/lernen"} label={pack ? pack.title : "Lernen"} />
      <div className="panel">
        <EmptyState icon={<SearchX />} title="Das gibt es hier nicht"
          action={<Link href={pack ? `/lernen/${pack.id}` : "/lernen"} className="text-sm font-medium text-accent">Zurück</Link>} />
      </div>
    </div>
  );
}

/** one way of learning one topic */
export default function LernModusPage() {
  const { id, mode } = useParams<{ id: string; mode: string }>();
  const hydrated = useHydrated();
  const learn = useEmber((s) => s.learn);
  const pack = packById(id);
  if (!pack) return <Missing />;

  const extra = pack.modes?.find((m) => m.id === mode);
  const title = extra?.label ?? TITLES[mode];
  if (!title || (mode === "zuordnen" && !pack.sort)) return <Missing pack={pack} />;
  if (!hydrated) return <div className="skeleton h-[70vh]" style={{ borderRadius: 18 }} />;

  const today = todayKey();
  const exams = { [pack.id]: examOf(pack, learn) };
  const back = `/lernen/${pack.id}`;
  let body: React.ReactNode;

  if (mode === "karten") {
    body = (
      <CardSession items={buildSession([pack], learn, today)} exams={exams} backHref={back}
        more={() => buildSession([pack], useEmber.getState().learn, today)}
        cram={() => cramOrder(pack, useEmber.getState().learn)} />
    );
  } else if (mode === "alle") {
    body = <CardSession items={cramOrder(pack, learn)} exams={exams} backHref={back} more={() => []} />;
  } else if (mode === "spick") {
    const Sheet = pack.sheet ? SHEETS[pack.sheet] : null;
    body = Sheet ? <Sheet /> : <article className="panel p-5 sm:p-6"><Markdown md={pack.summary ?? ""} /></article>;
  } else if (mode === "quiz") {
    body = <Quiz packId={pack.id} questions={pack.quiz} />;
  } else if (mode === "fehler") {
    const wrong = pack.quiz.filter((q) => {
      const st = learn.quiz[cardKey(pack.id, q.id)];
      return st && !st.lastRight;
    });
    body = wrong.length ? (
      <Quiz packId={pack.id} questions={wrong} />
    ) : (
      <div className="panel"><EmptyState title="Keine offenen Fehler" hint="Alles, was du zuletzt falsch hattest, sitzt jetzt." /></div>
    );
  } else if (mode === "probe") {
    body = <ExamSim pack={pack} />;
  } else if (mode === "zuordnen" && pack.sort) {
    body = <SortGame buckets={pack.sort.buckets} items={pack.sort.items} />;
  } else if (extra) {
    const Mode = MODES[extra.id];
    body = <Mode />;
  }

  return (
    <div lang="de">
      <Back href={back} label={pack.title} />
      <PageHeader title={title} sub={pack.title} />
      {body}
    </div>
  );
}
