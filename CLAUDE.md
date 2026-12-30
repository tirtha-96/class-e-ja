# Class-e Ja!

Free, offline-first class routine app for students in Bangladesh. One codebase ships an Android app and a PWA, plus a marketing landing page.

This file is the condensed project brief. It is the source of truth across sessions.

## Working agreement

- Do **one milestone at a time**. When it is done: stop, summarize what was done, list how the user can test it, and wait for their "next".
- Run tests and typecheck before calling a milestone done (`npm run check`).
- Do not substitute anything in the tech stack without asking. Ask only when truly blocked; otherwise pick a sensible default and note it under "Decisions".
- Verify current APIs from docs, not memory. Use the latest stable versions that work together.
- Small conventional commits (`feat:`, `fix:`, `chore:`…).

## Naming

- Display name is exactly `Class-e Ja!` (it was "ClassBell" in the original brief; do not use that name).
- Where punctuation is not allowed: slug `class-e-ja`, npm scope `@class-e-ja/*`, native plugin `ClassEJaNative`, app id `com.classeja.app`.

## Product goals

- 100% free: no ads, no paywall, no account.
- Everything except AI scanning works with no internet.
- Bangla-first UI with an English toggle and optional Bangla numerals (০–৯). Built for low/mid-range Android phones and slow data.
- Feels premium: calm, fast, zero clutter. A first-time user sees their next class within 60 seconds.

## Non-negotiable rules

- No secrets in client code or the repo. `.env*` and `.dev.vars` stay git-ignored (`*.example` files are fine).
- No analytics SDKs, trackers or ads. Only aggregate counters in the Worker.
- Every user-facing string goes through i18n (`bn` + `en`). No hardcoded text.
- Core logic lives in `packages/core`, with tests and no UI or platform imports.

## Stack

npm workspaces monorepo:

| Path            | What                                                                                                                                                               |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/app`      | React 19, TypeScript strict, Vite, Tailwind CSS, Capacitor (Android), installable PWA via vite-plugin-pwa                                                          |
| `apps/web`      | Astro landing page for Cloudflare Pages, incl. `/privacy` and `/terms`                                                                                             |
| `workers/api`   | Cloudflare Worker (Hono) for AI scanning; D1 (cache + aggregate stats), KV (hot read cache only)                                                                   |
| `packages/core` | Pure TypeScript: types, time engine, validator, share codec, import/export. 100% unit-tested                                                                       |

- Storage: Dexie. State: Zustand. Routing: React Router. i18n: i18next (`bn`/`en` JSON). Dates: date-fns + date-fns-tz.
- Native: Kotlin Capacitor plugin `ClassEJaNative` in `apps/app/android` (exact alarms, notifications, reboot rescheduling, Jetpack Glance widget).
- Tests: Vitest (core, app, worker via `@cloudflare/vitest-plugin`), Playwright (web smoke tests).

## Commands

`npm run dev` (app) · `dev:web` · `dev:api` · `test` · `test:coverage` · `test:e2e` · `typecheck` · `lint` · `format` · `build` · `android` · `check` (everything except e2e)

## Data model (`packages/core`)

```ts
type InstitutionType = 'school' | 'college' | 'university' | 'madrasa' | 'polytechnic' | 'medical' | 'coaching' | 'other';
interface Profile { id: string; name: string; institutionType: InstitutionType; institutionName?: string;
  section?: string; group?: string; shift?: string; weekMode: 'single' | 'AB'; weekAnchorDate?: string; // ISO date that is "Week A"
  weekStartsOn: 6 /* Saturday default */ | 0 | 1; weekendDays: number[] /* default [5] Friday */;
  timezone: 'Asia/Dhaka' | 'device'; remindersOff?: boolean; createdAt: string; updatedAt: string; }
interface Course { id: string; profileId: string; code?: string; title: string; teacher?: string; room?: string; color: string; alarmEnabled: boolean; }
interface ClassSession { id: string; profileId: string; courseId: string; weekday: 0|1|2|3|4|5|6; start: string /* HH:mm 24h */; end: string;
  room?: string; weekType: 'both' | 'A' | 'B'; kind: 'lecture' | 'lab' | 'tutorial' | 'other'; }
