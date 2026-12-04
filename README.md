# Ember — Personal OS

Your entire life, organized in one calm, fast place. Ember is a local-first personal
operating system: dashboard, calendar, tasks, notes, habits, goals, finance, mail,
nutrition, learning, training reports, a 3D pet cat, files and an encrypted vault —
wrapped in a dark, ember-lit glass interface.

It also connects to the real world: **Google Calendar (two-way), Gmail, iCloud Mail,
and your bank via PSD2 open banking**, plus optional cloud sync and push
notifications — see [SETUP.md](SETUP.md).

## Run it

```bash
npm install
cp .env.example .env.local   # optional: only needed for integrations, see SETUP.md
npm run dev      # http://localhost:3000
npm run build    # production build (all routes prerender statically)
```

Ember starts empty: there is no demo data. Everything you add stays on the device
until you turn on cloud sync. **Settings → Data → Erase everything** wipes this
device.

## Checks

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on every pull request and every push to `main` (Ubuntu, Node 22, same as Netlify): `npm ci`, `npm test`, `npx tsc --noEmit`, `npx eslint .`, and `npx next build`. No secrets.

## The idea

- **Local-first, private by default.** No account needed, no tracking. Data lives
  in `localStorage`, files in IndexedDB, vault secrets in an AES-256-GCM blob whose
  key is derived from your master passphrase (PBKDF2, 310k iterations) and never
  touches disk. Signing in (Supabase, optional) syncs everything between your devices;
  the vault only ever leaves the device as ciphertext.
- **Connected when you want it.** Add env vars ([SETUP.md](SETUP.md)) and the same UI
  runs against real services: Calendar merges and two-way syncs with Google (all
  calendars, colors, attendees, recurring events, drag & drop), Mail becomes a full
  Gmail client (labels, search, compose/reply/forward, attachments,
  archive/trash/spam, AI summaries + smart replies) or reads iCloud Mail, and
  Finance shows live balances, auto-categorized transactions, detected subscriptions
  and cash-flow insights from your bank (PSD2 via Enable Banking — Sparkasse
  Heidelberg and 2,500+ EU banks). OAuth tokens are AES-256-GCM-encrypted in httpOnly cookies,
  refreshed automatically, and never reach the browser. Disconnect any service from
  **Settings → Connections**; everything falls back to local mode instantly.
- **One keystroke away.** `⌘K` / `Ctrl+K` opens the command palette: search
  everything, jump anywhere, or type naturally — *"Dentist tomorrow 14:30"* becomes a
  calendar event, anything else becomes a task.
- **Desktop feels native, mobile feels iOS.** A macOS-style dock with cursor
  magnification on desktop; a bottom tab bar, swipe-dismissable sheets and big touch
  targets on the phone.

## Modules

| Route | What it does |
|---|---|
| `/` | Bento dashboard: agenda, focus timer, live weather (Open-Meteo), habits, tasks, goals, two-week activity pulse, productivity score |
| `/tasks` | Kanban board with drag & drop + list view; priorities, tags, subtasks, due dates |
| `/calendar` | Month / week / day / agenda views, natural-language quick add, recurring events, drag events between days |
| `/weather` | Live forecast for your location (Open-Meteo) |
| `/mail` | Gmail or iCloud inbox with labels, search, AI summaries + smart replies, compose, archive, starring |
| `/notes` | Folders, markdown editor with live preview, pinning, full-text search |
| `/berichtsheft` | Weekly training reports (Berichtsheft) |
| `/lernen` | Learning packs for school: cheat sheet, spaced-repetition flashcards, quiz, mock exam (see [docs/LERNEN.md](docs/LERNEN.md)) |
| `/nutrition` | Food log with calories and macros, AI estimate from a description |
| `/habits` | Weekly targets, streaks, best runs, 18-week heatmaps |
| `/goals` | Milestone checklists with progress rings and deadline countdowns |
| `/pet` | A 3D cat that lives in its room and needs feeding |
| `/finance` | Monthly income/expenses/net, 4-month chart, category donut, subscriptions |
| `/vault` | AES-256 encrypted secrets with a passphrase gate and password generator |
| `/files` | Drag-&-drop upload into IndexedDB, image previews, download, delete |
| `/settings` | Profile, weather location, focus durations, connections (Google, iCloud, bank, cloud sync, push, family link), data reset |
| `/add/<token>` | Family quick-add: a shared link where family members send you tasks |

## Stack

Next.js 16 (App Router) · TypeScript · Tailwind CSS v4 · Framer Motion · Zustand
(persisted) · date-fns · Lucide icons · Web Crypto · IndexedDB · three.js
(react-three-fiber) for the cat · optional Supabase (auth + sync) · Tauri desktop shell.

Charts are hand-rolled SVG/DOM animated with springs — no chart library needed.
The app needs **no database to run**: it is local-first. Supabase is optional and only
adds sign-in, sync between devices, the family link and push reminders.

## Architecture

```
src/
  app/            one folder per module (client components — state is local)
    api/          route handlers: google/* (OAuth, calendar, gmail), icloud/* (mail),
                  bank/* (PSD2 flow, accounts, transactions), ai/* (Claude or
                  OpenAI: mail, briefing, nutrition), push/test, cron/push
  components/
    shell/        TopBar, Dock, MobileTabs, CommandPalette, Shell
    ui/           Button, Modal, inputs, toast, badges, rings, empty states
    widgets/      dashboard widgets
    mail/         GmailApp (connected) + LocalMail (offline fallback)
    finance/      BankPanel + shared chart components
  hooks/
    useApi.ts     tiny shared-cache fetch hook with polling + invalidation
    useIntegrations.ts  connection status, merged calendar source, gmail, bank
  lib/
    store.ts      zustand store (single source of truth, persisted)
    nlp.ts        natural-language event parser (en + de)
    crypto.ts     vault encryption (client-side, Web Crypto)
    markdown.ts   dependency-free markdown renderer
    idb.ts        IndexedDB blob store
    finance/      transaction categorizer + subscription detection
    integrations/ client-safe DTOs shared by routes and hooks
    server/       server-only: AES-GCM token crypto, encrypted cookie
                  sessions, Google OAuth + API services, Enable Banking client
```

Secrets policy: credentials exist only as environment variables; OAuth/refresh
tokens and bank requisition ids are AES-256-GCM encrypted inside httpOnly
`sameSite=lax` cookies (`lib/server/crypto.ts`), auto-refreshed server-side, and
never serialized to the client. Server modules import `server-only` so they can
never leak into a client bundle.

## Accessibility & motion

WCAG-AA contrast on text, `aria` labels/pressed states on interactive controls,
keyboard navigation in the palette, visible focus rings, and a global
`prefers-reduced-motion` path that collapses every animation to a crossfade.
