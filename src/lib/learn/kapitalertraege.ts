import { round2, seeded, type Rand } from "./controlling";

/**
 * Kapitalerträge (Steuerrecht, KA 1): the two calculations from Tom's
 * summary, with the rates his class uses. A Zinsgutschrift is worked back to
 * the steuerbare Einnahmen and the Einkünfte aus Kapitalvermögen; a
 * Wertpapierverkauf goes through FIFO, Spesen, Freistellungsauftrag and
 * taxes to the Gutschrift. Each figure is rounded to the cent where the
 * exercise rounds it, so the worked solution and the checked answer agree.
 */

/** total tax: 25 % + 5,5 % Soli; with 8 % KiSt (BW, Bayern) the KapESt drops to 24,51 % */
export const RATE = { church: 0.2782, none: 0.26375 } as const;
/** what is left of the gross after tax; Brutto = Netto ÷ this */
export const KEEP = { church: 0.7218, none: 0.73625 } as const;
/** Sparer-Pauschbetrag */
export const ALLOWANCE = { single: 1000, married: 2000 } as const;
/** Spesen on purchase and sale, as in the summary */
export const FEE = 0.01;

const de2 = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dePlain = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 5 });

/** 1554.17 → "1.554,17" */
export const fmtMoney = (n: number) => de2.format(round2(n)).replace("-", "−");
/** 1554.17 → "1.554,17 €" */
export const fmtEur = (n: number) => `${fmtMoney(n)} €`;
/** 0.26375 → "26,375 %" */
export const fmtRate = (r: number) => `${dePlain.format(round2(r * 100000) / 1000)} %`;
/** 0.73625 → "0,73625" */
const fmtFactor = (f: number) => dePlain.format(f);

/** a cent or two off is another rounding path, not a mistake */
export const checkMoney = (input: number, expected: number) => Math.abs(input - expected) <= 0.021;

/** one line of a worked exercise */
export interface Step {
  id: string;
  label: string;
  value: number;
  /** the sum with this exercise's numbers */
  worked: string;
  /** the rule behind it, in a few words */
  rule: string;
  /** a result line of the schema */
  strong?: boolean;
}

/* ---- Zinsgutschrift → Einkünfte aus Kapitalvermögen ------------------- */

export interface InterestTask {
  /** what reached the account, taxes already taken off */
  credit: number;
  /** Freistellungsauftrag at this bank; 0 when there is none */
  exempt: number;
  church: boolean;
  married: boolean;
}

/** the example on the Spickzettel */
export const SHEET_INTEREST: InterestTask = { credit: 1400, exempt: 1000, church: true, married: false };

export function interestSteps(t: InterestTask): Step[] {
  const keep = t.church ? KEEP.church : KEEP.none;
  const allowance = t.married ? ALLOWANCE.married : ALLOWANCE.single;
  const net = round2(t.credit - t.exempt);
  const gross = round2(net / keep);
  const tax = round2(gross - net);
  const income = round2(gross + t.exempt);
  const earnings = Math.max(0, round2(income - allowance));
  return [
    {
      id: "netto", label: "Gutschrift − FSA (versteuerter Teil, netto)", value: net,
      worked: t.exempt > 0
        ? `${fmtMoney(t.credit)} − ${fmtMoney(t.exempt)} = ${fmtEur(net)}`
        : `Kein FSA: Die ganze Gutschrift von ${fmtEur(net)} ist versteuert.`,
      rule: "Der FSA-Teil kam ohne Steuern aufs Konto. Der Rest ist schon netto.",
    },
    {
      id: "brutto", label: "Brutto davon (Umkehrrechnung)", value: gross,
      worked: `${fmtMoney(net)} ÷ ${fmtFactor(keep)} = ${fmtEur(gross)}`,
      rule: `${t.church ? "Mit" : "Ohne"} KiSt bleiben ${fmtRate(keep)} vom Brutto übrig, also Netto ÷ ${fmtFactor(keep)}.`,
    },
    {
      id: "steuern", label: "Abgezogene Steuern", value: tax,
      worked: `${fmtMoney(gross)} − ${fmtMoney(net)} = ${fmtEur(tax)}`,
      rule: "Brutto − Netto",
    },
    {
      id: "einnahmen", label: "Steuerbare Einnahmen", value: income, strong: true,
      worked: t.exempt > 0
        ? `${fmtMoney(gross)} + ${fmtMoney(t.exempt)} FSA = ${fmtEur(income)}`
        : `Kein FSA, also nur das Brutto: ${fmtEur(income)}`,
      rule: "Den FSA wieder dazu: Das sind auch Zinsen, nur steuerfrei.",
    },
    {
      id: "einkuenfte", label: "Einkünfte aus Kapitalvermögen", value: earnings, strong: true,
      worked: income > allowance
        ? `${fmtMoney(income)} − ${fmtMoney(allowance)} Sparer-Pauschbetrag = ${fmtEur(earnings)}`
        : `${fmtMoney(income)} liegt unter dem Sparer-Pauschbetrag von ${fmtEur(allowance)}: ${fmtEur(0)}`,
      rule: "Steuerbare Einnahmen − Sparer-Pauschbetrag (1.000 € ledig, 2.000 € verheiratet), nicht unter 0.",
    },
  ];
}

