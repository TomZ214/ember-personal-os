"use client";

import {
  NOTES_ASSET, SLIDE_BANK, betriebsergebnis, bewertungsergebnis, bilanzielleAfa, fmtInt, fmtPct,
  handelsergebnis, kalkulatorischeAfa, provisionsueberschuss, round2, saldoSonstige, spanne,
  teilbetriebsergebnis, verwaltungsaufwand, zinsueberschuss,
} from "@/lib/learn/controlling";

const b = SLIDE_BANK;
const pct = (amount: number) => round2(spanne(amount, b));

/** the whole calculation on one card, with the slide's figures */
const SCHEMA: { op: string; label: string; note?: string; eur: number; spanne?: string; pct?: number; strong?: boolean }[] = [
  { op: "", label: "Zinsüberschuss", note: "inkl. Dividenden und Gewinnabführung", eur: zinsueberschuss(b), spanne: "Bruttozinsspanne", pct: pct(zinsueberschuss(b)) },
  { op: "+", label: "Provisionsüberschuss", eur: provisionsueberschuss(b), spanne: "Provisionsspanne", pct: pct(provisionsueberschuss(b)) },
  { op: "−", label: "Verwaltungsaufwand", note: "Personal + Sachaufwand + AfA Sachanlagen", eur: verwaltungsaufwand(b), spanne: "Bruttobedarfsspanne", pct: pct(verwaltungsaufwand(b)) },
  { op: "=", label: "Teilbetriebsergebnis", eur: teilbetriebsergebnis(b), strong: true },
  { op: "+", label: "Nettoergebnis Handelsbestand", eur: handelsergebnis(b), spanne: "Handelsspanne", pct: pct(handelsergebnis(b)) },
  { op: "+", label: "Saldo Sonstige", eur: saldoSonstige(b), spanne: "Sonstige Ertragsspanne", pct: pct(saldoSonstige(b)) },
  { op: "−", label: "Bewertungsergebnis", note: "Risikovorsorge", eur: bewertungsergebnis(b), spanne: "Bewertungsspanne", pct: pct(bewertungsergebnis(b)) },
  { op: "=", label: "Betriebsergebnis", eur: betriebsergebnis(b), spanne: "Nettogewinnspanne", pct: pct(betriebsergebnis(b)), strong: true },
];

const ertrag = pct(zinsueberschuss(b) + provisionsueberschuss(b) + handelsergebnis(b) + saldoSonstige(b));
const bedarf = pct(verwaltungsaufwand(b));
const gewinn = round2(ertrag - bedarf);
const netto = pct(betriebsergebnis(b));
const bewertung = pct(bewertungsergebnis(b));

/** Folie 10 as a waterfall: where the 3,05 % go */
const STEPS: { label: string; from: number; to: number; value: string; kind: "sum" | "cost" | "end" }[] = [
  { label: "Bruttoertragsspanne", from: 0, to: ertrag, value: fmtPct(ertrag), kind: "sum" },
  { label: "− Bruttobedarfsspanne", from: gewinn, to: ertrag, value: `−${fmtPct(bedarf)}`, kind: "cost" },
  { label: "= Bruttogewinnspanne", from: 0, to: gewinn, value: fmtPct(gewinn), kind: "sum" },
  { label: "− Bewertungsspanne", from: netto, to: gewinn, value: `−${fmtPct(bewertung)}`, kind: "cost" },
  { label: "= Nettogewinnspanne", from: 0, to: netto, value: fmtPct(netto), kind: "end" },
];
const BAR = { sum: "var(--accent)", cost: "color-mix(in oklab, var(--danger) 70%, transparent)", end: "var(--success)" };

