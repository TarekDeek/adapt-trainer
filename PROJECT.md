# PROJECT.md — Adapt Trainer

Living log. Update as work lands; this is what the next session reads.

## What this is

A personal adaptive training PWA — picks each day's session from your last 7
days of history, scoped to whatever equipment you have, and autoregulates load
from how hard each set actually felt. Offline-first, no backend, no accounts.
Hosted on GitHub Pages so it can be installed to the iPhone Home Screen.

Not to be confused with **REPS** (`repos/reps`), the other fitness PWA in this
workspace. Separate app, separate repo. Nothing was touched there.

## Status — 2026-12-29

**Research shortlist, a committed test suite, and a bug pass.** The owner asked
to keep improving the app using the related skills and the December research.

New:
- Timed holds read and progress in seconds; Plank added.
- Warm-up card shows real weights for the first lift; barbell lifts show plates
  per side.
- Progress can switch from top weight to estimated 1RM (Epley, sets of 12 reps
  or fewer).
- Text contrast raised to 4.5:1 in both modes. White on the old green was 2.2:1.
- `npm test` and the `ship` skill. The earlier Playwright suite only ever lived
  in a scratch folder and was lost with its container.

Fixed:
- A reload during someone's **first** workout lost it: the draft was only read
  if `adapt:v1` already existed.
- Changing equipment or session type, or deleting an old session, wiped the
  sets logged so far.
- The plan went stale overnight in a suspended app.
- Hollow Hold was "maxed" at 15 seconds; assisted pull-ups progressed backwards;
  light barbell jumps needed 1.25 lb plates; ramped sets set the target from the
  lightest one.
- Deleted sets came back after a reload; a failed save still deleted the draft;
  a damaged backup could blank the app; "32,5" was read as 32.
- History Delete now needs a second tap. The first set is pre-filled with
  today's target instead of last time's weight.

Open, needs the owner: the lb/kg switch relabels history without converting it.

`sw.js` VERSION v8 → v9.

## Status — 2026-10-24 · second pass

**Compact Today** (owner: "I don't like scrolling… welcome message can be
removed and recessed in settings… machine editing can also get moved to a
settings page"):

- **New Settings view** behind a gear button in the header (a generated
  filled-cog SVG — the first cut, a circle with radiating spokes, read as a
  sun/theme toggle and the owner flagged it; highlighted when open; tabs
  stay three — Settings is not a tab). The
  whole former collapsed Edit panel moved there as separate cards: This gym
  has (equipment chips, plus an honest note that mid-workout changes
  rebuild the session), Body & fuel, Backup, Share, and **How it works**
  (the welcome text, recessed permanently).
- **The equipment/Edit row is gone from Today.** Today is now: plan card →
  warm-up → exercises → cardio. The plan card plus the first open exercise
  fit the first screen at 375×667.
- **Welcome card is dismissible** (✕, persisted in new optional key
  `adapt:hideWelcome`) and its wording now points at the gear. It still
  auto-retires at the first saved session; the same text lives in Settings.
- Backup-nudge "Export now" navigates to Settings with the export filled.
- The units toggle button gained an explicit `color: C.ink` (it had been
  riding the UA default, which would have flipped wrong in dark mode).
- `sw.js` VERSION v6 → v7. Suite updated for the new navigation: 55 checks,
  all green (welcome ✕ persistence, settings contents, gear round-trips,
  barbell toggle via Settings, Export-now jump), zero console errors.
  Merged to `main` — deployed.

## Status — 2026-10-24

**Two-months-in quality pass** (owner asked "any improvements?"; ~8 weeks of
real use since the last session). Three things shipped, all verified:

- **Automatic dark mode.** The August blocker dissolved: iOS 15+ standalone
  reads the matching media-queried `theme-color` meta for the status bar, so
  index.html now carries a light/dark pair (plus `color-scheme` and a dark
  body background) and the app never touches `status-bar-style`. In source,
  `C` became a module-level `let` resolved from `PALETTES.light/dark`
  (iOS dark system colors) at load and on `prefers-color-scheme` change —
  every existing `C.*` reference worked unchanged; the previously hardcoded
  tint/error/bar colors became tokens (`tintBg`, `errBg/Border/Text`,
  `barBg`), and inputs/select/textareas got explicit `color: C.ink`. Chart
  hue per mode: light keeps #248A3D on white, dark uses #30D158 on #1C1C1E —
  both re-validated (lightness band, chroma, contrast ≥3:1; 8.42:1 dark).
  Live switch verified without reload.
  TRAP for future work: never hardcode a hex in a style again — tokens only
  (rule added to AGENTS.md deploy traps). One self-inflicted bug caught in
  test: a replace-all turned the light palette's own `tintBg` literal into a
  self-reference, which white-screened the app — the Playwright suite caught
  it before anything shipped.
- **New-best recognition.** `finish` compares each exercise's top set
  against its all-time best BEFORE the session is appended; beats surface in
  a green "New best 🎉" card (first-ever logs are baselines, never PRs; rep
  bests only for bodyweight-only moves). Ephemeral state, nothing persisted.
  Progress adds an "All-time best" line when the best predates the
  12-session chart window.
- **Backup nudge.** Once 8+ lifting sessions exist, a dismissible card
  reminds that the export is the only backup — snoozed 14 days on dismiss,
  21 after an export. "Export now" opens the Edit panel with the export
  ready. New optional key `adapt:backupMeta` ({exportedAt, dismissedAt});
  bug found in test: the check initially read `savedSessions` out of scope
  and its own best-effort catch swallowed the error — hoisted the
  declaration.
- `sw.js` VERSION v5 → v6. Toolchain re-verified byte-identical before
  editing (fresh container). 51 Playwright checks across 6 scenarios, zero
  console errors, dark screenshots eyeballed. Merged to `main` — deployed.

## Status — 2026-08-30

**Friend-app idea harvest.** The owner shared a friend's tracker (a dark-mode
artifact app: fixed Sun–Sat schedule, recharts graphs, mood emojis, swipe-to-
swap with an alternatives catalog) and asked to take the best ideas. Taken,
each rebuilt Adapt-style rather than copied:

