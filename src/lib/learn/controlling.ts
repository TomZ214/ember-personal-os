/**
 * Lernen: Bankcontrolling for the Berufsschule (Bankkaufmann).
 *
 * Everything the learning page needs that is not UI: the worked example from
 * the lesson slides, generated practice banks and assets, the answer checker
 * (German number input, both accepted ways of rounding a Spanne), and the
 * cards for the sorting game and the quiz. Pure functions without React, so
 * the regression tests can check every sum.
 *
 * Content is German on purpose: it is the vocabulary of the exam.
 */

export type Rand = () => number;

/** mulberry32: the same seed always gives the same exercise */
export function seeded(seed: number): Rand {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: readonly T[], rand: Rand): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/* ---- numbers, the German way ------------------------------------------ */

/** kaufmännisch: halves away from zero, also for negative figures */
const roundHalfAway = (n: number) => Math.sign(n) * Math.round(Math.abs(n));
export const round2 = (n: number) => roundHalfAway(n * 100) / 100;

const deInt = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 0 });
const dePct = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 1146 → "1.146", −5 → "−5" (a real minus sign) */
export const fmtInt = (n: number) => deInt.format(n).replace("-", "−");
/** 2.513 → "2,51 %" */
export const fmtPct = (n: number) => `${dePct.format(round2(n)).replace("-", "−")} %`;

export type Unit = "eur" | "pct";

/**
 * Reads what someone types on a German keyboard: "1.146", "1146,0",
 * "−5", "2,51", "2,51 %". Amounts take the dot as a thousands separator
 * ("1.146" is 1146), percentages never do ("2.51" is 2,51).
 */