const TRAPS: [string, string][] = [
  ["Abschreibung ist nicht gleich Abschreibung", "Auf Sachanlagen und Software: Verwaltungsaufwand. Auf Kredite und Wertpapiere der Liquiditätsreserve: Bewertungsergebnis."],
  ["Dividenden zählen zum Zins", `Laufende Erträge aus Aktien und Gewinnabführung gehören in den Zinsüberschuss: ${fmtInt(b.interestIncome)} + ${b.shareIncome} + ${b.transferIncome} − ${b.interestExpense} = ${fmtInt(zinsueberschuss(b))}.`],
  ["Negativer Saldo wird abgezogen", "TBE 130, Handel 10, Saldo Sonstige −5, Bewertung 25: 130 + 10 − 5 − 25 = 110."],
  ["1,11 oder 1,12 %? Beides", `Mit gerundeten Spannen: ${fmtPct(gewinn)} − ${fmtPct(bewertung)} = ${fmtPct(round2(gewinn - bewertung))}. Direkt: ${betriebsergebnis(b)} ÷ ${fmtInt(b.balance)} × 100 = ${fmtPct(netto)}.`],
  ["Aktiv unten, passiv oben", "Kredit (aktiv): Preisuntergrenze, also der Mindestzins. Einlage (passiv): Preisobergrenze, also der Höchstzins."],
];

const COSTS: [string, string, string][] = [
  ["Grundkosten", "Aufwand und Kosten sind gleich hoch.", "Gehälter"],
  ["Anderskosten", "Aufwand gibt es auch, nur in anderer Höhe.", "Kalkulatorische Abschreibungen"],
  ["Zusatzkosten", "Kosten ohne Aufwand in der GuV.", "Kalkulatorische Eigenkapitalzinsen"],
  ["Neutraler Aufwand", "Keine Kosten, wird eliminiert.", "Betriebsfremd, periodenfremd, außerordentlich"],
];

const TASKS: [string, string][] = [
  ["Grundlage", "Neutrale Aufwendungen und Erträge eliminieren, Grundkosten ermitteln"],
  ["Gesamtbank", "Gesamtbetriebskalkulation in Euro, Gesamtzinsspannenrechnung in %"],
  ["Wertbereich", "Einzelne Produkte mit der Marktzinsmethode"],
  ["Betriebsbereich", "Einzelne Produkte mit Standardeinzelkosten"],
  ["Vorkalkulation", "Preisuntergrenze bei Krediten, Preisobergrenze bei Einlagen"],
  ["Nachkalkulation", "Deckungsbeitragsrechnung für Produkte, Kunden und Filialen"],
];