- **Progress tab** (third tab, between Today and History): all-time stat
  tiles (lifting sessions, sets, volume in current units, cardio minutes),
  an effort-mix row (E/M/H/X chips with percentages), and a per-exercise
  trend — top set weight per session, or best reps for bodyweight moves,
  last 12 sessions, hand-rolled SVG (~40 lines; no recharts — it would have
  roughly doubled the bundle for one line chart). Tap a dot to read that
  session (date, top set, felt-word, light-day marker). Chart hue
  `C.greenDark` validated against the white card (dataviz six-checks pass).
- **Swap is now a picker, not a blind cycle**: inline list of the
  equipment-available variants with muscles worked (`m` on every variant),
  current one marked, warning shown if switching would clear today's logged
  sets for that exercise.
- **Barbell tier + catalog expansion**: new `barbell` equipment toggle
  (defaults off; stored equipment without the key reads as off — additive-
  safe) gating Barbell Bench/Incline/OHP/Row/Back Squat/Front Squat/RDL/
  Curl/Close-Grip Bench at the FRONT of their slots, so a barbell gym gets
  real defaults; ~20 more non-barbell variants APPENDED so existing
  defaults don't shift (rule added to AGENTS.md). New `calves` slot on
  LOWER and LEGS templates only.
- **Reps placeholder shows last time's reps** for the matching set number
  (weight was already seeded as a value).

Deliberately NOT taken, with reasons: fixed weekly schedule (the opposite of
planToday — adaptivity is the product); day-streak counter (rewards training
daily; the app's philosophy forces recovery at 5+/week); mood emojis (the
effort chip is owner-chosen and feeds progression); date navigation /
retro-editing past days (planning reads dates; scope and corruption risk);
hype banner (reason strings already carry grounded motivation); per-day
storage keys (`adapt:v1` blob is fine in localStorage and re-keying is
forbidden without migration).

- `sw.js` VERSION v4 → v5. Verified: 48 Playwright checks — everything
  prior, plus Progress math on seeded history (volume 1,590 exact), chart
  tap-readout, calves on Legs, barbell promoting BB bench, picker swap,
  reps placeholder, and defaults preserved for stored equipment lacking
  the barbell key. Zero console errors. Merged to `main` — deployed.

## Status — 2026-08-28

**Sharing polish**, from the owner's "I want to share this app with my
friends — can I just share the GitHub page link?" session. The answer is the
Pages URL (`https://tarekdeek.github.io/adapt-trainer/`, not the repo page),
and the app now carries that story itself:

- **Install-hint banner** when running in a browser tab (never standalone);
  dismiss persists in new optional key `adapt:hideInstallHint`. iOS wording
  says install *before* logging — Safari and the installed PWA keep separate
  storage, the trap README documented but nothing surfaced in-app.