type ExamKind = 'quiz' | 'classTest' | 'midterm' | 'final' | 'practical' | 'viva' | 'assignment' | 'other';
interface Exam { id: string; profileId: string; courseId?: string; kind: ExamKind; title: string; date: string; start?: string; end?: string; room?: string; }
interface Override { id: string; profileId: string; date: string; action: 'cancel' | 'reschedule' | 'extra'; sessionId?: string;
  start?: string; end?: string; courseId?: string; note?: string; }
interface Settings { language: 'bn' | 'en'; banglaNumerals: boolean; theme: 'system'|'light'|'dark'; reminderMinutesBefore: number /* default 10 */;
  firstClassAlarm: { enabled: boolean; minutesBefore: number }; examReminders: { timesPerDay: 0 | 1 | 2; daysBefore: number; morning: string; evening: string }; vacationUntil?: string; activeProfileId?: string; }
```

Exported data carries `schemaVersion` and goes through a migration function.

## Core logic (`packages/core`)

1. **Time engine**: profile + sessions + overrides + exams + now → today's list, current class, next class, breaks/gaps, upcoming N days, days until each exam. Handles Week A/B, weekends, overrides, vacation mode, Asia/Dhaka vs device timezone. Edge cases: midnight, DST in device timezones, empty days.
2. **Validator**: issues with severity, field, message key, entry id.
   - RED (blocks saving): weekday/date mismatch; missing start time or subject; end before start; period number used with no period-time legend.
   - AMBER (review): outside 07:00–21:00; overlaps in the same profile; duration < 20 min or > 4 h; probable AM/PM mistake (2:00 meaning 14:00); missing course code where others have one; two extraction passes disagree.
   - INFO: classes on a weekend day; ditto marks (〃, ", do) normalized into repeated values.
3. **Share codec**: routine → minimal JSON → deflate (CompressionStream, pako fallback) → base64url, with checksum and version. Link is `https://<domain>/i#<payload>`: the payload is in the URL **fragment** so the server never receives it. Too long for a comfortable QR → offer a JSON file. Import always previews and never silently overwrites: user picks "new profile" or "replace".
4. **Backup/restore** (full JSON incl. settings, never any API key) and **Delete All Data**.

## AI scanning

**Client**: up to 4 images (JPG/PNG/WebP) or a PDF (up to 4 pages via pdf.js). Resize to max 1600px long edge, JPEG ~0.8, strip EXIF.

- Before the first online scan, show a privacy notice: images go to Google Gemini; on the free API tier Google may use content to improve products and human reviewers may see it. Store consent; link to `/privacy`.
- Offline → persistent Dexie queue, auto-retry with backoff when online, visible queue status.
- ALWAYS show Review after extraction: table grouped by day, inline red/amber/info badges, tap-to-edit cells, "Fix all similar" for AM/PM. Save disabled while RED issues exist.
- Master routines with many sections: ask section/group/shift and filter; allow "show other sections".

**Worker**: `POST /v1/scan` (multipart: `images[]` and/or `text`, `institutionType`, `hints?`, `exams=1`) → `{ sessions, exams, courses, periodLegend?, confidence, warnings, cacheHit }`.

- SHA-256 over normalized image bytes → D1 cache (KV is a short-lived read cache only; free-tier writes are very limited). Cache hit → no AI call.
- Gemini with structured JSON output (response schema). Primary and fallback model names come from env vars, never hardcoded. Prompt has an institution snippet (school/college, university, coaching first) and Bangladesh conventions (Saturday-start week, Friday weekend, Bangla digits/day names, period timetables, ditto marks).
- Second verification pass ONLY on RED/AMBER issues or low confidence; disagreements become AMBER.
- Exponential backoff retries; fallback model on 429/5xx.
- Rate limits + daily quotas per device id, per IP, and a configurable global daily cap. Friendly error codes the app can translate.
- Optional BYOK header: use it, bypass the global quota, never log or store it. On device it lives in Keystore-backed secure storage and never appears in exports, backups, logs or analytics.
- Cloudflare Turnstile for web clients; leave a hook for Play Integrity.
- D1 holds only aggregate counters (scans/day, cache hits, errors, model used) and the cache result keyed by hash. Never any other routine text or images.
- `GEMINI_API_KEY` is a Worker secret only. Provide `wrangler.toml`, D1 migrations, `.dev.vars.example`.