/* ---- Wertpapierverkauf ------------------------------------------------- */

export interface Lot {
  qty: number;
  price: number;
}

export interface SaleTask {
  /** purchases, oldest first */
  lots: Lot[];
  sold: number;
  /** Verkaufskurs per piece */
  price: number;
  /** Freistellungsauftrag still unused this year */
  exemptLeft: number;
  church: boolean;
}

/** the example on the Spickzettel */
export const SHEET_SALE: SaleTask = {
  lots: [{ qty: 100, price: 40 }, { qty: 100, price: 50 }],
  sold: 150,
  price: 60,
  exemptLeft: 345,
  church: false,
};

/** FIFO: the oldest purchases count as sold first */
export function fifo(lots: Lot[], sold: number): Lot[] {
  const out: Lot[] = [];
  let left = sold;
  for (const lot of lots) {
    if (left <= 0) break;
    const qty = Math.min(left, lot.qty);
    out.push({ qty, price: lot.price });
    left -= qty;
  }
  return out;
}

export function saleSteps(t: SaleTask): Step[] {
  const rate = t.church ? RATE.church : RATE.none;
  const value = round2(t.sold * t.price);
  const sellFee = round2(value * FEE);
  const proceeds = round2(value - sellFee);
  const parts = fifo(t.lots, t.sold);
  const costValue = round2(parts.reduce((sum, p) => sum + p.qty * p.price, 0));
  const buyFee = round2(costValue * FEE);
  const cost = round2(costValue + buyFee);
  const gain = round2(proceeds - cost);
  const taxable = Math.max(0, round2(gain - t.exemptLeft));
  const tax = round2(taxable * rate);
  const credit = round2(value - sellFee - tax);
  return [
    {
      id: "kurswert", label: "Kurswert Verkauf", value,
      worked: `${t.sold} × ${fmtMoney(t.price)} = ${fmtEur(value)}`,
      rule: "Verkaufte Stück × Verkaufskurs",
    },
    {
      id: "vspesen", label: "Verkaufsspesen (1 %)", value: sellFee,
      worked: `1 % von ${fmtMoney(value)} = ${fmtEur(sellFee)}`,
      rule: "Beim Verkauf gehen die Spesen ab.",
    },
    {
      id: "erloes", label: "Veräußerungserlös", value: proceeds, strong: true,
      worked: `${fmtMoney(value)} − ${fmtMoney(sellFee)} = ${fmtEur(proceeds)}`,
      rule: "Kurswert − Verkaufsspesen",
    },
    {
      id: "kaufwert", label: "Kurswert beim Kauf (FIFO)", value: costValue,
      worked: `${parts.map((p) => `${p.qty} × ${fmtMoney(p.price)}`).join(" + ")} = ${fmtEur(costValue)}`,
      rule: parts.length > 1
        ? "Erst der ganze erste Kauf, der Rest aus dem zweiten."
        : "Alle verkauften Stücke stammen aus dem ersten Kauf.",
    },
    {
      id: "kspesen", label: "Kaufspesen (1 %)", value: buyFee,
      worked: `1 % von ${fmtMoney(costValue)} = ${fmtEur(buyFee)}`,
      rule: "Beim Kauf kommen die Spesen dazu.",
    },
    {
      id: "ak", label: "Anschaffungskosten", value: cost, strong: true,
      worked: `${fmtMoney(costValue)} + ${fmtMoney(buyFee)} = ${fmtEur(cost)}`,
      rule: "Kurswert beim Kauf + Kaufspesen",
    },
    {
      id: "gewinn", label: "Veräußerungsgewinn", value: gain, strong: true,
      worked: `${fmtMoney(proceeds)} − ${fmtMoney(cost)} = ${fmtEur(gain)}`,
      rule: "Veräußerungserlös − Anschaffungskosten",
    },
    {
      id: "stpfl", label: "Steuerpflichtiger Ertrag", value: taxable,
      worked: t.exemptLeft === 0
        ? `Kein FSA mehr frei, der ganze Gewinn: ${fmtEur(taxable)}`
        : gain > t.exemptLeft
          ? `${fmtMoney(gain)} − ${fmtMoney(t.exemptLeft)} FSA = ${fmtEur(taxable)}`
          : `Der Gewinn liegt unter dem freien FSA von ${fmtEur(t.exemptLeft)}: ${fmtEur(0)}`,
      rule: "Gewinn − noch freier FSA, nicht unter 0",
    },
    {
      id: "steuern", label: "Steuern", value: tax,
      worked: `${fmtMoney(taxable)} × ${fmtRate(rate)} = ${fmtEur(tax)}`,
      rule: t.church ? "Mit KiSt 27,82 %" : "Ohne KiSt 26,375 %",
    },
    {
      id: "gutschrift", label: "Gutschrift aufs Konto", value: credit, strong: true,
      worked: `${fmtMoney(value)} − ${fmtMoney(sellFee)} − ${fmtMoney(tax)} = ${fmtEur(credit)}`,
      rule: "Kurswert − Verkaufsspesen − Steuern: Aufs Konto kommt der ganze Erlös, nicht nur der Gewinn.",
    },
  ];
}

