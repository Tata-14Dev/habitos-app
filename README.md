# Hábitos

[![CI](https://github.com/Tata-14Dev/habitos-app/actions/workflows/ci.yml/badge.svg)](https://github.com/Tata-14Dev/habitos-app/actions/workflows/ci.yml)

**A local-first habit tracker and study planner for phone and desktop.** It's an installable PWA that works fully offline, syncs between devices through Supabase, and sends a morning push notification to your iPhone.

> **Live demo:** [open it with sample data](https://habitos-app-vtve.vercel.app/?demo=1) — six weeks of habits, a course halfway through, charts and health, in a separate local database (no account needed). The UI switches to English or Spanish with your device. · 🇦🇷 [Leer en español](README.es.md)

<p align="center">
  <img src="docs/screenshots/demo.gif" width="300" alt="Demo: ticking a habit, dictating tasks, a study plan rescheduling itself with its burn-up chart, the year in pixels and the health tab">
</p>

<p align="center">
  <img src="docs/screenshots/today.png" width="170" alt="Today: dictated tasks and the day's summary">
  <img src="docs/screenshots/habits.png" width="170" alt="Habits grouped by morning, afternoon and night">
  <img src="docs/screenshots/plan.png" width="170" alt="Study plan burn-up: actual, projection and original plan">
  <img src="docs/screenshots/year.png" width="170" alt="Year in pixels: one square per day, shaded by % of habits done">
  <img src="docs/screenshots/stats.png" width="170" alt="Statistics: 30-day consistency per habit, with the change against the previous 30 days">
  <img src="docs/screenshots/health.png" width="170" alt="Weight trend with weigh-ins and the 7-day trend line">
</p>

| Lighthouse (mobile, production) | Performance | Accessibility | Best practices | SEO |
|---|---|---|---|---|
| [habitos-app-vtve.vercel.app](https://habitos-app-vtve.vercel.app/?demo=1) | 92 | 100 | 100 | 100 |

## Why I built it

I used to track habits and study plans in spreadsheets. They were fine on a laptop, but painful on a phone. They also couldn't answer the question I cared about most: *"If I study 3 lessons today, when do I finish?"* This app replaces those spreadsheets with something I open every morning.

## Features

- **Daily briefing.** Today's tasks, habits, active study plans, and a mood and motivation check-in, all on one screen.
- **Voice-dictated tasks.** Say *"dentista a las 15 horas, comprar yerba, después llamar a Juan"* with the iPhone keyboard mic and get three tasks, one of them at 15:00. The parser is rule-based. It splits on punctuation and connectors ("después", "luego", "también") and understands Spanish time phrases such as *"9 y media"*, *"3 de la tarde"*, *"18.30 hs"* and *"al mediodía"*, and days such as *"mañana"*, *"el jueves"*, *"el 15 de diciembre"* or a heading *"Mañana: …"* (tasks for later days are listed under "Upcoming days"). Tasks not done move to the next day on their own, marked with the day they came from, and any of today's tasks can be moved to tomorrow by hand with one tap.
- **Three kinds of habits.** *Fixed* routines every day (make the bed, walk the dog), optionally tied to morning, afternoon, or night; *day-specific* habits on some weekdays or a single date; and *progress* habits with an amount per day or per week (1 h a day, 5 h a week) or a number of times per week (gym 3×). "Today" shows only what's due, grouped by moment of the day, plus this week's goals. Anything done more than once a day can be split **into parts** (training: cardio and strength; walking the dog: morning, afternoon and night): in "Today" they open up to tick one by one, and the habit only counts as done once they all are.
- **Fair percentages and streaks.** A habit only counts on days it's due and within its start/end dates, so adding, retiring, or rescheduling a habit never distorts past percentages. Daily streaks skip the days a habit isn't due; weekly goals keep streaks in weeks. A habit can be **paused** (vacation, illness): paused days neither count nor break the streak. Once its end date passes, a habit moves to "Finished" in the Habits tab. The month and year recaps show when each habit started and ended, so a habit that lasted a month never shows up (or counts as missed) in the months after it. Monthly grid and trend charts included; in the month, weekly goals show how many weeks were met ("3 of 4 weeks").
- **Study plans that reschedule themselves.** Two kinds: **item plans** (a list of rooms, lessons, or chapters, pasted (also cells copied from Excel or Google Sheets) or loaded from a PDF, Word, Excel (.xlsx), CSV or text file, tables included; a module written as a heading above its items, or `Module: item`, groups them by module with progress per module) and **amount plans** (a total of hours, pages, or exercises, logged per day). Just say how many ("34 rooms") and the daily pace: the end date is computed for you, skipping rest weekdays and blocked dates. Or the other way round: give the deadline (the exam) and it recommends how much to do per day ("3 per day", "1 every 4 days"), rounded up so you make it. Already halfway through a course? Say "62 in total, done up to 31": rooms 1–31 count as done before the plan, the schedule starts at room 32, and the app shows "You're on: Room 32". Started with numbered rooms? "Give them their real names" renames them in order from the course list (say, a TryHackMe path) without touching what's done. Every check-off recalculates the projected finish date, how far ahead or behind you are, and the pace you need. A plan can be linked to a habit that is marked done on any day you make progress. When a plan reaches 100% it's marked completed on the day you finished it and moves to "Completed", with how many days before or after the deadline; its linked habit leaves Today and Habits along with it (its history stays in the stats), and an older plan finished before this existed is picked up on its own. Unchecking an item reopens the plan.
- **Offline-first PWA.** The whole app is precached by a Workbox service worker. Every write goes to IndexedDB first, so the app never waits on the network.
- **Multi-device sync, live.** Email and password auth with Supabase and last-write-wins conflict resolution. Changes made on one device show up on the others in under a second (Supabase Realtime), with polling as a fallback.
- **Push notifications.** A morning reminder with the day's tasks, plan items and habits; an evening one, only when something is still missing ("2 habits to go: Read, Gym"), so streaks don't break; and a Sunday-night weekly summary (habits % vs. last week, progress per plan, weight change). Web Push to the installed iOS PWA, scheduled with `pg_cron` and sent by a Supabase Edge Function in each user's local time zone. The app itself also notifies when you finish a plan or reach an achievement.
- **Burn-up and yearly view.** Each plan charts its original plan, actual progress and projection. A yearly view shows the % per month and a "year in pixels" of every day.
- **Statistics.** Inside Habits: 30-day consistency per habit with its trend, completion by weekday, mood on good days vs the rest, and each plan's weekly pace against what it needs. Every habit has its own page with streaks, charts and a 12-month calendar.
- **Plans from a syllabus.** Upload the course program (PDF, Word or text) or paste it, and the app finds the units and their topics and builds the list: one task per topic or per unit. It skips the introduction, objectives, bibliography and grading sections, joins lines the PDF split, and offers the exam dates it finds ("Primer parcial: 15/10") as the deadline. It runs on the device with rules, no AI service or API key (`src/domain/syllabus.ts`); the list can be fixed by hand before creating the plan.
- **Welcome screen.** Visitors without a session land on what the app does and the sign in / sign up form, or go on without an account (data stays on the device and is uploaded if they sign up later). People already signed in never see it, not even offline. A forgotten password is recovered with a mailed link.
- **Achievements.** 13 badges (first habit, perfect day and week, 7/30/100-day streaks, 100 and 500 habits, a plan finished on time…) with the date each was reached or how close you are. They're derived from the data on the fly, not stored, so every device agrees and an import brings them back. Reaching one sends a notification (a new device only records the ones it finds already reached, without a burst of old alerts).
- **Shortcuts.** Long-press the installed app icon (Android, desktop) to dictate or jump to Habits. Every habit has a link (`/marcar/<id>`) that marks it done for today with one tap and an undo, usable from the iPhone Shortcuts app, Siri or a QR code.
- **Optional weight & calorie tracking.** Turned on in Settings. Log meals by typing what you ate (`200 g arroz, 2 huevos, 1 taza de leche`): the app looks each food up in a built-in dictionary of ~300 Argentine foods (approximate values) plus your own "Mis alimentos" and computes the kcal, with a live preview; plain kcal still works. Meals can be edited, and the ones you eat most show up as one-tap "log again" chips. See [docs/COMIDAS.md](docs/COMIDAS.md). Track that against a daily target and one weigh-in a day. Because daily weight is noisy, the app shows a 7-day trend, a weekly rate from a least-squares fit over the last 4 weeks, and the date you'd reach your goal weight at that rate.
- **Optional money tracking.** Turned on in Settings. Type or dictate expenses the way you'd say them (`café 2500, súper 18.000, cobré el sueldo 850 mil, zapatillas 120.000 en 6 cuotas, netflix usd 10`): the app splits them, finds amount, currency, category and day ("ayer", "el 10/12") and shows a preview; there's a form too. Pesos and dollars (each entry keeps the rate of the day it was logged, so past months don't move). Month summary (income, expenses, saved and what's left), spending by category and over the last 6 months, budgets per category that warn when you spend faster than the month goes, fixed expenses and installment purchases logged every month on their own (never duplicated across devices), and savings goals with how much to set aside each week. See `src/domain/money.ts`.
- **Themes.** A neon pink and sky-blue default ("Neón", night-indigo base) plus three presets, or a custom primary + accent + base. Every color was generated in OKLCH and validated: text on buttons ≥ 4.5:1, chart colors legible on the surface, shade ramps that read in order, and primary/accent pairs that stay distinguishable for color-blind people. Pairs that fail are disabled in the picker. The choice syncs across devices.
- **Spanish and English.** The UI follows the device language (or a setting): texts, dates and number formats. Voice dictation and meal parsing understand Spanish, since they're built around Argentine phrasing and foods. A unit test fails if any UI string lacks a translation.
- **Demo mode.** [`?demo=1`](https://habitos-app-vtve.vercel.app/?demo=1) opens six weeks of sample data in a separate local database, with sync turned off, so you can explore everything without an account.
- **Backup and spreadsheets.** Export and import of all data as JSON, and CSV exports of habits (a day × habit grid), plans, tasks and health that open in columns in Excel or Google Sheets (`;` and decimal comma in Spanish).

## Architecture

```mermaid
flowchart LR
  subgraph Device["Device (PWA)"]
    UI["React UI<br/>src/ui"] --> Repo["Repository<br/>src/data/repo.ts"]
    Domain["Pure domain logic<br/>src/domain"] -.-> UI
    Repo --> Dexie[("IndexedDB<br/>Dexie")]
    Repo --> Outbox[("Outbox")]
    Sync["Sync engine<br/>src/data/sync.ts"] --> Outbox
    Sync --> Dexie
    SW["Service worker<br/>offline + push"]
  end
  subgraph Supabase
    RPC["push_records()<br/>LWW upsert"] --> Records[("records<br/>RLS per user")]
    Cron["pg_cron"] --> Edge["Edge Function<br/>send-reminders"]
  end
  Sync -- "push (batched)" --> RPC
  Sync -- "pull since cursor" --> Records
  Edge -- "Web Push" --> SW
```

### Interesting decisions

The full write-up (sync protocol, security model, scheduling rules, trade-offs) is in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

- **Local-first with an outbox.** The UI never talks to the network. Each write stamps `updatedAt` and adds the record to an outbox in the same Dexie transaction. A sync engine drains the outbox in batches: after each change (debounced), on app start, when the device comes back online, when the app returns to the foreground, and once a minute while it's visible.
- **One generic table on the server.** Every local collection maps to a row in `records(user_id, collection, id, data jsonb, updated_at, deleted_at, server_ts)`. Adding a new collection needs no migration.
- **Last-write-wins enforced in SQL.** `push_records()` runs a single `INSERT … ON CONFLICT DO UPDATE … WHERE excluded.updated_at > r.updated_at`, so the server rejects stale writes. Client timestamps are strictly increasing, which means two writes in the same millisecond never tie.
- **Server clock for pull cursors.** Device clocks drift, so pulls use a server-side `server_ts` (`clock_timestamp()`) plus a small overlap window instead of the client's `updatedAt`.
- **Soft deletes.** `deletedAt` tombstones propagate deletions across devices.
- **Row Level Security.** One policy, `user_id = auth.uid()`, isolates each user's data. The client only ever holds the publishable key.
- **Dates as local `YYYY-MM-DD` strings.** Days are never stored as UTC timestamps, which avoids the classic "habit marked on the wrong day after 9 p.m." bug in UTC−3.
- **Pure, tested domain layer.** Scheduling, percentages, streaks, the dictation parser, item-list parsing, and the reminder logic are plain TypeScript with no React or I/O, covered by Vitest.

## Scheduling engine

The core of the study planner is `src/domain/schedule.ts` (item plans) and `src/domain/progress.ts` (amount plans). They count available days given rest weekdays and blocked dates, build a baseline schedule, project a new one from today based on actual progress, and compute metrics: days ahead or behind, projected finish date, margin to the deadline, and required pace.

One rule drives the projection: **doing extra never pushes work forward.** Today's quota is `max(0, pace − doneToday)`, so finishing 3 lessons on a 1-a-day plan moves the next lesson to *tomorrow* (not three days out) and pulls the finish date closer.

The engine was specified **test-first**: 57 Vitest tests and a design guide with edge cases ([`docs/GUIA_REPROGRAMACION.md`](docs/GUIA_REPROGRAMACION.md)) were written before any implementation. The guide also walks through the final solution line by line.

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, React Router |
| Local data | IndexedDB via Dexie (`dexie-react-hooks` for live queries) |
| Backend | Supabase: Postgres, Auth, RLS, Edge Functions (Deno), `pg_cron` |
| PWA | `vite-plugin-pwa` (injectManifest), Workbox, Web Push (VAPID) |
| Charts and UI | Recharts, dnd-kit (drag-to-reorder) |
| Testing | Vitest + `fake-indexeddb` (domain, store, sync, i18n coverage), Playwright (end-to-end on an emulated iPhone, in Spanish and English), SQL RLS checks |
| CI | GitHub Actions: lint, types, unit tests, build and e2e on every push |
| Hosting | Vercel |

## Project structure

```
src/domain     pure logic: dates, habits, tasks (dictation parser), plans, schedule, progress, health
src/data       Dexie schema, outbox store, sync engine, repository, backup, push subscription
src/ui         screens and components
src/charts     Recharts wrappers
src/sw.ts      service worker: offline precache + push notifications
supabase/      SQL migrations, send-reminders Edge Function, cron setup
e2e/           Playwright smoke test
```

## Running it locally

```bash
npm install
npm run dev          # http://localhost:5173 (works without any keys: local-only mode)
npm test             # Vitest
npm run e2e          # Playwright (emulated iPhone 13)
npm run build        # production build with service worker
npm run test:rls     # Row Level Security checks against the linked Supabase project (rolled back)
```

To enable sync and push, copy `.env.example` to `.env.local` and fill in your Supabase URL, publishable key, and VAPID public key. The full guide covers the Supabase setup, migrations, the Edge Function, cron, the Vercel deploy, and installing on an iPhone. It's in Spanish: [`docs/SETUP.md`](docs/SETUP.md).

> **Windows note:** use `npm test`, not `npx vitest`. A wrapper script fixes a drive-letter casing issue that makes Vitest load the suite twice.

## How it was built

Rules first, screens second. Every piece of logic (scheduling, percentages, streaks, plan completion, the dictation and file parsers, the reminders) is a plain TypeScript function in `src/domain` with Vitest tests, written before the UI that uses it. Each feature also gets a Playwright end-to-end test on the demo data, run on every push in CI. The scheduling engine was specified as 57 tests and a design guide before any implementation, and the guide explains the final code line by line.

## Roadmap

- Push notifications in English (they're Spanish-only today)
- Meal parsing in English

More ideas are in [`IDEAS.md`](IDEAS.md).

## License

[MIT](LICENSE)
