import { BUCKETS, QUIZ, SORT_CARDS } from "../controlling";
import type { LearnPack } from "../types";

/**
 * Controlling (Willy-Hellpach-Schule, Folien 7 bis 12, Mitschrift zu
 * kalkulatorischen Abschreibungen). Spickzettel and Rechentrainer are hand
 * built (CheatSheet, Practice); cards, quiz and Zuordnen are plain content.
 */
export const controlling: LearnPack = {
  id: "controlling",
  title: "Controlling",
  subject: "Steuerung und Kontrolle",
  blurb: "Betriebsergebnis, Spannen und kalkulatorische Abschreibungen",
  added: "2026-11-30",
  sheet: "controlling",
  modes: [{ id: "rechnen", label: "Rechnen", blurb: "Betriebsergebnis, Spannen und Abschreibungen mit immer neuen Zahlen" }],
  cards: [
    { id: "tbe", front: "Wie rechnest du das Teilbetriebsergebnis?", back: "Zinsüberschuss + Provisionsüberschuss − Verwaltungsaufwand\nFolie: 480 + 76 − 327 = 229 Mio. €" },
    { id: "be", front: "Wie kommst du vom Teilbetriebsergebnis zum Betriebsergebnis?", back: "+ Nettoergebnis des Handelsbestands\n+ Saldo der sonstigen Erträge und Aufwendungen\n− Bewertungsergebnis\nFolie: 229 + 19 + 8 − 43 = 213 Mio. €" },
    { id: "zins", front: "Was gehört alles in den Zinsüberschuss?", back: "Zinserträge plus laufende Erträge aus Aktien und Beteiligungen plus Erträge aus Gewinnabführung, minus Zinsaufwendungen.\nFolie: 1.146 + 27 + 3 − 696 = 480" },
    { id: "prov", front: "Provisionsüberschuss", back: "Provisionserträge − Provisionsaufwendungen\nFolie: 80 − 4 = 76" },
    { id: "verw", front: "Woraus besteht der Verwaltungsaufwand?", back: "Personalaufwand + andere Verwaltungsaufwendungen (Sachaufwand) + Abschreibungen auf Sachanlagen und immaterielle Anlagewerte\nFolie: 204 + 88 + 35 = 327" },
    { id: "bewertung", front: "Was ist das Bewertungsergebnis?", back: "Die Risikovorsorge: Abschreibungen auf Kredite und Wertpapiere der Liquiditätsreserve (und Zuführungen zu Rückstellungen im Kreditgeschäft) minus Zuschreibungen.\nFolie: 50 − 7 = 43" },
    { id: "spanne", front: "Wie rechnest du jede Spanne aus?", back: "Betrag ÷ Ø Bilanzsumme × 100\nz. B. 480 ÷ 19.100 × 100 = 2,51 % Bruttozinsspanne" },
    { id: "bzs", front: "Bruttozinsspanne", back: "Zinsüberschuss in % der Ø Bilanzsumme. Folie: 2,51 %" },
    { id: "bedarf", front: "Bruttobedarfsspanne", back: "Verwaltungsaufwand in %: Personalaufwandsspanne + Sachaufwandsspanne\nFolie: 1,07 + 0,64 = 1,71 %" },
    { id: "ertrag", front: "Bruttoertragsspanne", back: "Bruttozinsspanne + Provisionsspanne + Handelsspanne + sonstige Ertragsspanne\nFolie: 2,51 + 0,40 + 0,10 + 0,04 = 3,05 %" },
    { id: "gewinn", front: "Bruttogewinnspanne", back: "Bruttoertragsspanne − Bruttobedarfsspanne\nFolie: 3,05 − 1,71 = 1,34 %" },
    { id: "netto", front: "Nettogewinnspanne", back: "Bruttogewinnspanne − Bewertungsspanne, also das Betriebsergebnis in %.\nFolie: 213 ÷ 19.100 × 100 ≈ 1,12 % (über die gerundeten Spannen 1,11 %, beides richtig)" },
    { id: "risiko", front: "Bewertungsspanne", back: "Bewertungsergebnis in % der Ø Bilanzsumme, auch Risikospanne. Folie: 0,23 %" },
    { id: "gbk", front: "Gesamtbetriebskalkulation oder Gesamtzinsspannenrechnung: was ist der Unterschied?", back: "Beide beurteilen die Gesamtbank. Die Gesamtbetriebskalkulation rechnet in Euro, die Gesamtzinsspannenrechnung in % der Ø Bilanzsumme." },
    { id: "prozent", front: "Warum rechnet man die Spannen in Prozent?", back: "Damit man Jahre und Banken unterschiedlicher Größe vergleichen kann." },
    { id: "falle-afa", front: "Abschreibung auf Geldautomaten oder auf einen Kredit: wo landet was?", back: "Geldautomat (Sachanlage): Verwaltungsaufwand.\nKredit oder Wertpapier der Liquiditätsreserve: Bewertungsergebnis." },
    { id: "neutral", front: "Neutraler Aufwand", back: "Betriebsfremd, periodenfremd oder außerordentlich (z. B. Spende, Nachzahlung fürs Vorjahr, Hochwasserschaden). Das Controlling eliminiert ihn." },
    { id: "afa-bilanz", front: "Bilanzielle Abschreibung", back: "Anschaffungskosten ÷ Nutzungsdauer laut AfA-Tabelle, gebucht als Aufwand in der GuV.\nMitschrift: 50.000 ÷ 5 = 10.000 € pro Jahr" },
    { id: "afa-kalk", front: "Kalkulatorische Abschreibung", back: "Wiederbeschaffungskosten ÷ betriebliche Nutzungsdauer, gerechnet als Kosten im Controlling.\nMitschrift: 60.000 ÷ 4 = 15.000 € pro Jahr" },
    { id: "wbk", front: "Warum Wiederbeschaffungskosten statt Anschaffungskosten?", back: "Substanzerhaltung: Das Gerät muss irgendwann ersetzt werden, und dann kostet es meist mehr." },
    { id: "anders", front: "Anderskosten", back: "Kosten, denen Aufwand in anderer Höhe gegenübersteht. Beispiel: kalkulatorische Abschreibungen." },
    { id: "zusatz", front: "Zusatzkosten", back: "Kosten ohne Aufwand in der GuV. Beispiel: kalkulatorische Eigenkapitalzinsen." },
    { id: "grund", front: "Grundkosten", back: "Aufwand und Kosten sind gleich hoch. Beispiel: Gehälter." },
    { id: "mzm", front: "Wofür nimmt das Controlling die Marktzinsmethode?", back: "Für den Wertbereich (das Zinsgeschäft) einzelner Produkte." },
    { id: "sek", front: "Wofür nimmt das Controlling Standardeinzelkosten?", back: "Für den Betriebsbereich (Personal- und Sachkosten) einzelner Produkte." },
    { id: "pug", front: "Preisuntergrenze", back: "Vorkalkulation bei Aktivprodukten (Krediten): der Zins, den die Bank mindestens verlangen muss." },
    { id: "pog", front: "Preisobergrenze", back: "Vorkalkulation bei Passivprodukten (Einlagen): der Zins, den die Bank höchstens zahlen kann." },
    { id: "db", front: "Deckungsbeitragsrechnung", back: "Nachkalkulation: Wie erfolgreich waren einzelne Produkte, Kunden oder Filialen?" },
  ],
  quiz: QUIZ,
  sort: {
    buckets: BUCKETS,
    items: SORT_CARDS.map((c, i) => ({ id: `z${i + 1}`, text: c.text, bucket: c.bucket, why: c.why })),
  },
};