export function parseNumber(text: string, unit: Unit): number | null {
  let s = text
    .trim()
    .replace(/mio\.?|euro|€|%/gi, "")
    .replace(/\s/g, "")
    .replace(/[−–]/g, "-")
    .replace(/^\+/, "");
  if (!s) return null;
  if (unit === "eur" && /^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(",", ".");
  if (!/^-?(\d+(\.\d*)?|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/* ---- Gesamtbetriebskalkulation ------------------------------------------ */

/** a bank's year, every figure in Mio. € */
export interface Bank {
  /** Ø Bilanzsumme */
  balance: number;
  interestIncome: number;
  /** laufende Erträge aus Aktien und Beteiligungen */
  shareIncome: number;
  /** Erträge aus Gewinngemeinschaften und Gewinnabführungsverträgen */
  transferIncome: number;
  interestExpense: number;
  feeIncome: number;
  feeExpense: number;
  staff: number;
  /** andere Verwaltungsaufwendungen */
  otherAdmin: number;
  /** Abschreibungen auf Sachanlagen und immaterielle Anlagewerte */
  assetDepreciation: number;
  tradingIncome: number;
  tradingExpense: number;
  otherIncome: number;
  otherExpense: number;
  /** Abschreibungen auf Forderungen und Wertpapiere der Liquiditätsreserve, Zuführungen zu Rückstellungen im Kreditgeschäft */
  writeDowns: number;
  /** Zuschreibungen zu Forderungen und Wertpapieren, Auflösung von Rückstellungen im Kreditgeschäft */
  writeUps: number;
}

/** the worked example on the slides (Willy-Hellpach-Schule, Folien 8 to 10) */
export const SLIDE_BANK: Bank = {
  balance: 19100,
  interestIncome: 1146,
  shareIncome: 27,
  transferIncome: 3,
  interestExpense: 696,
  feeIncome: 80,
  feeExpense: 4,
  staff: 204,
  otherAdmin: 88,
  assetDepreciation: 35,
  tradingIncome: 23,
  tradingExpense: 4,
  otherIncome: 24,
  otherExpense: 16,
  writeDowns: 50,
  writeUps: 7,
};

/** what an exercise hands out, grouped like the slide */
export const GIVEN: { group: string; rows: { key: keyof Bank; label: string }[] }[] = [
  {
    group: "Zinsgeschäft",
    rows: [
      { key: "interestIncome", label: "Zinserträge" },
      { key: "shareIncome", label: "Lfd. Erträge aus Aktien und Beteiligungen" },
      { key: "transferIncome", label: "Erträge aus Gewinnabführungsverträgen" },
      { key: "interestExpense", label: "Zinsaufwendungen" },
    ],
  },
  {
    group: "Provisionsgeschäft",
    rows: [
      { key: "feeIncome", label: "Provisionserträge" },
      { key: "feeExpense", label: "Provisionsaufwendungen" },
    ],
  },
  {
    group: "Verwaltung",
    rows: [
      { key: "staff", label: "Personalaufwand" },
      { key: "otherAdmin", label: "Andere Verwaltungsaufwendungen" },
      { key: "assetDepreciation", label: "Abschreibungen auf Sachanlagen" },
    ],
  },
  {
    group: "Handelsbestand",
    rows: [
      { key: "tradingIncome", label: "Erträge des Handelsbestands" },
      { key: "tradingExpense", label: "Aufwendungen des Handelsbestands" },
    ],
  },
  {
    group: "Sonstiges",
    rows: [
      { key: "otherIncome", label: "Sonstige betriebliche Erträge" },
      { key: "otherExpense", label: "Sonstige betriebliche Aufwendungen" },
    ],
  },
  {
    group: "Bewertung",
    rows: [
      { key: "writeDowns", label: "Abschreibungen auf Kredite und Wertpapiere der Liquiditätsreserve" },
      { key: "writeUps", label: "Zuschreibungen zu Krediten und Wertpapieren" },
    ],
  },
];

/** one term of a worked sum: sign and amount */
type Term = [1 | -1, number];

const total = (terms: Term[]) => terms.reduce((a, [sign, n]) => a + sign * n, 0);

/** "1.146 + 27 + 3 − 696 = 480": a negative amount added reads as a subtraction */
export function workedSum(terms: Term[]): string {
  const parts = terms.map(([sign, n], i) => {
    const v = sign * n;
    const op = v < 0 ? "−" : "+";
    return i === 0 ? fmtInt(v) : `${op} ${fmtInt(Math.abs(v))}`;
  });
  return `${parts.join(" ")} = ${fmtInt(total(terms))}`;
}

export type EuroId = "zins" | "provision" | "verwaltung" | "tbe" | "handel" | "sonstige" | "bewertung" | "be";

export interface EuroStep {
  id: EuroId;
  label: string;
  /** the rule in words, shown with the solution */
  rule: string;
  terms: (b: Bank) => Term[];
  /** can come out negative: the input offers a ± key (iOS number pads have no minus) */
  signed?: boolean;
  /** a result line of the schema, drawn heavier */
  result?: boolean;
}

const zinsTerms = (b: Bank): Term[] => [[1, b.interestIncome], [1, b.shareIncome], [1, b.transferIncome], [-1, b.interestExpense]];
const provTerms = (b: Bank): Term[] => [[1, b.feeIncome], [-1, b.feeExpense]];
const verwTerms = (b: Bank): Term[] => [[1, b.staff], [1, b.otherAdmin], [1, b.assetDepreciation]];
const handelTerms = (b: Bank): Term[] => [[1, b.tradingIncome], [-1, b.tradingExpense]];
const sonstTerms = (b: Bank): Term[] => [[1, b.otherIncome], [-1, b.otherExpense]];
const bewTerms = (b: Bank): Term[] => [[1, b.writeDowns], [-1, b.writeUps]];

export const zinsueberschuss = (b: Bank) => total(zinsTerms(b));
export const provisionsueberschuss = (b: Bank) => total(provTerms(b));
export const verwaltungsaufwand = (b: Bank) => total(verwTerms(b));
export const teilbetriebsergebnis = (b: Bank) => zinsueberschuss(b) + provisionsueberschuss(b) - verwaltungsaufwand(b);
export const handelsergebnis = (b: Bank) => total(handelTerms(b));
export const saldoSonstige = (b: Bank) => total(sonstTerms(b));
export const bewertungsergebnis = (b: Bank) => total(bewTerms(b));
export const betriebsergebnis = (b: Bank) => teilbetriebsergebnis(b) + handelsergebnis(b) + saldoSonstige(b) - bewertungsergebnis(b);

export const EURO_STEPS: EuroStep[] = [
  { id: "zins", label: "Zinsüberschuss", rule: "Zinserträge (mit Dividenden und Gewinnabführung) − Zinsaufwendungen", terms: zinsTerms },
  { id: "provision", label: "Provisionsüberschuss", rule: "Provisionserträge − Provisionsaufwendungen", terms: provTerms },
  { id: "verwaltung", label: "Verwaltungsaufwand", rule: "Personal + andere Verwaltungsaufwendungen + Abschreibungen auf Sachanlagen", terms: verwTerms },
  {
    id: "tbe", label: "Teilbetriebsergebnis", result: true,
    rule: "Zinsüberschuss + Provisionsüberschuss − Verwaltungsaufwand",
    terms: (b) => [[1, zinsueberschuss(b)], [1, provisionsueberschuss(b)], [-1, verwaltungsaufwand(b)]],
  },
  { id: "handel", label: "Nettoergebnis des Handelsbestands", rule: "Erträge − Aufwendungen des Handelsbestands", terms: handelTerms, signed: true },
  { id: "sonstige", label: "Saldo der sonstigen Erträge und Aufwendungen", rule: "Sonstige betriebliche Erträge − sonstige betriebliche Aufwendungen", terms: sonstTerms, signed: true },
  { id: "bewertung", label: "Bewertungsergebnis (Risikovorsorge)", rule: "Abschreibungen auf Kredite und Wertpapiere − Zuschreibungen", terms: bewTerms },
  {
    id: "be", label: "Betriebsergebnis", result: true, signed: true,
    rule: "Teilbetriebsergebnis + Handelsergebnis + Saldo Sonstige − Bewertungsergebnis",
    terms: (b) => [[1, teilbetriebsergebnis(b)], [1, handelsergebnis(b)], [1, saldoSonstige(b)], [-1, bewertungsergebnis(b)]],
  },
];

export const euroValue = (step: EuroStep, b: Bank) => total(step.terms(b));

/* ---- Spannen (Gesamtzinsspannenrechnung) -------------------------------- */

export type PctId =
  | "bzs" | "prov" | "handel" | "sonst" | "ertrag"
  | "personal" | "sach" | "bedarf" | "gewinn" | "bewertung" | "netto";

export interface PctStep {
  id: PctId;
  label: string;
  /** how it is worked out, in words */
  rule: string;
  /** the € figure it is taken from */
  amount: (b: Bank) => number;
  /** the way the slide adds it up from the rounded Spannen above it */
  chain?: (b: Bank) => Term[];
  /** other roundings that are just as right */
  alsoAccept?: (b: Bank) => number[];
  signed?: boolean;
  result?: boolean;
}

/** exact Spanne: amount ÷ Ø Bilanzsumme × 100 */
export const spanne = (amount: number, b: Bank) => (amount * 100) / b.balance;
const r = (amount: number, b: Bank) => round2(spanne(amount, b));
const pctTotal = (terms: Term[]) => round2(total(terms));

/** "2,51 + 0,40 + 0,10 − 0,02 = 2,99 %" */
export function workedChain(terms: Term[]): string {
  const two = (n: number) => fmtPct(n).replace(" %", "");
  const parts = terms.map(([sign, n], i) => {
    const v = sign * n;
    return i === 0 ? two(v) : `${v < 0 ? "−" : "+"} ${two(Math.abs(v))}`;
  });
  return `${parts.join(" ")} = ${fmtPct(pctTotal(terms))}`;
}

const ertragAmount = (b: Bank) => zinsueberschuss(b) + provisionsueberschuss(b) + handelsergebnis(b) + saldoSonstige(b);
const ertragTerms = (b: Bank): Term[] => [
  [1, r(zinsueberschuss(b), b)], [1, r(provisionsueberschuss(b), b)], [1, r(handelsergebnis(b), b)], [1, r(saldoSonstige(b), b)],
];
const bedarfTerms = (b: Bank): Term[] => [[1, r(b.staff, b)], [1, r(b.otherAdmin + b.assetDepreciation, b)]];
const gewinnTerms = (b: Bank): Term[] => [[1, pctTotal(ertragTerms(b))], [-1, pctTotal(bedarfTerms(b))]];
const nettoTerms = (b: Bank): Term[] => [[1, pctTotal(gewinnTerms(b))], [-1, r(bewertungsergebnis(b), b)]];
const gewinnDirect = (b: Bank) => ertragAmount(b) - verwaltungsaufwand(b);

export const PCT_STEPS: PctStep[] = [
  { id: "bzs", label: "Bruttozinsspanne", rule: "Zinsüberschuss ÷ Ø Bilanzsumme × 100", amount: zinsueberschuss },
  { id: "prov", label: "Provisionsspanne", rule: "Provisionsüberschuss ÷ Ø Bilanzsumme × 100", amount: provisionsueberschuss },
  { id: "handel", label: "Handelsspanne", rule: "Nettoergebnis des Handelsbestands ÷ Ø Bilanzsumme × 100", amount: handelsergebnis, signed: true },
  { id: "sonst", label: "Sonstige Ertragsspanne", rule: "Saldo Sonstige ÷ Ø Bilanzsumme × 100", amount: saldoSonstige, signed: true },
  {
    id: "ertrag", label: "Bruttoertragsspanne", result: true,
    rule: "Bruttozinsspanne + Provisionsspanne + Handelsspanne + sonstige Ertragsspanne",
    amount: ertragAmount, chain: ertragTerms,
  },
  { id: "personal", label: "Personalaufwandsspanne", rule: "Personalaufwand ÷ Ø Bilanzsumme × 100", amount: (b) => b.staff },
  {
    id: "sach", label: "Sachaufwandsspanne",
    rule: "(Andere Verwaltungsaufwendungen + Abschreibungen auf Sachanlagen) ÷ Ø Bilanzsumme × 100",
    amount: (b) => b.otherAdmin + b.assetDepreciation,
  },
  {
    id: "bedarf", label: "Bruttobedarfsspanne", result: true,
    rule: "Personalaufwandsspanne + Sachaufwandsspanne, also der Verwaltungsaufwand in %",
    amount: verwaltungsaufwand, chain: bedarfTerms,
  },
  {
    id: "gewinn", label: "Bruttogewinnspanne", result: true, signed: true,
    rule: "Bruttoertragsspanne − Bruttobedarfsspanne",
    amount: gewinnDirect, chain: gewinnTerms,
    alsoAccept: (b) => [round2(r(ertragAmount(b), b) - r(verwaltungsaufwand(b), b))],
  },
  { id: "bewertung", label: "Bewertungsspanne (Risikospanne)", rule: "Bewertungsergebnis ÷ Ø Bilanzsumme × 100", amount: bewertungsergebnis },
  {
    id: "netto", label: "Nettogewinnspanne", result: true, signed: true,
    rule: "Bruttogewinnspanne − Bewertungsspanne, also das Betriebsergebnis in %",
    amount: betriebsergebnis, chain: nettoTerms,
    alsoAccept: (b) => [round2(r(gewinnDirect(b), b) - r(bewertungsergebnis(b), b))],
  },
];

/** every value that counts as right for a Spanne: exact, rounded, and through the rounded Spannen above it */
export function acceptedPct(step: PctStep, b: Bank): number[] {
  const exact = spanne(step.amount(b), b);
  const chained = step.chain ? [pctTotal(step.chain(b))] : [];
  return [...new Set([exact, round2(exact), ...chained, ...(step.alsoAccept?.(b) ?? [])])];
}

export function checkPct(input: number, step: PctStep, b: Bank): boolean {
  return acceptedPct(step, b).some((v) => Math.abs(input - v) <= 0.005 + 1e-9);
}

export function checkEuro(input: number, expected: number): boolean {
  return Math.abs(input - expected) < 0.5;
}

/** "480 ÷ 19.100 × 100 = 2,51 %" */
export const workedPct = (step: PctStep, b: Bank) =>
  `${fmtInt(step.amount(b))} ÷ ${fmtInt(b.balance)} × 100 = ${fmtPct(spanne(step.amount(b), b))}`;

/**
 * A practice bank: figures in the proportions a regional bank has (as a
 * share of the Ø Bilanzsumme), whole Mio. €, with a positive result, so the
 * schema reads like the slide. The sonstige Saldo is sometimes negative on
 * purpose: that is where signs go wrong in the exam.
 */
export function makeBank(seed: number): Bank {
  const rand = seeded(seed);
  const between = (lo: number, hi: number) => lo + (hi - lo) * rand();
  for (;;) {
    const balance = Math.round(between(40, 300)) * 100;
    const of = (p: number) => Math.max(1, Math.round((balance * p) / 100));
    const interestAll = of(between(2.8, 6.2));
    const shareIncome = Math.max(1, Math.round(interestAll * between(0.01, 0.03)));
    const transferIncome = rand() < 0.6 ? Math.max(1, Math.round(interestAll * between(0.002, 0.006))) : 0;
    const zins = of(between(1.6, 2.6));
    const feeNet = of(between(0.35, 0.85));
    const feeExpense = Math.max(1, Math.round(feeNet * between(0.04, 0.15)));
    const tradingIncome = of(between(0.03, 0.15));
    const writeDowns = of(between(0.1, 0.4));
    const bank: Bank = {
      balance,
      interestIncome: interestAll - shareIncome - transferIncome,
      shareIncome,
      transferIncome,
      interestExpense: interestAll - zins,
      feeIncome: feeNet + feeExpense,
      feeExpense,
      staff: of(between(0.85, 1.3)),
      otherAdmin: of(between(0.4, 0.75)),
      assetDepreciation: of(between(0.08, 0.2)),
      tradingIncome,
      tradingExpense: Math.round(tradingIncome * between(0.1, 0.45)),
      otherIncome: of(between(0.05, 0.15)),
      otherExpense: of(between(0.03, 0.13)),
      writeDowns,
      writeUps: Math.round(writeDowns * between(0.05, 0.4)),
    };
    const net = spanne(betriebsergebnis(bank), bank);
    if (net >= 0.3 && net <= 1.6) return bank;
  }
}

/* ---- kalkulatorische Abschreibungen ------------------------------------- */

export interface Asset {
  name: string;
  /** Anschaffungskosten, € */
  cost: number;
  /** Nutzungsdauer laut AfA-Tabelle */
  taxYears: number;
  /** Wiederbeschaffungskosten, € */
  replacement: number;
  /** betriebliche (tatsächliche) Nutzungsdauer */
  usefulYears: number;
}

/** the example in Tom's notes: 50.000 / 5 Jahre against 60.000 / 4 Jahre */
export const NOTES_ASSET: Asset = { name: "Beispiel aus dem Unterricht", cost: 50000, taxYears: 5, replacement: 60000, usefulYears: 4 };

/** AfA-Tabelle für allgemein verwendbare Anlagegüter */
const ASSET_KINDS = [
  { name: "Firmenwagen", taxYears: 6, cost: [24000, 60000] },
  { name: "Büromöbel für eine Filiale", taxYears: 13, cost: [20000, 90000] },
  { name: "Kopierer", taxYears: 7, cost: [4000, 16000] },
  { name: "Telefonanlage", taxYears: 10, cost: [8000, 30000] },
  { name: "Klimageräte", taxYears: 11, cost: [6000, 26000] },
] as const;

export const bilanzielleAfa = (a: Asset) => a.cost / a.taxYears;
export const kalkulatorischeAfa = (a: Asset) => a.replacement / a.usefulYears;

/** both yearly amounts come out as whole hundreds, so there is nothing to round */
export function makeAsset(seed: number): Asset {
  const rand = seeded(seed);
  const between = (lo: number, hi: number) => lo + (hi - lo) * rand();
  const kind = ASSET_KINDS[Math.floor(rand() * ASSET_KINDS.length)];
  const deltas = [-2, -1, 1, 2, 3];
  const usefulYears = Math.max(2, kind.taxYears + deltas[Math.floor(rand() * deltas.length)]);
  const step = kind.taxYears * 100;
  const cost = Math.max(1, Math.round(between(kind.cost[0], kind.cost[1]) / step)) * step;
  const rStep = usefulYears * 100;
  let replacement = Math.max(1, Math.round((cost * between(1.05, 1.35)) / rStep)) * rStep;
  // dearer to replace, and never the same yearly amount as the books: there
  // would be no Anderskosten to talk about
  while (replacement <= cost || replacement / usefulYears === cost / kind.taxYears) replacement += rStep;
  return { name: kind.name, cost, taxYears: kind.taxYears, replacement, usefulYears };
}

export type AfaId = "bilanz" | "kalk" | "diff";

export const AFA_STEPS: { id: AfaId; label: string; rule: string; value: (a: Asset) => number; worked: (a: Asset) => string; signed?: boolean }[] = [
  {
    id: "bilanz", label: "Bilanzielle Abschreibung pro Jahr",
    rule: "Anschaffungskosten ÷ Nutzungsdauer laut AfA-Tabelle → Aufwand in der GuV",
    value: bilanzielleAfa,
    worked: (a) => `${fmtInt(a.cost)} ÷ ${a.taxYears} = ${fmtInt(bilanzielleAfa(a))} €`,
  },
  {
    id: "kalk", label: "Kalkulatorische Abschreibung pro Jahr",
    rule: "Wiederbeschaffungskosten ÷ betriebliche Nutzungsdauer → Kosten im Controlling",
    value: kalkulatorischeAfa,
    worked: (a) => `${fmtInt(a.replacement)} ÷ ${a.usefulYears} = ${fmtInt(kalkulatorischeAfa(a))} €`,
  },
  {
    id: "diff", label: "Unterschied (kalkulatorisch − bilanziell)", signed: true,
    rule: "Die Abschreibung gibt es in beiden Rechnungen, nur in anderer Höhe: Anderskosten",
    value: (a) => kalkulatorischeAfa(a) - bilanzielleAfa(a),
    worked: (a) => workedSum([[1, kalkulatorischeAfa(a)], [-1, bilanzielleAfa(a)]]) + " €",
  },
];

/* ---- Zuordnen ------------------------------------------------------------ */

export type Bucket = "zins" | "provision" | "verwaltung" | "handel" | "sonstige" | "bewertung" | "neutral";

export const BUCKETS: { id: Bucket; label: string }[] = [
  { id: "zins", label: "Zinsüberschuss" },
  { id: "provision", label: "Provisionsüberschuss" },
  { id: "verwaltung", label: "Verwaltungsaufwand" },
  { id: "handel", label: "Handelsergebnis" },
  { id: "sonstige", label: "Saldo Sonstige" },
  { id: "bewertung", label: "Bewertungsergebnis" },
  { id: "neutral", label: "Neutral (fliegt raus)" },
];

export interface SortCard {
  text: string;
  bucket: Bucket;
  why: string;
}

export const SORT_CARDS: SortCard[] = [
  { text: "Abschreibung auf einen ausfallgefährdeten Kredit", bucket: "bewertung", why: "Abschreibungen auf Kredite sind Risikovorsorge, also Bewertungsergebnis." },
  { text: "Gehälter der Kundenberater", bucket: "verwaltung", why: "Personalaufwand gehört zum Verwaltungsaufwand." },
  { text: "Dividende aus Aktien, die die Bank hält", bucket: "zins", why: "Laufende Erträge aus Aktien und Beteiligungen werden zu den Zinserträgen gezählt (Folie 8)." },
  { text: "Kontoführungsgebühren", bucket: "provision", why: "Gebühren für Dienstleistungen sind Provisionserträge." },
  { text: "Abschreibung auf die Geldautomaten", bucket: "verwaltung", why: "Geldautomaten sind Sachanlagen. Ihre Abschreibung ist Verwaltungsaufwand, kein Bewertungsergebnis." },
  { text: "Zinsen, die die Bank für Tagesgeld zahlt", bucket: "zins", why: "Zinsen an Einleger sind Zinsaufwand." },
  { text: "Kursgewinn mit Aktien des Handelsbestands", bucket: "handel", why: "Gewinne und Verluste aus dem Handelsbestand ergeben das Nettoergebnis des Handelsbestands." },
  { text: "Spende an den Sportverein vor Ort", bucket: "neutral", why: "Betriebsfremd: hat mit dem Bankgeschäft nichts zu tun und wird eliminiert." },
  { text: "Miete für eine Filiale", bucket: "verwaltung", why: "Miete ist Sachaufwand, also andere Verwaltungsaufwendungen." },
  { text: "Zuführung zu Rückstellungen im Kreditgeschäft", bucket: "bewertung", why: "Steht auf Folie 9 ausdrücklich beim Bewertungsergebnis." },
  { text: "Vermittlungsprovision für einen Bausparvertrag", bucket: "provision", why: "Für die Vermittlung bekommt die Bank eine Provision." },
  { text: "Mieteinnahmen aus einer Wohnung im Bankgebäude", bucket: "sonstige", why: "Vermietung ist kein Bankgeschäft im engeren Sinn: sonstige betriebliche Erträge." },
  { text: "Zinsen, die Kunden für ihre Baufinanzierung zahlen", bucket: "zins", why: "Kreditzinsen sind Zinserträge." },
  { text: "Kursverlust bei Wertpapieren der Liquiditätsreserve", bucket: "bewertung", why: "Abschreibungen auf Wertpapiere der Liquiditätsreserve sind Bewertungsergebnis." },
  { text: "Arbeitgeberanteil zur Sozialversicherung", bucket: "verwaltung", why: "Soziale Abgaben gehören zum Personalaufwand." },
  { text: "Verlust aus dem Verkauf eines alten Filialgebäudes", bucket: "neutral", why: "Außerordentlich und einmalig: neutraler Aufwand." },
  { text: "Abschreibung auf die Banksoftware", bucket: "verwaltung", why: "Software ist ein immaterieller Anlagewert. Die Abschreibung zählt wie bei Sachanlagen zum Verwaltungsaufwand." },
  { text: "Kursverlust bei Devisen im Handelsbestand", bucket: "handel", why: "Verluste aus dem Handelsbestand mindern das Nettoergebnis des Handelsbestands." },
  { text: "Kredit, der schon abgeschrieben war, wird doch zurückgezahlt", bucket: "bewertung", why: "Das ist eine Zuschreibung. Sie verbessert das Bewertungsergebnis." },
  { text: "Gebühren, die die Bank an ihren Kartendienstleister zahlt", bucket: "provision", why: "Gebühren, die die Bank selbst zahlt, sind Provisionsaufwand." },
  { text: "Stromrechnung, die noch zum Vorjahr gehört", bucket: "neutral", why: "Periodenfremd: gehört nicht in dieses Jahr und wird eliminiert." },
  { text: "Werbekampagne für das Girokonto", bucket: "verwaltung", why: "Werbung ist Sachaufwand." },
  { text: "Ertrag aus einem Gewinnabführungsvertrag mit einer Tochter", bucket: "zins", why: "Wird wie auf Folie 8 zu den Zinserträgen gezählt." },
  { text: "Seminar für Azubis an der Sparkassenakademie", bucket: "verwaltung", why: "Fortbildung ist Sachaufwand." },
  { text: "Unversicherter Hochwasserschaden in einer Filiale", bucket: "neutral", why: "Außerordentlich: so etwas passiert nicht im normalen Geschäft." },
  { text: "Depotgebühren für Wertpapierdepots", bucket: "provision", why: "Depotführung ist eine Dienstleistung: Provisionsertrag." },
];

/* ---- Quiz ------------------------------------------------------------------ */

export interface QuizQuestion {
  id: string;
  prompt: string;
  /** the first option is the right one; the page shuffles them */
  options: [string, string, string, string];
  explain: string;
}

export const QUIZ: QuizQuestion[] = [
  {
    id: "tbe", prompt: "Wie berechnet man das Teilbetriebsergebnis?",
    options: ["Zinsüberschuss + Provisionsüberschuss − Verwaltungsaufwand", "Zinsüberschuss + Provisionsüberschuss − Bewertungsergebnis", "Zinsüberschuss − Verwaltungsaufwand − Risikovorsorge", "Betriebsergebnis − Handelsergebnis"],
    explain: "Das Teilbetriebsergebnis zeigt das Kerngeschäft: Zinsen und Provisionen rein, Verwaltungsaufwand raus. Die Risikovorsorge kommt erst beim Betriebsergebnis.",
  },
  {
    id: "be", prompt: "Wie kommst du vom Teilbetriebsergebnis zum Betriebsergebnis?",
    options: ["TBE + Handelsergebnis + Saldo Sonstige − Bewertungsergebnis", "TBE − Handelsergebnis − Saldo Sonstige + Bewertungsergebnis", "TBE − Verwaltungsaufwand", "TBE + Provisionsüberschuss − Bewertungsergebnis"],
    explain: "Auf der Folie: 229 + 19 + 8 − 43 = 213 Mio. €.",
  },
  {
    id: "bzs-rechnen", prompt: "Zinsüberschuss 600 Mio. €, Ø Bilanzsumme 24.000 Mio. €. Wie hoch ist die Bruttozinsspanne?",
    options: ["2,50 %", "0,25 %", "4,00 %", "25,00 %"],
    explain: "600 ÷ 24.000 × 100 = 2,5 %.",
  },
  {
    id: "bzs-bedeutung", prompt: "Was bedeutet eine Bruttozinsspanne von 2,51 %?",
    options: ["Pro 100 € Ø Bilanzsumme bleiben 2,51 € Zinsüberschuss", "Die Bank verlangt 2,51 % Zinsen für Kredite", "Der Gewinn nach Steuern beträgt 2,51 % der Bilanzsumme", "2,51 % aller Kredite fallen aus"],
    explain: "Jede Spanne ist ein Betrag im Verhältnis zur Ø Bilanzsumme. Bei der Bruttozinsspanne ist es der Zinsüberschuss.",
  },
  {
    id: "falle-afa", prompt: "Welche Abschreibung gehört ins Bewertungsergebnis?",
    options: ["Abschreibung auf einen ausfallgefährdeten Kredit", "Abschreibung auf die neuen Geldautomaten", "Abschreibung auf das Filialgebäude", "Abschreibung auf die Banksoftware"],
    explain: "Kredite und Wertpapiere der Liquiditätsreserve: Bewertungsergebnis. Sachanlagen und Software: Verwaltungsaufwand.",
  },
  {
    id: "netto-kette", prompt: "Bruttoertragsspanne 3,20 %, Bruttobedarfsspanne 1,80 %, Bewertungsspanne 0,30 %. Wie hoch ist die Nettogewinnspanne?",
    options: ["1,10 %", "1,40 %", "1,70 %", "5,30 %"],
    explain: "3,20 − 1,80 = 1,40 % Bruttogewinnspanne, dann 1,40 − 0,30 = 1,10 %.",
  },
  {
    id: "rundung", prompt: "1,34 % − 0,23 % ergibt 1,11 %. Warum steht auf der Folie trotzdem 1,12 % Nettogewinnspanne?",
    options: ["Rundung: 213 ÷ 19.100 × 100 = 1,115 %, gerundet 1,12 %", "Die Handelsspanne wird noch addiert", "Die Provisionsspanne fehlt noch", "Das ist ein Druckfehler"],
    explain: "Wer mit gerundeten Spannen weiterrechnet, landet bei 1,11 %. Beides ist richtig.",
  },
  {
    id: "kalk-auto", prompt: "Firmenwagen: Anschaffung 36.000 €, Wiederbeschaffung 42.000 €, AfA-Tabelle 6 Jahre, tatsächlich genutzt 5 Jahre. Kalkulatorische Abschreibung pro Jahr?",
    options: ["8.400 €", "6.000 €", "7.000 €", "7.200 €"],
    explain: "Wiederbeschaffungskosten ÷ betriebliche Nutzungsdauer = 42.000 ÷ 5 = 8.400 €. Die 6.000 € (36.000 ÷ 6) wären die bilanzielle Abschreibung.",
  },
  {
    id: "kalk-moebel", prompt: "Büromöbel: Anschaffung 39.000 €, Wiederbeschaffung 42.000 €, AfA-Tabelle 13 Jahre, tatsächlich genutzt 15 Jahre. Kalkulatorische Abschreibung pro Jahr?",
    options: ["2.800 €", "3.000 €", "3.231 €", "2.600 €"],
    explain: "42.000 ÷ 15 = 2.800 €. Weil die Möbel länger genutzt werden, liegt die kalkulatorische Abschreibung hier sogar unter der bilanziellen (39.000 ÷ 13 = 3.000 €).",
  },
  {
    id: "anderskosten", prompt: "Zu welcher Kostenart gehören kalkulatorische Abschreibungen?",
    options: ["Anderskosten", "Zusatzkosten", "Grundkosten", "Neutraler Aufwand"],
    explain: "Den Aufwand gibt es auch in der GuV, nur in anderer Höhe. Zusatzkosten hätten gar keinen Aufwand als Gegenstück.",
  },
  {
    id: "guv", prompt: "Bilanzielle Abschreibung 10.000 €, kalkulatorische 15.000 €. Was stimmt?",
    options: ["In der GuV stehen 10.000 € Aufwand, in der Kostenrechnung 15.000 € Kosten", "In der GuV stehen 15.000 € Aufwand", "Die 5.000 € Differenz sind neutraler Aufwand", "Beide Werte stehen in der GuV"],
    explain: "Die Finanzbuchhaltung bucht den Aufwand, das Controlling rechnet intern mit den Kosten.",
  },
  {
    id: "wbk", prompt: "Warum nimmt das Controlling Wiederbeschaffungskosten statt Anschaffungskosten?",
    options: ["Damit genug verdient wird, um das Gerät später zum meist höheren Preis zu ersetzen", "Weil das Steuerrecht es so vorschreibt", "Damit der Gewinn in der Bilanz höher ausfällt", "Weil Wiederbeschaffungskosten immer niedriger sind"],
    explain: "Substanzerhaltung: Die Preise steigen, und irgendwann muss ersetzt werden.",
  },
  {
    id: "pug", prompt: "Was ermittelt die Vorkalkulation bei einem Kredit (Aktivprodukt)?",
    options: ["Die Preisuntergrenze", "Die Preisobergrenze", "Den Deckungsbeitrag der Filiale", "Die Bruttobedarfsspanne"],
    explain: "Beim Kredit gibt die Bank Geld raus und muss mindestens einen bestimmten Zins verlangen.",
  },
  {
    id: "pog", prompt: "Wofür steht die Preisobergrenze bei einer Einlage (Passivprodukt)?",
    options: ["Den höchsten Zins, den die Bank zahlen kann, ohne Verlust zu machen", "Den höchsten Zins, den ein Kunde für einen Kredit zahlt", "Die höchste Provision für ein Depot", "Die größte erlaubte Bilanzsumme"],
    explain: "Bei Einlagen nimmt die Bank Geld rein und zahlt Zinsen. Mehr als die Preisobergrenze lohnt sich nicht.",
  },
  {
    id: "bedarf", prompt: "Woraus setzt sich die Bruttobedarfsspanne zusammen?",
    options: ["Personalaufwandsspanne + Sachaufwandsspanne", "Bruttozinsspanne + Provisionsspanne", "Handelsspanne + Bewertungsspanne", "Bruttoertragsspanne − Nettogewinnspanne"],
    explain: "Sie ist der Verwaltungsaufwand in Prozent: 1,07 % + 0,64 % = 1,71 % auf der Folie.",
  },
  {
    id: "sach", prompt: "Personalaufwand 150, andere Verwaltungsaufwendungen 60, Abschreibungen auf Sachanlagen 30, Ø Bilanzsumme 12.000 (Mio. €). Sachaufwandsspanne?",
    options: ["0,75 %", "0,50 %", "1,25 %", "2,00 %"],
    explain: "Sachaufwand = 60 + 30 = 90. 90 ÷ 12.000 × 100 = 0,75 %. Der Personalaufwand gehört nicht dazu.",
  },
  {
    id: "tbe-rechnen", prompt: "Zinsüberschuss 300, Provisionsüberschuss 50, Verwaltungsaufwand 220 (Mio. €). Teilbetriebsergebnis?",
    options: ["130 Mio. €", "80 Mio. €", "30 Mio. €", "570 Mio. €"],
    explain: "300 + 50 − 220 = 130 Mio. €.",
  },
  {
    id: "be-rechnen", prompt: "TBE 130, Handelsergebnis 10, Saldo Sonstige −5, Bewertungsergebnis 25 (Mio. €). Betriebsergebnis?",
    options: ["110 Mio. €", "115 Mio. €", "90 Mio. €", "170 Mio. €"],
    explain: "130 + 10 − 5 − 25 = 110 Mio. €. Der Saldo ist negativ, also wird er abgezogen.",
  },
  {
    id: "dividende", prompt: "Wo landen laufende Erträge aus Aktien und Beteiligungen?",
    options: ["Im Zinsüberschuss", "Im Provisionsüberschuss", "Im Handelsergebnis", "Im Saldo der sonstigen Erträge"],
    explain: "Auf Folie 8 werden sie zu den Zinserträgen addiert: 1.146 + 27 + 3 = 1.176.",
  },
  {
    id: "handel", prompt: "Erträge des Handelsbestands 30, Aufwendungen 6, Ø Bilanzsumme 12.000 (Mio. €). Handelsspanne?",
    options: ["0,20 %", "0,25 %", "0,05 %", "2,00 %"],
    explain: "30 − 6 = 24. 24 ÷ 12.000 × 100 = 0,20 %.",
  },
  {
    id: "netto-bedeutung", prompt: "Was zeigt die Nettogewinnspanne?",
    options: ["Das Betriebsergebnis in % der Ø Bilanzsumme", "Den Zinsüberschuss in % der Ø Bilanzsumme", "Den Jahresüberschuss nach Steuern in %", "Den Verwaltungsaufwand in %"],
    explain: "213 ÷ 19.100 × 100 ≈ 1,12 % auf der Folie.",
  },
  {
    id: "gbk", prompt: "Was unterscheidet Gesamtbetriebskalkulation und Gesamtzinsspannenrechnung?",
    options: ["Die eine rechnet in Euro, die andere in % der Ø Bilanzsumme", "Die eine ist für einzelne Produkte, die andere für die Gesamtbank", "Die eine ist Vorkalkulation, die andere Nachkalkulation", "Die eine rechnet in %, die andere in Euro"],
    explain: "Beide beurteilen die Gesamtbank. Die Gesamtbetriebskalkulation liefert Euro-Beträge, die Gesamtzinsspannenrechnung die Spannen.",
  },
  {
    id: "prozent", prompt: "Warum rechnet das Controlling die Spannen in Prozent?",
    options: ["Damit man Jahre und Banken unterschiedlicher Größe vergleichen kann", "Weil die Bankenaufsicht nur Prozente annimmt", "Weil Euro-Beträge vertraulich sind", "Damit die Zahlen kleiner aussehen"],
    explain: "480 Mio. € sagen allein wenig. 2,51 % kannst du mit dem Vorjahr oder einer anderen Sparkasse vergleichen.",
  },
  {
    id: "neutral", prompt: "Welcher Posten ist ein neutraler Aufwand, den das Controlling rausrechnet?",
    options: ["Verlust aus dem Verkauf eines alten Filialgebäudes", "Gehälter der Kundenberater", "Zinsen auf Spareinlagen", "Miete für die Filiale"],
    explain: "Neutraler Aufwand ist betriebsfremd, periodenfremd oder außerordentlich.",
  },
  {
    id: "sek", prompt: "Womit kalkuliert das Controlling den Betriebsbereich eines Produkts, zum Beispiel die Arbeitszeit für eine Kontoeröffnung?",
    options: ["Standardeinzelkosten", "Marktzinsmethode", "Gesamtzinsspannenrechnung", "Bilanzielle Abschreibung"],
    explain: "Betriebsbereich (Personal, Sachkosten): Standardeinzelkosten. Wertbereich (Zinsen): Marktzinsmethode.",
  },
  {
    id: "db", prompt: "Wozu dient die Deckungsbeitragsrechnung?",
    options: ["Im Nachhinein den Erfolg von Produkten, Kunden oder Filialen ermitteln", "Vor der Kreditvergabe die Preisuntergrenze festlegen", "Bilanzielle Abschreibungen berechnen", "Neutrale Aufwendungen eliminieren"],
    explain: "Sie ist Nachkalkulation. Preisgrenzen gehören zur Vorkalkulation.",
  },
];
