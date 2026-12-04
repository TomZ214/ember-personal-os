"use client";

import { useState } from "react";
import { Eye, Shuffle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Segmented } from "@/components/ui/Segmented";
import { Badge } from "@/components/ui/misc";
import { useEmber } from "@/lib/store";
import { AnswerRow, type Verdict } from "./AnswerRow";
import {
  AFA_STEPS, EURO_STEPS, GIVEN, NOTES_ASSET, PCT_STEPS, SLIDE_BANK,
  acceptedPct, betriebsergebnis, bewertungsergebnis, checkEuro, checkPct, euroValue, fmtInt, fmtPct,
  handelsergebnis, makeAsset, makeBank, parseNumber, provisionsueberschuss, round2, saldoSonstige,
  spanne, verwaltungsaufwand, workedChain, workedPct, workedSum, zinsueberschuss,
  type Asset, type Bank, type Unit,
} from "@/lib/learn/controlling";

type Mode = "euro" | "pct" | "afa";

const MODES = [
  { id: "euro", label: "Euro" },
  { id: "pct", label: "Spannen" },
  { id: "afa", label: "Abschreibung" },
] as const;

/** what one exercise line needs, whatever it is about */
interface Line {
  key: string;
  label: string;
  unit: "mio" | "eur" | "pct";
  ok: (n: number) => boolean;
  solution: React.ReactNode;
  signed?: boolean;
  strong?: boolean;
}

const newSeed = () => Math.floor(Math.random() * 2 ** 31);
const none: Record<Mode, boolean> = { euro: false, pct: false, afa: false };

function euroLines(b: Bank): Line[] {
  return EURO_STEPS.map((s) => {
    const v = euroValue(s, b);
    return {
      key: `euro:${s.id}`, label: s.label, unit: "mio", signed: s.signed, strong: s.result,
      ok: (n) => checkEuro(n, v),
      solution: <><span className="font-medium text-ink">{fmtInt(v)} Mio. €</span>: {workedSum(s.terms(b))}<br /><span className="text-faint">{s.rule}</span></>,
    };
  });
}

function pctLines(b: Bank): Line[] {
  return PCT_STEPS.map((s) => {
    const exact = spanne(s.amount(b), b);
    // a different second decimal through the rounded Spannen is right too: say so
    const others = acceptedPct(s, b).filter((v) => Math.abs(v - round2(exact)) > 0.005 && Math.abs(v - exact) > 0.005);
    return {
      key: `pct:${s.id}`, label: s.label, unit: "pct", signed: s.signed, strong: s.result,
      ok: (n) => checkPct(n, s, b),
      solution: (
        <>
          <span className="font-medium text-ink">{fmtPct(exact)}</span>: {s.rule}
          <br />
          {s.chain ? <>{workedChain(s.chain(b))}, direkt: {workedPct(s, b)}</> : workedPct(s, b)}
          {others.length > 0 && (
            <><br /><span className="text-faint">Rundungsdifferenz: {others.map(fmtPct).join(" und ")} zählt genauso.</span></>
          )}
        </>
      ),
    };
  });
}

function afaLines(a: Asset): Line[] {
  return AFA_STEPS.map((s) => {
    const v = s.value(a);
    return {
      key: `afa:${s.id}`, label: s.label, unit: "eur", signed: s.signed, strong: s.id === "diff",
      ok: (n) => checkEuro(n, v),
      solution: <><span className="font-medium text-ink">{fmtInt(v)} €</span>: {s.worked(a)}<br /><span className="text-faint">{s.rule}</span></>,
    };
  });
}

/**
 * The calculator drill: the slide's own bank first, so the numbers can be
 * compared with the Folie, then as many new banks as wanted. Euro and
 * Spannen share one bank; the depreciation drill has its own asset.
 */