- **First-run welcome card**: renders only while `sessions` is empty, so it
  retires itself at the first Finish. Says what the app does, where Edit is,
  what the effort chip does, and that nothing is uploaded.
- **Edit → Share**: `navigator.share` sheet with the app URL, clipboard
  fallback. OS affordances, not network — the zero-fetch guarantee stands.
- **Rest timer done-cue**: at 0:00 the button flashes a green "Go ✓" for 6 s
  instead of silently snapping back to "Rest 2:00"; tapping it starts the
  next rest.
- **Hold-to-finish** (owner hit a stray Finish with one exercise done — it
  saves a partial day AND resets the working template): Finish now commits
  only after a 900 ms press-and-hold; the label asks "Finished for the
  day?" while a darker fill sweeps the width of the hold. A quick tap
  flashes "Hold to finish", so the gesture teaches itself. Pointer and
  Enter/Space paths; touch-callout/user-select suppressed so iOS long-press
  doesn't select text.
- Polish: bottom bar + main padding respect `env(safe-area-inset-bottom)`
  (Finish sat against the iPhone home indicator), effort chip min-height
  34 → 40, bigger tap areas on set-✕ and History Delete, favicon declared
  (browser tabs showed a blank globe and Pages logged a 404).
- `sw.js` VERSION v3 → v4.
- Verified: toolchain check first (clean build byte-identical to the
  committed bundle), then 31 Playwright checks against a Pages-style
  sub-path serve — first-run cards, dismiss persistence across reload,
  effort-chip cycle, share clipboard fallback, done-cue via fake clock,
  quick-tap-doesn't-save / early-release-doesn't-save / full-hold-saves,
  standalone hides the banner, seeded-history user sees none of it and
  still plans FULL_A → FULL_B. Zero console errors.
- Merged to `main` at the owner's request — this is deployed.

Also asked: "should we add more workouts?" Recommendation delivered: no new
session *templates* (planToday's 1–6 day/wk ladder is complete; more types
would fragment same-exercise history), but yes to more equipment-gated
*variants* — above all a **barbell** toggle (bench, OHP, row, back squat,
RDL) so friends with barbell gyms get real defaults instead of goblet
squats. Additive-safe (new equipment key defaults off; new exIds just have
no history). Not implemented — waiting on the owner's pick of lifts.

## Status — 2026-08-27

