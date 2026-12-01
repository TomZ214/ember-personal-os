"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input, Label } from "@/components/ui/inputs";
import { Segmented } from "@/components/ui/Segmented";
import { toast } from "@/components/ui/toast";
import { useEmber } from "@/lib/store";

/** the date of the Arbeit for a topic; remount (new key) for every opening */
export function ExamSheet({ packId, title, current, today, open, onClose }: {
  packId: string;
  title: string;
  current?: string;
  today: string;
  open: boolean;
  onClose: () => void;
}) {
  const setExam = useEmber((s) => s.setLearnExam);
  const [day, setDay] = useState(current ?? "");
  const save = (value: string) => {
    setExam(packId, value);
    toast(value ? "Arbeit eingetragen" : "Datum entfernt");
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} title="Arbeit eintragen">
      <div lang="de" className="flex flex-col gap-4">
        <p className="text-[13px] leading-relaxed text-muted">
          Wann schreibst du die Arbeit zu „{title}“? Bis dahin kommen alle Karten spätestens am Vortag nochmal dran.
        </p>
        <label>
          <Label>Datum</Label>
          <Input type="date" min={today} value={day} onChange={(e) => setDay(e.target.value)} />
        </label>
        <div className="flex flex-wrap justify-end gap-2">
          {current && <Button variant="ghost" onClick={() => save("")}>Entfernen</Button>}
          <Button variant="primary" onClick={() => save(day)} disabled={!day || day < today}>Speichern</Button>
        </div>
      </div>
    </Modal>
  );
}

const GOALS = ["10", "20", "30", "50", "100"] as const;

export function GoalSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const goal = useEmber((s) => s.learn.goal);
  const setGoal = useEmber((s) => s.setLearnGoal);
  const [value, setValue] = useState(String(goal));
  return (
    <Modal open={open} onClose={onClose} title="Tagesziel">
      <div lang="de" className="flex flex-col gap-4">
        <p className="text-[13px] leading-relaxed text-muted">
          Wie viele Antworten am Tag? Karten, Quizfragen und Zuordnen zählen alle. 20 sind etwa zehn Minuten.
        </p>
        <Segmented label="Antworten pro Tag" value={GOALS.includes(value as (typeof GOALS)[number]) ? value : "20"} onChange={setValue}
          options={GOALS.map((g) => ({ id: g, label: g }))} />
        <div className="flex justify-end">
          <Button variant="primary" onClick={() => { setGoal(Number(value)); toast(`Tagesziel: ${value} Antworten`); onClose(); }}>Speichern</Button>
        </div>
      </div>
    </Modal>
  );
}
