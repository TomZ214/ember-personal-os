<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Lernen

Neue Lernthemen kommen als Paket nach `src/lib/learn/packs/`. Format, Regeln und Vorlage stehen in `docs/LERNEN.md`. IDs in einem Paket nie ändern, der gespeicherte Lernfortschritt hängt daran.

# Arbeitsteilung: Codex macht Backend, Claude macht Design und UI

Der Besitzer will es so: **Codex** baut das Backend, **Claude** kümmert sich um Design und UI.

**Backend (Codex):**
- Logik und Daten in `src/lib/`: Store, Sync/Cloud, Krypto, IndexedDB, Migrationen, Integrationen, NLP, Finanz- und Lernlogik.
- API-Routen in `src/app/api/`.
- Netlify-Funktionen in `netlify/`.
- Supabase in `supabase/`: Schema, Migrationen, RLS.
- Desktop-Shell in `src-tauri/`.
- Skripte und Logik-Tests in `scripts/`.

**Design und UI (Claude):**
- Komponenten in `src/components/`.
- Seiten-Layouts in `src/app/**/page.tsx`.
- Styles in `globals.css` und Tailwind.
- Animationen, Texte in `src/lib/i18n.ts`, Barrierefreiheit.
- Die 3D-Katze in `src/components/pet/`.
- Optische Prüfung mit Screenshots.

**Ablauf für Claude:**
- **Backend-Anteil an Codex geben:** über den Subagenten `codex:codex-rescue`, schreibend (`--write`). Der Auftrag braucht eine klare Vorgabe: welche Dateien, welche Schnittstelle die UI braucht, welche Tests. Größere Aufgaben laufen im Hintergrund.
- **Gemischte Aufgaben:** Zuerst legt Claude die Schnittstelle fest (Typen, Funktionen, Store-Felder). Dann baut Codex das Backend, Claude die UI.
- **Kleinkram selbst machen:** Ein paar Zeilen Typen oder Glue-Code, die die UI braucht, schreibt Claude selbst. Dafür kein Codex-Auftrag.
- **Codex-Ergebnis prüfen:** Claude liest den Diff und lässt `tsc`, `eslint` und `npm test` laufen. Danach committet Claude und kümmert sich um PR und Merge wie gewohnt. Bei größeren Backend-Änderungen zusätzlich `/codex:review`.
- **Wenn Codex nicht angemeldet ist:** Die ChatGPT-Anmeldung gilt nur im jeweiligen Cloud-Container. Dann `codex login --device-auth` im Hintergrund starten und dem Besitzer Link und Code geben. Ist Codex nicht erreichbar, macht Claude es selbst und sagt das dazu.

**Für Codex:**
- Arbeite am Backend und lass Design und UI unangetastet, außer es ist ausdrücklich verlangt.
- Ändere nur Dateien im Arbeitsverzeichnis. Nicht committen und nicht pushen, das übernimmt Claude nach der Prüfung.
- Halte die Regeln oben ein: Next.js-Doku in `node_modules/next/dist/docs/` lesen, Lern-Paket-IDs nie ändern.
