"use client";

import { useState } from "react";
import { Eye, Shuffle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Segmented } from "@/components/ui/Segmented";
import { Badge } from "@/components/ui/misc";
import { useEmber } from "@/lib/store";
import { parseNumber } from "@/lib/learn/controlling";
import {
  SHEET_INTEREST, SHEET_SALE, checkMoney, fmtEur, interestSteps, makeInterest, makeSale, saleSteps,
  type InterestTask, type SaleTask, type Step,
} from "@/lib/learn/kapitalertraege";
import { AnswerRow, type Verdict } from "./AnswerRow";

type Kind = "zinsen" | "verkauf";

const KINDS = [
  { id: "zinsen", label: "Zinsgutschrift" },
  { id: "verkauf", label: "Wertpapierverkauf" },
] as const;

const newSeed = () => Math.floor(Math.random() * 2 ** 31);
const none: Record<Kind, boolean> = { zinsen: false, verkauf: false };

/**
 * Rechentrainer for Kapitalerträge: a Zinsgutschrift worked back to the
 * Einkünfte, and a Wertpapierverkauf through FIFO to the Gutschrift. The
 * Spickzettel's two examples come first, so the numbers can be compared,
 * then new ones as often as wanted. Answers count for the day like cards.
 */
export function TaxPractice() {
  const note = useEmber((s) => s.noteLearnAnswer);
  const [kind, setKind] = useState<Kind>("zinsen");
  const [interest, setInterest] = useState<{ task: InterestTask; fromSheet: boolean }>({ task: SHEET_INTEREST, fromSheet: true });
  const [sale, setSale] = useState<{ task: SaleTask; fromSheet: boolean }>({ task: SHEET_SALE, fromSheet: true });
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState(none);
  const [revealed, setRevealed] = useState(none);
  /** lines already counted for the day, so checking twice does not count twice */
  const [counted, setCounted] = useState<string[]>([]);

  const steps = kind === "zinsen" ? interestSteps(interest.task) : saleSteps(sale.task);
  const keyOf = (s: Step) => `${kind}:${s.id}`;
  const verdict = (s: Step): Verdict => {
    if (!checked[kind]) return null;
    const raw = answers[keyOf(s)] ?? "";
    if (!raw.trim()) return null;
    const n = parseNumber(raw, "eur");
    return n !== null && checkMoney(n, s.value) ? "right" : "wrong";
  };
  const right = steps.filter((s) => verdict(s) === "right").length;
  const answered = steps.filter((s) => (answers[keyOf(s)] ?? "").trim()).length;

  const check = () => {
    setChecked((c) => ({ ...c, [kind]: true }));
    const fresh: string[] = [];
    for (const s of steps) {
      const key = keyOf(s);
      const n = parseNumber(answers[key] ?? "", "eur");
      if (n === null || counted.includes(key)) continue;
      note(checkMoney(n, s.value));
      fresh.push(key);
    }
    if (fresh.length) setCounted((c) => [...c, ...fresh]);
  };

  const next = () => {
    if (kind === "zinsen") setInterest({ task: makeInterest(newSeed()), fromSheet: false });
    else setSale({ task: makeSale(newSeed()), fromSheet: false });
    const mine = (key: string) => key.startsWith(`${kind}:`);
    setAnswers((a) => Object.fromEntries(Object.entries(a).filter(([key]) => !mine(key))));
    setCounted((c) => c.filter((key) => !mine(key)));
    setChecked((c) => ({ ...c, [kind]: false }));
    setRevealed((r) => ({ ...r, [kind]: false }));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented label="Übung" value={kind} onChange={setKind} options={KINDS} />
        <Button size="sm" onClick={next}>
          <Shuffle size={14} /> Neue Aufgabe
        </Button>
      </div>

      <div key={kind} className="view-turn grid items-start gap-4 lg:grid-cols-[minmax(0,21rem)_minmax(0,1fr)]">
        {kind === "zinsen"
          ? <GivenInterest task={interest.task} fromSheet={interest.fromSheet} />
          : <GivenSale task={sale.task} fromSheet={sale.fromSheet} />}

        <form
          className="panel p-5"
          onSubmit={(e) => { e.preventDefault(); check(); }}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[15px] font-semibold">
              {kind === "zinsen" ? "Rechne die Zinsgutschrift zurück" : "Rechne die Verkaufsabrechnung"}
            </h2>
            {checked[kind] && answered > 0 && (
              <Badge color={right === steps.length ? "sage" : right >= answered / 2 ? "amber" : "rose"}>
                {right} von {steps.length} richtig
              </Badge>
            )}
          </div>
          <p className="mt-1 text-[13px] text-muted">
            Auf den Cent, Komma oder Punkt. Ein, zwei Cent Rundungsdifferenz zählen auch.
          </p>

          <div className="mt-2">
            {steps.map((s) => (
              <AnswerRow
                key={keyOf(s)}
                id={keyOf(s).replace(":", "-")}
                label={s.label}
                unit="eur"
                value={answers[keyOf(s)] ?? ""}
                onChange={(v) => setAnswers((a) => ({ ...a, [keyOf(s)]: v }))}
                verdict={verdict(s)}
                solution={<><span className="font-medium text-ink">{fmtEur(s.value)}</span>: {s.worked}<br /><span className="text-faint">{s.rule}</span></>}
                showSolution={revealed[kind] || verdict(s) === "wrong"}
                strong={s.strong}
              />
            ))}
          </div>

          {(checked[kind] || revealed[kind]) && (
            <p className="tile mt-3 rounded-xl px-3.5 py-3 text-[13px] leading-relaxed">
              {kind === "zinsen" ? (
                <>Der FSA-Teil kam ohne Abzug aufs Konto. Also erst den Rest hochrechnen, dann den <span className="font-semibold">FSA wieder dazu</span>, dann den Sparer-Pauschbetrag ab.</>
              ) : (
                <>Spesen machen den Gewinn immer kleiner: beim Kauf <span className="font-semibold">dazu</span>, beim Verkauf <span className="font-semibold">ab</span>. Aufs Konto kommt der ganze Kurswert minus Spesen und Steuern.</>
              )}
            </p>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="submit" variant="primary">Prüfen</Button>
            <Button type="button" onClick={() => setRevealed((r) => ({ ...r, [kind]: !r[kind] }))} aria-pressed={revealed[kind]}>
              <Eye size={15} /> {revealed[kind] ? "Lösung ausblenden" : "Lösung zeigen"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

function Given({ rows, fromSheet }: { rows: [string, string][]; fromSheet: boolean }) {
  return (
    <section className="panel p-5 lg:sticky lg:top-24" aria-label="Gegeben">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[15px] font-semibold">Gegeben</h2>
        <span className="text-xs text-faint">{fromSheet ? "Beispiel vom Spickzettel" : "Übungsaufgabe"}</span>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-2">
        {rows.map(([label, value]) => (
          <div key={label} className="tile rounded-xl px-3 py-2">
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="num mt-0.5 text-[15px] font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const church = (yes: boolean) => (yes ? "ja, 8 %" : "nein");

function GivenInterest({ task, fromSheet }: { task: InterestTask; fromSheet: boolean }) {
  return (
    <Given fromSheet={fromSheet} rows={[
      ["Zinsgutschrift", fmtEur(task.credit)],
      ["Freistellungsauftrag", task.exempt > 0 ? fmtEur(task.exempt) : "keiner"],
      ["Kirchensteuer", church(task.church)],
      ["Familienstand", task.married ? "verheiratet, zusammen veranlagt" : "ledig"],
    ]} />
  );
}

function GivenSale({ task, fromSheet }: { task: SaleTask; fromSheet: boolean }) {
  const [first, second] = task.lots;
  return (
    <Given fromSheet={fromSheet} rows={[
      ["1. Kauf (zuerst)", `${first.qty} St. à ${fmtEur(first.price)}`],
      ["2. Kauf (danach)", `${second.qty} St. à ${fmtEur(second.price)}`],
      ["Verkauf", `${task.sold} St. à ${fmtEur(task.price)}`],
      ["Spesen", "1 % beim Kauf und Verkauf"],
      ["Noch freier FSA", task.exemptLeft > 0 ? fmtEur(task.exemptLeft) : "keiner"],
      ["Kirchensteuer", church(task.church)],
    ]} />
  );
}
