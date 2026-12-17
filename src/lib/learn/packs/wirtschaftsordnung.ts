import type { LearnPack } from "../types";

/**
 * Volkswirtschaftslehre, 1. Klassenarbeit (Ich-kann-Liste): soziale
 * Marktwirtschaft, Unternehmenszusammenschlüsse und Wettbewerbspolitik,
 * volkswirtschaftliche Grundbegriffe, Markt und Nachfrage. The list names
 * only the skills, so the content is safe textbook knowledge and current law
 * (GG, GWB). Preiselastizität is not part of the Arbeit and left out on
 * purpose. Zuordnen drills the classic Güter task (Konsum/Produktion ×
 * Gebrauch/Verbrauch).
 */
export const wirtschaftsordnung: LearnPack = {
  id: "wirtschaftsordnung",
  title: "Wirtschaftsordnung und Markt",
  subject: "Volkswirtschaftslehre",
  blurb: "Soziale Marktwirtschaft, Unternehmenszusammenschlüsse, Bedürfnisse und Güter, Nachfrage",
  added: "2026-12-17",
  examDate: "2026-12-18",
  summary: `## Wirtschaftsordnung
- **Wirtschaftsordnung**: alle Regeln, Gesetze und Einrichtungen, die festlegen, wie die Wirtschaft eines Landes aufgebaut ist und abläuft. Sie beantwortet: Wer plant? Wem gehören die Produktionsmittel? Wie entstehen die Preise? Was darf der Staat?
- Freie Marktwirtschaft und Zentralverwaltungswirtschaft sind **Modelle** (Wirtschaftssysteme). Die Wirtschaftsordnung ist das, was ein Land **wirklich** umsetzt.
- Deutschland hat die **soziale Marktwirtschaft**: so viel Markt wie möglich, so viel Staat wie nötig. Die Idee von **Alfred Müller-Armack**: die Freiheit auf dem Markt mit sozialem Ausgleich verbinden. Umgesetzt ab 1948 von **Ludwig Erhard**.
- **Begründung**: Das Grundgesetz nennt keine Wirtschaftsordnung beim Namen. Seine Freiheitsrechte (Art. 2, 9, 12, 14) schließen aber die Zentralverwaltungswirtschaft aus, und Sozialstaatsprinzip (Art. 20) und Sozialbindung des Eigentums (Art. 14 Abs. 2) schließen die reine freie Marktwirtschaft aus. Übrig bleibt die soziale Marktwirtschaft. Ausdrücklich festgeschrieben wurde sie 1990 im Staatsvertrag über die Währungs-, Wirtschafts- und Sozialunion mit der DDR.

## Freie Marktwirtschaft und Zentralverwaltungswirtschaft
Je Merkmal erst die freie Marktwirtschaft (FMW), dann die Zentralverwaltungswirtschaft (ZVW):
- **Planung**: FMW dezentral, jeder Haushalt und jedes Unternehmen plant selbst. ZVW zentral durch eine staatliche Planbehörde.
- **Eigentum an Produktionsmitteln**: FMW privat. ZVW beim Staat („Volkseigentum“).
- **Preise und Löhne**: FMW durch Angebot und Nachfrage. ZVW vom Staat festgesetzt.
- **Wettbewerb**: FMW frei, die Konkurrenz treibt die Leistung. ZVW keiner.
- **Rolle des Staates**: FMW hält sich raus und schützt nur Eigentum und Sicherheit („Nachtwächterstaat“). ZVW lenkt die ganze Wirtschaft.
- **Antrieb**: FMW Gewinnstreben. ZVW Planerfüllung.
- **Für die Bürger**: FMW freie Berufswahl und Konsumfreiheit. ZVW Zuteilung von Arbeit und Waren.
- **Schwächen**: FMW keine soziale Absicherung, große Ungleichheit, Monopole, Umweltschäden. ZVW Fehlplanung und Mangel, wenig Leistungsanreiz, keine Freiheit.
- Beispiele: ZVW in der DDR und der Sowjetunion, heute Nordkorea. Eine reine freie Marktwirtschaft gab es nie, am nächsten kam England im 19. Jahrhundert.

## Was im Grundgesetz nicht zu den Modellen passt
Nicht mit der **Zentralverwaltungswirtschaft** vereinbar:
- **Art. 12 Berufsfreiheit**: Beruf, Arbeitsplatz und Ausbildungsstätte frei wählen. In der ZVW teilt der Staat die Arbeitskräfte zu.
- **Art. 14 Abs. 1 Eigentum und Erbrecht**: Privateigentum, auch an Fabriken und Maschinen. Die ZVW braucht Staatseigentum.
- Auch: **Art. 2 Abs. 1** freie Entfaltung (Vertrags- und Konsumfreiheit), **Art. 9** Vereinigungs- und Koalitionsfreiheit, **Art. 11** Freizügigkeit

Nicht mit der **freien Marktwirtschaft** vereinbar:
- **Art. 14 Abs. 2 Sozialbindung**: „Eigentum verpflichtet. Sein Gebrauch soll zugleich dem Wohle der Allgemeinheit dienen.“ Nach Abs. 3 ist sogar eine Enteignung zum Wohl der Allgemeinheit möglich, gegen Entschädigung.
- **Art. 15 Sozialisierung**: Grund und Boden, Naturschätze und Produktionsmittel können gegen Entschädigung in Gemeineigentum überführt werden.
- Dazu das **Sozialstaatsprinzip** (Art. 20 Abs. 1): „demokratischer und sozialer Bundesstaat“. Streng genommen ein Staatsprinzip und kein Grundrecht, gehört aber in jede Antwort.

## Ordnungsmerkmale der sozialen Marktwirtschaft
Aus dem Grundgesetz abgeleitet, nenne mindestens drei:
- **Privateigentum mit Sozialbindung** (Art. 14): Eigentum ist geschützt, soll aber auch der Allgemeinheit dienen
- **Berufs- und Gewerbefreiheit** (Art. 12): den Beruf frei wählen, ein Unternehmen gründen
- **Vertrags- und Konsumfreiheit** (Art. 2 Abs. 1): selbst entscheiden, was du kaufst und mit wem du Verträge schließt
- **Tarifautonomie** (Art. 9 Abs. 3): Gewerkschaften und Arbeitgeberverbände handeln die Löhne ohne den Staat aus
- **Sozialstaat** (Art. 20 und 28): soziale Sicherung und Umverteilung
- **Vom Staat geschützter Wettbewerb**: Das Kartellgesetz (GWB) und das Bundeskartellamt verhindern Machtmissbrauch
- **Freizügigkeit** (Art. 11): wohnen und arbeiten, wo du willst

## Sozialer Ausgleich
Der Markt verteilt nach Leistung, aber nicht jeder kann etwas leisten (Krankheit, Alter, Arbeitslosigkeit). Deshalb korrigiert der Staat die Ergebnisse des Marktes: Er sichert Lebensrisiken ab, verteilt Einkommen um und schützt die Schwächeren. Beispiele:
- **Sozialversicherung**: Kranken-, Pflege-, Renten-, Arbeitslosen- und Unfallversicherung. **Solidarprinzip**: Beiträge nach dem Einkommen, Leistungen nach dem Bedarf.
- **Progressive Einkommensteuer**: Wer mehr verdient, zahlt einen höheren Steuersatz. Das Existenzminimum bleibt steuerfrei (Grundfreibetrag).
- **Staatliche Leistungen**: Kindergeld, Elterngeld, Wohngeld, BAföG, Grundsicherung und Sozialhilfe
- **Schutz der Arbeitnehmer**: Kündigungsschutz, Mutterschutz, Jugendarbeitsschutz, gesetzlicher **Mindestlohn** (2026: 13,90\u00a0€ pro Stunde)
- **Mitbestimmung**: Betriebsrat, Arbeitnehmervertreter im Aufsichtsrat
- **Mieterschutz**: Kündigungsschutz, Mietpreisbremse

## Unternehmenszusammenschlüsse: Ziele
- **Kosten senken**: gemeinsam einkaufen (Mengenrabatt), größere Stückzahlen, gemeinsame Forschung und Verwaltung
- **Marktmacht**: weniger Konkurrenz, höherer Marktanteil, mehr Einfluss auf die Preise
- **Risiko streuen**: mehrere Standbeine in verschiedenen Branchen
- **Beschaffung und Absatz sichern**: Rohstoffe und Vertriebswege in eigener Hand
- **Kräfte bündeln**: Projekte stemmen, die einer allein nicht schafft, z. B. bringen mehrere Banken gemeinsam Aktien an die Börse
- **Know-how und neue Märkte**: Technik, Patente und Kunden dazugewinnen

## Kooperation und Konzentration
Nach der **Intensität der Bindung**, von locker zu eng: **Interessengemeinschaft → Kartell → Konzern → Trust**
Manche Bücher tauschen IG und Kartell, beides sind Kooperationen. Im Zweifel gilt die Reihenfolge aus dem Unterricht.
- **Kooperation**: Die Unternehmen arbeiten zusammen, bleiben **rechtlich selbstständig** und geben nur einen **Teil ihrer wirtschaftlichen Selbstständigkeit** ab. Beispiele: Arbeitsgemeinschaft (Baufirmen bauen gemeinsam eine Brücke), Konsortium (Banken begleiten gemeinsam einen Börsengang), Interessengemeinschaft, Kartell, Gemeinschaftsunternehmen (Joint Venture)
- **Konzentration**: Die Unternehmen verlieren ihre **wirtschaftliche Selbstständigkeit** und stehen unter **einheitlicher Leitung**. Beispiele: Konzern, Trust
- **Interessengemeinschaft (IG)**: verfolgt gemeinsame Interessen, z. B. gemeinsame Forschung oder Werbung, oder legt die Gewinne zusammen und verteilt sie nach einem Schlüssel. Rechtlich und weitgehend auch wirtschaftlich selbstständig.
- **Kartell**: vertragliche Absprache von Unternehmen **derselben Wirtschaftsstufe**, die rechtlich selbstständig bleiben, aber ihren Wettbewerb beschränken: über Preise (Preiskartell), Mengen (Quotenkartell), Gebiete (Gebietskartell) oder Angebote bei Ausschreibungen (Submissionskartell)
- **Konzern**: rechtlich selbstständige Unternehmen unter **einheitlicher Leitung**, meist über eine Kapitalbeteiligung (Mutter und Töchter, oft mit einer Holding). Beispiel: Volkswagen mit Audi, Porsche, Škoda und Seat
- **Trust (Fusion)**: Die Unternehmen verschmelzen zu **einem** Unternehmen und geben die **rechtliche und wirtschaftliche** Selbstständigkeit auf. Fusion durch **Aufnahme** (A + B = A, z. B. Commerzbank und Dresdner Bank 2009) oder durch **Neubildung** (A + B = C)

## Nach Wirtschaftsstufen
- **Horizontal**: gleiche Stufe, gleiche Branche – Brauerei + Brauerei, Bank + Bank. Ziel: Marktmacht, Kosten senken
- **Vertikal**: aufeinanderfolgende Stufen – Brauerei + Hopfenbauer (**rückwärts**, sichert die Beschaffung) oder Brauerei + Getränkemarkt (**vorwärts**, sichert den Absatz)
- **Diagonal** (anorganisch, Mischkonzern): ganz verschiedene Branchen – Autohersteller + Versicherung. Ziel: Risiko streuen

## Kartelle und Recht
- **Kartellverbot** (§ 1 GWB, in der EU Art. 101 AEUV): Absprachen, die den Wettbewerb beschränken, sind **grundsätzlich verboten**.
- **Ausnahmen** (§ 2 und § 3 GWB): erlaubt, wenn die Zusammenarbeit den Fortschritt fördert, die Verbraucher angemessen am Vorteil beteiligt und den Wettbewerb nicht ausschaltet. Beispiele: **Normen- und Typenkartell** (einheitliche Normen und Größen), **Rationalisierungskartell**, **Mittelstandskartell** (kleine und mittlere Firmen arbeiten zusammen, um gegen die Großen mitzuhalten)
- Seit 2005 muss nichts mehr angemeldet oder genehmigt werden: Die Unternehmen prüfen **selbst**, ob ihre Absprache erlaubt ist (Legalausnahme).
- **Strafen**: Bußgelder bis **10\u00a0% des weltweiten Jahresumsatzes**, dazu Schadenersatz. **Kronzeugenregelung**: Wer ein Kartell als Erster meldet, kann ohne Bußgeld davonkommen (MAN beim Lkw-Kartell 2016).
- Zuständig: das **Bundeskartellamt** in Bonn, bei EU-weiten Fällen die **EU-Kommission**

## Folgen der Konzentration
Für die **Verbraucher**:
- möglich: niedrigere Preise, weil Großunternehmen günstiger produzieren, und bessere Produkte durch mehr Forschung
- aber: weniger Wettbewerb, dadurch oft **höhere Preise**, schlechtere Qualität und **weniger Auswahl**

Für die **Wirtschaft**:
- Vorteil: große Unternehmen sind international wettbewerbsfähig
- Nachteile: Marktmacht gegenüber Zulieferern und Kunden, kleine und mittlere Firmen werden verdrängt, weniger Innovation, Arbeitsplätze fallen durch Zusammenlegung weg, wirtschaftliche Macht wird zu politischem Einfluss
- „Too big to fail“: Im Notfall muss der Staat retten, wie bei den Banken in der Finanzkrise 2008

## Wettbewerbspolitik
Wettbewerb sorgt für niedrige Preise, gute Qualität und Innovation. Der Staat schützt ihn mit dem **GWB** (Gesetz gegen Wettbewerbsbeschränkungen, das „Kartellgesetz“). Drei Instrumente: Kartellverbot, Fusionskontrolle, Missbrauchsaufsicht.
- **Fusionskontrolle** (vorbeugend): Größere Zusammenschlüsse (z. B. ab 500 Mio.\u00a0€ Umsatz weltweit zusammen) müssen **vorher** beim Bundeskartellamt angemeldet werden. Es **untersagt** sie, wenn sie den Wettbewerb erheblich behindern würden, vor allem wenn eine **marktbeherrschende Stellung** entsteht oder verstärkt wird. Ausnahme: die **Ministererlaubnis**. Das Bundeswirtschaftsministerium kann den Zusammenschluss trotzdem erlauben, wenn das Gemeinwohl überwiegt (Edeka und Kaiser's Tengelmann 2016).
- **Missbrauchsaufsicht** (nachträglich): Marktbeherrschend zu sein ist **erlaubt**, die Macht **auszunutzen** nicht. Das Kartellamt greift ein bei überhöhten Preisen, Behinderung von Konkurrenten oder unfairer Benachteiligung von Kunden und Lieferanten. Marktbeherrschung wird ab **40\u00a0% Marktanteil** vermutet. Beispiel: das Verfahren gegen Facebook wegen der Datensammlung (2019).

## Bedürfnisse
- **Bedürfnis**: das Gefühl eines **Mangels**, verbunden mit dem Wunsch, ihn zu beseitigen. Bedürfnisse sind **unbegrenzt**.
### Nach Dringlichkeit
- **Existenzbedürfnisse**: zum Überleben nötig – Essen, Trinken, Kleidung, Wohnung
- **Kulturbedürfnisse**: entstehen aus dem gesellschaftlichen Umfeld – Bücher, Kino, Smartphone, Urlaub
- **Luxusbedürfnisse**: weit über dem üblichen Lebensstandard, nur wenige können sie sich leisten – Yacht, Luxusuhr, Sportwagen
- Die Grenzen verschieben sich mit Zeit, Kultur und Einkommen: Das Smartphone war mal Luxus, heute ist es Kultur.
### Nach Art der Befriedigung und Bewusstheit
- **Individualbedürfnisse** befriedigt jeder für sich – Essen, Kleidung, ein eigenes Handy
- **Kollektivbedürfnisse** kann nur die Gemeinschaft befriedigen, meist der Staat – Sicherheit, Straßen, Schulen, Krankenhäuser
- **Manifeste** Bedürfnisse sind bewusst, du spürst sie – Hunger, Durst
- **Latente** Bedürfnisse schlummern noch und werden z. B. durch Werbung oder ein neues Produkt geweckt

## Bedürfnis, Bedarf, Nachfrage
- **Bedürfnis**: Mangelgefühl, unbegrenzt – „Ich habe Durst.“
- **Bedarf**: der Teil der Bedürfnisse, den du mit deiner **Kaufkraft** befriedigen kannst und willst – „Ich habe 2\u00a0€ und will eine Cola.“
- **Nachfrage**: der Teil des Bedarfs, der **am Markt** als Kaufwunsch auftritt – „Ich kaufe am Kiosk eine Cola.“
- Merksatz: Bedürfnis + Kaufkraft = Bedarf. Bedarf, der am Markt auftritt = Nachfrage.

## Bedürfnispyramide nach Maslow
Von unten nach oben:
1. **Physiologische Grundbedürfnisse**: Essen, Trinken, Schlaf, Wärme
2. **Sicherheitsbedürfnisse**: Wohnung, sicherer Arbeitsplatz, Schutz, Vorsorge
3. **Soziale Bedürfnisse**: Freunde, Familie, Liebe, Zugehörigkeit
4. **Wertschätzungsbedürfnisse** (auch Ich- oder Individualbedürfnisse): Anerkennung, Status, Erfolg
5. **Selbstverwirklichung**: eigene Talente entfalten, eigene Ziele leben
- **Grundidee**: Die Bedürfnisse bauen aufeinander auf. Erst wenn eine Stufe weitgehend befriedigt ist, wird die nächsthöhere wichtig. Die Stufen 1 bis 4 sind **Defizitbedürfnisse** (ein Mangel, der sich stillen lässt), Stufe 5 ist ein **Wachstumsbedürfnis**, das nie ganz befriedigt ist.
- **Kritik**: Menschen halten sich nicht immer an die Reihenfolge (ein Künstler hungert für sein Werk), die Rangfolge hängt von Kultur und Person ab, und wissenschaftlich ist sie kaum belegt.
- Unternehmen nutzen das Modell z. B. in der Werbung: Eine Versicherung spricht die Sicherheit an, ein Luxusauto die Wertschätzung.

## Güter
Güter sind Mittel, mit denen Bedürfnisse befriedigt werden.
- **Freie Güter**: unbegrenzt vorhanden, kosten nichts – Luft, Sonnenlicht, Meerwasser. Sie können knapp werden (saubere Luft).
- **Wirtschaftliche (knappe) Güter**: nur begrenzt vorhanden, müssen meist hergestellt werden und haben einen **Preis**. Fast alle Güter sind knapp.
### Nach Nutzungsdauer und Verwendung
- **Gebrauchsgüter**: mehrfach und länger nutzbar – Auto, Waschmaschine, Laptop
- **Verbrauchsgüter**: bei der Nutzung verbraucht – Lebensmittel, Benzin, Waschmittel
- **Konsumgüter**: für private Haushalte – Brot zu Hause, das private Auto
- **Produktionsgüter**: für Unternehmen, um andere Güter oder Dienstleistungen herzustellen – Maschinen, Rohstoffe, Lieferwagen. Langlebige heißen **Investitionsgüter**.
- Entscheidend ist die **Verwendung**: Das gleiche Auto ist privat ein Konsumgut, als Taxi ein Produktionsgut.
- Kombiniert: Kühlschrank zu Hause = Konsum + Gebrauch, Brot zu Hause = Konsum + Verbrauch, Backofen beim Bäcker = Produktion + Gebrauch, Mehl beim Bäcker = Produktion + Verbrauch
### Wie Güter zusammenhängen
- **Substitutionsgüter** ersetzen sich – Butter und Margarine, Bus und Bahn. Wird eins teurer, steigt die Nachfrage nach dem anderen.
- **Komplementärgüter** ergänzen sich – Auto und Benzin, Drucker und Patronen. Wird eins teurer, sinkt die Nachfrage nach beiden.
- **Homogene Güter** sind völlig gleichartig, nur der Preis zählt – Heizöl, Strom, Gold
- **Heterogene Güter** unterscheiden sich in Marke, Qualität, Design, Service oder Standort – Autos, Smartphones, Sneaker
### Wenn das Einkommen steigt
- **Inferiore Güter**: Die Nachfrage **sinkt**, man steigt auf Besseres um – Billig-Eigenmarken, Margarine statt Butter
- **Normale Güter**: Die Nachfrage **steigt**, aber nicht stärker als das Einkommen – Kleidung, Möbel
- **Superiore Güter**: Die Nachfrage steigt **überproportional**, also stärker als das Einkommen – Fernreisen, Schmuck, Luxusautos

## Wirtschaften und ökonomisches Prinzip
- Grundproblem **Knappheit**: Die Bedürfnisse sind unbegrenzt, Güter, Geld, Zeit und Rohstoffe aber knapp. Deshalb müssen Menschen und Unternehmen **wirtschaften**: planvoll entscheiden, wie sie die knappen Mittel einsetzen.
- **Ökonomisches Prinzip**: Mitteleinsatz und Ergebnis in ein möglichst günstiges Verhältnis bringen. Es gibt zwei Formen:
- **Minimalprinzip** (Sparprinzip): **festes Ziel**, möglichst **wenig Mittel**. Ein bestimmtes Handy zum günstigsten Preis kaufen. Ein Betrieb stellt 1.000 Stühle mit möglichst geringen Kosten her.
- **Maximalprinzip** (Haushaltsprinzip): **feste Mittel**, möglichst **großes Ergebnis**. Mit 50\u00a0€ möglichst viel für die Party einkaufen. Mit 20.000\u00a0€ Werbebudget möglichst viele Kunden gewinnen.
- **Trick**: Was ist fest? Das Ziel → Minimalprinzip. Die Mittel → Maximalprinzip.
- **Falsch** ist „mit möglichst wenig Mitteln möglichst viel erreichen“: Beides gleichzeitig geht nicht. Das Minimum an Mitteln wäre null, und mit nichts erreichst du nichts.
- Manche Bücher nennen noch das **Optimumprinzip**: Weder Ziel noch Mittel sind fest, gesucht ist das günstigste Verhältnis zwischen beiden.

## Unternehmensziele und Nachhaltigkeit
- **Ökonomische Ziele**: Gewinn, Umsatz und Marktanteil steigern, Kosten senken, zahlungsfähig bleiben (Liquidität), wachsen
- **Soziale Ziele**: sichere Arbeitsplätze, faire Löhne, gutes Betriebsklima, Aus- und Weiterbildung, Gesundheitsschutz
- **Ökologische Ziele**: die Umwelt schonen, weniger Energie, Rohstoffe, Abfall und CO₂
- Ziele können sich ergänzen (Energie sparen senkt die Kosten und schont die Umwelt) oder sich widersprechen (höhere Löhne schmälern den Gewinn).
- **Nachhaltiges Wirtschaften**: die Bedürfnisse von heute befriedigen, ohne die Chancen künftiger Generationen zu gefährden (Brundtland-Bericht 1987). Drei gleichberechtigte Säulen: **Ökonomie, Ökologie, Soziales**. Die Idee stammt aus der Forstwirtschaft: nur so viel Holz schlagen, wie nachwächst (Carlowitz, 1713). Beispiele: Ökostrom, Recycling, faire Lieferketten, nachhaltige Geldanlagen.

## Markt und Marktformen
- **Markt**: jeder Ort, an dem **Angebot und Nachfrage** zusammentreffen und sich der **Preis** bildet – real (Wochenmarkt, Börse) oder virtuell (Online-Shop)
- Nach der **Zahl der Anbieter**, jeweils bei vielen Nachfragern:
- **Polypol**: viele Anbieter. Keiner kann den Preis allein bestimmen. Bäckereien in einer Großstadt, Friseure
- **Angebotsoligopol**: wenige große Anbieter. Sie beobachten sich genau und reagieren aufeinander. Tankstellen, Mobilfunknetze
- **Angebotsmonopol**: ein Anbieter. Er kann den Preis weitgehend bestimmen. Der örtliche Wasserversorger, ein Patentinhaber
- Merkhilfe: poly = viele, oligo = wenige, mono = einer

## Nachfrage
- **Bestimmungsfaktoren**: der **Preis** des Gutes, das **Einkommen** (Kaufkraft), die **Preise anderer Güter** (Ersatz- und Ergänzungsgüter), **Bedürfnisse und Vorlieben** (Mode, Werbung, Trends), **Erwartungen** (wird es bald teurer?), die **Zahl der Nachfrager**
- **Gesetz der Nachfrage**: Steigt der Preis, sinkt grundsätzlich die nachgefragte Menge. Sinkt der Preis, steigt sie. Vorausgesetzt, alles andere bleibt gleich.
- Warum? Bei einem höheren Preis können sich weniger Leute das Gut leisten, und manche weichen auf Ersatzgüter aus.
- „Grundsätzlich“, weil es Ausnahmen gibt: Manche Luxusgüter werden gerade wegen des hohen Preises gekauft (Snob- oder Veblen-Effekt).
- **Nachfragekurve**: Preis **p** auf der senkrechten Achse, Menge **x** auf der waagrechten. Die Kurve **N** fällt von **links oben nach rechts unten**.

\`\`\`
Preis p (€)
   │
   │\\
   │ \\
   │  \\
   │   \\
   │    \\  N
   │     \\
   └─────────────
        Menge x (Stück)
\`\`\`

- Beschriften: beide Achsen mit Größe und Einheit („Preis in €“, „Menge in Stück“), die Kurve mit **N**

Beispiel, Nachfrageplan einer Eisdiele (Kugeln am Tag):
2,50\u00a0€ → 20 Kugeln
2,00\u00a0€ → 40 Kugeln
1,50\u00a0€ → 70 Kugeln
1,00\u00a0€ → 100 Kugeln

- **Bewegung oder Verschiebung**: Ändert sich der **Preis** des Gutes, bewegst du dich **auf** der Kurve. Ändert sich etwas **anderes** (Einkommen, Mode, Preis eines Ersatzguts), **verschiebt** sich die ganze Kurve: mehr Nachfrage nach rechts, weniger nach links.

## Typische Fallen
- Wirtschafts**system** = Modell, Wirtschafts**ordnung** = was ein Land wirklich umsetzt
- Das Grundgesetz nennt die soziale Marktwirtschaft **nicht beim Namen**, sie ergibt sich aus den Grundrechten und dem Sozialstaatsprinzip
- Kartell und Konzern: rechtlich selbstständig. Trust: gar nicht mehr selbstständig
- Marktbeherrschend sein ist **erlaubt**, nur der **Missbrauch** ist verboten
- Die Fusionskontrolle wirkt **vorher**, die Missbrauchsaufsicht **danach**
- Maslows Stufe 4 heißt in manchen Büchern „Individualbedürfnisse“. Nicht verwechseln mit Individual- und Kollektivbedürfnissen
- Bedarf braucht **Kaufkraft**, Nachfrage erst den Schritt **an den Markt**
- Ob Konsum- oder Produktionsgut, entscheidet die **Verwendung**, nicht das Gut
- Inferior heißt: weniger Nachfrage bei **steigendem Einkommen**, nicht bei steigendem Preis
- Ersatzgut teurer → Nachfrage nach dem anderen **steigt**. Ergänzungsgut teurer → **sinkt**
- Nie „mit möglichst wenig möglichst viel“
- Die **Preiselastizität** kommt in dieser Arbeit **nicht** dran`,
  cards: [
    { id: "wirtschaftsordnung", front: "Was ist eine Wirtschaftsordnung?", back: "Alle Regeln, Gesetze und Einrichtungen, die festlegen, wie die Wirtschaft eines Landes aufgebaut ist und abläuft: Wer plant, wem gehören die Produktionsmittel, wie bilden sich die Preise, was darf der Staat?" },
    { id: "brd-ordnung", front: "Welche Wirtschaftsordnung hat Deutschland, und warum?", back: "Die soziale Marktwirtschaft. Das Grundgesetz schützt Freiheiten wie Eigentum und Berufswahl, also keine Planwirtschaft. Und es verlangt einen Sozialstaat, also keine reine Marktwirtschaft. Der Mittelweg ist die soziale Marktwirtschaft." },
    { id: "smw-idee", front: "Grundidee der sozialen Marktwirtschaft", back: "Die Freiheit auf dem Markt mit sozialem Ausgleich verbinden (Müller-Armack). So viel Markt wie möglich, so viel Staat wie nötig. Umgesetzt ab 1948 von Ludwig Erhard." },
    { id: "fmw", front: "Freie Marktwirtschaft: die Merkmale", back: "Dezentrale Planung (jeder plant selbst), Privateigentum an Produktionsmitteln, Preise durch Angebot und Nachfrage, freier Wettbewerb, der Staat hält sich raus (Nachtwächterstaat)." },
    { id: "zvw", front: "Zentralverwaltungswirtschaft: die Merkmale", back: "Zentrale Planung durch eine staatliche Behörde, Produktionsmittel gehören dem Staat, Preise und Löhne setzt der Staat fest, kein Wettbewerb. Beispiel: DDR, heute Nordkorea." },
    { id: "gg-gegen-zvw", front: "Welche Grundrechte passen nicht zur Zentralverwaltungswirtschaft?", back: "Art. 12 Berufsfreiheit (Beruf und Arbeitsplatz frei wählen) und Art. 14 Abs. 1 Eigentum und Erbrecht (Privateigentum, auch an Produktionsmitteln).\nAuch: Art. 2 Abs. 1 Vertrags- und Konsumfreiheit, Art. 9 Vereinigungs- und Koalitionsfreiheit." },
    { id: "gg-gegen-fmw", front: "Was im Grundgesetz passt nicht zur freien Marktwirtschaft?", back: "Art. 14 Abs. 2 Sozialbindung: „Eigentum verpflichtet.“\nArt. 15 Sozialisierung: Produktionsmittel können gegen Entschädigung in Gemeineigentum überführt werden.\nDazu das Sozialstaatsprinzip, Art. 20 Abs. 1." },
    { id: "ordnungsmerkmale", front: "Nenne Ordnungsmerkmale der sozialen Marktwirtschaft aus dem Grundgesetz.", back: "Privateigentum mit Sozialbindung (Art. 14), Berufs- und Gewerbefreiheit (Art. 12), Vertrags- und Konsumfreiheit (Art. 2), Tarifautonomie (Art. 9 Abs. 3), Sozialstaat (Art. 20)." },
    { id: "sozialer-ausgleich", front: "Was heißt „sozialer Ausgleich“?", back: "Der Staat korrigiert die Ergebnisse des Marktes: Er sichert Lebensrisiken wie Krankheit und Arbeitslosigkeit ab, verteilt Einkommen um und schützt die Schwächeren." },
    { id: "ausgleich-beispiele", front: "Drei Beispiele für sozialen Ausgleich", back: "Sozialversicherung (Beiträge nach Einkommen, Leistungen nach Bedarf), progressive Einkommensteuer (wer mehr verdient, zahlt einen höheren Satz), Kindergeld, Wohngeld, BAföG und Grundsicherung.\nAuch: Mindestlohn, Kündigungs- und Mutterschutz." },
    { id: "ziele-zusammenschluss", front: "Drei Ziele von Unternehmenszusammenschlüssen", back: "Kosten senken (gemeinsamer Einkauf, größere Stückzahlen), Marktmacht gewinnen (weniger Konkurrenz), Risiko streuen.\nAuch: Beschaffung und Absatz sichern, Kräfte bündeln, Know-how gewinnen." },
    { id: "kooperation", front: "Kooperation", back: "Unternehmen arbeiten zusammen, bleiben aber rechtlich selbstständig und geben nur einen Teil ihrer wirtschaftlichen Selbstständigkeit ab.\nBeispiele: Arbeitsgemeinschaft, Konsortium, Interessengemeinschaft, Kartell, Joint Venture." },
    { id: "konzentration", front: "Konzentration", back: "Unternehmen verlieren ihre wirtschaftliche Selbstständigkeit und stehen unter einheitlicher Leitung. Beim Trust geht auch die rechtliche Selbstständigkeit verloren.\nBeispiele: Konzern, Trust (Fusion)." },
    { id: "bindung-reihenfolge", front: "Ordne nach der Intensität der Bindung: Konzern, Interessengemeinschaft, Trust, Kartell", back: "Interessengemeinschaft → Kartell → Konzern → Trust\nVon locker (alle bleiben selbstständig) bis eng (nur noch ein Unternehmen)." },
    { id: "ig", front: "Interessengemeinschaft (IG)", back: "Unternehmen verfolgen gemeinsame Interessen, z. B. gemeinsame Forschung oder Werbung, oder legen ihre Gewinne zusammen und verteilen sie nach einem Schlüssel. Sie bleiben rechtlich und weitgehend wirtschaftlich selbstständig." },
    { id: "kartell", front: "Kartell", back: "Vertragliche Absprache von Unternehmen derselben Wirtschaftsstufe, die rechtlich selbstständig bleiben, aber ihren Wettbewerb beschränken: über Preise, Mengen oder Gebiete. Grundsätzlich verboten." },
    { id: "konzern", front: "Konzern", back: "Rechtlich selbstständige Unternehmen unter einheitlicher Leitung, meist über eine Kapitalbeteiligung (Mutter- und Tochtergesellschaften).\nBeispiel: Volkswagen mit Audi, Porsche, Škoda und Seat." },
    { id: "trust", front: "Trust (Fusion)", back: "Unternehmen verschmelzen zu einem einzigen und geben ihre rechtliche und wirtschaftliche Selbstständigkeit auf.\nAufnahme: A + B = A (Commerzbank und Dresdner Bank 2009)\nNeubildung: A + B = C" },
    { id: "horizontal", front: "Horizontaler Zusammenschluss", back: "Unternehmen derselben Wirtschaftsstufe und Branche, z. B. Brauerei + Brauerei oder Bank + Bank. Ziel: Marktmacht und Kosten senken." },
    { id: "vertikal", front: "Vertikaler Zusammenschluss", back: "Unternehmen aufeinanderfolgender Stufen: Brauerei + Hopfenbauer (rückwärts) oder Brauerei + Getränkemarkt (vorwärts). Ziel: Beschaffung und Absatz sichern." },
    { id: "diagonal", front: "Diagonaler (anorganischer) Zusammenschluss", back: "Unternehmen ganz verschiedener Branchen, z. B. Autohersteller + Versicherung. Es entsteht ein Mischkonzern. Ziel: Risiko streuen." },
    { id: "kartellrecht", front: "Sind Kartelle erlaubt?", back: "Grundsätzlich nein: Kartellverbot nach § 1 GWB (EU: Art. 101 AEUV). Ausnahmen, wenn die Absprache den Fortschritt fördert, die Verbraucher am Vorteil beteiligt und den Wettbewerb nicht ausschaltet, z. B. Normen- und Mittelstandskartelle. Anmelden muss man seit 2005 nichts mehr." },
    { id: "kartell-strafe", front: "Was droht bei einem verbotenen Kartell?", back: "Bußgelder bis 10\u00a0% des weltweiten Jahresumsatzes, dazu Schadenersatz.\nKronzeugenregelung: Wer das Kartell als Erster meldet, kann ohne Bußgeld davonkommen (MAN beim Lkw-Kartell 2016)." },
    { id: "konz-verbraucher", front: "Was bedeutet Konzentration für die Verbraucher?", back: "Möglich: niedrigere Preise durch Kostenvorteile, bessere Produkte durch mehr Forschung.\nAber: weniger Wettbewerb, dadurch oft höhere Preise, schlechtere Qualität und weniger Auswahl." },
    { id: "konz-wirtschaft", front: "Was bedeutet Konzentration für die Wirtschaft?", back: "Vorteil: international wettbewerbsfähige Großunternehmen.\nNachteile: Marktmacht, kleine und mittlere Firmen werden verdrängt, Arbeitsplätze fallen weg, politischer Einfluss, „too big to fail“." },
    { id: "fusionskontrolle", front: "Fusionskontrolle", back: "Vorbeugend: Größere Zusammenschlüsse müssen vorher beim Bundeskartellamt angemeldet werden. Es untersagt sie, wenn sie den Wettbewerb erheblich behindern würden, vor allem wenn eine marktbeherrschende Stellung entsteht. Ausnahme: Ministererlaubnis." },
    { id: "missbrauchsaufsicht", front: "Missbrauchsaufsicht", back: "Nachträglich: Marktbeherrschend zu sein ist erlaubt, die Macht auszunutzen nicht. Das Kartellamt greift ein bei überhöhten Preisen oder wenn Konkurrenten behindert werden. Marktbeherrschung wird ab 40\u00a0% Marktanteil vermutet." },
    { id: "beduerfnis", front: "Bedürfnis", back: "Das Gefühl eines Mangels, verbunden mit dem Wunsch, ihn zu beseitigen. Bedürfnisse sind unbegrenzt." },
    { id: "dringlichkeit", front: "Bedürfnisse nach Dringlichkeit", back: "Existenzbedürfnisse: zum Überleben (Essen, Wohnung)\nKulturbedürfnisse: aus dem gesellschaftlichen Umfeld (Bücher, Kino, Smartphone)\nLuxusbedürfnisse: weit über dem Üblichen (Yacht, Luxusuhr)" },
    { id: "individual-kollektiv", front: "Individual- und Kollektivbedürfnisse", back: "Individualbedürfnisse befriedigt jeder für sich (Essen, Kleidung). Kollektivbedürfnisse kann nur die Gemeinschaft befriedigen, meist der Staat (Sicherheit, Straßen, Schulen)." },
    { id: "latent-manifest", front: "Latente und manifeste Bedürfnisse", back: "Manifest: bewusst, du spürst es (Hunger).\nLatent: unbewusst, schlummert noch und wird z. B. durch Werbung oder ein neues Produkt geweckt." },
    { id: "bedarf-nachfrage", front: "Bedürfnis, Bedarf, Nachfrage: Wie hängen sie zusammen?", back: "Bedürfnis: Mangelgefühl (Durst)\nBedarf: Bedürfnis mit Kaufkraft (ich habe 2\u00a0€ für eine Cola)\nNachfrage: Bedarf, der am Markt auftritt (ich kaufe die Cola)" },
    { id: "maslow-stufen", front: "Die fünf Stufen der Bedürfnispyramide nach Maslow, von unten nach oben", back: "1. Physiologische Grundbedürfnisse\n2. Sicherheit\n3. Soziale Bedürfnisse\n4. Wertschätzung (Anerkennung)\n5. Selbstverwirklichung" },
    { id: "maslow-idee", front: "Grundidee der Bedürfnispyramide", back: "Die Bedürfnisse bauen aufeinander auf: Erst wenn eine Stufe weitgehend befriedigt ist, wird die nächsthöhere wichtig. Stufen 1 bis 4 sind Defizitbedürfnisse, Stufe 5 ist ein Wachstumsbedürfnis." },
    { id: "freie-gueter", front: "Freie und wirtschaftliche Güter", back: "Freie Güter gibt es unbegrenzt, sie kosten nichts (Luft, Sonnenlicht). Wirtschaftliche Güter sind knapp, müssen meist hergestellt werden und haben einen Preis." },
    { id: "gebrauch-verbrauch", front: "Gebrauchs- und Verbrauchsgüter", back: "Gebrauchsgüter nutzt du mehrfach und länger (Auto, Waschmaschine). Verbrauchsgüter sind nach der Nutzung weg (Lebensmittel, Benzin)." },
    { id: "konsum-produktion", front: "Konsum- und Produktionsgüter", back: "Konsumgüter nutzen private Haushalte (Brot zu Hause). Produktionsgüter nutzen Unternehmen, um andere Güter herzustellen (Backofen und Mehl beim Bäcker). Entscheidend ist die Verwendung." },
    { id: "substitution", front: "Substitutionsgüter", back: "Güter, die sich gegenseitig ersetzen können: Butter und Margarine, Bus und Bahn. Wird eins teurer, kaufen mehr Leute das andere." },
    { id: "komplement", front: "Komplementärgüter", back: "Güter, die sich ergänzen und zusammen gebraucht werden: Auto und Benzin, Drucker und Patronen. Wird eins teurer, sinkt die Nachfrage nach beiden." },
    { id: "homogen-heterogen", front: "Homogene und heterogene Güter", back: "Homogen: völlig gleichartig, nur der Preis zählt (Heizöl, Strom, Gold).\nHeterogen: unterscheiden sich in Marke, Qualität, Design oder Service (Autos, Smartphones)." },
    { id: "einkommen-gueter", front: "Inferiore, normale und superiore Güter", back: "Steigt das Einkommen, dann …\ninferior: sinkt die Nachfrage (Billig-Eigenmarke)\nnormal: steigt sie, aber nicht stärker als das Einkommen\nsuperior: steigt sie überproportional (Fernreisen, Schmuck)" },
    { id: "wirtschaften", front: "Warum müssen Menschen und Unternehmen wirtschaften?", back: "Weil die Bedürfnisse unbegrenzt, die Güter und Mittel aber knapp sind. Wirtschaften heißt: planvoll entscheiden, wie man die knappen Mittel einsetzt." },
    { id: "oek-prinzip", front: "Ökonomisches Prinzip", back: "Mitteleinsatz und Ergebnis in ein möglichst günstiges Verhältnis bringen. Zwei Formen: Minimalprinzip (Ziel fest) und Maximalprinzip (Mittel fest)." },
    { id: "minimalprinzip", front: "Minimalprinzip", back: "Festes Ziel, möglichst wenig Mittel.\nBeispiel: ein bestimmtes Handy zum günstigsten Preis kaufen." },
    { id: "maximalprinzip", front: "Maximalprinzip", back: "Feste Mittel, möglichst großes Ergebnis.\nBeispiel: mit 50\u00a0€ so viel wie möglich für die Party einkaufen." },
    { id: "unternehmensziele", front: "Ziele unternehmerischen Handelns", back: "Ökonomisch: Gewinn, Umsatz, Marktanteil, Liquidität\nSozial: sichere Arbeitsplätze, faire Löhne, Weiterbildung\nÖkologisch: Umwelt schonen, Ressourcen und CO₂ sparen" },
    { id: "nachhaltigkeit", front: "Nachhaltiges Wirtschaften", back: "Die Bedürfnisse von heute befriedigen, ohne die Chancen künftiger Generationen zu gefährden. Drei gleichberechtigte Säulen: Ökonomie, Ökologie, Soziales." },
    { id: "markt", front: "Markt", back: "Jeder Ort, an dem Angebot und Nachfrage zusammentreffen und sich der Preis bildet. Real (Wochenmarkt, Börse) oder virtuell (Online-Shop)." },
    { id: "marktformen", front: "Polypol, Angebotsoligopol, Angebotsmonopol", back: "Jeweils viele Nachfrager, aber …\nPolypol: viele Anbieter (Bäckereien in der Großstadt)\nAngebotsoligopol: wenige Anbieter (Tankstellen, Mobilfunknetze)\nAngebotsmonopol: ein Anbieter (örtlicher Wasserversorger)" },
    { id: "bestimmungsfaktoren", front: "Was bestimmt die Nachfrage?", back: "Preis des Gutes, Einkommen (Kaufkraft), Preise anderer Güter, Bedürfnisse und Vorlieben (Mode, Werbung), Erwartungen, Zahl der Nachfrager." },
    { id: "gesetz-nachfrage", front: "Gesetz der Nachfrage", back: "Steigt der Preis, sinkt grundsätzlich die nachgefragte Menge, und umgekehrt. Vorausgesetzt, sonst ändert sich nichts." },
    { id: "nachfragekurve", front: "Wie sieht die Nachfragekurve aus?", back: "Preis auf der senkrechten Achse, Menge auf der waagrechten. Die Kurve N fällt von links oben nach rechts unten. Achsen mit Größe und Einheit beschriften." },
    { id: "kurve-verschiebung", front: "Bewegung auf der Kurve oder Verschiebung?", back: "Ändert sich der Preis des Gutes: Bewegung auf der Kurve.\nÄndert sich etwas anderes (Einkommen, Mode): Die ganze Kurve verschiebt sich, bei mehr Nachfrage nach rechts, bei weniger nach links." },
  ],
  quiz: [
    {
      id: "brd-ordnung",
      prompt: "Welche Wirtschaftsordnung hat die Bundesrepublik Deutschland?",
      options: ["Soziale Marktwirtschaft", "Freie Marktwirtschaft", "Zentralverwaltungswirtschaft", "Gelenkte Planwirtschaft"],
      explain: "Das Grundgesetz garantiert wirtschaftliche Freiheiten und verlangt zugleich einen Sozialstaat. Das ergibt die soziale Marktwirtschaft.",
    },
    {
      id: "begruendung",
      prompt: "Wie begründest du am besten, dass Deutschland keine Zentralverwaltungswirtschaft haben kann?",
      options: [
        "Das Grundgesetz garantiert Privateigentum und freie Berufswahl",
        "Das Grundgesetz schreibt die soziale Marktwirtschaft wörtlich vor",
        "Die EU verbietet jede staatliche Planung",
        "Die Bürger haben sie in einer Volksabstimmung abgelehnt",
      ],
      explain: "Art. 14 (Eigentum) und Art. 12 (Berufsfreiheit) passen nicht zu Staatseigentum und Zuteilung. Das Wort „soziale Marktwirtschaft“ steht nicht im Grundgesetz.",
    },
    {
      id: "zvw-preise",
      prompt: "Wer bestimmt in der Zentralverwaltungswirtschaft die Preise?",
      options: ["Eine staatliche Planbehörde", "Angebot und Nachfrage am Markt", "Jedes Unternehmen nach seinen Kosten", "Gewerkschaften und Arbeitgeber gemeinsam"],
      explain: "In der ZVW plant der Staat zentral und setzt Preise und Löhne fest. Am Markt bilden sich die Preise in der Marktwirtschaft.",
    },
    {
      id: "fmw-merkmal",
      prompt: "Welches Merkmal gehört zur freien Marktwirtschaft?",
      options: ["Dezentrale Planung durch Haushalte und Unternehmen", "Staatseigentum an den Produktionsmitteln", "Vom Staat festgesetzte Preise und Löhne", "Zuteilung der Arbeitsplätze durch den Staat"],
      explain: "In der freien Marktwirtschaft plant jeder selbst. Die anderen drei Merkmale gehören zur Zentralverwaltungswirtschaft.",
    },
    {
      id: "gg-zvw",
      prompt: "Welches Grundrecht ist mit der Zentralverwaltungswirtschaft unvereinbar?",
      options: ["Art. 12 GG: freie Wahl von Beruf und Arbeitsplatz", "Art. 14 Abs. 2 GG: „Eigentum verpflichtet“", "Art. 15 GG: Sozialisierung von Produktionsmitteln", "Art. 20 Abs. 1 GG: Sozialstaatsprinzip"],
      explain: "In der ZVW teilt der Staat die Arbeitskräfte zu. Sozialbindung, Sozialisierung und Sozialstaat widersprechen dagegen der freien Marktwirtschaft.",
    },
    {
      id: "gg-fmw",
      prompt: "Welche Regel im Grundgesetz passt nicht zur freien Marktwirtschaft?",
      options: ["„Eigentum verpflichtet.“ (Art. 14 Abs. 2)", "Freie Berufswahl (Art. 12)", "Gewährleistung des Eigentums (Art. 14 Abs. 1)", "Freie Entfaltung der Persönlichkeit (Art. 2 Abs. 1)"],
      explain: "In der freien Marktwirtschaft macht jeder mit seinem Eigentum, was er will. Die Sozialbindung verlangt, dass es auch der Allgemeinheit dient.",
    },
    {
      id: "ordnungsmerkmal",
      prompt: "Was ist ein Ordnungsmerkmal der sozialen Marktwirtschaft?",
      options: [
        "Tarifautonomie von Gewerkschaften und Arbeitgeberverbänden",
        "Staatliche Festlegung aller Löhne und Gehälter durch ein Amt",
        "Verbot von Privateigentum an Fabriken und Maschinen",
        "Grenzenlose Vertragsfreiheit ohne Schutzgesetze",
      ],
      explain: "Nach Art. 9 Abs. 3 GG handeln Gewerkschaften und Verbände die Löhne selbst aus. Grenzenlose Freiheit gibt es nicht, Schutzgesetze gehören zum sozialen Teil.",
    },
    {
      id: "kein-ausgleich",
      prompt: "Was ist KEIN Beispiel für sozialen Ausgleich?",
      options: ["Freie Preisbildung an der Börse", "Progressive Einkommensteuer", "Kindergeld", "Gesetzliche Krankenversicherung"],
      explain: "Börsenkurse bildet der Markt. Steuerprogression, Kindergeld und Sozialversicherung verteilen um oder sichern ab.",
    },
    {
      id: "progression",
      prompt: "Warum gilt die progressive Einkommensteuer als sozialer Ausgleich?",
      options: [
        "Höhere Einkommen zahlen einen höheren Steuersatz",
        "Alle zahlen denselben Betrag, egal wie viel sie verdienen",
        "Alle zahlen denselben Prozentsatz ihres Einkommens",
        "Nur Unternehmen zahlen Einkommensteuer",
      ],
      explain: "Mit steigendem Einkommen steigt der Steuersatz, das Existenzminimum bleibt steuerfrei. So wird von oben nach unten umverteilt.",
    },
    {
      id: "ziel-vertikal",
      prompt: "Welches Ziel verfolgt ein vertikaler Zusammenschluss vor allem?",
      options: ["Beschaffung und Absatz sichern", "Das Risiko über fremde Branchen streuen", "Konkurrenten derselben Stufe ausschalten", "Mehr Mitbestimmung für die Arbeitnehmer"],
      explain: "Vertikal heißt: vor- oder nachgelagerte Stufe, etwa Lieferant oder Händler. Risikostreuung ist typisch für diagonal, Konkurrenten ausschalten für horizontal.",
    },
    {
      id: "kooperation",
      prompt: "Woran erkennst du eine Kooperation?",
      options: [
        "Die Firmen bleiben rechtlich selbstständig und arbeiten nur teilweise zusammen",
        "Die Unternehmen verschmelzen zu einem einzigen neuen Unternehmen",
        "Ein Unternehmen übernimmt die einheitliche Leitung aller anderen",
        "Die Unternehmen geben ihre rechtliche Selbstständigkeit vollständig auf",
      ],
      explain: "Bei der Kooperation bleibt viel Selbstständigkeit erhalten. Einheitliche Leitung (Konzern) und Verschmelzung (Trust) sind Konzentration.",
    },
    {
      id: "bindung",
      prompt: "Welche Reihenfolge stimmt, von der lockersten zur engsten Bindung?",
      options: [
        "Interessengemeinschaft, Kartell, Konzern, Trust",
        "Kartell, Trust, Interessengemeinschaft, Konzern",
        "Konzern, Kartell, Trust, Interessengemeinschaft",
        "Trust, Konzern, Kartell, Interessengemeinschaft",
      ],
      explain: "IG und Kartell sind Kooperationen, beim Konzern gibt es eine einheitliche Leitung, beim Trust bleibt nur noch ein Unternehmen übrig.",
    },
    {
      id: "zement",
      prompt: "Mehrere Zementhersteller sprechen ihre Preise ab, bleiben aber eigenständige Firmen. Was liegt vor?",
      options: ["Ein Kartell", "Ein Konzern", "Ein Trust", "Eine Fusion durch Neubildung"],
      explain: "Rechtlich selbstständig, aber der Wettbewerb wird durch eine Absprache beschränkt: ein Preiskartell. Das ist verboten.",
    },
    {
      id: "vw-audi",
      prompt: "Volkswagen besitzt Audi, Audi bleibt aber eine eigene Aktiengesellschaft. Was ist das?",
      options: ["Ein Konzern", "Ein Kartell", "Ein Trust", "Eine Interessengemeinschaft"],
      explain: "Audi ist rechtlich selbstständig, steht aber unter der einheitlichen Leitung von VW. Das ist ein Konzern.",
    },
    {
      id: "aufnahme",
      prompt: "Bank A übernimmt Bank B und verschmilzt sie mit sich. Bank B gibt es danach nicht mehr. Was liegt vor?",
      options: ["Eine Fusion durch Aufnahme", "Ein Konzern mit Tochterbank", "Ein Kartell der beiden Banken", "Eine Fusion durch Neubildung"],
      explain: "A + B = A ist ein Trust, genauer eine Fusion durch Aufnahme. Bei einer Neubildung entsteht ein ganz neues Unternehmen C.",
    },
    {
      id: "brauereien",
      prompt: "Zwei Brauereien schließen sich zusammen. Wie heißt das?",
      options: ["Horizontaler Zusammenschluss", "Vertikaler Zusammenschluss", "Diagonaler Zusammenschluss", "Anorganischer Zusammenschluss"],
      explain: "Gleiche Branche, gleiche Wirtschaftsstufe: horizontal. Diagonal und anorganisch meinen dasselbe, nämlich verschiedene Branchen.",
    },
    {
      id: "getraenkemarkt",
      prompt: "Eine Brauerei kauft eine Kette von Getränkemärkten. Wie heißt das?",
      options: ["Vertikaler Zusammenschluss (vorwärts)", "Vertikaler Zusammenschluss (rückwärts)", "Horizontaler Zusammenschluss", "Diagonaler Zusammenschluss"],
      explain: "Die Getränkemärkte sind die nachgelagerte Stufe (Handel), also vertikal vorwärts. Rückwärts wäre z. B. der Hopfenbauer.",
    },
    {
      id: "versicherung",
      prompt: "Ein Autohersteller übernimmt eine Versicherung. Wie heißt das?",
      options: ["Diagonaler Zusammenschluss", "Horizontaler Zusammenschluss", "Vertikaler Zusammenschluss (vorwärts)", "Vertikaler Zusammenschluss (rückwärts)"],
      explain: "Autos und Versicherungen sind verschiedene Branchen ohne Lieferbeziehung: diagonal. Es entsteht ein Mischkonzern.",
    },
    {
      id: "kartell-recht",
      prompt: "Was gilt für Kartelle in Deutschland?",
      options: [
        "Sie sind grundsätzlich verboten, Ausnahmen sind möglich",
        "Sie sind erlaubt, solange das Kartellamt nicht widerspricht",
        "Sie sind immer erlaubt, wenn sie angemeldet werden",
        "Sie sind nur für Banken verboten",
      ],
      explain: "§ 1 GWB verbietet Absprachen, die den Wettbewerb beschränken. Freigestellt sind z. B. Normen- und Mittelstandskartelle, anmelden muss man seit 2005 nichts mehr.",
    },
    {
      id: "fusionskontrolle",
      prompt: "Was macht das Bundeskartellamt bei der Fusionskontrolle?",
      options: [
        "Es prüft große Zusammenschlüsse vorher und untersagt sie, wenn der Wettbewerb leidet",
        "Es bestraft marktbeherrschende Unternehmen nachträglich für überhöhte Preise",
        "Es genehmigt jede angemeldete Fusion, solange die Firmen die Gebühr zahlen",
        "Es legt die Preise marktbeherrschender Unternehmen fest, damit sie fair bleiben",
      ],
      explain: "Die Fusionskontrolle wirkt vorbeugend. Gegen überhöhte Preise eines Marktbeherrschers hilft die Missbrauchsaufsicht.",
    },
    {
      id: "marktanteil",
      prompt: "Ein Unternehmen hat 60\u00a0% Marktanteil. Was gilt?",
      options: [
        "Das ist erlaubt, nur der Missbrauch der Marktmacht ist verboten",
        "Das ist verboten, das Unternehmen muss aufgespalten werden",
        "Das ist nur mit einer Ministererlaubnis erlaubt",
        "Das ist erlaubt, solange es seine Preise anmeldet",
      ],
      explain: "Ab 40\u00a0% wird Marktbeherrschung vermutet. Verboten ist erst, die Macht auszunutzen, etwa mit überhöhten Preisen. Dagegen greift die Missbrauchsaufsicht.",
    },
    {
      id: "ministererlaubnis",
      prompt: "Wer kann eine vom Kartellamt untersagte Fusion trotzdem erlauben?",
      options: ["Das Bundeswirtschaftsministerium", "Die Deutsche Bundesbank", "Der Betriebsrat der Unternehmen", "Die Industrie- und Handelskammer"],
      explain: "Mit der Ministererlaubnis, wenn das Gemeinwohl überwiegt, z. B. bei Edeka und Kaiser's Tengelmann 2016.",
    },
    {
      id: "konz-nachteil",
      prompt: "Was ist ein typischer Nachteil der Unternehmenskonzentration für die Verbraucher?",
      options: [
        "Weniger Wettbewerb und dadurch oft höhere Preise",
        "Mehr Auswahl zwischen vielen Anbietern",
        "Sinkende Preise durch mehr Konkurrenz",
        "Mehr kleine Läden in der Innenstadt",
      ],
      explain: "Wenn wenige Große den Markt beherrschen, fehlt der Druck, günstig und gut zu sein.",
    },
    {
      id: "beduerfnis",
      prompt: "Was ist ein Bedürfnis?",
      options: [
        "Das Gefühl eines Mangels mit dem Wunsch, ihn zu beseitigen",
        "Ein Wunsch, für den du auch genug Geld zur Verfügung hast",
        "Ein Kaufwunsch, der tatsächlich am Markt geäußert wird",
        "Ein Gut, das knapp ist und einen Preis hat",
      ],
      explain: "Mit Kaufkraft wird aus dem Bedürfnis Bedarf, und wenn er am Markt auftritt, Nachfrage.",
    },
    {
      id: "kino",
      prompt: "Nach der Dringlichkeit ist ein Kinobesuch ein …",
      options: ["Kulturbedürfnis", "Existenzbedürfnis", "Luxusbedürfnis", "Kollektivbedürfnis"],
      explain: "Zum Überleben braucht man Kino nicht, es ist aber in unserer Gesellschaft üblich: ein Kulturbedürfnis.",
    },
    {
      id: "kollektiv",
      prompt: "Welches ist ein Kollektivbedürfnis?",
      options: ["Innere Sicherheit durch die Polizei", "Ein neues Smartphone mit guter Kamera", "Ein Mittagessen in der Kantine", "Eine eigene Wohnung in der Stadt"],
      explain: "Sicherheit kann nur die Gemeinschaft herstellen, hier der Staat. Die anderen befriedigt jeder für sich.",
    },
    {
      id: "latent",
      prompt: "Du wusstest nicht, dass du eine Smartwatch willst, bis du die Werbung gesehen hast. Das Bedürfnis war vorher …",
      options: ["latent", "manifest", "kollektiv", "existenziell"],
      explain: "Latente Bedürfnisse schlummern unbewusst und werden z. B. durch Werbung geweckt. Danach sind sie manifest.",
    },
    {
      id: "bedarf",
      prompt: "Lena hat Hunger und 5\u00a0€ in der Tasche. Sie überlegt, sich ein Brötchen zu kaufen. Was liegt vor?",
      options: ["Bedarf", "Nachfrage", "Nur ein Bedürfnis", "Angebot"],
      explain: "Das Bedürfnis (Hunger) trifft auf Kaufkraft (5\u00a0€): Bedarf. Nachfrage wird es erst, wenn sie beim Bäcker kauft.",
    },
    {
      id: "maslow-unten",
      prompt: "Welche Stufe steht bei Maslow ganz unten?",
      options: ["Physiologische Bedürfnisse", "Sicherheitsbedürfnisse", "Soziale Bedürfnisse", "Selbstverwirklichung"],
      explain: "Essen, Trinken und Schlaf kommen zuerst. Die Selbstverwirklichung steht ganz oben.",
    },
    {
      id: "maslow-status",
      prompt: "Anerkennung im Job und ein Auto als Statussymbol gehören bei Maslow zu den …",
      options: ["Wertschätzungsbedürfnissen", "Sicherheitsbedürfnissen", "sozialen Bedürfnissen", "physiologischen Bedürfnissen"],
      explain: "Stufe 4: Anerkennung, Status und Erfolg. Manche Bücher nennen sie Ich- oder Individualbedürfnisse.",
    },
    {
      id: "maslow-idee",
      prompt: "Was ist die Grundidee der Bedürfnispyramide?",
      options: [
        "Erst wenn eine Stufe weitgehend erfüllt ist, wird die nächste wichtig",
        "Alle fünf Stufen sind jederzeit gleich wichtig, die Reihenfolge ist egal",
        "Man beginnt oben mit der Selbstverwirklichung und arbeitet sich nach unten",
        "Wer eine Stufe erreicht hat, braucht die darunterliegenden nicht mehr",
      ],
      explain: "Die Stufen bauen aufeinander auf. Wer hungert, denkt kaum an Anerkennung.",
    },
    {
      id: "freies-gut",
      prompt: "Welches ist ein freies Gut?",
      options: ["Sonnenlicht", "Trinkwasser aus der Leitung", "Ein Parkplatz in der Innenstadt", "Strom aus der Steckdose"],
      explain: "Sonnenlicht gibt es unbegrenzt und kostenlos. Leitungswasser, Parkplätze und Strom sind knapp und kosten Geld.",
    },
    {
      id: "backofen",
      prompt: "Eine Bäckerei kauft einen neuen Backofen. Was ist der Backofen für sie?",
      options: ["Produktions- und Gebrauchsgut", "Konsum- und Gebrauchsgut", "Produktions- und Verbrauchsgut", "Konsum- und Verbrauchsgut"],
      explain: "Damit stellt die Bäckerei Brot her (Produktionsgut), und er hält viele Jahre (Gebrauchsgut). Langlebige Produktionsgüter heißen auch Investitionsgüter.",
    },
    {
      id: "verwendung",
      prompt: "Ein Auto ist mal Konsumgut, mal Produktionsgut. Wovon hängt das ab?",
      options: ["Von der Verwendung", "Vom Preis", "Von der Nutzungsdauer", "Von der Marke"],
      explain: "Privat genutzt ist es ein Konsumgut, als Taxi oder Firmenwagen ein Produktionsgut.",
    },
    {
      id: "butter",
      prompt: "Butter wird deutlich teurer. Was passiert mit der Nachfrage nach Margarine?",
      options: [
        "Sie steigt, weil Margarine Butter ersetzen kann",
        "Sie sinkt, weil beide Streichfette sind",
        "Sie bleibt gleich, die Güter haben nichts miteinander zu tun",
        "Sie sinkt, weil Margarine ein Komplementärgut ist",
      ],
      explain: "Butter und Margarine sind Substitutionsgüter: Wird das eine teurer, weichen Käufer auf das andere aus.",
    },
    {
      id: "patronen",
      prompt: "Druckerpatronen werden viel teurer. Was passiert mit der Nachfrage nach Tintenstrahldruckern?",
      options: [
        "Sie sinkt, weil Drucker und Patronen Komplementärgüter sind",
        "Sie steigt, weil Drucker die Patronen ersetzen",
        "Sie bleibt gleich, weil Drucker Gebrauchsgüter sind",
        "Sie steigt, weil Patronen inferiore Güter sind",
      ],
      explain: "Drucker und Patronen braucht man zusammen. Wird ein Teil teurer, lohnt sich das Paket weniger.",
    },
    {
      id: "homogen",
      prompt: "Welches Gut ist am ehesten homogen?",
      options: ["Heizöl", "Ein Smartphone", "Ein Restaurantbesuch", "Ein Paar Sneaker"],
      explain: "Heizöl ist überall gleich, die Käufer achten nur auf den Preis. Smartphones, Restaurants und Sneaker unterscheiden sich in Marke und Qualität.",
    },
    {
      id: "inferior",
      prompt: "Jonas bekommt mehr Gehalt und kauft weniger Billig-Eigenmarken. Für ihn sind die Eigenmarken …",
      options: ["inferiore Güter", "superiore Güter", "normale Güter", "Komplementärgüter"],
      explain: "Bei steigendem Einkommen sinkt die Nachfrage: inferior. Er steigt auf bessere Produkte um.",
    },
    {
      id: "superior",
      prompt: "Das Einkommen steigt um 10\u00a0%, die Ausgaben für Fernreisen um 25\u00a0%. Fernreisen sind hier …",
      options: ["superiore Güter", "normale Güter", "inferiore Güter", "Substitutionsgüter"],
      explain: "Die Nachfrage steigt stärker als das Einkommen, also überproportional: superior.",
    },
    {
      id: "knappheit",
      prompt: "Warum müssen Menschen wirtschaften?",
      options: [
        "Weil die Bedürfnisse unbegrenzt, die Mittel aber knapp sind",
        "Weil der Staat es in der sozialen Marktwirtschaft vorschreibt",
        "Weil alle Güter freie Güter sind und nichts kosten",
        "Weil Unternehmen immer Gewinn machen müssen",
      ],
      explain: "Knappheit ist das Grundproblem: Man muss entscheiden, wofür man die knappen Mittel einsetzt.",
    },
    {
      id: "minimal",
      prompt: "Ein Betrieb will 1.000 Stühle mit möglichst geringen Kosten herstellen. Welches Prinzip ist das?",
      options: ["Minimalprinzip", "Maximalprinzip", "Haushaltsprinzip", "Solidarprinzip"],
      explain: "Das Ziel (1.000 Stühle) ist fest, die Kosten sollen möglichst klein sein. Das Haushaltsprinzip ist ein anderer Name für das Maximalprinzip.",
    },
    {
      id: "maximal",
      prompt: "Mit 20.000\u00a0€ Werbebudget will eine Bank möglichst viele neue Kunden gewinnen. Welches Prinzip ist das?",
      options: ["Maximalprinzip", "Minimalprinzip", "Sparprinzip", "Solidarprinzip"],
      explain: "Die Mittel (20.000\u00a0€) sind fest, das Ergebnis soll möglichst groß sein. Das Sparprinzip ist ein anderer Name für das Minimalprinzip.",
    },
    {
      id: "falsches-prinzip",
      prompt: "„Mit möglichst wenig Geld möglichst viel kaufen“: Was stimmt?",
      options: [
        "Das geht nicht, beides zugleich ist unmöglich",
        "Das ist das Minimalprinzip (Sparprinzip)",
        "Das ist das Maximalprinzip (Haushaltsprinzip)",
        "Das ist der Grundsatz nachhaltigen Wirtschaftens",
      ],
      explain: "Man kann nicht gleichzeitig die Mittel minimieren und das Ergebnis maximieren. Beim Minimalprinzip ist das Ziel fest, beim Maximalprinzip sind es die Mittel.",
    },
    {
      id: "saeulen",
      prompt: "Welche drei Säulen hat die Nachhaltigkeit?",
      options: ["Ökonomie, Ökologie und Soziales", "Gewinn, Umsatz und Marktanteil", "Boden, Arbeit und Kapital", "Planung, Eigentum und Preisbildung"],
      explain: "Nachhaltig ist, was wirtschaftlich trägt, die Umwelt schont und sozial gerecht ist, für heute und für künftige Generationen.",
    },
    {
      id: "sozialziel",
      prompt: "Welches ist ein soziales Unternehmensziel?",
      options: ["Sichere Arbeitsplätze und faire Löhne", "Den Marktanteil im Inland erhöhen", "Den CO₂-Ausstoß der Fabriken senken", "Die Liquidität des Betriebs sichern"],
      explain: "Marktanteil und Liquidität sind ökonomische Ziele, weniger CO₂ ist ein ökologisches Ziel.",
    },
    {
      id: "markt",
      prompt: "Was ist ein Markt?",
      options: [
        "Jeder Ort, an dem Angebot und Nachfrage zusammentreffen und sich der Preis bildet",
        "Nur ein fester Platz, an dem Händler ihre Waren unter freiem Himmel verkaufen",
        "Eine staatliche Stelle, die für alle Güter die Preise und Mengen festlegt",
        "Die Gesamtheit aller Unternehmen eines Landes mit ihren Mitarbeitern",
      ],
      explain: "Ein Markt kann real sein (Wochenmarkt, Börse) oder virtuell (Online-Shop).",
    },
    {
      id: "polypol",
      prompt: "Viele Bäckereien in einer Großstadt verkaufen an viele Kunden. Welche Marktform ist das?",
      options: ["Polypol", "Angebotsoligopol", "Angebotsmonopol", "Nachfragemonopol"],
      explain: "Viele Anbieter, viele Nachfrager: Polypol. Keine Bäckerei kann den Preis allein bestimmen.",
    },
    {
      id: "oligopol",
      prompt: "Wenige große Mineralölkonzerne beliefern Millionen Autofahrer. Welche Marktform ist das?",
      options: ["Angebotsoligopol", "Polypol", "Angebotsmonopol", "Nachfrageoligopol"],
      explain: "Wenige Anbieter, viele Nachfrager: Angebotsoligopol. Die Anbieter reagieren genau auf die Preise der anderen.",
    },
    {
      id: "monopol",
      prompt: "Nur ein Wasserversorger beliefert alle Haushalte einer Stadt. Welche Marktform ist das?",
      options: ["Angebotsmonopol", "Angebotsoligopol", "Polypol", "Nachfragemonopol"],
      explain: "Ein Anbieter, viele Nachfrager: Angebotsmonopol. Ein Nachfragemonopol wäre ein Käufer gegenüber vielen Verkäufern.",
    },
    {
      id: "gesetz",
      prompt: "Was besagt das Gesetz der Nachfrage?",
      options: [
        "Steigt der Preis, sinkt grundsätzlich die nachgefragte Menge",
        "Steigt der Preis, steigt die nachgefragte Menge",
        "Der Preis hat keinen Einfluss auf die Menge",
        "Steigt das Einkommen, sinkt die Nachfrage immer",
      ],
      explain: "Höherer Preis, weniger Menge, und umgekehrt, wenn sich sonst nichts ändert.",
    },
    {
      id: "achsen",
      prompt: "Wie trägst du im Preis-Mengen-Diagramm die Achsen ein?",
      options: [
        "Preis senkrecht (y-Achse), Menge waagrecht (x-Achse)",
        "Menge senkrecht (y-Achse), Preis waagrecht (x-Achse)",
        "Preis und Menge beide auf der x-Achse",
        "Einkommen senkrecht (y-Achse), Preis waagrecht (x-Achse)",
      ],
      explain: "Der Preis kommt nach oben, die Menge nach rechts. Beschrifte beide Achsen mit Größe und Einheit.",
    },
    {
      id: "kurve",
      prompt: "Wie verläuft die Nachfragekurve?",
      options: ["Von links oben nach rechts unten", "Von links unten nach rechts oben", "Waagrecht, parallel zur Mengenachse", "Senkrecht, parallel zur Preisachse"],
      explain: "Hoher Preis, kleine Menge (links oben). Niedriger Preis, große Menge (rechts unten). Von links unten nach rechts oben steigt die Angebotskurve.",
    },
    {
      id: "kein-faktor",
      prompt: "Was ist KEIN Bestimmungsfaktor der Nachfrage?",
      options: ["Die Produktionskosten des Anbieters", "Das Einkommen der Haushalte", "Die Preise anderer Güter", "Mode, Trends und Werbung für das Gut"],
      explain: "Die Kosten des Anbieters bestimmen das Angebot, nicht die Nachfrage.",
    },
    {
      id: "verschiebung",
      prompt: "Die Einkommen steigen. Was passiert mit der Nachfragekurve eines normalen Gutes?",
      options: ["Sie verschiebt sich nach rechts", "Sie verschiebt sich nach links", "Man bewegt sich auf der Kurve nach oben", "Sie wird waagrecht"],
      explain: "Bei jedem Preis wird mehr nachgefragt: Die ganze Kurve wandert nach rechts. Auf der Kurve bewegst du dich nur, wenn sich der Preis des Gutes selbst ändert.",
    },
  ],
  sort: {
    buckets: [
      { id: "konsum-gebrauch", label: "Konsumgut · Gebrauchsgut" },
      { id: "konsum-verbrauch", label: "Konsumgut · Verbrauchsgut" },
      { id: "produktion-gebrauch", label: "Produktionsgut · Gebrauchsgut" },
      { id: "produktion-verbrauch", label: "Produktionsgut · Verbrauchsgut" },
    ],
    items: [
      { id: "kuehlschrank", text: "Kühlschrank in deiner Küche", bucket: "konsum-gebrauch", why: "Privat genutzt und hält viele Jahre." },
      { id: "fruehstuecksbrot", text: "Brot, das du zum Frühstück isst", bucket: "konsum-verbrauch", why: "Privat, und nach dem Essen ist es weg." },
      { id: "backofen", text: "Backofen in der Bäckerei", bucket: "produktion-gebrauch", why: "Damit stellt der Bäcker Brot her, und er hält viele Jahre." },
      { id: "mehl", text: "Mehl in der Bäckerei", bucket: "produktion-verbrauch", why: "Es geht beim Backen ins Brot ein und ist dann verbraucht." },
      { id: "lieferwagen", text: "Lieferwagen einer Spedition", bucket: "produktion-gebrauch", why: "Damit erbringt die Spedition ihre Leistung, über Jahre." },
      { id: "diesel", text: "Diesel für den Lieferwagen der Spedition", bucket: "produktion-verbrauch", why: "Betrieblich genutzt und beim Fahren verbraucht." },
      { id: "privatauto", text: "Dein eigenes Auto für die Freizeit", bucket: "konsum-gebrauch", why: "Privat genutzt, über Jahre." },
      { id: "benzin", text: "Benzin für dein eigenes Auto", bucket: "konsum-verbrauch", why: "Privat genutzt und beim Fahren verbraucht." },
      { id: "geldautomat", text: "Geldautomat in der Bankfiliale", bucket: "produktion-gebrauch", why: "Die Bank erbringt damit ihre Dienstleistung, über Jahre." },
      { id: "druckerpapier", text: "Druckerpapier im Büro der Bank", bucket: "produktion-verbrauch", why: "Betrieblich genutzt und nach dem Drucken verbraucht." },
      { id: "shampoo-privat", text: "Shampoo in deinem Bad", bucket: "konsum-verbrauch", why: "Privat genutzt und irgendwann leer." },
      { id: "shampoo-friseur", text: "Shampoo beim Friseur", bucket: "produktion-verbrauch", why: "Dasselbe Gut, aber der Friseur nutzt es für seine Dienstleistung. Die Verwendung entscheidet." },
      { id: "laptop-privat", text: "Laptop zum Zocken in deinem Zimmer", bucket: "konsum-gebrauch", why: "Privat genutzt und mehrere Jahre im Einsatz." },
      { id: "laptop-buero", text: "Laptop einer Steuerberaterin im Büro", bucket: "produktion-gebrauch", why: "Dasselbe Gut, aber beruflich genutzt: ein Produktionsgut." },
      { id: "stoff", text: "Stoff in einer Kleiderfabrik", bucket: "produktion-verbrauch", why: "Er wird zu Kleidung verarbeitet und ist dann verbraucht." },
      { id: "waschsalon", text: "Waschmaschine im Waschsalon", bucket: "produktion-gebrauch", why: "Der Waschsalon verdient damit sein Geld, über Jahre." },
    ],
  },
};