/* ---- new exercises ------------------------------------------------------ */

const pick = <T,>(rand: Rand, items: readonly T[]) => items[Math.floor(rand() * items.length)];
const between = (rand: Rand, lo: number, hi: number) => lo + rand() * (hi - lo);
const toHalf = (n: number) => Math.round(n * 2) / 2;
/** pieces come in fives, and never more than there are */
const fives = (n: number, max: number) => Math.min(max, Math.max(5, Math.round(n / 5) * 5));

/** a Zinsgutschrift with cents, mostly with a FSA, sometimes without */
export function makeInterest(seed: number): InterestTask {
  const rand = seeded(seed);
  const married = rand() < 0.25;
  const church = rand() < 0.5;
  const exempt = married ? pick(rand, [2000, 2000, 1500, 1000]) : pick(rand, [1000, 1000, 800, 600, 500, 0]);
  const net = round2(between(rand, 60, 2400));
  return { credit: round2(exempt + net), exempt, church, married };
}

const LOT_SIZES = [40, 50, 60, 75, 80, 100, 120, 150, 200] as const;

/**
 * Two purchases, then a sale at a higher price. Usually the sale reaches
 * into the second purchase, so FIFO matters; now and then it stays inside
 * the first.
 */
export function makeSale(seed: number): SaleTask {
  const rand = seeded(seed);
  const q1 = pick(rand, LOT_SIZES);
  const q2 = pick(rand, LOT_SIZES);
  const p1 = toHalf(between(rand, 15, 120));
  const p2 = toHalf(p1 * between(rand, 0.8, 1.3));
  const sold = rand() < 0.25 ? fives(q1 * between(rand, 0.4, 1), q1) : q1 + fives(q2 * between(rand, 0.2, 1), q2);
  const price = toHalf(Math.max(p1, p2) * between(rand, 1.1, 1.6));
  return {
    lots: [{ qty: q1, price: p1 }, { qty: q2, price: p2 }],
    sold,
    price,
    exemptLeft: pick(rand, [0, 0, 150, 250, 400, 600, 1000]),
    church: rand() < 0.5,
  };
}