**Shipped: the fatigue-aware training brain** (planned as the flagship from the
owner's "how can we improve this app?" session):

- `fatigueCheck` + light days: ≥2/3 of effort-rated sets Hard/Max over 7 days
  (min 6 sets, ≥2 sessions) → same session type, 2 sets per lift, capped
  targets, evidence in the reason string. One auto light day per rolling week;
  override wins; REENTRY and CARDIO_DAY take precedence; silent without effort
  data (verified character-identical to the old build on effort-free history).
- `suggestTarget`: light-day cap + new all-out-shortfall branch (ef 4 + missed
  reps → hold the load, don't demand more).
- `lastPerf` prefers non-light sessions so a deload never drags targets down.
- **Effort UI**: the four pills became one in-row cycling chip (E/M/H/X, X in
  red) beside weight × reps — owner-requested, style confirmed by them.
- **Data-loss guard**: cardio logs no longer rebuild the working template
  (dep array counts lifting sessions only) — logging cardio mid-workout used
  to wipe in-progress sets.
- Verified: 12 console-seeded acceptance cases + UI pass at 375/320. All
  branch details in `AGENTS.md` → light days.

## Status — 2026-08-25

Repo created on macOS from `adapt-app.zip`; full source located mid-session and
committed, so the app is now normally maintainable.

Done:
- Repo at `/Users/tarekdeek/repos/adapt-trainer`, branch `main`, git author set
  to `TarekDeek / 77941062+...noreply` (this machine had **no global git
  identity** — commits would have failed).
- Source committed (`src/`), `npm run build` verified to reproduce the
  originally-shipped bundle **byte-identically**.
- Workspace docs per conventions; `adaptTrainer` row added to the shared
  `CONVENTIONS.md` project table (approved 2026-08-25).
- **Fixed the rest-timer flash** (`d7aaa3e`).
- **Added per-set effort + effort-driven progression** (`dc23696`, reworked in
  `HEAD`: subjective effort level, not reps-in-reserve — owner's call).
- **Fixed the service-worker update path** (`dc23696`, `2ee6cf3`) — deploys now
  actually reach installed phones.
- Verified: zero network calls; renders and resolves assets from a Pages-style
  sub-path; fully functional with the server stopped (real offline test).

**Shipped 2026-08-26.** Live at `https://tarekdeek.github.io/adapt-trainer/`
— verified serving HTTP 200 with the deployed `bundle.js` byte-identical to the
local build.

- Pushed to `TarekDeek/adapt-trainer` over **SSH**. HTTPS fails: GitHub dropped
  password auth, and the existing `~/.ssh/id_ed25519` already authenticates as
  `TarekDeek`. Both other repos on this machine use SSH remotes too — match
  that, don't use HTTPS.
- OneDrive source copy **deleted** (CONVENTIONS §1). Every file was verified
  byte-identical to something in git first; the two that weren't reproducible
  (author's README, as-delivered package.json) are preserved verbatim in
  `docs/original-delivery/`.

Remaining for the owner:
- **Install on the iPhone** via Safari → Add to Home Screen. Install *before*
  logging anything: an iOS Home Screen app has separate storage from Safari,
  so sets logged in Safari won't appear in the installed app.

## Owner setup

1. Create an empty repo `TarekDeek/adapt-trainer` on GitHub (no README, no
   .gitignore — this repo has both).
2. From `/Users/tarekdeek/repos/adapt-trainer`:
   ```
   git remote add origin https://github.com/TarekDeek/adapt-trainer.git
   git push -u origin main
   ```
3. Settings → Pages → Source: **Deploy from a branch**, Branch `main`,
   Folder `/ (root)`. Save.
4. Wait ~1 min, open `https://tarekdeek.github.io/adapt-trainer/` **in Safari
   on the iPhone** → Share → Add to Home Screen.

**Public vs private:** Pages on a *private* repo needs a paid plan; on the free
plan the repo must be **public**. No secrets exist in this codebase, and
training data lives only in the phone's localStorage, so public is safe.

## Fixed

- **Rest timer flashed a wrong duration** (reported 2026-08-25, `d7aaa3e`).
  Pressing "Rest 2:00" briefly showed an inflated time — `2:17`, `3:40` — then
  snapped to `2:00`. The button set an absolute end-timestamp, but the `now` it
  is compared against only ticks *while a timer runs*, so the first render
  diffed against a stale `now` and showed `120s + time the app had been open`.
  Looked random because it scaled with idle time. Reproduced at 17s idle
  (`2:17`), fixed, re-verified: correct from the first frame.

- **Service worker never delivered updates** (`dc23696`, `2ee6cf3`). It was
  cache-first on a fixed key `adapt-v1`: once a phone installed the app, no
  future deploy would ever reach it. Now a versioned cache with cleanup on
  activate, stale-while-revalidate, and `cache: "reload"` so revalidation
  bypasses the browser's HTTP cache — without that last part the worker
  re-cached the build it was replacing and the update still never landed.
  Verified against a marker build: old worker stale forever; new worker updates
  immediately on a `VERSION` bump, and on the second launch without one.

## Decisions

- **Kept all paths relative** so the app works from the Pages sub-path
  `/adapt-trainer/` unchanged.
- **`bundle.js` is committed** even though it's build output — Pages deploys
  from the branch with no build step, so the artifact has to be in git.
- **Effort is a subjective level, not reps-in-reserve.** First cut asked "how
  many reps left?" (3+/2/1/0); the owner wanted "how hard did it feel?"
  instead, so it's now `Easy / Medium / Hard / Max`. Simpler to answer honestly
  mid-set, and it's what was actually asked for.
- **Stored as `ef`, not `e`.** The two schemes invert each other — high RIR
  meant *easy*, high effort means *hard*. Renaming rather than repurposing
  means any set still carrying `e` is ignored instead of read backwards.
  Nothing had shipped, so no migration was needed, but the rename costs
  nothing and removes the failure mode permanently.
- **Effort is optional, never defaulted.** A guessed effort is worse than none,
  because it silently drives load changes. All pre-existing history has no
  effort and keeps the old rep-only progression.
- **Doubled increment only when both signals agree** (all target reps hit *and*
  it felt Easy). Either signal alone keeps the normal increment.

## Next up

- Ship it: push, enable Pages, install, and train with it for a couple of weeks
  before adding anything else.
- Once there's real effort data, the obvious follow-on is **fatigue-aware
  session planning** — `planToday` currently decides from session dates and
  counts only. A week where every set is logged Hard or Max is exactly the
  signal for an easier day, and the data will finally be there to do it.
- Possible: chart effort trend per exercise in History.
