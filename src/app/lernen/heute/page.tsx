"use client";

import { useEmber, useHydrated } from "@/lib/store";
import { todayKey } from "@/lib/dates";
import { PageHeader } from "@/components/ui/misc";
import { Back } from "@/components/learn/bits";
import { CardSession } from "@/components/learn/CardSession";
import { PACKS } from "@/lib/learn/packs";
import { buildSession, byExam, examOf } from "@/lib/learn/srs";

/** today's cards from every topic in one go, topics with an Arbeit coming up first */
export default function LernenHeutePage() {
  const hydrated = useHydrated();
  const learn = useEmber((s) => s.learn);
  if (!hydrated) return <div className="skeleton h-[70vh]" style={{ borderRadius: 18 }} />;

  const today = todayKey();
  const packs = byExam(PACKS, learn, today);
  const exams = Object.fromEntries(packs.map((p) => [p.id, examOf(p, learn)]));
  const titles = PACKS.length > 1 ? Object.fromEntries(packs.map((p) => [p.id, p.title])) : undefined;

  return (
    <div lang="de">
      <Back href="/lernen" label="Lernen" />
      <PageHeader title="Heute lernen" sub="Fällige Karten aus allen Themen, dazu ein paar neue" />
      <CardSession
        items={buildSession(packs, learn, today)}
        exams={exams}
        titles={titles}
        more={() => buildSession(packs, useEmber.getState().learn, today)}
        backHref="/lernen"
      />
    </div>
  );
}
