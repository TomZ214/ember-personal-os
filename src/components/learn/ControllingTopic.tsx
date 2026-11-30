"use client";

import { useState } from "react";
import { Segmented } from "@/components/ui/Segmented";
import { QUIZ } from "@/lib/learn/controlling";
import { CheatSheet } from "./CheatSheet";
import { Practice } from "./Practice";
import { SortGame } from "./SortGame";
import { Quiz } from "./Quiz";

type Tab = "spick" | "rechnen" | "zuordnen" | "quiz";

const TABS = [
  { id: "spick", label: "Spickzettel" },
  { id: "rechnen", label: "Rechnen" },
  { id: "zuordnen", label: "Zuordnen" },
  { id: "quiz", label: "Quiz" },
] as const;

/**
 * The built-in Controlling topic: hand-made, with the calculator drill and
 * the sorting game the generic topics do not have. The views stay mounted
 * while hidden, so a look at the Spickzettel mid-quiz does not cost the round.
 */
export function ControllingTopic() {
  const [tab, setTab] = useState<Tab>("spick");
  return (
    <div className="space-y-5">
      <div className="-mx-1 overflow-x-auto px-1 pb-1">
        <Segmented label="Lernmodus" value={tab} onChange={setTab} options={TABS} />
      </div>
      {TABS.map(({ id }) => (
        <div key={id} hidden={tab !== id} className="view-turn">
          {id === "spick" && <CheatSheet />}
          {id === "rechnen" && <Practice />}
          {id === "zuordnen" && <SortGame />}
          {id === "quiz" && <Quiz questions={QUIZ} />}
        </div>
      ))}
    </div>
  );
}