export function Practice() {
  const note = useEmber((s) => s.noteLearnAnswer);
  const [mode, setMode] = useState<Mode>("euro");
  const [bank, setBank] = useState<{ bank: Bank; fromSlide: boolean }>({ bank: SLIDE_BANK, fromSlide: true });
  const [asset, setAsset] = useState<{ asset: Asset; fromNotes: boolean }>({ asset: NOTES_ASSET, fromNotes: true });
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState(none);
  const [revealed, setRevealed] = useState(none);
  /** lines already counted for the day, so checking twice does not count twice */
  const [counted, setCounted] = useState<string[]>([]);

  const lines = mode === "euro" ? euroLines(bank.bank) : mode === "pct" ? pctLines(bank.bank) : afaLines(asset.asset);
  const unitOf = (l: Line): Unit => (l.unit === "pct" ? "pct" : "eur");
  const verdict = (l: Line): Verdict => {
    if (!checked[mode]) return null;
    const raw = answers[l.key] ?? "";
    if (!raw.trim()) return null;
    const n = parseNumber(raw, unitOf(l));
    return n !== null && l.ok(n) ? "right" : "wrong";
  };
  const right = lines.filter((l) => verdict(l) === "right").length;
  const answered = lines.filter((l) => (answers[l.key] ?? "").trim()).length;

  const clear = (prefixes: string[]) => {
    const keep = ([k]: [string, unknown]) => !prefixes.some((p) => k.startsWith(p));
    setAnswers((a) => Object.fromEntries(Object.entries(a).filter(keep)));
    setCounted((c) => c.filter((k) => keep([k, null])));
  };
  const check = () => {
    setChecked((c) => ({ ...c, [mode]: true }));
    const fresh: string[] = [];
    for (const l of lines) {
      const n = parseNumber(answers[l.key] ?? "", unitOf(l));
      if (n === null || counted.includes(l.key)) continue;
      note(l.ok(n));
      fresh.push(l.key);
    }
    if (fresh.length) setCounted((c) => [...c, ...fresh]);
  };
  const next = () => {
    if (mode === "afa") {
      setAsset({ asset: makeAsset(newSeed()), fromNotes: false });
      clear(["afa:"]);
      setChecked((c) => ({ ...c, afa: false }));
      setRevealed((r) => ({ ...r, afa: false }));
    } else {
      setBank({ bank: makeBank(newSeed()), fromSlide: false });
      clear(["euro:", "pct:"]);
      setChecked((c) => ({ ...c, euro: false, pct: false }));
      setRevealed((r) => ({ ...r, euro: false, pct: false }));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented label="Übung" value={mode} onChange={setMode} options={MODES} />
        <Button size="sm" onClick={next}>
          <Shuffle size={14} /> {mode === "afa" ? "Neues Anlagegut" : "Neue Bank"}
        </Button>
      </div>

      <div key={mode} className="view-turn grid items-start gap-4 lg:grid-cols-[minmax(0,21rem)_minmax(0,1fr)]">
        {mode === "afa" ? <GivenAsset asset={asset.asset} fromNotes={asset.fromNotes} /> : <GivenBank bank={bank.bank} fromSlide={bank.fromSlide} pct={mode === "pct"} />}

        <form
          className="panel p-5"
          onSubmit={(e) => { e.preventDefault(); check(); }}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[15px] font-semibold">
              {mode === "euro" ? "Rechne das Betriebsergebnis" : mode === "pct" ? "Rechne die Spannen" : "Rechne beide Abschreibungen"}
            </h2>
            {checked[mode] && answered > 0 && (
              <Badge color={right === lines.length ? "sage" : right >= answered / 2 ? "amber" : "rose"}>
                {right} von {lines.length} richtig
              </Badge>
            )}
          </div>
          <p className="mt-1 text-[13px] text-muted">
            {mode === "euro" && "Alles in Mio. €. Komma oder Punkt, beides geht."}
            {mode === "pct" && "Spanne = Betrag ÷ Ø Bilanzsumme × 100, auf zwei Stellen gerundet."}
            {mode === "afa" && "Ergebnisse in € pro Jahr."}
          </p>

          <div className="mt-2">
            {lines.map((l) => (
              <AnswerRow
                key={l.key}
                id={l.key.replace(":", "-")}
                label={l.label}
                unit={l.unit}
                value={answers[l.key] ?? ""}
                onChange={(v) => setAnswers((a) => ({ ...a, [l.key]: v }))}
                verdict={verdict(l)}
                solution={l.solution}
                showSolution={revealed[mode] || verdict(l) === "wrong"}
                signed={l.signed}
                strong={l.strong}
              />
            ))}
          </div>

          {mode === "afa" && (checked.afa || revealed.afa) && (
            <p className="tile mt-3 rounded-xl px-3.5 py-3 text-[13px] leading-relaxed">
              Die bilanzielle Abschreibung ist Aufwand in der GuV. Das Controlling rechnet stattdessen mit der kalkulatorischen.
              Die Abschreibung gibt es also in beiden Rechnungen, nur in anderer Höhe: <span className="font-semibold">Anderskosten</span>.
            </p>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="submit" variant="primary">Prüfen</Button>
            <Button type="button" onClick={() => setRevealed((r) => ({ ...r, [mode]: !r[mode] }))} aria-pressed={revealed[mode]}>
              <Eye size={15} /> {revealed[mode] ? "Lösung ausblenden" : "Lösung zeigen"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

function Figures({ rows }: { rows: [string, number][] }) {
  return (
    <dl>
      {rows.map(([label, value]) => (
        <div key={label} className="flex items-baseline justify-between gap-3 py-[3px] text-[13px]">
          <dt className="min-w-0 text-muted">{label}</dt>
          <dd className="num shrink-0">{fmtInt(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

function GivenBank({ bank, fromSlide, pct }: { bank: Bank; fromSlide: boolean; pct: boolean }) {
  return (
    <section className="panel p-5 lg:sticky lg:top-24" aria-label="Gegeben">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[15px] font-semibold">Gegeben</h2>
        <span className="text-xs text-faint">{fromSlide ? "Zahlen von Folie 8 und 9" : "Übungsbank"}, Mio. €</span>
      </div>
      <div className="tile mt-3 flex items-baseline justify-between gap-3 rounded-xl px-3 py-2">
        <span className="text-[13px] text-muted">Ø Bilanzsumme</span>
        <span className="num text-[15px] font-semibold">{fmtInt(bank.balance)}</span>
      </div>
      {pct ? (
        <div className="mt-3">
          <p className="text-xs font-medium text-faint">Ergebnisse aus der Euro-Rechnung</p>
          <Figures rows={[
            ["Zinsüberschuss", zinsueberschuss(bank)],
            ["Provisionsüberschuss", provisionsueberschuss(bank)],
            ["Nettoergebnis Handelsbestand", handelsergebnis(bank)],
            ["Saldo Sonstige", saldoSonstige(bank)],
            ["Personalaufwand", bank.staff],
            ["Andere Verwaltungsaufwendungen", bank.otherAdmin],
            ["Abschreibungen auf Sachanlagen", bank.assetDepreciation],
            ["Verwaltungsaufwand gesamt", verwaltungsaufwand(bank)],
            ["Bewertungsergebnis", bewertungsergebnis(bank)],
            ["Betriebsergebnis", betriebsergebnis(bank)],
          ]} />
        </div>
      ) : (
        GIVEN.map((g) => (
          <div key={g.group} className="mt-3">
            <p className="text-xs font-medium text-faint">{g.group}</p>
            <Figures rows={g.rows.map((r) => [r.label, bank[r.key]] as [string, number])} />
          </div>
        ))
      )}
    </section>
  );
}

function GivenAsset({ asset, fromNotes }: { asset: Asset; fromNotes: boolean }) {
  const rows: [string, string][] = [
    ["Anschaffungskosten", `${fmtInt(asset.cost)} €`],
    ["Nutzungsdauer laut AfA-Tabelle", `${asset.taxYears} Jahre`],
    ["Wiederbeschaffungskosten", `${fmtInt(asset.replacement)} €`],
    ["Betriebliche Nutzungsdauer", `${asset.usefulYears} Jahre`],
  ];
  return (
    <section className="panel p-5 lg:sticky lg:top-24" aria-label="Gegeben">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[15px] font-semibold">Gegeben</h2>
        <span className="text-xs text-faint">{fromNotes ? "aus deiner Mitschrift" : "Übungsaufgabe"}</span>
      </div>
      <p className="mt-2 text-sm font-medium">{asset.name}</p>
      <dl className="mt-2 grid grid-cols-2 gap-2">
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
