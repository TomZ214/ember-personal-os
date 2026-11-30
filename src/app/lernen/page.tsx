"use client";

import { useState } from "react";
import { PageHeader } from "@/components/ui/misc";
import { Segmented } from "@/components/ui/Segmented";
import { CheatSheet } from "@/components/learn/CheatSheet";
import { Practice } from "@/components/learn/Practice";
import { SortGame } from "@/components/learn/SortGame";
import { Quiz } from "@/components/learn/Quiz";

type Tab = "spick" | "rechnen" | "zuordnen" | "quiz";

const TABS = [
  { id: "spick", label: "Spickzettel" },
  { id: "rechnen", label: "Rechnen" },
  { id: "zuordnen", label: "Zuordnen" },
  { id: "quiz", label: "Quiz" },
] as const;

/**
 * Lernen: Bankcontrolling for the Berufsschule, in German like the exam.
 * The four views stay mounted while hidden, so a look at the Spickzettel in
 * the middle of the quiz does not cost the round.
 */
export default function LernenPage() {
  const [tab, setTab] = useState<Tab>("spick");
  return (
    // German whatever the interface language: it is the vocabulary of the exam
    <div lang="de" className="space-y-5">
      <PageHeader title="Lernen" sub="Bankcontrolling: Betriebsergebnis, Spannen und kalkulatorische Abschreibungen" />
      <div className="-mx-1 overflow-x-auto px-1 pb-1">
        <Segmented label="Lernmodus" value={tab} onChange={setTab} options={TABS} />
      </div>
      {TABS.map(({ id }) => (
        <div key={id} hidden={tab !== id} className="view-turn">
          {id === "spick" && <CheatSheet />}
          {id === "rechnen" && <Practice />}
          {id === "zuordnen" && <SortGame />}
          {id === "quiz" && <Quiz />}
        </div>
      ))}
    </div>
  );
}
