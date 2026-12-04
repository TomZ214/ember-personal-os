# Lernen: neue Themen hinzufügen

Tom sagt Bescheid, wenn er für die Berufsschule ein neues Thema braucht, meist mit Fotos von Folien, Tafelbildern oder seiner Mitschrift. Das Thema kommt dann als **Lernpaket** in die App: eine Datei mit Spickzettel, Karteikarten, Quiz und optional Zuordnen. Den Rest macht die App selbst: Wiederholungsplan für die Karteikarten, Quiz-Statistik, Probearbeit mit IHK-Note, Tagesziel, Serie und Countdown bis zur Arbeit. Der Fortschritt wird gespeichert und über die Cloud synchronisiert.

## So kommt ein Thema dazu

1. Datei `src/lib/learn/packs/<id>.ts` anlegen (Vorlage unten). `id` ist ein kurzer Slug wie `kreditgeschaeft` und wird nie wieder geändert.
2. Die Datei in `src/lib/learn/packs/index.ts` importieren und in `PACKS` eintragen.
3. Prüfen: `npm test` (prüft jedes Paket auf IDs, vier verschiedene Antworten und so weiter), `npx tsc --noEmit`, `npx eslint src/lib/learn`.
4. Branch, Commit, PR, mergen. Netlify deployt `main` automatisch. Für die Desktop-EXE braucht es wie immer einen Versions-Tag.

## Was reinkommt

- **Spickzettel** (`summary`, Markdown): Abschnitte mit `##`, Stichpunkte mit `-`, Begriffe **fett**, Formeln und Rechenschemata als eigene Zeilen, ein Rechenbeispiel aus dem Material, am Ende `## Typische Fallen`. So kurz wie möglich, so vollständig wie nötig.
- **Karteikarten** (`cards`, etwa 20 bis 40): vorne eine kurze Frage oder ein Begriff, hinten ein bis drei Sätze oder die Formel mit einem Beispiel von den Folien. Eine Sache pro Karte. Zeilenumbrüche mit `\n`.
- **Quiz** (`quiz`, etwa 15 bis 30): die **erste** Option ist die richtige (die App mischt sie), dazu drei plausible falsche (typische Denkfehler, ähnlich lang). `explain` in ein bis zwei Sätzen, bei Rechenaufgaben mit Rechenweg. Eine gute Mischung aus Verständnis- und Rechenfragen mit neuen Zahlen. Aus diesen Fragen zieht auch die Probearbeit.
- **Zuordnen** (`sort`, optional): wenn das Thema Begriffe in Kategorien sortiert (Beispiel: Controlling).
- **`examDate`**, wenn Tom das Datum der Arbeit nennt. Er kann es auch selbst in der App eintragen; sein Datum gewinnt.

Inhaltlich: nur was im Material steht, dazu sicheres Standardwissen. Begriffe, Zahlen und Schemata genau wie auf den Folien. Locker und natürlich formulieren, nicht steif. Deutsch, außer das Fach ist eine andere Sprache.

## Regeln

- **IDs sind für immer.** Der Fortschritt hängt an `<paket-id>:<karten-id>`. Eine Karte umformulieren ist in Ordnung, die ID bleibt. Neue Karten bekommen neue IDs, gelöschte IDs werden nicht wiederverwendet.
- Erlaubte Zeichen: Paket-ID `a-z 0-9 -`, Karten-, Fragen- und Zuordnen-IDs `A-Z a-z 0-9 _ -`. Die Paket-ID `heute` ist vergeben (Route).
- Mindestens fünf Karten pro Paket, jede Quizfrage hat genau vier verschiedene Antworten. Der Test in `scripts/regression.test.mjs` prüft das.
- Eigene Übungsformen wie der Rechentrainer bei Controlling: Komponente bauen, die ID in `PackMode` (`src/lib/learn/types.ts`) und in `MODES` (`src/app/lernen/[id]/[mode]/page.tsx`) eintragen. Ein handgebauter Spickzettel genauso über `PackSheet` und `SHEETS`.

## Vorlage

```ts
import type { LearnPack } from "../types";

export const kreditgeschaeft: LearnPack = {
  id: "kreditgeschaeft",
  title: "Kreditgeschäft",
  subject: "Bankwirtschaft",
  blurb: "Kreditarten, Kreditwürdigkeit und Sicherheiten",
  added: "2026-12-01",
  examDate: "2026-12-15",
  summary: `## Kreditarten
- **Kontokorrentkredit**: Kreditrahmen auf dem Girokonto, flexibel in Anspruch genommen
- **Ratenkredit**: feste Raten, feste Laufzeit

## Typische Fallen
- Dispo und Ratenkredit nicht verwechseln`,
  cards: [
    { id: "kontokorrent", front: "Was ist ein Kontokorrentkredit?", back: "Ein Kreditrahmen auf dem Girokonto, den du flexibel nutzt." },
  ],
  quiz: [
    {
      id: "feste-raten",
      prompt: "Welcher Kredit wird in festen Raten getilgt?",
      options: ["Ratenkredit", "Kontokorrentkredit", "Avalkredit", "Lombardkredit"],
      explain: "Beim Ratenkredit stehen Rate und Laufzeit von Anfang an fest.",
    },
  ],
};
```

Die Vorlage zeigt nur die Form. Ein echtes Paket hat deutlich mehr Karten und Fragen.
