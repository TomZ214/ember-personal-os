import type { LearnPack } from "../types";

/**
 * Steuerrecht KA 1 (Toms Zusammenfassung): Abgeltungsteuer, Zinsgutschriften
 * zurückrechnen, Wertpapierverkauf mit FIFO. Rates as in class: 26,375 %,
 * with 8 % KiSt (BW) 27,82 %. The summary's slips (FSA not added back,
 * Verkaufsspesen added, Gutschrift from the gain) are taught the right way
 * and named under "Typische Fallen". Rechentrainer: TaxPractice.
 */
export const kapitalertraege: LearnPack = {
  id: "kapitalertraege",
  title: "Kapitalerträge",
  subject: "Steuerrecht",
  blurb: "Abgeltungsteuer, Zinsgutschriften und Wertpapierverkauf mit FIFO",
  added: "2026-12-02",
  examDate: "2026-12-03",
  modes: [{ id: "abrechnung", label: "Rechnen", blurb: "Zinsgutschriften und Wertpapierverkäufe mit immer neuen Zahlen" }],
  summary: `## Steuersätze
- **Abgeltungsteuer** 25 % + **Soli** 5,5 % davon = **26,375 %**
- Mit **Kirchensteuer** (BW und Bayern: 8 %) sind es **27,82 %**. Die KiSt senkt die Kapitalertragsteuer auf 24,51 %, Soli und KiSt rechnest du davon.
- In den anderen Bundesländern 9 % KiSt, zusammen 27,99 %
- **Sparer-Pauschbetrag**: 1.000 € ledig, 2.000 € verheiratet (zusammen veranlagt)
- **Freistellungsauftrag (FSA)**: Bis zu diesem Betrag zieht die Bank keine Steuern ab. Über alle Banken zusammen höchstens 1.000 bzw. 2.000 €.

## Umkehrrechnung: Netto → Brutto
- Mit KiSt bleiben 100 % − 27,82 % = **72,18 %** vom Brutto übrig, ohne KiSt **73,625 %**
- **Brutto = Netto ÷ 0,7218** (mit KiSt) bzw. **÷ 0,73625** (ohne)

## Zinsgutschrift → Einkünfte aus Kapitalvermögen
1. Gutschrift − FSA = Netto vom versteuerten Teil
2. Netto ÷ 0,7218 = Brutto davon (Steuern = Brutto − Netto)
3. Brutto + FSA = **steuerbare Einnahmen**
4. Steuerbare Einnahmen − Sparer-Pauschbetrag = **Einkünfte aus Kapitalvermögen**

Beispiel: Gutschrift 1.400 €, FSA 1.000 €, mit KiSt, ledig
- 1.400 − 1.000 = 400 €
- 400 ÷ 0,7218 = 554,17 €, Steuern 154,17 €
- 554,17 + 1.000 = **1.554,17 €** steuerbare Einnahmen
- 1.554,17 − 1.000 = **554,17 €** Einkünfte

## Wertpapierverkauf
- **FIFO** (first in, first out): Die zuerst gekauften Stücke gelten als zuerst verkauft. Das entscheidet, welche Kaufkurse in die Anschaffungskosten kommen.
- **Spesen** machen den Gewinn kleiner: beim Kauf **dazu**, beim Verkauf **ab**

1. Kurswert Verkauf (verkaufte Stück × Kurs) − Verkaufsspesen = **Veräußerungserlös**
2. Kurswert beim Kauf nach FIFO + Kaufspesen = **Anschaffungskosten**
3. Veräußerungserlös − Anschaffungskosten = **Veräußerungsgewinn**
4. Gewinn − noch freier FSA = **steuerpflichtiger Ertrag**
5. Ertrag × 26,375 % bzw. 27,82 % = **Steuern**
6. Kurswert − Verkaufsspesen − Steuern = **Gutschrift aufs Konto**

Beispiel: erst 100 St. à 40 €, dann 100 St. à 50 € gekauft; 150 St. à 60 € verkauft; Spesen 1 %; noch 345 € FSA frei; ohne KiSt
- Erlös: 150 × 60 = 9.000 − 90 = **8.910 €**
- AK: 100 × 40 + 50 × 50 = 6.500 + 65 = **6.565 €**
- Gewinn: 8.910 − 6.565 = **2.345 €**, steuerpflichtig 2.345 − 345 = **2.000 €**
- Steuern: 2.000 × 26,375 % = **527,50 €**
- Gutschrift: 9.000 − 90 − 527,50 = **8.382,50 €**

## Typische Fallen
- Den FSA bei den steuerbaren Einnahmen wieder **dazurechnen**
- Verkaufsspesen **abziehen**, nicht dazurechnen
- FIFO gilt für die **Anschaffungskosten**, nicht für den Erlös
- Aufs Konto kommt der **ganze Erlös** minus Steuern, nicht nur der Gewinn
- Soli und KiSt von der **Kapitalertragsteuer** rechnen, nicht vom Ertrag`,
  cards: [
    { id: "satz-ohne", front: "Wie viel Steuern gehen ohne Kirchensteuer von Kapitalerträgen ab?", back: "26,375 %: 25 % Abgeltungsteuer + 5,5 % Soli darauf (5,5 % von 25 % = 1,375 %)." },
    { id: "satz-mit", front: "Und mit Kirchensteuer, hier in Baden-Württemberg?", back: "27,82 %. BW und Bayern haben 8 % Kirchensteuer, die anderen Länder 9 % (dann 27,99 %)." },
    { id: "kist-senkt", front: "Warum sind es mit KiSt nur 27,82 % und nicht 25 + 1,375 + 2 = 28,375 %?", back: "Die Kirchensteuer senkt die Kapitalertragsteuer auf 24,51 %. Soli (5,5 %) und KiSt (8 %) kommen dann darauf: zusammen 27,82 %." },
    { id: "soli-wovon", front: "Wovon rechnest du Soli und Kirchensteuer?", back: "Von der Kapitalertragsteuer, nicht vom Ertrag.\nSoli 5,5 %, KiSt 8 % (BW)." },
    { id: "kapest", front: "Kapitalertragsteuer (KapESt)", back: "Die Abgeltungsteuer, die die Bank direkt einbehält und ans Finanzamt abführt: 25 %, mit KiSt 24,51 %." },
    { id: "umkehr-mit", front: "Umkehrrechnung mit KiSt: Wie kommst du vom Netto aufs Brutto?", back: "Brutto = Netto ÷ 0,7218\n(100 % − 27,82 % = 72,18 % bleiben übrig)" },
    { id: "umkehr-ohne", front: "Umkehrrechnung ohne KiSt", back: "Brutto = Netto ÷ 0,73625\n(100 % − 26,375 % = 73,625 % bleiben übrig)" },
    { id: "spb", front: "Sparer-Pauschbetrag", back: "1.000 € im Jahr für Ledige, 2.000 € für zusammen veranlagte Ehepaare. So viel Kapitalertrag bleibt steuerfrei." },
    { id: "fsa", front: "Freistellungsauftrag (FSA)", back: "Sagt der Bank, bis zu welchem Betrag sie Kapitalerträge ohne Steuerabzug auszahlt. Geht auch verteilt auf mehrere Banken, zusammen höchstens 1.000 € (verheiratet 2.000 €)." },
    { id: "fsa-zinsen", front: "Zinsgutschrift mit FSA: Was rechnest du zuerst?", back: "Gutschrift − FSA. Das ist das Netto vom Teil, auf den Steuern gezahlt wurden. Nur diesen Teil rechnest du hoch." },
    { id: "einnahmen", front: "Steuerbare Einnahmen bei einer Zinsgutschrift", back: "Brutto vom versteuerten Teil + FSA, also die ganzen Bruttozinsen.\nBeispiel: 554,17 + 1.000 = 1.554,17 €" },
    { id: "einkuenfte", front: "Einkünfte aus Kapitalvermögen", back: "Steuerbare Einnahmen − Sparer-Pauschbetrag, nicht unter 0.\nBeispiel: 1.554,17 − 1.000 = 554,17 €" },
    { id: "zins-beispiel", front: "Gutschrift 1.400 €, FSA 1.000 €, mit KiSt: Wie rechnest du zurück?", back: "1.400 − 1.000 = 400 netto\n400 ÷ 0,7218 = 554,17 brutto (Steuern 154,17)\n554,17 + 1.000 = 1.554,17 € steuerbare Einnahmen" },
    { id: "dividenden", front: "Wie werden Dividenden versteuert?", back: "Genauso wie Zinsen: Abgeltungsteuer, Soli und gegebenenfalls KiSt. FSA und Sparer-Pauschbetrag gelten auch." },
    { id: "fifo", front: "FIFO", back: "First in, first out: Die zuerst gekauften Wertpapiere gelten als zuerst verkauft." },
    { id: "fifo-wofuer", front: "Wofür brauchst du FIFO beim Verkauf?", back: "Für die Anschaffungskosten: FIFO entscheidet, welche Kaufkurse für die verkauften Stücke zählen. Der Erlös ist einfach Stück × Verkaufskurs." },
    { id: "fifo-beispiel", front: "Erst 100 St. à 40 €, dann 100 St. à 50 € gekauft. 150 St. verkauft: Welcher Kurswert zählt beim Kauf?", back: "100 × 40 + 50 × 50 = 6.500 €\n(plus 1 % Kaufspesen = 6.565 € Anschaffungskosten)" },
    { id: "kurswert", front: "Kurswert", back: "Stückzahl × Kurs. Beim Verkauf: verkaufte Stück × Verkaufskurs." },
    { id: "erloes", front: "Veräußerungserlös", back: "Kurswert Verkauf − Verkaufsspesen.\nBeispiel: 9.000 − 90 = 8.910 €" },
    { id: "ak", front: "Anschaffungskosten", back: "Kurswert beim Kauf (nach FIFO) + Kaufspesen.\nBeispiel: 6.500 + 65 = 6.565 €" },
    { id: "spesen", front: "Spesen beim Kauf und beim Verkauf: dazu oder ab?", back: "Kauf: zu den Anschaffungskosten dazu.\nVerkauf: vom Erlös ab.\nBeides macht den Gewinn kleiner." },
    { id: "gewinn", front: "Veräußerungsgewinn", back: "Veräußerungserlös − Anschaffungskosten.\nBeispiel: 8.910 − 6.565 = 2.345 €" },
    { id: "stpfl", front: "Steuerpflichtiger Ertrag beim Verkauf", back: "Veräußerungsgewinn − noch freier FSA, nicht unter 0.\nBeispiel: 2.345 − 345 = 2.000 €" },
    { id: "steuern", front: "Wie rechnest du die Steuern beim Verkauf?", back: "Steuerpflichtiger Ertrag × 26,375 % (ohne KiSt) bzw. × 27,82 % (mit KiSt).\nBeispiel: 2.000 × 26,375 % = 527,50 €" },
    { id: "gutschrift", front: "Was kommt nach dem Verkauf aufs Konto?", back: "Kurswert − Verkaufsspesen − Steuern. Der ganze Erlös, nicht nur der Gewinn.\nBeispiel: 9.000 − 90 − 527,50 = 8.382,50 €" },
    { id: "kist-laender", front: "Kirchensteuer: 8 % oder 9 %?", back: "8 % in Baden-Württemberg und Bayern, 9 % in den anderen Bundesländern." },
  ],
  quiz: [
    {
      id: "satz-kist",
      prompt: "Wie hoch ist die Steuer auf Kapitalerträge mit 8 % Kirchensteuer?",
      options: ["27,82 %", "26,375 %", "28,375 %", "27,99 %"],
      explain: "Die KiSt senkt die KapESt auf 24,51 %, darauf 5,5 % Soli und 8 % KiSt: zusammen 27,82 %. 27,99 % wären es mit 9 % KiSt.",
    },
    {
      id: "satz-ohne",
      prompt: "Wie hoch ist die Steuer auf Kapitalerträge ohne Kirchensteuer?",
      options: ["26,375 %", "25 %", "30,5 %", "27,82 %"],
      explain: "25 % Abgeltungsteuer plus 5,5 % Soli davon (1,375 %) = 26,375 %.",
    },
    {
      id: "kapest-kist",
      prompt: "Auf wie viel Prozent sinkt die Kapitalertragsteuer bei 8 % Kirchensteuer?",
      options: ["24,51 %", "25 %", "23 %", "24,45 %"],
      explain: "Die Kirchensteuer mindert die Kapitalertragsteuer: 25 % ÷ 1,02 = 24,51 %. Mit 9 % KiSt wären es 24,45 %.",
    },
    {
      id: "soli-wovon",
      prompt: "Wovon werden Soli und Kirchensteuer berechnet?",
      options: ["Von der Kapitalertragsteuer", "Vom Kapitalertrag", "Vom Sparer-Pauschbetrag", "Von der Zinsgutschrift"],
      explain: "Beide kommen auf die Steuer drauf: 5,5 % bzw. 8 % der Kapitalertragsteuer.",
    },
    {
      id: "kist-bw",
      prompt: "Wie hoch ist die Kirchensteuer in Baden-Württemberg?",
      options: ["8 %", "9 %", "5,5 %", "25 %"],
      explain: "BW und Bayern: 8 %, alle anderen Bundesländer: 9 %.",
    },
    {
      id: "netto-anteil",
      prompt: "Wie viel Prozent vom Brutto bleiben mit Kirchensteuer übrig?",
      options: ["72,18 %", "73,625 %", "27,82 %", "75 %"],
      explain: "100 % − 27,82 % = 72,18 %. Ohne KiSt wären es 73,625 %.",
    },
    {
      id: "umkehr",
      prompt: "Zinsgutschrift 721,80 €, alles versteuert, mit KiSt. Wie hoch waren die Bruttozinsen?",
      options: ["1.000,00 €", "922,60 €", "980,37 €", "521,00 €"],
      explain: "Umkehrrechnung: 721,80 ÷ 0,7218 = 1.000,00 €. Die 27,82 % einfach aufs Netto draufrechnen (922,60 €) ist der typische Fehler.",
    },
    {
      id: "zins-einnahmen",
      prompt: "Zinsgutschrift 1.400 €, FSA 1.000 €, mit KiSt. Wie hoch sind die steuerbaren Einnahmen?",
      options: ["1.554,17 €", "554,17 €", "1.939,60 €", "1.400,00 €"],
      explain: "1.400 − 1.000 = 400 netto; 400 ÷ 0,7218 = 554,17; plus FSA 1.000 = 1.554,17 €.",
    },
    {
      id: "zins-ohne",
      prompt: "Zinsgutschrift 1.736,25 €, FSA 1.000 €, ohne KiSt. Wie hoch sind die steuerbaren Einnahmen?",
      options: ["2.000,00 €", "1.000,00 €", "2.358,23 €", "2.020,02 €"],
      explain: "1.736,25 − 1.000 = 736,25; 736,25 ÷ 0,73625 = 1.000; plus FSA 1.000 = 2.000,00 €.",
    },
    {
      id: "einkuenfte",
      prompt: "Steuerbare Einnahmen 1.554,17 €, ledig. Wie hoch sind die Einkünfte aus Kapitalvermögen?",
      options: ["554,17 €", "1.554,17 €", "0,00 €", "753,17 €"],
      explain: "Steuerbare Einnahmen − Sparer-Pauschbetrag: 1.554,17 − 1.000 = 554,17 €. 753,17 € käme mit dem alten Pauschbetrag von 801 € raus.",
    },
    {
      id: "fsa-teil",
      prompt: "Ledig, FSA nur 600 € bei dieser Bank, Zinsgutschrift 1.000 €, ohne KiSt. Wie hoch sind die Einkünfte aus Kapitalvermögen?",
      options: ["143,29 €", "543,29 €", "1.143,29 €", "400,00 €"],
      explain: "1.000 − 600 = 400; 400 ÷ 0,73625 = 543,29; + 600 = 1.143,29 steuerbare Einnahmen; − 1.000 Sparer-Pauschbetrag = 143,29 €.",
    },
    {
      id: "spb-ehe",
      prompt: "Wie hoch ist der Sparer-Pauschbetrag für ein zusammen veranlagtes Ehepaar?",
      options: ["2.000 €", "1.000 €", "1.602 €", "801 €"],
      explain: "1.000 € pro Person, zusammen 2.000 €. 801 € bzw. 1.602 € galten bis 2022.",
    },
    {
      id: "fsa-rest",
      prompt: "Ein Lediger hat Bank A einen FSA über 600 € erteilt. Wie viel kann er bei Bank B noch freistellen?",
      options: ["400 €", "1.000 €", "600 €", "201 €"],
      explain: "Alle Freistellungsaufträge zusammen dürfen den Sparer-Pauschbetrag von 1.000 € nicht übersteigen: 1.000 − 600 = 400 €.",
    },
    {
      id: "dividenden",
      prompt: "Wie werden Dividenden versteuert?",
      options: ["Mit Abgeltungsteuer, Soli und ggf. KiSt, wie Zinsen", "Gar nicht, die AG hat sie schon versteuert", "Nur mit dem Solidaritätszuschlag", "Erst beim Verkauf der Aktie"],
      explain: "Dividenden sind Kapitalerträge wie Zinsen: 26,375 % bzw. 27,82 %. FSA und Sparer-Pauschbetrag gelten auch.",
    },
    {
      id: "fifo",
      prompt: "Was bedeutet FIFO beim Wertpapierverkauf?",
      options: ["Die zuerst gekauften Stücke gelten als zuerst verkauft", "Die zuletzt gekauften Stücke gelten als zuerst verkauft", "Es zählt der Durchschnittskurs aller Käufe", "Es zählt immer der günstigste Kaufkurs"],
      explain: "First in, first out: Die ältesten Stücke gehen zuerst raus. Das bestimmt, welche Kaufkurse in die Anschaffungskosten kommen.",
    },
    {
      id: "fifo-ak",
      prompt: "Erst 80 St. à 30 €, dann 120 St. à 35 € gekauft. 100 St. verkauft: Wie hoch ist der Kurswert der Anschaffung nach FIFO (ohne Spesen)?",
      options: ["3.100 €", "3.500 €", "3.300 €", "3.000 €"],
      explain: "Erst alle 80 aus dem ersten Kauf, die restlichen 20 aus dem zweiten: 80 × 30 + 20 × 35 = 2.400 + 700 = 3.100 €.",
    },
    {
      id: "fifo-erster",
      prompt: "Erst 120 St. à 25 €, dann 80 St. à 30 € gekauft. 100 St. verkauft: Welche Stücke gelten als verkauft?",
      options: ["100 aus dem ersten Kauf à 25 €", "80 aus dem zweiten und 20 aus dem ersten Kauf", "50 aus jedem Kauf", "100 zum Durchschnittskurs von 27 €"],
      explain: "Der erste Kauf hat 120 Stück, das reicht für alle 100. Der zweite Kauf bleibt unangetastet.",
    },
    {
      id: "verkaufsspesen",
      prompt: "Was passiert mit den Spesen beim Verkauf?",
      options: ["Sie werden vom Veräußerungserlös abgezogen", "Sie werden zum Veräußerungserlös dazugerechnet", "Sie kommen zu den Anschaffungskosten", "Sie spielen steuerlich keine Rolle"],
      explain: "Verkaufsspesen mindern den Erlös und damit den Gewinn.",
    },
    {
      id: "kaufspesen",
      prompt: "Was passiert mit den Spesen beim Kauf?",
      options: ["Sie erhöhen die Anschaffungskosten", "Sie werden vom Veräußerungserlös abgezogen", "Sie erhöhen den Veräußerungsgewinn", "Sie werden vom FSA abgezogen"],
      explain: "Kaufspesen gehören zu den Anschaffungskosten. Höhere Anschaffungskosten machen den Gewinn kleiner.",
    },
    {
      id: "erloes",
      prompt: "150 St. à 60 € verkauft, 1 % Spesen. Wie hoch ist der Veräußerungserlös?",
      options: ["8.910 €", "9.090 €", "9.000 €", "8.100 €"],
      explain: "Kurswert 150 × 60 = 9.000 €, minus 1 % Spesen (90 €) = 8.910 €. Die Spesen dazurechnen (9.090 €) ist falsch.",
    },
    {
      id: "gewinn",
      prompt: "Veräußerungserlös 8.910 €, Anschaffungskosten 6.565 €. Wie hoch ist der Veräußerungsgewinn?",
      options: ["2.345 €", "2.435 €", "15.475 €", "2.255 €"],
      explain: "8.910 − 6.565 = 2.345 €. Die Spesen stecken schon in beiden Zahlen, also nicht noch mal abziehen.",
    },
    {
      id: "stpfl",
      prompt: "Veräußerungsgewinn 2.345 €, noch 345 € FSA frei. Wie hoch ist der steuerpflichtige Ertrag?",
      options: ["2.000 €", "2.345 €", "1.345 €", "2.690 €"],
      explain: "Gewinn − noch freier FSA: 2.345 − 345 = 2.000 €. Es zählt nur der freie Rest des FSA, nicht der ganze Sparer-Pauschbetrag.",
    },
    {
      id: "steuern-ohne",
      prompt: "Steuerpflichtiger Ertrag 2.000 €, ohne KiSt. Wie hoch sind die Steuern?",
      options: ["527,50 €", "500,00 €", "556,40 €", "27,50 €"],
      explain: "2.000 × 26,375 % = 527,50 €. 500 € wären nur die 25 % ohne Soli.",
    },
    {
      id: "steuern-mit",
      prompt: "Steuerpflichtiger Ertrag 1.500 €, mit KiSt (BW). Wie hoch sind die Steuern?",
      options: ["417,30 €", "395,63 €", "425,63 €", "419,85 €"],
      explain: "1.500 × 27,82 % = 417,30 €. 419,85 € wären es mit 9 % KiSt (27,99 %).",
    },
    {
      id: "gutschrift",
      prompt: "Kurswert 9.000 €, Verkaufsspesen 90 €, Steuern 527,50 €. Was wird dem Konto gutgeschrieben?",
      options: ["8.382,50 €", "1.382,50 €", "8.472,50 €", "8.910,00 €"],
      explain: "Kurswert − Spesen − Steuern: 9.000 − 90 − 527,50 = 8.382,50 €. Aufs Konto kommt der ganze Erlös, nicht nur der Gewinn (1.382,50 €).",
    },
  ],
};