## Android native plugin (Kotlin)

- JS writes a precomputed schedule snapshot (next 7 days of reminders/alarms + today's list). Native code owns scheduling, so alarms and the widget work with the WebView closed.
- `SCHEDULE_EXACT_ALARM`, **not** `USE_EXACT_ALARM`. In-app explainer before requesting; check `canScheduleExactAlarms()`; listen for permission changes; if denied, degrade to inexact alarms with a gentle banner.
- Channels: class reminders, first-class alarm (alarm sound), exam reminders. Request POST_NOTIFICATIONS on Android 13+.
- `BOOT_COMPLETED` and time/timezone-change receivers reschedule from the stored snapshot.
- Vacation mode pauses everything until the given date.
- Battery-optimization helper with tips for Xiaomi, Oppo, Vivo, Realme, Samsung.
- Check current Play policy before any full-screen intent; default to a high-priority alarm notification.
- Glance widget: the running class, or the next one (title, time, room, what follows). Updates on snapshot change and at each class boundary.
- ML Kit offline OCR is v1.1: leave an interface for it.

## Design and UX

- Fonts: Hind Siliguri or Noto Sans Bengali for Bangla, Inter for Latin; tabular numbers for times.
- Soft neutral background, one confident accent (deep indigo `#4F46E5` or similar), 8-pt spacing, 16–20px card radius, subtle shadows, 150–250ms transitions, full dark mode, respects reduced motion.
- 48px minimum tap targets, WCAG AA contrast, works at 360px wide, fast on low-end devices (code-split routes, no heavy libraries in the main bundle).
- Screens: Onboarding (language → institution & section → "Scan routine / Enter manually / Import from CR"), Today (header with the running or next class, then timeline with breaks as gaps), Week, Course list/editor, Add/Edit class (day chips + time wheels + recent courses), Scan + Review (photo or text), Exams, Routines, Share (QR + link + JSON), Settings, Privacy.
- Thoughtful empty states, skeleton loaders, undo snackbars instead of confirm dialogs where safe, helpful Bangla error messages (never raw codes).
- Landing page: hero with app mockup, 3-step how it works, feature grid, "For CRs", privacy promise, FAQ, download button (Play Store placeholder) + "Use in browser", bn/en toggle. Lighthouse 95+.

## Milestones

- [x] **M0** Monorepo scaffold, tooling (ESLint, Prettier, TS strict), CLAUDE.md, README with Windows/macOS setup, scripts (`dev`, `test`, `build`, `android`).
- [x] **M1** `packages/core`: types, time engine, validator, share codec, backup, with thorough Vitest tests.
- [x] **M2** App shell: design system, i18n, theme, Dexie, onboarding, manual entry, Today + Week views. Runs as PWA.
- [x] **M3** Capacitor Android + native plugin: notifications, exact alarms with permission flow, reboot rescheduling, vacation mode, battery helper.
- [x] **M4** Glance home-screen widget.
- [x] **M5** Sharing: link (fragment payload), QR generate + scan, JSON import/export, backup/restore, delete all data.
- [x] **M6** Worker: `/v1/scan` with cache, quotas, rate limiting, retries, fallback model, Turnstile, D1 migrations, tests.
- [x] **M7** App scan flow: picker, compression, PDF pages, privacy consent, offline queue, Review with validator, section filter.
- [x] **M8** Landing page + privacy/terms, PWA install prompt, deploy configs (Cloudflare Pages/Workers), signed AAB instructions, Play Store checklist (Data safety, target audience, permissions justification).
- [x] **v1.3** Several routines, reading typed text with AI, exam routines with one or two reminders a day, notification fixes, one language at a time.
- **Backlog, do not build yet**: today overrides, BYOK UI, ML Kit offline OCR, evaluation harness (sample images + expected JSON → accuracy report), more institution modules.

## Decisions

- **Node 24+** is required: Capacitor 9's CLI does not support Node 22.
- Worker tests use `@cloudflare/vitest-plugin`, the new name of `@cloudflare/vitest-pool-workers` (deprecated).
- **TypeScript 6.0**, not 7: `typescript-eslint` and `@astrojs/check` do not support 7 yet.
- `packages/core` is consumed as TypeScript source (no build step); Vite, Astro and Wrangler compile it.
- The native snapshot covers **28 days**, not 7: reminders stop when it runs out, so a week without opening the app must not silence them.
- Per class: a notification **or** an alarm before it (`reminderStyle`), and only a notification when it starts (`startNotification`). No countdowns anywhere.
- The app asks for notification permission right after the first class is added. Without it Android drops every reminder silently.
- All routines remind, except those with `remindersOff`. The widget always shows the routine on the screen, plus the others that remind.
- Exams get one or two reminders a day (`examReminders`), never more. Several exams share one message. Exams are not part of a shared routine.
- "Days left" on exams is the only countdown.
- Text is read by the same `/v1/scan` as pictures. Exams are only returned to apps that send `exams=1`, because older apps would show an empty review.
- Everything on the screen is in the chosen language, except what the student typed and the name of the app. In Bangla, names such as Android and QR are written in Bangla letters. The language picker itself shows "বাংলা" and "English". `test/i18n.test.ts` and `e2e/routines.spec.ts` check this.
- One widget: the running class, or the next one between classes, with subject, time, room and teacher on their own lines. It replaces the two sizes in the brief.
- Today takes the color of the class that matters now. Classes are shown on a rail with times on the left (`DayRail`).
- Updates come from GitHub releases inside the app (`Updater.kt`), which shows the "What is new" part of `.github/release/notes.md` in the chosen language: the newest release's APK is downloaded, its SHA-256 checked against GitHub's, and handed to Android's installer. Android only accepts an update signed with the same key and keeps the app's data. A backup is also saved in Downloads/Class-e Ja first. This needs `REQUEST_INSTALL_PACKAGES`, which Google Play forbids: a Play build must remove it and the update screen.
- iPhones get the web app (Add to Home Screen), as the release notes explain. An iOS app needs a Mac and a paid Apple developer account.
- Every release is tested on Android 14 and 16 before publishing: installing over the previous release, the in-app update, reminders and the widget (`scripts/android-*.sh`).
- Phones that stop apps in the background are caught at runtime: reminders that fire late or never are counted (`missed`), and the app then shows the phone maker's steps. Tests through the alarm report whether they arrived.
- Native alarms are only wake-ups. Each one shows everything that came due since the last check, so simultaneous, late or missed alarms lose nothing.
- Exact reminders use `setAlarmClock`: Android delays the other exact alarms to one per nine minutes while the phone sleeps. `CheckJob` looks every half hour for reminders that were missed.
- `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` is asked for on phones that stop background apps. Like the updater, it must go in a Play build.
- Setting the window background makes Android drop the room left for the system bars (WebView below 140), so `showWindowColors` asks for it again. `scripts/android-bars.sh` opens the app ten times to check the menu.
- When the storage cannot be read, the schedule Android has is left alone.
- Without the exact-alarm permission, reminders use a ten-minute window plus a while-idle backup.
- A reminder time of 0 minutes means "off".
- Gemini is called through the Interactions API with `store: false`. It stores requests by default.
- Scan quotas are stored in D1 as keyed hashes that change daily. Failed scans are refunded.
- Week A/B is shown as "every 2 weeks, this week / next week", never as A or B. Turns follow the calendar; "Swap weeks" moves the anchor by 7 days after a holiday.
- `B1/B2` in a scan means two groups take turns, B1 first. Review asks who has the turn this week.
- The websites are Workers with static assets, not Pages: Cloudflare has merged Pages into Workers. `npm run deploy` builds with `--mode deploy` and `.env.deploy`.
- Scanning is hidden when `VITE_API_URL` is not set, and link sharing in the Android app when `VITE_APP_ORIGIN` is not set.
- The Android build uses the Kotlin built into the Android Gradle plugin; the Compose compiler plugin must have the same version.
- `!` in the folder name breaks Android unit tests on Windows: see `docs/android-release.md`.
- Libraries are added in the milestone that first uses them (Dexie, Zustand and React Router in M2, for example), not installed up front.