/** Everything for the exam on one screen, with the numbers from the slides */
export function CheatSheet() {
  const max = ertrag;
  return (
    <div className="stagger grid items-start gap-4 lg:grid-cols-2">
      <section className="panel p-5" aria-labelledby="cs-schema">
        <h2 id="cs-schema" className="text-[15px] font-semibold">Das Schema</h2>
        <p className="mt-1 text-[13px] text-muted">Folie 8 und 9 in einem: links Mio. €, rechts die Spanne dazu.</p>
        <div className="mt-3">
          {SCHEMA.map((row) => (
            <div
              key={row.label}
              className={`grid grid-cols-[1rem_minmax(0,1fr)_auto_4.4rem] items-baseline gap-x-2 py-1.5 ${row.strong ? "border-t border-white/[0.1] font-semibold" : ""}`}
            >
              <span className="text-muted">{row.op}</span>
              <span className="min-w-0 text-sm">
                {row.label}
                {(row.note || row.spanne) && (
                  <span className="block text-xs font-normal text-faint">{[row.spanne, row.note].filter(Boolean).join(" · ")}</span>
                )}
              </span>
              <span className="num text-right text-sm">{fmtInt(row.eur)}</span>
              <span className="num text-right text-sm text-muted">{row.pct !== undefined ? fmtPct(row.pct) : ""}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="panel p-5" aria-labelledby="cs-spannen">
        <h2 id="cs-spannen" className="text-[15px] font-semibold">Von {fmtPct(ertrag)} bleiben {fmtPct(netto)}</h2>
        <p className="mt-1 text-[13px] text-muted">Pro 100 € Ø Bilanzsumme bleiben der Bank {fmtPct(netto).replace(" %", " €")} Betriebsergebnis.</p>
        <div className="mt-4 flex flex-col gap-2.5">
          {STEPS.map((s, i) => (
            <div key={s.label} className="grid grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)_4.2rem] items-center gap-2 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)_4.4rem]">
              <span className={`min-w-0 text-[13px] ${s.kind === "cost" ? "text-muted" : "font-medium"}`}>{s.label}</span>
              <span className="relative h-6 rounded-md bg-white/[0.05]">
                <span
                  className="grow-x absolute inset-y-0 rounded-md"
                  style={{ left: `${(s.from / max) * 100}%`, width: `${((s.to - s.from) / max) * 100}%`, background: BAR[s.kind], "--i": i } as React.CSSProperties}
                />
              </span>
              <span className="num text-right text-[13px]">{s.value}</span>
            </div>
          ))}
        </div>
        <div className="tile mt-5 rounded-xl px-4 py-3">
          <p className="text-xs text-muted">Jede Spanne</p>
          <p className="mt-0.5 text-[17px] font-semibold tracking-tight">Betrag ÷ Ø Bilanzsumme × 100</p>
          <p className="num mt-1 text-[13px] text-muted">
            {fmtInt(zinsueberschuss(b))} ÷ {fmtInt(b.balance)} × 100 = {fmtPct(spanne(zinsueberschuss(b), b))} Bruttozinsspanne
          </p>
        </div>
      </section>

      <section className="panel p-5" aria-labelledby="cs-traps">
        <h2 id="cs-traps" className="text-[15px] font-semibold">Fallen in der Arbeit</h2>
        <ul className="mt-3 flex flex-col gap-3">
          {TRAPS.map(([title, text]) => (
            <li key={title}>
              <p className="text-sm font-medium">{title}</p>
              <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel p-5" aria-labelledby="cs-afa">
        <h2 id="cs-afa" className="text-[15px] font-semibold">Kalkulatorische Abschreibungen</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <div className="tile rounded-xl p-3.5">
            <p className="text-xs text-muted">Finanzbuchhaltung: bilanziell</p>
            <p className="mt-1 text-sm font-semibold">Anschaffungskosten ÷ Nutzungsdauer laut AfA-Tabelle</p>
            <p className="num mt-1.5 text-[13px] text-muted">{fmtInt(NOTES_ASSET.cost)} ÷ {NOTES_ASSET.taxYears} = {fmtInt(bilanzielleAfa(NOTES_ASSET))} € pro Jahr</p>
            <p className="mt-1 text-[13px]">Aufwand in der GuV</p>
          </div>
          <div className="tile rounded-xl p-3.5">
            <p className="text-xs text-muted">Controlling: kalkulatorisch</p>
            <p className="mt-1 text-sm font-semibold">Wiederbeschaffungskosten ÷ betriebliche Nutzungsdauer</p>
            <p className="num mt-1.5 text-[13px] text-muted">{fmtInt(NOTES_ASSET.replacement)} ÷ {NOTES_ASSET.usefulYears} = {fmtInt(kalkulatorischeAfa(NOTES_ASSET))} € pro Jahr</p>
            <p className="mt-1 text-[13px]">Anderskosten</p>
          </div>
        </div>
        <p className="mt-3 text-[13px] leading-relaxed text-muted">
          Warum? Das Controlling rechnet realistisch: Ersatz wird teurer, und ein Gerät hält oft anders lange, als die AfA-Tabelle sagt.
          Die Abschreibung gibt es in beiden Rechnungen, nur in anderer Höhe.
        </p>
      </section>

      <section className="panel p-5" aria-labelledby="cs-costs">
        <h2 id="cs-costs" className="text-[15px] font-semibold">Aufwand oder Kosten?</h2>
        <dl className="mt-3 grid gap-2 sm:grid-cols-2">
          {COSTS.map(([name, rule, example]) => (
            <div key={name} className="tile rounded-xl p-3.5">
              <dt className="text-sm font-semibold">{name}</dt>
              <dd className="mt-0.5 text-[13px] leading-relaxed text-muted">{rule}<br /><span className="text-faint">{example}</span></dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="panel p-5" aria-labelledby="cs-tasks">
        <h2 id="cs-tasks" className="text-[15px] font-semibold">Aufgaben des Controllings</h2>
        <dl className="mt-3 flex flex-col gap-2">
          {TASKS.map(([name, text]) => (
            <div key={name} className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-3 text-[13px]">
              <dt className="font-medium">{name}</dt>
              <dd className="text-muted">{text}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
