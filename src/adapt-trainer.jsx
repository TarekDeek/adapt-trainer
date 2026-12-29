import { useState, useEffect, useMemo, useRef } from "react";
import {
  MAIN_SLOTS, schemeFor, setEffort, hardestEffort, fmtSet,
  num, nextTarget, rampSteps, platesPerSide, bestE1RM,
} from "./progression.js";

/* ============ THEME — clean & airy: Apple Health vernacular ============
   Two palettes, same token names; `C` itself is swapped so every existing
   `C.x` reference works unchanged — the component re-renders on scheme
   change and all styles read C at render time. Dark steps follow the iOS
   dark system colors. `greenDark` doubles as text-on-tint and the chart
   hue, so each mode's value is contrast-validated against that mode's
   card surface. Text and its background must stay at or above 4.5:1 — this
   gets read at arm's length in a bright gym. `green` is decoration only
   (ring, focus); anything carrying white text uses `btn` or `red`. */
const PALETTES = {
  light: {
    bg: "#F2F2F7", card: "#FFFFFF", ink: "#1C1C1E", sub: "#636368",
    line: "#E5E5EA", green: "#34C759", greenDark: "#1E7E34", blue: "#0062CC",
    fill: "#F7F7FA", red: "#D70015", btn: "#1E7E34", btnHold: "#145A24",
    tintBg: "#E8F8EC", errBg: "#FFF3F2", errBorder: "#FFC7C2", errText: "#C0362C",
    barBg: "rgba(255,255,255,0.92)",
  },
  dark: {
    bg: "#000000", card: "#1C1C1E", ink: "#F2F2F7", sub: "#AEAEB2",
    line: "#38383A", green: "#30D158", greenDark: "#30D158", blue: "#409CFF",
    fill: "#2C2C2E", red: "#D70015", btn: "#1F8038", btnHold: "#145A24",
    tintBg: "#103420", errBg: "#331714", errBorder: "#66302A", errText: "#FF7A70",
    barBg: "rgba(28,28,30,0.92)",
  },
};
const prefersDark = () =>
  typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
let C = PALETTES[prefersDark() ? "dark" : "light"];
const font = {
  fontFamily:
    "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
};
const shadow = "0 1px 3px rgba(0,0,0,0.06)";

/* ============ EXERCISE DATABASE — variants per movement slot, gated by equipment ============
   ORDER IS LOAD-BEARING: the first equipment-available variant is the slot's
   default. Barbell-gated variants sit at the FRONT (invisible until the
   barbell toggle — off for everyone until they opt in); any other new
   variant goes at the END of its list so existing users' defaults never
   shift. `m` = muscles worked, shown in the swap picker only.
   Flags: `timed` = `r` holds seconds; `assist` = the weight is help, so less
   is stronger; `bw` = bodyweight move despite needing equipment. */
const VARIANTS = {
  hpush: [
    { id: "bb_bench", name: "Barbell Bench Press", eq: ["barbell", "bench"], m: "Chest, front delts, triceps" },
    { id: "bb_incline", name: "Incline Barbell Press", eq: ["barbell", "bench"], m: "Upper chest, front delts" },
    { id: "db_bench", name: "Dumbbell Bench Press", eq: ["dumbbells", "bench"], m: "Chest, front delts, triceps" },
    { id: "machine_chest", name: "Machine Chest Press", eq: ["machines"], m: "Chest, front delts, triceps" },
    { id: "w_pushup", name: "Weighted Push-Up", eq: [], m: "Chest, front delts, triceps" },
    { id: "def_pushup", name: "Deficit Push-Up (hands on DBs)", eq: ["dumbbells"], bw: true, m: "Chest (deep stretch), triceps" },
    { id: "pushup", name: "Push-Up", eq: [], m: "Chest, front delts, triceps" },
    { id: "incline_db", name: "Incline DB Press", eq: ["dumbbells", "bench"], m: "Upper chest, front delts" },
  ],
  vpush: [
    { id: "bb_ohp", name: "Barbell Overhead Press", eq: ["barbell"], m: "Front/side delts, triceps" },
    { id: "db_ohp", name: "Seated DB Shoulder Press", eq: ["dumbbells"], m: "Front/side delts, triceps" },
    { id: "machine_sh", name: "Machine Shoulder Press", eq: ["machines"], m: "Front/side delts, triceps" },
    { id: "pike_pushup", name: "Pike Push-Up", eq: [], m: "Front delts, triceps" },
    { id: "arnold", name: "Arnold Press", eq: ["dumbbells"], m: "Front/side delts" },
  ],
  vpull: [
    { id: "pullup", name: "Pull-Up", eq: ["pullup"], m: "Lats, mid back, biceps" },
    { id: "w_pullup", name: "Weighted Pull-Up", eq: ["pullup"], m: "Lats, mid back, biceps" },
    { id: "lat_pd", name: "Lat Pulldown", eq: ["machines"], m: "Lats, biceps" },
    { id: "assist_pu", name: "Assisted Pull-Up Machine", eq: ["machines"], assist: true, m: "Lats, biceps" },
    { id: "db_pullover", name: "DB Pullover", eq: ["dumbbells", "bench"], m: "Lats, chest" },
    { id: "ng_pulldown", name: "Neutral-Grip Pulldown", eq: ["machines"], m: "Lats, biceps" },
    { id: "sa_pulldown", name: "Straight-Arm Pulldown", eq: ["cables"], m: "Lats (isolation)" },
  ],
  hpull: [
    { id: "bb_row", name: "Barbell Row", eq: ["barbell"], m: "Mid back, lats, rear delts" },
    { id: "cable_row", name: "Seated Cable Row", eq: ["cables"], m: "Mid back, lats" },
    { id: "machine_row", name: "Machine Row", eq: ["machines"], m: "Mid back, lats" },
    { id: "db_row", name: "One-Arm DB Row", eq: ["dumbbells"], m: "Lats, mid back" },
    { id: "inv_row", name: "Inverted Row (smith bar / table)", eq: [], m: "Mid back, lats, biceps" },
    { id: "cs_db_row", name: "Chest-Supported DB Row", eq: ["dumbbells", "bench"], m: "Mid back, rear delts" },
  ],
  squat: [
    { id: "bb_squat", name: "Barbell Back Squat", eq: ["barbell"], m: "Quads, glutes, core" },
    { id: "front_squat", name: "Front Squat", eq: ["barbell"], m: "Quads, core" },
    { id: "leg_press", name: "Leg Press", eq: ["machines"], m: "Quads, glutes" },
    { id: "goblet", name: "Goblet Squat", eq: ["dumbbells"], m: "Quads, glutes" },
    { id: "tempo_squat", name: "Tempo Squat (3s down)", eq: [], m: "Quads, glutes" },
    { id: "hack_squat", name: "Hack Squat", eq: ["machines"], m: "Quads, glutes" },
  ],
  singleleg: [
    { id: "bss", name: "Bulgarian Split Squat", eq: ["dumbbells"], m: "Quads, glutes" },
    { id: "walk_lunge", name: "DB Walking Lunge", eq: ["dumbbells"], m: "Quads, glutes" },
    { id: "split_squat", name: "Split Squat", eq: [], m: "Quads, glutes" },
    { id: "rev_lunge", name: "DB Reverse Lunge", eq: ["dumbbells"], m: "Quads, glutes" },
    { id: "step_up", name: "Weighted Step-Up", eq: ["dumbbells"], m: "Quads, glutes" },
    { id: "sl_press", name: "Single-Leg Press", eq: ["machines"], m: "Quads, glutes" },
  ],
  hinge: [
    { id: "bb_rdl", name: "Barbell Romanian Deadlift", eq: ["barbell"], m: "Hamstrings, glutes" },
    { id: "leg_curl", name: "Leg Curl Machine", eq: ["machines"], m: "Hamstrings" },
    { id: "db_rdl", name: "DB Romanian Deadlift", eq: ["dumbbells"], m: "Hamstrings, glutes" },
    { id: "slide_curl", name: "Sliding Leg Curl", eq: [], m: "Hamstrings (eccentric)" },
    { id: "seated_curl", name: "Seated Leg Curl", eq: ["machines"], m: "Hamstrings" },
  ],
  sidedelt: [
    { id: "lat_raise", name: "DB Lateral Raise", eq: ["dumbbells"], m: "Side delts" },
    { id: "cable_lat", name: "Cable Lateral Raise", eq: ["cables"], m: "Side delts" },
    { id: "machine_lat", name: "Machine Lateral Raise", eq: ["machines"], m: "Side delts" },
  ],
  reardelt: [
    { id: "face_pull", name: "Face Pull", eq: ["cables"], m: "Rear delts, mid traps" },
    { id: "rev_fly", name: "DB Reverse Fly", eq: ["dumbbells"], m: "Rear delts" },
    { id: "prone_y", name: "Prone Y Raise", eq: [], m: "Rear delts, lower traps" },
    { id: "rev_pec", name: "Reverse Pec-Deck", eq: ["machines"], m: "Rear delts, mid traps" },
  ],
  biceps: [
    { id: "bb_curl", name: "Barbell Curl", eq: ["barbell"], m: "Biceps" },
    { id: "chinup", name: "Chin-Up", eq: ["pullup"], m: "Biceps, lats" },
    { id: "db_curl", name: "DB Curl", eq: ["dumbbells"], m: "Biceps" },
    { id: "cable_curl", name: "Cable Curl", eq: ["cables"], m: "Biceps" },
    { id: "hammer_curl", name: "Hammer Curl", eq: ["dumbbells"], m: "Biceps, forearms" },
    { id: "preacher_curl", name: "Preacher Curl Machine", eq: ["machines"], m: "Biceps (stretch)" },
  ],
  triceps: [
    { id: "cg_bench", name: "Close-Grip Bench Press", eq: ["barbell", "bench"], m: "Triceps, chest" },
    { id: "pushdown", name: "Cable Pushdown", eq: ["cables"], m: "Triceps" },
    { id: "skull", name: "DB Skullcrusher", eq: ["dumbbells", "bench"], m: "Triceps (long head)" },
    { id: "dips", name: "Dips", eq: ["dip"], m: "Triceps, lower chest" },
    { id: "diamond_pu", name: "Diamond Push-Up", eq: [], m: "Triceps, chest" },
    { id: "oh_cable_tri", name: "Overhead Cable Extension", eq: ["cables"], m: "Triceps (long head)" },
  ],
  core: [
    { id: "hang_raise", name: "Hanging Leg Raise", eq: ["pullup"], m: "Abs, hip flexors" },
    { id: "hollow", name: "Hollow Hold", eq: [], timed: true, m: "Abs, deep core" },
    { id: "leg_raise", name: "Lying Leg Raise", eq: [], m: "Abs, hip flexors" },
    { id: "cable_crunch", name: "Cable Crunch", eq: ["cables"], m: "Abs" },
    { id: "plank", name: "Plank", eq: [], timed: true, m: "Abs, deep core" },
  ],
  calves: [
    { id: "calf_machine", name: "Standing Calf Raise (machine)", eq: ["machines"], m: "Calves (gastrocnemius)" },
    { id: "seated_calf", name: "Seated Calf Raise", eq: ["machines"], m: "Calves (soleus)" },
    { id: "db_calf", name: "DB Standing Calf Raise", eq: ["dumbbells"], m: "Calves" },
    { id: "sl_calf", name: "Single-Leg Calf Raise", eq: [], m: "Calves" },
  ],
};

const VARIANT_BY_ID = Object.fromEntries(Object.values(VARIANTS).flat().map((v) => [v.id, v]));
const variantOf = (e) => VARIANT_BY_ID[e.exId] || {};
/* Saved entries keep the name they were logged under; show the current one. */
const nameOf = (e) => variantOf(e).name || e.name;

const SLOT_LABEL = {
  hpush: "Horizontal push", vpush: "Vertical push", vpull: "Vertical pull",
  hpull: "Horizontal pull", squat: "Squat", singleleg: "Single leg",
  hinge: "Hamstrings", sidedelt: "Side delts", reardelt: "Rear delts",
  biceps: "Biceps", triceps: "Triceps", core: "Core", calves: "Calves",
};
const plannedSets = (slot, reentry, light) => (reentry || light ? 2 : MAIN_SLOTS.includes(slot) ? 4 : 3);

/* ============ EFFORT ============
   How hard the set felt, 1 (easy) → 4 (max). Higher = harder.

   Stored as `ef`, deliberately NOT `e`: an earlier build used `e` for reps-in-
   reserve, where a HIGH number meant EASY. Reusing the key would silently
   invert the meaning of any set logged under it. Optional — absent on every
   set logged before this existed, so every reader must treat null as "not
   recorded" and fall back to rep-only logic. */
const EFFORT_OPTS = [
  { v: 1, label: "Easy", hint: "could have done several more" },
  { v: 2, label: "Medium", hint: "comfortable" },
  { v: 3, label: "Hard", hint: "a real fight" },
  { v: 4, label: "Max", hint: "nothing left" },
];
const EFFORT_WORD = { 1: "easy", 2: "medium", 3: "hard", 4: "max" };
const effortSummary = (sets) => {
  const m = hardestEffort(sets);
  return m === null ? "" : ` · felt ${EFFORT_WORD[m]}`;
};
const EFFORT_LETTER = { 1: "E", 2: "M", 3: "H", 4: "X" };
/* In-row chip: tap cycles unset → 1 → 2 → 3 → 4 → unset. Intermediate states
   are harmless — autosave is debounced and planning reads finished sessions. */
const cycleEffort = (cur) => (cur === 4 ? "" : (cur || 0) + 1);

/* ============ SESSION TEMPLATES ============ */
const TEMPLATES = {
  FULL_A: { label: "Full Body A", slots: ["hpush", "hpull", "squat", "hinge", "core"] },
  FULL_B: { label: "Full Body B", slots: ["vpush", "vpull", "singleleg", "hinge", "core"] },
  REENTRY: { label: "Re-Entry Full Body", slots: ["hpush", "hpull", "squat", "core"] },
  UPPER: { label: "Upper Body", slots: ["hpush", "vpull", "vpush", "hpull", "biceps", "triceps"] },
  LOWER: { label: "Lower Body", slots: ["squat", "hinge", "singleleg", "calves", "core"] },
  PUSH: { label: "Push", slots: ["hpush", "vpush", "sidedelt", "triceps", "core"] },
  PULL: { label: "Pull", slots: ["vpull", "hpull", "reardelt", "biceps"] },
  LEGS: { label: "Legs", slots: ["squat", "hinge", "singleleg", "calves", "core"] },
  CARDIO_DAY: { label: "Recovery / Cardio", slots: [] },
};

/* Session-matched warm-ups: movement, not static stretching */
const RAMP_RULE = "Ramp into your first exercise: ~50% weight × 8, then ~75% × 4, then work sets.";
const RAMP_LATER = " Later exercises need at most one light set.";
const COOLDOWN = "Wind-down (optional): 2–3 min easy walk. Stretch only what feels tight, 30s holds. Skipping this costs almost nothing — skipping the warm-up doesn't.";
const WARMUPS = {
  FULL: ["3 min easy bike or incline walk", "Leg swings × 10 each leg", "Arm circles × 10 each way", "10 bodyweight squats", "5 slow push-ups"],
  UPPER: ["3 min easy cardio", "Arm circles × 10 each way", "Wall slides × 8", "8 slow push-ups", "Light row or scap squeezes × 10"],
  PUSH: ["3 min easy cardio", "Arm circles × 10 each way", "Wall slides × 8", "10 slow push-ups"],
  PULL: ["3 min easy cardio", "Dead hang 20s (if bar) or scap squeezes × 10", "Cat-cow × 8", "One very light row set × 12"],
  LOWER: ["3 min easy bike or walk", "Leg swings × 10 each leg", "Hip circles × 8 each way", "10 bodyweight squats", "6 walking lunges per leg"],
  CARDIO_DAY: ["Just start your cardio at an easy pace — the first 3 minutes are the warm-up"],
};
const warmupFor = (type) =>
  WARMUPS[{ FULL_A: "FULL", FULL_B: "FULL", REENTRY: "FULL", UPPER: "UPPER", LOWER: "LOWER", PUSH: "PUSH", PULL: "PULL", LEGS: "LOWER", CARDIO_DAY: "CARDIO_DAY" }[type]] || WARMUPS.FULL;

/* ============ SHARING / INSTALL ============
   The URL is the whole distribution story: no accounts, so every phone that
   opens it gets its own private copy with its own data. Share/clipboard are
   OS affordances, not network calls — the zero-fetch guarantee holds. */
const appUrl = () => location.origin + location.pathname;
const isStandalone = () =>
  (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
  window.navigator.standalone === true;
/* iPadOS 13+ reports as Mac; the touch-point check catches it */
const isIOS = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

/* An accidental Finish is expensive: the partial session is saved as a full
   training day (planning counts it) and the working template resets, wiping
   whatever wasn't logged yet. So Finish is hold-to-confirm: a quick tap only
   teaches the gesture, holding through the fill commits. */
const FINISH_HOLD_MS = 900;

/* ============ DATE HELPERS ============ */
const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const diffDays = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);
const prettyDate = () =>
  new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

/* ============ THE ADAPTIVE BRAIN ============ */

/* ---- Fatigue (strain hygiene, not overtraining detection) ----
   One signal: the share of effort-rated sets at Hard/Max over the trailing
   week. One intervention: a light day — same session type, half the sets.
   Silent unless enough effort has actually been logged, so a user who never
   taps the effort chip gets exactly the pre-fatigue behavior.
   NOTE: counting Hard (3) alongside Max (4) is defensible only because of the
   EFFORT_OPTS anchors ("a real fight" / "nothing left"). Softening those
   anchors silently changes what FATIGUE_HARD_SHARE means. */
const FATIGUE_WINDOW_DAYS = 7;        // same trailing window basePlan already uses
const FATIGUE_MIN_RATED_SETS = 6;     // fewer rated sets → not enough evidence, stay silent
const FATIGUE_MIN_RATED_SESSIONS = 2; // one brutal day is a day, not a trend
const FATIGUE_HARD_SHARE = 2 / 3;     // two of every three rated sets Hard/Max → strain
const LIGHT_COOLDOWN_DAYS = 7;        // at most one automatic light day per rolling week

/* Evidence counts { hard, rated }, or null to stay silent. `past` must already
   be cardio-free (house rule: cardio never influences lifting programming). */
function fatigueCheck(past, today) {
  if (past.some((s) => s.light && diffDays(s.date, today) <= LIGHT_COOLDOWN_DAYS)) return null;
  const rated = [];
  for (const s of past) {
    if (diffDays(s.date, today) > FATIGUE_WINDOW_DAYS) continue;
    for (const e of s.entries || [])
      for (const st of e.sets || [])
        if (st.r && setEffort(st) !== null) rated.push({ ef: setEffort(st), sid: s.id });
  }
  if (rated.length < FATIGUE_MIN_RATED_SETS) return null;
  if (new Set(rated.map((x) => x.sid)).size < FATIGUE_MIN_RATED_SESSIONS) return null;
  const hard = rated.filter((x) => x.ef >= 3).length;
  if (hard / rated.length < FATIGUE_HARD_SHARE) return null;
  return { hard, rated: rated.length };
}

function basePlan(sessions) {
  const today = todayStr();
  /* cardio never influences lifting programming */
  const past = sessions.filter((s) => s.date < today && s.type !== "CARDIO").sort((a, b) => a.date.localeCompare(b.date));
  const last = past[past.length - 1];

  if (!last)
    return { type: "FULL_A", reason: "First logged session — full-body baseline so every muscle gets a data point." };

  const gap = diffDays(last.date, today);
  const freq = past.filter((s) => diffDays(s.date, today) <= 7).length;

  if (gap >= 7)
    return {
      type: "REENTRY", reentry: true,
      reason: `First session in ${gap} days. Lighter full body — 2 sets per lift, leave 2–3 reps in the tank. Normal programming resumes next session.`,
    };

  if (freq >= 5)
    return {
      type: "CARDIO_DAY",
      reason: `${freq} lifting sessions in the last 7 days — impressive, and exactly why today should be easy cardio or rest. Muscle is built between sessions, not during them. Override below if you disagree, but the smart money is on 20–30 easy minutes.`,
    };

  if (freq >= 3) {
    const next = { PUSH: "PULL", PULL: "LEGS", LEGS: "PUSH", UPPER: "LEGS", LOWER: "PUSH" }[last.type] || "PUSH";
    return {
      type: next,
      reason: `${freq} sessions this week — you've earned a split. ${TEMPLATES[next].label} today, so recent muscles recover.`,
    };
  }
  if (freq === 2) {
    const next = last.type === "UPPER" ? "LOWER" : last.type === "LOWER" ? "UPPER" : "UPPER";
    return {
      type: next,
      reason: `2 sessions this week — splitting upper/lower. ${TEMPLATES[next].label} today${gap === 1 ? " while yesterday's work recovers" : ""}.`,
    };
  }
  const next = last.type === "FULL_A" ? "FULL_B" : "FULL_A";
  let reason = `${freq} session this week — full body keeps everything covered.`;
  if (gap === 1) reason += " Back-to-back days: different exercises today, go easy on anything sore.";
  return { type: next, reason };
}

/* basePlan picks the session; fatigue may only make it lighter, never re-type
   it — rotation and same-exercise comparisons stay intact. A throw in the
   fatigue path would white-screen the app (no error boundary), so it fails
   closed to the base plan. */
function planToday(sessions) {
  const base = basePlan(sessions);
  try {
    if (base.reentry || base.type === "CARDIO_DAY") return base; // already easy
    const today = todayStr();
    const past = sessions.filter((s) => s.date < today && s.type !== "CARDIO");
    const fat = fatigueCheck(past, today);
    if (!fat) return base;
    return {
      ...base,
      light: true,
      reason: `${fat.hard} of your last ${fat.rated} logged sets felt Hard or Max — today is a deliberately lighter ${TEMPLATES[base.type].label}: half the sets, stop 2–3 reps short of a fight. One easy day now beats a forced week off later.`,
    };
  } catch (err) {
    console.error("fatigue check failed — using base plan", err);
    return base;
  }
}

/* ============ SMALL PIECES ============ */
function Ring({ done, total }) {
  const pct = total ? Math.min(1, done / total) : 0;
  const r = 20, cx = 24, cy = 24, circ = 2 * Math.PI * r;
  return (
    <svg width="48" height="48" viewBox="0 0 48 48">
      <circle cx={cx} cy={cy} r={r} fill="none" stroke={C.line} strokeWidth="5" />
      <circle cx={cx} cy={cy} r={r} fill="none" stroke={C.green} strokeWidth="5"
        strokeDasharray={circ} strokeDashoffset={circ * (1 - pct)}
        strokeLinecap="round" transform={`rotate(-90 ${cx} ${cy})`}
        style={{ transition: "stroke-dashoffset .4s ease" }} />
      <text x={cx} y={cy + 4} textAnchor="middle" fontSize="12" fontWeight="600" fill={C.ink}>
        {done}
      </text>
    </svg>
  );
}

/* Single-series trend, drawn to the house chart rules: 2px line, ≥8px dots
   with a 2px surface ring, hairline gridlines at the data extremes (their
   values in the left gutter), one direct label on the latest point, text in
   text tokens never the data color. Tapping a point selects it — the touch
   analog of a hover tooltip; the parent renders the readout line. */
function TrendChart({ pts, fmt, selected, onSelect }) {
  const W = 320, H = 150, padL = 40, padR = 14, padT = 18, padB = 20;
  const vals = pts.map((p) => p.v);
  const dLo = Math.min(...vals), dHi = Math.max(...vals);
  const span = dHi - dLo || Math.max(1, dHi * 0.1);
  const lo = dLo - span * 0.15, hi = dHi + span * 0.15;
  const plotW = W - padL - padR;
  const x = (i) => (pts.length === 1 ? padL + plotW / 2 : padL + (i * plotW) / (pts.length - 1));
  const y = (v) => padT + (1 - (v - lo) / (hi - lo)) * (H - padT - padB);
  const path = pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");
  const lastIdx = pts.length - 1;
  const step = pts.length > 1 ? plotW / (pts.length - 1) : plotW;
  const labelX = Math.min(Math.max(x(lastIdx), padL + 16), W - padR - 2);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block" }}>
      {[dHi, ...(dLo !== dHi ? [dLo] : [])].map((v) => (
        <g key={v}>
          <line x1={padL} x2={W - padR} y1={y(v)} y2={y(v)} stroke={C.line} strokeWidth="1" />
          <text x={padL - 6} y={y(v) + 3.5} textAnchor="end" fontSize="10" fill={C.sub}>{v}</text>
        </g>
      ))}
      {pts.length > 1 && <path d={path} fill="none" stroke={C.greenDark} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />}
      {pts.map((p, i) => (
        <circle key={i} cx={x(i)} cy={y(p.v)} r={i === selected ? 6 : 4.5} fill={C.greenDark} stroke={C.card} strokeWidth="2" />
      ))}
      <text x={labelX} y={y(pts[lastIdx].v) - 10} textAnchor={x(lastIdx) > W - padR - 30 ? "end" : "middle"}
        fontSize="11" fontWeight="600" fill={C.ink}>{fmt(pts[lastIdx].v)}</text>
      <text x={padL} y={H - 4} fontSize="10" fill={C.sub}>{pts[0].date.slice(5)}</text>
      {pts.length > 1 && <text x={W - padR} y={H - 4} textAnchor="end" fontSize="10" fill={C.sub}>{pts[lastIdx].date.slice(5)}</text>}
      {pts.map((p, i) => (
        <rect key={"h" + i} x={Math.max(padL - 8, x(i) - step / 2)} y="0" width={step} height={H}
          fill="transparent" onClick={() => onSelect(i)} style={{ cursor: "pointer" }} />
      ))}
    </svg>
  );
}

/* A filled cog (SF-Symbols-style). The first cut was a circle with radiating
   spokes — it read as a sun, i.e. a theme toggle, which this app pointedly
   does not have (appearance follows the system). Generated as a real gear
   outline (8 teeth, arc gaps) with the hub punched out via evenodd. */
function GearIcon({ color }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <path fill={color} fillRule="evenodd" d="M10.22 4.3L10.52 1.5A10.6 10.6 0 0 1 13.48 1.5L13.78 4.3A7.9 7.9 0 0 1 16.19 5.3L18.38 3.53A10.6 10.6 0 0 1 20.47 5.62L18.7 7.81A7.9 7.9 0 0 1 19.7 10.22L22.5 10.52A10.6 10.6 0 0 1 22.5 13.48L19.7 13.78A7.9 7.9 0 0 1 18.7 16.19L20.47 18.38A10.6 10.6 0 0 1 18.38 20.47L16.19 18.7A7.9 7.9 0 0 1 13.78 19.7L13.48 22.5A10.6 10.6 0 0 1 10.52 22.5L10.22 19.7A7.9 7.9 0 0 1 7.81 18.7L5.62 20.47A10.6 10.6 0 0 1 3.53 18.38L5.3 16.19A7.9 7.9 0 0 1 4.3 13.78L1.5 13.48A10.6 10.6 0 0 1 1.5 10.52L4.3 10.22A7.9 7.9 0 0 1 5.3 7.81L3.53 5.62A10.6 10.6 0 0 1 5.62 3.53L7.81 5.3A7.9 7.9 0 0 1 10.22 4.3ZM15.6 12A3.6 3.6 0 1 0 8.4 12A3.6 3.6 0 1 0 15.6 12Z" />
    </svg>
  );
}

/* ============ COMPONENT ============ */
export default function AdaptTrainer() {
  const [loaded, setLoaded] = useState(false);
  const [sessions, setSessions] = useState([]);
  /* `barbell` was added later: stored equipment objects without the key read
     as off, which is the old behavior — additive-safe, no migration needed */
  const [equipment, setEquipment] = useState({ barbell: false, machines: true, cables: true, dumbbells: true, bench: true, dip: false, pullup: false });
  const [units, setUnits] = useState("lb");
  const [bw, setBw] = useState("");
  const [view, setView] = useState("today");
  const [entries, setEntries] = useState(null);
  const [overrideType, setOverrideType] = useState(null);
  const [showPicker, setShowPicker] = useState(false);
  const [expanded, setExpanded] = useState(0);
  const [savedFlash, setSavedFlash] = useState(false);
  const [restEnd, setRestEnd] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [draft, setDraft] = useState(null);
  const [storageOk, setStorageOk] = useState(null);
  const [saveError, setSaveError] = useState(false);
  const [backupText, setBackupText] = useState("");
  const [importText, setImportText] = useState("");
  const [importMsg, setImportMsg] = useState("");
  const [installHint, setInstallHint] = useState(false);
  const [shareMsg, setShareMsg] = useState("");
  const [restDone, setRestDone] = useState(false);
  const [newBests, setNewBests] = useState([]);
  const [backupNudge, setBackupNudge] = useState(false);
  const [welcomeDismissed, setWelcomeDismissed] = useState(false);

  /* live dark-mode switching: C is module-level, so one reassignment plus a
     re-render restyles everything — Ring and TrendChart included */
  const [, setThemeTick] = useState(0);
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => { C = PALETTES[mq.matches ? "dark" : "light"]; setThemeTick((t) => t + 1); };
    if (mq.addEventListener) { mq.addEventListener("change", onChange); return () => mq.removeEventListener("change", onChange); }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  /* rest timer */
  useEffect(() => {
    if (!restEnd) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [restEnd]);
  const restLeft = restEnd ? Math.max(0, Math.ceil((restEnd - now) / 1000)) : 0;
  /* At 0:00 the button used to snap straight back to "Rest 2:00" — a glance
     couldn't tell "done" from "never started". Flash a done state instead. */
  useEffect(() => { if (restEnd && restLeft === 0) { setRestEnd(null); setRestDone(true); } }, [restLeft, restEnd]);
  useEffect(() => {
    if (!restDone) return;
    const t = setTimeout(() => setRestDone(false), 6000);
    return () => clearTimeout(t);
  }, [restDone]);
  const fmtRest = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

  /* persistence */
  useEffect(() => {
    (async () => {
      /* hoisted: the backup-nudge check below needs it after this try/catch */
      let savedSessions = [];
      try {
        const r = await window.storage.get("adapt:v1");
        if (r && r.value) {
          const d = JSON.parse(r.value);
          savedSessions = d.sessions || [];
          setSessions(savedSessions);
          if (d.equipment) setEquipment(d.equipment);
          if (d.units) setUnits(d.units);
          if (d.bw) setBw(d.bw);
        }
      } catch (e) { /* first run */ }
      /* Not nested above: on a first workout adapt:v1 doesn't exist yet and its
         get() throws, which used to skip the draft and lose that session. */
      try {
        const dr = await window.storage.get("adapt:draft");
        if (dr && dr.value) {
          const d2 = JSON.parse(dr.value);
          if (d2.date === todayStr() && d2.entries && d2.entries.length) {
            setDraft(d2);
            const planned = planToday(savedSessions);
            if (d2.type && d2.type !== planned.type) setOverrideType(d2.type);
          }
        }
      } catch (e) { /* no draft */ }
      /* self-test: prove storage actually persists in this view */
      try {
        const stamp = String(Date.now());
        await window.storage.set("adapt:ping", stamp);
        const back = await window.storage.get("adapt:ping");
        setStorageOk(!!(back && back.value === stamp));
      } catch (e) { setStorageOk(false); }
      /* running in a browser tab (not installed): nudge toward Home Screen,
         unless dismissed before — get() throws when the key is absent */
      try {
        await window.storage.get("adapt:hideInstallHint");
      } catch (e) {
        if (!isStandalone()) setInstallHint(true);
      }
      /* welcome card: auto-retires at the first session, but it can also be
         dismissed by hand — the same text lives in Settings permanently */
      try {
        await window.storage.get("adapt:hideWelcome");
        setWelcomeDismissed(true);
      } catch (e) { /* not dismissed */ }
      /* backup nudge: the export is the only recovery path, so once there is
         something to lose (8+ lifting sessions), remind until exported —
         snoozed 14 days on dismiss, 21 days after an export */
      try {
        if (savedSessions.filter((s) => s.type !== "CARDIO").length >= 8) {
          let meta = {};
          try { const m = await window.storage.get("adapt:backupMeta"); meta = JSON.parse(m.value) || {}; } catch (e) { /* never exported */ }
          const stale = (d, days) => !d || diffDays(d, todayStr()) > days;
          if (stale(meta.exportedAt, 21) && stale(meta.dismissedAt, 14)) setBackupNudge(true);
        }
      } catch (e) { /* the nudge is best-effort */ }
      setLoaded(true);
    })();
  }, []);
  const persist = async (s, eq, u, b) => {
    try {
      const res = await window.storage.set("adapt:v1", JSON.stringify({ sessions: s, equipment: eq, units: u, bw: b }));
      setSaveError(!res);
      return !!res;
    } catch (e) { setSaveError(true); return false; }
  };

  /* plan + working session */
  /* iOS keeps an installed app suspended overnight, so "today" can change
     without a reload. */
  const [day, setDay] = useState(todayStr);
  useEffect(() => {
    const check = () => setDay(todayStr());
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => { document.removeEventListener("visibilitychange", check); window.removeEventListener("focus", check); };
  }, []);
  useEffect(() => { setNewBests([]); }, [day]);
  const plan = useMemo(() => planToday(sessions), [sessions, day]);
  const activeType = overrideType || plan.type;
  const reentry = !overrideType && plan.reentry;
  const light = !overrideType && !!plan.light;
  const activeEq = Object.keys(equipment).filter((k) => equipment[k]);
  const avail = (v) => v.eq.every((t) => activeEq.includes(t));

  const [finishCount, setFinishCount] = useState(0);
  const builtFor = useRef(0);
  useEffect(() => {
    if (!loaded) return;
    /* Only Finish clears logged work. Any other rebuild (equipment, session
       type, a deleted or restored history) carries exercises with sets over. */
    const kept = builtFor.current === finishCount && entries ? entries.filter((e) => e.sets.some((s) => s.r)) : [];
    builtFor.current = finishCount;
    if (draft && draft.date === todayStr() && draft.type === activeType) {
      setEntries(draft.entries);
      setDraft(null);
      setExpanded(0);
      return;
    }
    const tpl = TEMPLATES[activeType];
    const fresh = tpl.slots.map((slot) => {
      const v = VARIANTS[slot].find(avail) || VARIANTS[slot].find((x) => x.eq.length === 0);
      return v ? { slot, exId: v.id, name: v.name, planned: plannedSets(slot, reentry, light), sets: [] } : null;
    }).filter(Boolean);
    setEntries([
      ...fresh.map((f) => { const k = kept.find((e) => e.slot === f.slot); return k ? { ...k, planned: f.planned } : f; }),
      ...kept.filter((k) => !fresh.some((f) => f.slot === k.slot)),
    ]);
    setExpanded(0);
    setSwapOpen(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    /* Lifting-session count, NOT sessions.length: cardio can never change the
       plan, so logging it must not rebuild the template. */
  }, [loaded, activeType, JSON.stringify(equipment), sessions.filter((s) => s.type !== "CARDIO").length, finishCount, day]);

  /* autosave in-progress sets so a mid-workout reload loses nothing */
  useEffect(() => {
    if (!loaded || !entries) return;
    const t = setTimeout(() => {
      if (!entries.some((e) => e.sets.length)) {
        /* After a failed save the draft is the only copy of that session. */
        if (!saveError) window.storage.delete("adapt:draft").catch(() => {});
        return;
      }
      window.storage
        .set("adapt:draft", JSON.stringify({ date: todayStr(), type: activeType, entries }))
        .catch(() => {});
    }, 1200);
    return () => clearTimeout(t);
  }, [entries, loaded, activeType, saveError]);

  const lastPerf = (exId) => {
    /* Prefer the last non-light session: a deliberate light day would read as
       a regression and drag the next target down. Light-only history still
       counts if it's all an exercise has. */
    let lightHit = null;
    for (let i = sessions.length - 1; i >= 0; i--) {
      const e = (sessions[i].entries || []).find((x) => x.exId === exId && x.sets.length);
      if (!e) continue;
      if (!sessions[i].light) return { date: sessions[i].date, sets: e.sets };
      if (!lightHit) lightHit = { date: sessions[i].date, sets: e.sets };
    }
    return lightHit;
  };

  /* Swap used to blind-cycle variants; now it opens an inline picker with
     muscles worked, so choosing is informed. Same semantics as before:
     switching resets the exercise's logged sets (they belong to the exId). */
  const [swapOpen, setSwapOpen] = useState(null);
  const pickVariant = (idx, v) => {
    setSwapOpen(null);
    setEntries((prev) => {
      const cur = prev[idx];
      if (cur.exId === v.id) return prev;
      const cp = [...prev];
      cp[idx] = { ...cur, exId: v.id, name: v.name, sets: [] };
      return cp;
    });
  };
  const addSet = (idx) =>
    setEntries((p) => {
      const c = [...p];
      const e = c[idx];
      const prev = e.sets[e.sets.length - 1];
      const perf = lastPerf(e.exId);
      const target = nextTarget(perf, e.slot, units, light, variantOf(e));
      const seedW = prev ? prev.w : target && target.load ? String(target.load) : "";
      c[idx] = { ...e, sets: [...e.sets, { w: seedW, r: "" }] };
      return c;
    });
  const setVal = (idx, si, f, val) =>
    setEntries((p) => { const c = [...p]; const sets = [...c[idx].sets]; sets[si] = { ...sets[si], [f]: val }; c[idx] = { ...c[idx], sets }; return c; });
  const delSet = (idx, si) =>
    setEntries((p) => { const c = [...p]; c[idx] = { ...c[idx], sets: c[idx].sets.filter((_, j) => j !== si) }; return c; });

  /* The weight in play: what's typed for today beats what was suggested. */
  const workingLoad = (e, target) => {
    const typed = [...e.sets].reverse().map((s) => num(s.w)).find((w) => w > 0);
    return typed || (target && target.load) || null;
  };
  const first = entries && entries[0];
  const ramp = first && rampSteps(
    workingLoad({ sets: first.sets.slice(0, 1) }, nextTarget(lastPerf(first.exId), first.slot, units, light, variantOf(first))),
    units, variantOf(first));
  const rampText = ramp
    ? `${nameOf(first)}: ${ramp.map((s) => `${s.w} ${units} × ${s.r}`).join(", then ")}, then work sets.`
    : RAMP_RULE;

  const loggedSets = entries ? entries.reduce((n, e) => n + e.sets.filter((s) => s.r).length, 0) : 0;
  const totalPlanned = entries ? entries.reduce((n, e) => n + e.planned, 0) : 0;
  const doneToday = sessions.some((s) => s.date === todayStr() && s.type !== "CARDIO");

  /* cardio quick-log */
  const [cardioOpen, setCardioOpen] = useState(false);
  const [warmOpen, setWarmOpen] = useState(false);
  const [cardioType, setCardioType] = useState("Incline walk");
  const [cardioMin, setCardioMin] = useState("");
  const [cardioMsg, setCardioMsg] = useState(false);
  const logCardio = async () => {
    const m = parseInt(cardioMin, 10);
    if (!m) return;
    const rec = { id: Date.now(), date: todayStr(), type: "CARDIO", entries: [{ exId: "cardio", name: cardioType, minutes: m, sets: [] }] };
    const next = [...sessions, rec].sort((a, b) => a.date.localeCompare(b.date));
    setSessions(next);
    await persist(next, equipment, units, bw);
    setCardioMin("");
    setCardioOpen(false);
    setCardioMsg(true);
    setTimeout(() => setCardioMsg(false), 2500);
  };

  /* all-time top weight (and top reps) for an exercise across saved history */
  const bestSoFar = (exId) => {
    let w = 0, r = 0, minW = Infinity;
    for (const s of sessions) {
      if (s.type === "CARDIO") continue;
      for (const e of s.entries || []) {
        if (e.exId !== exId) continue;
        for (const st of e.sets || []) {
          if (!st.r) continue;
          const sw = num(st.w) || 0, sr = parseInt(st.r, 10) || 0;
          if (sw > w) w = sw;
          if (sw > 0 && sw < minW) minW = sw;
          if (sr > r) r = sr;
        }
      }
    }
    return { w, r, minW };
  };

  const finish = async () => {
    const clean = entries.map((e) => ({ slot: e.slot, exId: e.exId, name: e.name, sets: e.sets.filter((s) => s.r) })).filter((e) => e.sets.length);
    if (!clean.length) return;
    /* New-best check against history BEFORE this session is appended. A first
       log of an exercise is the baseline, never a PR; weight beats count only
       against prior weighted work, rep bests only for bodyweight-only moves. */
    const bests = [];
    for (const e of clean) {
      const prev = bestSoFar(e.exId);
      const v = variantOf(e);
      let topW = 0, topR = 0, minW = Infinity;
      for (const st of e.sets) {
        const w = num(st.w) || 0, r = parseInt(st.r, 10) || 0;
        if (w > topW) topW = w;
        if (w > 0 && w < minW) minW = w;
        if (r > topR) topR = r;
      }
      if (v.assist) {
        if (minW < prev.minW && prev.minW < Infinity) bests.push({ name: nameOf(e), text: `${minW} ${units} assistance — was ${prev.minW}` });
      } else if (v.timed) {
        if (prev.r > 0 && topR > prev.r) bests.push({ name: nameOf(e), text: `${topR}s hold — was ${prev.r}s` });
      } else if (prev.w > 0 && topW > prev.w) bests.push({ name: nameOf(e), text: `${topW} ${units} — was ${prev.w}` });
      else if (prev.w === 0 && topW === 0 && prev.r > 0 && topR > prev.r) bests.push({ name: nameOf(e), text: `${topR} reps — was ${prev.r}` });
    }
    setNewBests(bests);
    const rec = { id: Date.now(), date: todayStr(), type: activeType, ...(light ? { light: true } : {}), entries: clean };
    const next = [...sessions, rec].sort((a, b) => a.date.localeCompare(b.date));
    setSessions(next);
    setFinishCount((n) => n + 1);
    setOverrideType(null);
    if (!(await persist(next, equipment, units, bw))) return;
    try { await window.storage.delete("adapt:draft"); } catch (e) { /* nothing to clear */ }
    setSavedFlash(true);
    setTimeout(() => setSavedFlash(false), 2500);
  };

  /* hold-to-finish: pointer (or Enter/Space) down starts the fill, releasing
     early cancels and flashes a "hold to finish" hint so the gesture teaches
     itself. The timeout firing is the commit. */
  const holdTimer = useRef(null);
  const [holdingFinish, setHoldingFinish] = useState(false);
  const [finishHint, setFinishHint] = useState(false);
  const startFinishHold = () => {
    if (!loggedSets || holdTimer.current) return;
    setFinishHint(false);
    setHoldingFinish(true);
    holdTimer.current = setTimeout(() => {
      holdTimer.current = null;
      setHoldingFinish(false);
      finish();
    }, FINISH_HOLD_MS);
  };
  const cancelFinishHold = (early) => {
    if (holdTimer.current) {
      clearTimeout(holdTimer.current);
      holdTimer.current = null;
      if (early) setFinishHint(true);
    }
    setHoldingFinish(false);
  };
  useEffect(() => {
    if (!finishHint) return;
    const t = setTimeout(() => setFinishHint(false), 1600);
    return () => clearTimeout(t);
  }, [finishHint]);

  const [confirmDelete, setConfirmDelete] = useState(null);
  useEffect(() => {
    if (confirmDelete === null) return;
    const t = setTimeout(() => setConfirmDelete(null), 3000);
    return () => clearTimeout(t);
  }, [confirmDelete]);
  const deleteSession = async (id) => {
    setConfirmDelete(null);
    const next = sessions.filter((s) => s.id !== id);
    setSessions(next);
    await persist(next, equipment, units, bw);
  };
  const toggleEq = async (k) => {
    const eq = { ...equipment, [k]: !equipment[k] };
    setEquipment(eq);
    await persist(sessions, eq, units, bw);
  };
  const toggleUnits = async () => {
    const u = units === "lb" ? "kg" : "lb";
    setUnits(u);
    await persist(sessions, equipment, u, bw);
  };
  const changeBw = async (v) => {
    setBw(v);
    await persist(sessions, equipment, units, v);
  };

  const bwNum = parseFloat(bw);
  const proteinG = bwNum ? Math.round(units === "lb" ? bwNum * 0.8 : bwNum * 1.8) : null;
  const calsMaint = bwNum ? Math.round(units === "lb" ? bwNum * 15 : bwNum * 33) : null;
  const freq7 = sessions.filter((s) => diffDays(s.date, todayStr()) <= 7 && s.date <= todayStr() && s.type !== "CARDIO").length;

  /* ---- Progress tab: all-time stats + per-exercise trend (read-only over history) ---- */
  const allStats = useMemo(() => {
    let liftCount = 0, setCount = 0, volume = 0, cardioMin = 0;
    const eff = { 1: 0, 2: 0, 3: 0, 4: 0 };
    for (const s of sessions) {
      if (s.type === "CARDIO") {
        for (const e of s.entries || []) cardioMin += parseInt(e.minutes, 10) || 0;
        continue;
      }
      liftCount++;
      for (const e of s.entries || [])
        for (const st of e.sets || []) {
          if (!st.r) continue;
          setCount++;
          const w = num(st.w), r = parseInt(st.r, 10) || 0;
          if (w > 0 && !variantOf(e).timed && !variantOf(e).assist) volume += w * r;
          const ef = setEffort(st);
          if (ef) eff[ef]++;
        }
    }
    return { liftCount, setCount, volume: Math.round(volume), cardioMin, eff, rated: eff[1] + eff[2] + eff[3] + eff[4] };
  }, [sessions]);
  const exHistory = useMemo(() => {
    const map = new Map();
    for (const s of sessions) {
      if (s.type === "CARDIO") continue;
      for (const e of s.entries || []) {
        const sets = (e.sets || []).filter((st) => st.r);
        if (!sets.length) continue;
        let topW = 0, repsAtTop = 0, topR = 0, minW = Infinity, repsAtMin = 0;
        for (const st of sets) {
          const w = num(st.w) || 0, r = parseInt(st.r, 10) || 0;
          if (w > topW) { topW = w; repsAtTop = r; }
          if (w > 0 && w < minW) { minW = w; repsAtMin = r; }
          if (r > topR) topR = r;
        }
        if (!map.has(e.exId)) map.set(e.exId, { id: e.exId, name: nameOf(e), points: [] });
        const rec = map.get(e.exId);
        rec.points.push({ date: s.date, topW, repsAtTop, topR, minW: minW < Infinity ? minW : 0, repsAtMin, e1: bestE1RM(sets, variantOf(e)), ef: hardestEffort(sets), light: !!s.light });
      }
    }
    return [...map.values()].sort((a, b) => b.points.length - a.points.length);
  }, [sessions]);
  const [progressEx, setProgressEx] = useState(null);
  const [chartPt, setChartPt] = useState(null);
  const [showE1, setShowE1] = useState(false);
  useEffect(() => {
    if (loaded && activeType === "CARDIO_DAY") setCardioOpen(true);
  }, [activeType, loaded]);

  useEffect(() => { if (view !== "today") setNewBests([]); }, [view]);

  /* backup bookkeeping — one optional key, readers tolerate its absence */
  const saveBackupMeta = (patch) => {
    (async () => {
      let meta = {};
      try { const m = await window.storage.get("adapt:backupMeta"); meta = JSON.parse(m.value) || {}; } catch (e) { /* none yet */ }
      try { await window.storage.set("adapt:backupMeta", JSON.stringify({ ...meta, ...patch })); } catch (e) { /* best-effort */ }
    })();
  };

  const dismissInstallHint = () => {
    setInstallHint(false);
    window.storage.set("adapt:hideInstallHint", "1").catch(() => {});
  };
  const dismissWelcome = () => {
    setWelcomeDismissed(true);
    window.storage.set("adapt:hideWelcome", "1").catch(() => {});
  };
  const shareApp = async () => {
    const url = appUrl();
    try {
      if (navigator.share) {
        await navigator.share({ title: "Adapt Trainer", text: "A workout app that plans each session for you — free, no account, works offline.", url });
        return;
      }
      throw new Error("no web share");
    } catch (e) {
      if (e && e.name === "AbortError") return; // user closed the share sheet
      try {
        await navigator.clipboard.writeText(url);
        setShareMsg("Link copied ✓");
      } catch (e2) {
        setShareMsg("Copy the address-bar link instead");
      }
      setTimeout(() => setShareMsg(""), 2500);
    }
  };

  const exportData = () => {
    setBackupText(JSON.stringify({ sessions, equipment, units, bw }));
    setBackupNudge(false);
    saveBackupMeta({ exportedAt: todayStr() });
  };
  const importData = async () => {
    try {
      const d = JSON.parse(importText);
      const valid = (x) => x && typeof x.date === "string" && typeof x.type === "string" &&
        Array.isArray(x.entries) && x.entries.every((e) => e && Array.isArray(e.sets) && e.sets.every(Boolean));
      if (!Array.isArray(d.sessions) || !d.sessions.every(valid)) throw new Error("not a backup");
      setSessions(d.sessions);
      if (d.equipment) setEquipment(d.equipment);
      if (d.units) setUnits(d.units);
      if (d.bw) setBw(d.bw);
      await persist(d.sessions, d.equipment || equipment, d.units || units, d.bw || bw);
      setImportMsg(`Restored ${d.sessions.length} session${d.sessions.length === 1 ? "" : "s"} ✓`);
      setImportText("");
    } catch (e) { setImportMsg("Couldn't read that — paste the exact exported text."); }
  };

  if (!loaded)
    return <div style={{ ...font, background: C.bg, minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", color: C.sub }}>Loading…</div>;

  const inputStyle = { padding: "9px 10px", borderRadius: 10, border: `1px solid ${C.line}`, fontSize: 16, background: C.fill, color: C.ink, width: 76, textAlign: "center", ...font };

  return (
    <div style={{ ...font, background: C.bg, minHeight: "100vh", color: C.ink, WebkitFontSmoothing: "antialiased" }}>
      <style>{`
        :root { color-scheme: light dark; }
        input:focus { outline: 2px solid ${C.green}; outline-offset: 1px; border-color: transparent; }
        button { cursor: pointer; font-family: inherit; }
        @media (prefers-reduced-motion: reduce) { * { transition: none !important; } }
      `}</style>

      <main style={{ maxWidth: 560, margin: "0 auto", padding: "20px 16px calc(110px + env(safe-area-inset-bottom))" }}>

        {/* header */}
        <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
          <div>
            <div style={{ fontSize: 13, color: C.sub, fontWeight: 500 }}>{prettyDate()}</div>
            <h1 style={{ fontSize: 30, fontWeight: 700, margin: "2px 0 0", letterSpacing: "-0.02em" }}>
              {view === "today" ? "Today" : view === "progress" ? "Progress" : view === "settings" ? "Settings" : "History"}
            </h1>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <button onClick={() => setView(view === "settings" ? "today" : "settings")} aria-label="Settings"
              style={{ width: 40, height: 40, borderRadius: 999, border: "none", background: view === "settings" ? C.fill : "transparent", display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}>
              <GearIcon color={view === "settings" ? C.blue : C.sub} />
            </button>
            {view === "today" && <Ring done={loggedSets} total={totalPlanned} />}
          </div>
        </header>

        {/* tabs */}
        <div style={{ display: "flex", background: C.line, borderRadius: 10, padding: 2, marginBottom: 16 }}>
          {[["today", "Today"], ["progress", "Progress"], ["history", "History"]].map(([t, label]) => (
            <button key={t} onClick={() => setView(t)}
              style={{ flex: 1, padding: "7px 0", borderRadius: 8, border: "none", fontSize: 14, fontWeight: 600, background: view === t ? C.card : "transparent", color: view === t ? C.ink : C.sub, boxShadow: view === t ? shadow : "none", transition: "all .15s" }}>
              {label}
            </button>
          ))}
        </div>

        {(storageOk === false || saveError) && (
          <div style={{ background: C.errBg, border: `1px solid ${C.errBorder}`, color: C.errText, borderRadius: 12, padding: "10px 14px", fontSize: 13, lineHeight: 1.4, marginBottom: 14 }}>
            <strong>Saving isn't working in this view.</strong> Your log won't survive closing the app from here. Open Edit → Backup and copy your data out before leaving.
          </div>
        )}

        {view === "today" && entries && (
          <>
            {/* install nudge — browser-tab visitors only. On iOS the browser and
                the installed app keep SEPARATE storage, so installing before
                logging is the difference between keeping and losing history. */}
            {installHint && (
              <section style={{ background: C.card, borderRadius: 16, boxShadow: shadow, padding: "12px 14px 12px 18px", marginBottom: 12, display: "flex", gap: 8, alignItems: "flex-start" }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>Put it on your Home Screen</div>
                  <p style={{ fontSize: 13, color: C.sub, lineHeight: 1.5, margin: "3px 0 0" }}>
                    {isIOS() ? (
                      <>In <strong style={{ color: C.ink }}>Safari</strong>: Share → <strong style={{ color: C.ink }}>Add to Home Screen</strong> (other iPhone browsers can't). It opens full-screen, works offline — and install <em>before</em> logging: the browser and the installed app keep separate data.</>
                    ) : (
                      <>In Chrome: menu ⋮ → <strong style={{ color: C.ink }}>Add to Home screen</strong> / Install. It opens full-screen and works offline.</>
                    )}
                  </p>
                </div>
                <button onClick={dismissInstallHint} aria-label="dismiss install hint"
                  style={{ background: "transparent", border: "none", color: C.sub, fontSize: 15, padding: "4px 6px", flexShrink: 0 }}>✕</button>
              </section>
            )}

            {/* first-run welcome — auto-retires at the first saved session,
                dismissible by hand, and recessed permanently in Settings */}
            {!sessions.length && !welcomeDismissed && (
              <section style={{ background: C.card, borderRadius: 16, boxShadow: shadow, padding: "14px 14px 14px 18px", marginBottom: 12, display: "flex", gap: 8, alignItems: "flex-start" }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 4 }}>Welcome 👋</div>
                  <p style={{ fontSize: 13.5, color: C.sub, lineHeight: 1.55, margin: 0 }}>
                    Adapt Trainer plans each workout from what you actually did over the last 7 days — no program to pick.
                    Tap the <strong style={{ color: C.ink }}>gear</strong> up top to set what equipment you have, log your
                    sets, and after each set tap the <strong style={{ color: C.ink }}>effort</strong> chip (Easy → Max) so
                    the weights adjust themselves. Everything stays on this device — nothing is uploaded, ever.
                  </p>
                </div>
                <button onClick={dismissWelcome} aria-label="dismiss welcome"
                  style={{ background: "transparent", border: "none", color: C.sub, fontSize: 15, padding: "4px 6px", flexShrink: 0 }}>✕</button>
              </section>
            )}

            {/* post-finish celebration — ephemeral, clears on leaving Today */}
            {newBests.length > 0 && (
              <section style={{ background: C.tintBg, borderRadius: 16, boxShadow: shadow, padding: "12px 16px", marginBottom: 12 }}>
                <div style={{ fontSize: 14, fontWeight: 600, color: C.greenDark, marginBottom: 2 }}>
                  New best{newBests.length === 1 ? "" : "s"} 🎉
                </div>
                {newBests.map((b) => (
                  <div key={b.name} style={{ fontSize: 13, color: C.ink, lineHeight: 1.6 }}>
                    <strong>{b.name}</strong> · {b.text}
                  </div>
                ))}
              </section>
            )}

            {/* backup nudge — there is no server copy, the export is the backup */}
            {backupNudge && (
              <section style={{ background: C.card, borderRadius: 16, boxShadow: shadow, padding: "12px 14px 12px 18px", marginBottom: 12, display: "flex", gap: 8, alignItems: "flex-start" }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>Back up your log</div>
                  <p style={{ fontSize: 13, color: C.sub, lineHeight: 1.5, margin: "3px 0 8px" }}>
                    Your {allStats.liftCount} sessions live only on this phone — there is no cloud copy.
                    Copy the export somewhere safe (Notes, a message to yourself); it takes under a minute.
                  </p>
                  <button onClick={() => { setView("settings"); exportData(); }}
                    style={{ padding: "8px 14px", borderRadius: 10, border: "none", background: C.fill, color: C.blue, fontWeight: 600, fontSize: 14 }}>
                    Export now
                  </button>
                </div>
                <button onClick={() => { setBackupNudge(false); saveBackupMeta({ dismissedAt: todayStr() }); }} aria-label="dismiss backup reminder"
                  style={{ background: "transparent", border: "none", color: C.sub, fontSize: 15, padding: "4px 6px", flexShrink: 0 }}>✕</button>
              </section>
            )}

            {/* session card */}
            <section style={{ background: C.card, borderRadius: 16, boxShadow: shadow, padding: "16px 18px", marginBottom: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: "-0.01em" }}>
                  {TEMPLATES[activeType].label}
                </div>
                <button onClick={() => setShowPicker(!showPicker)}
                  style={{ background: "transparent", border: "none", color: C.blue, fontSize: 14, fontWeight: 500, padding: 0 }}>
                  {showPicker ? "Done" : "Change"}
                </button>
              </div>
              <p style={{ fontSize: 14, color: C.sub, lineHeight: 1.45, margin: "6px 0 0" }}>
                {overrideType ? "Manual override — adaptive planning resumes next session." : plan.reason}
              </p>
              {showPicker && (
                <>
                  <select value={activeType}
                    onChange={(e) => { setOverrideType(e.target.value === plan.type ? null : e.target.value); setShowPicker(false); }}
                    style={{ ...font, marginTop: 10, width: "100%", padding: "9px 10px", borderRadius: 10, border: `1px solid ${C.line}`, background: C.fill, color: C.ink, fontSize: 15 }}>
                    {Object.keys(TEMPLATES).map((k) => (
                      <option key={k} value={k}>{k === plan.type ? `${TEMPLATES[k].label} (recommended)` : TEMPLATES[k].label}</option>
                    ))}
                  </select>
                  <div style={{ marginTop: 10, fontSize: 12.5, color: C.sub, lineHeight: 1.55, background: C.fill, borderRadius: 10, padding: "10px 12px" }}>
                    <strong style={{ color: C.ink }}>What these mean:</strong> they're the same training, sliced by how often you show up.
                    {" "}<strong style={{ color: C.ink }}>Full Body</strong> = everything each visit (best 1–3 days/wk).
                    {" "}<strong style={{ color: C.ink }}>Upper/Lower</strong> = halves, so each half recovers (4 days/wk).
                    {" "}<strong style={{ color: C.ink }}>Push</strong> = chest, shoulders, triceps · <strong style={{ color: C.ink }}>Pull</strong> = back, biceps · <strong style={{ color: C.ink }}>Legs</strong> = legs — thirds for 5–6 days/wk.
                    {" "}The app picks based on your last 7 days, so the recommendation is usually right.
                  </div>
                </>
              )}
              {doneToday && (
                <p style={{ fontSize: 13, color: C.greenDark, margin: "8px 0 0" }}>
                  ✓ Already logged today — anything below counts as a second session.
                </p>
              )}
            </section>

            {/* warm-up card */}
            <section style={{ background: C.card, borderRadius: 16, boxShadow: shadow, marginBottom: 10, overflow: "hidden" }}>
              <button onClick={() => setWarmOpen(!warmOpen)}
                style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "14px 18px", background: "transparent", border: "none", textAlign: "left" }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 12, color: C.sub, fontWeight: 500 }}>~5 min before you lift</div>
                  <div style={{ fontSize: 17, fontWeight: 600 }}>Warm-up</div>
                </div>
                <div style={{ fontSize: 14, fontWeight: 600, color: C.sub }}>{warmOpen ? "▾" : "▸"}</div>
              </button>
              {warmOpen && (
                <div style={{ padding: "0 18px 16px" }}>
                  {warmupFor(activeType).map((w, i) => (
                    <div key={i} style={{ fontSize: 14, lineHeight: 1.4, padding: "5px 0", borderBottom: i < warmupFor(activeType).length - 1 ? `1px solid ${C.line}` : "none" }}>
                      {w}
                    </div>
                  ))}
                  {activeType !== "CARDIO_DAY" && (
                    <>
                      <p style={{ fontSize: 13, color: C.greenDark, background: C.tintBg, borderRadius: 8, padding: "8px 10px", margin: "10px 0 0", lineHeight: 1.45 }}>{rampText}{RAMP_LATER}</p>
                      <p style={{ fontSize: 12, color: C.sub, margin: "8px 0 0", lineHeight: 1.45 }}>{COOLDOWN}</p>
                    </>
                  )}
                </div>
              )}
            </section>

            {/* exercise list — accordion */}
            {activeType === "CARDIO_DAY" && (
              <section style={{ background: C.card, borderRadius: 16, boxShadow: shadow, padding: "16px 18px", marginBottom: 10 }}>
                <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 4 }}>No lifting planned today</div>
                <p style={{ fontSize: 13.5, color: C.sub, lineHeight: 1.5, margin: 0 }}>
                  Log some easy cardio below, or just take the day — recovery is where the last five sessions turn into muscle. Want to lift anyway? Tap Change above.
                </p>
              </section>
            )}
            {entries.map((e, idx) => {
              const perf = lastPerf(e.exId);
              const v = variantOf(e);
              const target = nextTarget(perf, e.slot, units, light, v);
              const plates = platesPerSide(workingLoad(e, target), units, v);
              const open = expanded === idx;
              const doneSets = e.sets.filter((s) => s.r).length;
              const swappable = VARIANTS[e.slot].filter(avail).length > 1;
              return (
                <section key={e.slot + e.exId}
                  style={{ background: C.card, borderRadius: 16, boxShadow: shadow, marginBottom: 10, overflow: "hidden" }}>
                  <button onClick={() => { setExpanded(open ? null : idx); setSwapOpen(null); }}
                    style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "14px 18px", background: "transparent", border: "none", textAlign: "left" }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 12, color: C.sub, fontWeight: 500 }}>{SLOT_LABEL[e.slot]} · {schemeFor(e.slot, reentry, light, v)}</div>
                      <div style={{ fontSize: 17, fontWeight: 600, letterSpacing: "-0.01em", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{nameOf(e)}</div>
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 600, color: doneSets ? C.greenDark : C.sub, flexShrink: 0 }}>
                      {doneSets ? `${doneSets} ✓` : open ? "▾" : "▸"}
                    </div>
                  </button>

                  {open && (
                    <div style={{ padding: "0 18px 16px" }}>
                      {perf ? (
                        <div style={{ fontSize: 13, color: C.sub, marginBottom: 4 }}>
                          Last ({perf.date.slice(5)}): <strong style={{ color: C.ink }}>{perf.sets.map((s) => fmtSet(s, v)).join(", ")}</strong>{effortSummary(perf.sets)}
                        </div>
                      ) : (
                        <div style={{ fontSize: 13, color: C.sub, marginBottom: 4 }}>No history — today sets the baseline.</div>
                      )}
                      {target && (
                        <div style={{ display: "inline-block", background: C.tintBg, color: C.greenDark, fontSize: 13, fontWeight: 600, borderRadius: 8, padding: "4px 10px", marginBottom: 8 }}>
                          {target.text}
                        </div>
                      )}
                      {plates && (
                        <div style={{ fontSize: 13, color: C.sub, marginBottom: 4 }}>
                          {workingLoad(e, target)} {units} = {plates.length ? <>bar + <strong style={{ color: C.ink }}>{plates.join(" + ")}</strong> per side</> : "empty bar"}
                        </div>
                      )}

                      {e.sets.map((s, si) => (
                        <div key={si} style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 8, flexWrap: "wrap" }}>
                          <span style={{ fontSize: 11.5, color: C.sub, width: 34, flexShrink: 0 }}>Set {si + 1}</span>
                          <input inputMode="decimal" placeholder={v.assist ? "help" : units} aria-label={`Set ${si + 1} ${v.assist ? "assistance" : "weight"} in ${units}`} value={s.w} onChange={(ev) => setVal(idx, si, "w", ev.target.value.replace(",", "."))}
                            style={{ ...inputStyle, boxSizing: "border-box", width: 70, minWidth: 58, flexShrink: 1, padding: "9px 6px" }} />
                          <span style={{ color: C.sub }}>×</span>
                          <input inputMode="numeric" placeholder={perf && perf.sets[si] && perf.sets[si].r ? String(perf.sets[si].r) : v.timed ? "secs" : "reps"} aria-label={`Set ${si + 1} ${v.timed ? "seconds" : "reps"}`} value={s.r} onChange={(ev) => setVal(idx, si, "r", ev.target.value)}
                            style={{ ...inputStyle, boxSizing: "border-box", width: 52, minWidth: 48, flexShrink: 1, padding: "9px 6px" }} />
                          {/* Effort chip — tap cycles E→M→H→X→off; only asked once the set is logged */}
                          {s.r ? (
                            <button onClick={() => setVal(idx, si, "ef", cycleEffort(setEffort(s)))}
                              aria-label={`Effort: ${setEffort(s) ? EFFORT_OPTS[setEffort(s) - 1].label : "not recorded"}. Tap to change.`}
                              style={{ width: 46, flexShrink: 0, padding: "10px 0", borderRadius: 999, border: "none", fontWeight: 700, minHeight: 40,
                                textAlign: "center", fontSize: setEffort(s) ? 14 : 10.5,
                                background: setEffort(s) ? (setEffort(s) === 4 ? C.red : C.btn) : C.fill,
                                color: setEffort(s) ? "#fff" : C.sub }}>
                              {setEffort(s) ? EFFORT_LETTER[setEffort(s)] : "effort"}
                            </button>
                          ) : null}
                          <button onClick={() => delSet(idx, si)} aria-label="remove set"
                            style={{ marginLeft: "auto", background: "transparent", border: "none", color: C.sub, fontSize: 15, flexShrink: 0, padding: "8px 10px", marginRight: -10 }}>✕</button>
                        </div>
                      ))}
                      <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
                        <button onClick={() => addSet(idx)}
                          style={{ flex: 1, padding: "10px 0", borderRadius: 12, border: "none", background: C.fill, color: C.blue, fontWeight: 600, fontSize: 14 }}>
                          + Add set
                        </button>
                        {swappable && (
                          <button onClick={() => setSwapOpen(swapOpen === idx ? null : idx)}
                            style={{ padding: "10px 14px", borderRadius: 12, border: "none", background: swapOpen === idx ? C.line : C.fill, color: C.sub, fontWeight: 500, fontSize: 14 }}>
                            {swapOpen === idx ? "Close" : "Swap"}
                          </button>
                        )}
                        <a href={`https://www.youtube.com/results?search_query=${encodeURIComponent(nameOf(e) + " form")}`} target="_blank" rel="noreferrer"
                          style={{ padding: "10px 14px", borderRadius: 12, background: C.fill, color: C.sub, fontWeight: 500, fontSize: 14, textDecoration: "none" }}>
                          Form
                        </a>
                      </div>

                      {/* variant picker — informed swap instead of blind cycling */}
                      {swapOpen === idx && (
                        <div style={{ marginTop: 10, background: C.fill, borderRadius: 12, overflow: "hidden" }}>
                          {e.sets.length > 0 && (
                            <div style={{ fontSize: 12, color: C.errText, padding: "8px 12px 2px" }}>
                              Switching clears the sets you've logged for this exercise today.
                            </div>
                          )}
                          {VARIANTS[e.slot].filter(avail).map((opt, vi, arr) => {
                            const cur = opt.id === e.exId;
                            return (
                              <button key={opt.id} onClick={() => pickVariant(idx, opt)}
                                style={{ width: "100%", textAlign: "left", padding: "10px 12px", background: "transparent", border: "none",
                                  borderBottom: vi < arr.length - 1 ? `1px solid ${C.line}` : "none", display: "flex", alignItems: "center", gap: 8 }}>
                                <span style={{ flex: 1, minWidth: 0 }}>
                                  <span style={{ display: "block", fontSize: 14, fontWeight: 600, color: C.ink }}>{opt.name}</span>
                                  {opt.m && <span style={{ display: "block", fontSize: 12, color: C.sub, marginTop: 1 }}>{opt.m}</span>}
                                </span>
                                {cur && <span style={{ fontSize: 12, fontWeight: 600, color: C.greenDark, flexShrink: 0 }}>current ✓</span>}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </section>
              );
            })}

            {/* cardio quick-log — separate from lifting, never affects programming */}
            <section style={{ background: C.card, borderRadius: 16, boxShadow: shadow, marginBottom: 10, overflow: "hidden" }}>
              <button onClick={() => setCardioOpen(!cardioOpen)}
                style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "14px 18px", background: "transparent", border: "none", textAlign: "left" }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 12, color: C.sub, fontWeight: 500 }}>Optional · doesn't affect your split</div>
                  <div style={{ fontSize: 17, fontWeight: 600 }}>Cardio</div>
                </div>
                <div style={{ fontSize: 14, fontWeight: 600, color: cardioMsg ? C.greenDark : C.sub }}>
                  {cardioMsg ? "Logged ✓" : cardioOpen ? "▾" : "▸"}
                </div>
              </button>
              {cardioOpen && (
                <div style={{ padding: "0 18px 16px" }}>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
                    {["Incline walk", "Run", "Bike", "Row", "Jump rope"].map((t) => (
                      <button key={t} onClick={() => setCardioType(t)}
                        style={{ padding: "7px 14px", borderRadius: 999, fontSize: 14, fontWeight: 500, border: "none", background: cardioType === t ? C.btn : C.fill, color: cardioType === t ? "#fff" : C.sub }}>
                        {t}
                      </button>
                    ))}
                  </div>
                  <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                    <input inputMode="numeric" placeholder="min" value={cardioMin} onChange={(e) => setCardioMin(e.target.value)} style={inputStyle} />
                    <button onClick={logCardio} disabled={!parseInt(cardioMin, 10)}
                      style={{ flex: 1, padding: "10px 0", borderRadius: 12, border: "none", background: parseInt(cardioMin, 10) ? C.btn : C.line, color: parseInt(cardioMin, 10) ? "#fff" : C.sub, fontWeight: 600, fontSize: 14 }}>
                      Log cardio
                    </button>
                  </div>
                  <p style={{ fontSize: 12, color: C.sub, margin: "8px 0 0", lineHeight: 1.4 }}>
                    2–3 easy 20–30 min sessions/week supports the physique goal. Keep hard cardio away from leg days.
                  </p>
                </div>
              )}
            </section>

            {/* bottom bar */}
            {/* safe-area padding keeps Finish clear of the iPhone home indicator */}
            <div style={{ position: "fixed", left: 0, right: 0, bottom: 0, background: C.barBg, backdropFilter: "blur(12px)", borderTop: `1px solid ${C.line}`, padding: "12px 16px calc(12px + env(safe-area-inset-bottom))", display: "flex", justifyContent: "center", zIndex: 30 }}>
              <div style={{ display: "flex", gap: 10, width: "100%", maxWidth: 528 }}>
                <button onClick={() => {
                  /* Stamp `now` from the same instant: it only ticks while a timer
                     runs, so a stale value would render one frame of 120s + idle time. */
                  const t = Date.now();
                  setNow(t);
                  setRestDone(false);
                  setRestEnd(restLeft > 0 ? null : t + 120000);
                }}
                  style={{ fontWeight: 600, fontSize: 15, padding: "13px 16px", borderRadius: 14, border: "none", background: restLeft > 0 ? C.tintBg : restDone ? C.btn : C.fill, color: restLeft > 0 ? C.greenDark : restDone ? "#fff" : C.sub, minWidth: 100, transition: "background .15s" }}>
                  {restLeft > 0 ? `${fmtRest(restLeft)} ✕` : restDone ? "Go ✓" : "Rest 2:00"}
                </button>
                <button disabled={!loggedSets}
                  onPointerDown={startFinishHold}
                  onPointerUp={() => cancelFinishHold(true)}
                  onPointerLeave={() => cancelFinishHold(false)}
                  onPointerCancel={() => cancelFinishHold(false)}
                  onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && !e.repeat) { e.preventDefault(); startFinishHold(); } }}
                  onKeyUp={(e) => { if (e.key === "Enter" || e.key === " ") cancelFinishHold(true); }}
                  onContextMenu={(e) => e.preventDefault()}
                  aria-label="Finish workout — press and hold to confirm"
                  style={{ flex: 1, fontWeight: 600, fontSize: 16, padding: "13px 0", borderRadius: 14, border: "none", background: loggedSets ? C.btn : C.line, color: loggedSets ? "#fff" : C.sub, transition: "background .15s",
                    position: "relative", overflow: "hidden", WebkitTouchCallout: "none", WebkitUserSelect: "none", userSelect: "none", touchAction: "manipulation" }}>
                  {/* fill sweeps left→right for the length of the hold */}
                  <span aria-hidden="true" style={{ position: "absolute", top: 0, left: 0, bottom: 0, background: C.btnHold, pointerEvents: "none",
                    width: holdingFinish ? "100%" : 0, transition: holdingFinish ? `width ${FINISH_HOLD_MS}ms linear` : "none" }} />
                  <span style={{ position: "relative" }}>
                    {savedFlash ? "Saved ✓"
                      : holdingFinish ? "Finished for the day?"
                      : finishHint ? "Hold to finish"
                      : `Finish · ${loggedSets} set${loggedSets === 1 ? "" : "s"}`}
                  </span>
                </button>
              </div>
            </div>
          </>
        )}

        {view === "progress" && (
          <>
            {!sessions.length ? (
              <p style={{ color: C.sub, fontSize: 14, textAlign: "center", marginTop: 40 }}>
                Nothing to chart yet — log your first session and this fills in.
              </p>
            ) : (
              <>
                {/* all-time tiles */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 10 }}>
                  {[
                    ["Sessions", allStats.liftCount.toLocaleString(), "lifting, all time"],
                    ["Sets", allStats.setCount.toLocaleString(), "logged"],
                    ["Volume", allStats.volume.toLocaleString(), `${units} moved (weight × reps)`],
                    ["Cardio", allStats.cardioMin.toLocaleString(), "minutes"],
                  ].map(([label, value, sub]) => (
                    <div key={label} style={{ background: C.card, borderRadius: 16, boxShadow: shadow, padding: "12px 16px" }}>
                      <div style={{ fontSize: 12, color: C.sub, fontWeight: 600 }}>{label}</div>
                      <div style={{ fontSize: 26, fontWeight: 700, letterSpacing: "-0.01em", margin: "2px 0 0" }}>{value}</div>
                      <div style={{ fontSize: 11.5, color: C.sub }}>{sub}</div>
                    </div>
                  ))}
                </div>

                {/* effort mix — identity is the chip letter, never color alone */}
                {allStats.rated > 0 && (
                  <section style={{ background: C.card, borderRadius: 16, boxShadow: shadow, padding: "14px 16px", marginBottom: 10 }}>
                    <div style={{ fontSize: 12, color: C.sub, fontWeight: 600, marginBottom: 8 }}>
                      How your {allStats.rated} rated set{allStats.rated === 1 ? "" : "s"} felt
                    </div>
                    <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
                      {EFFORT_OPTS.map((o) => (
                        <div key={o.v} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <span style={{ width: 24, height: 24, borderRadius: 999, background: o.v === 4 ? C.red : C.btn, color: "#fff", fontSize: 12, fontWeight: 700, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                            {EFFORT_LETTER[o.v]}
                          </span>
                          <span style={{ fontSize: 13, fontWeight: 600 }}>{Math.round((allStats.eff[o.v] / allStats.rated) * 100)}%</span>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* per-exercise trend */}
                {exHistory.length > 0 && (() => {
                  const sel = exHistory.find((ex) => ex.id === progressEx) || exHistory[0];
                  const v = VARIANT_BY_ID[sel.id] || {};
                  const hasE1 = sel.points.some((p) => p.e1 !== null);
                  const kind = showE1 && hasE1 ? "e1"
                    : v.timed ? "secs"
                    : v.assist && sel.points.some((p) => p.minW > 0) ? "assist"
                    : sel.points.some((p) => p.topW > 0) ? "weight" : "reps";
                  const metric = {
                    e1: { title: "Estimated 1-rep max per session", of: (p) => p.e1, unit: ` ${units}`, detail: (p) => `about ${p.e1} ${units} for one rep` },
                    secs: { title: "Longest hold per session", of: (p) => p.topR, unit: "s", detail: (p) => `${p.topR}s` },
                    assist: { title: "Least assistance per session (lower is stronger)", of: (p) => p.minW, unit: ` ${units}`, detail: (p) => `${p.minW} ${units} help × ${p.repsAtMin}` },
                    weight: { title: "Top set weight per session", of: (p) => p.topW, unit: ` ${units}`, detail: (p) => `${p.topW} ${units} × ${p.repsAtTop}` },
                    reps: { title: "Best reps per session", of: (p) => p.topR, unit: " reps", detail: (p) => `${p.topR} reps` },
                  }[kind];
                  const all = sel.points
                    .filter((p) => (kind === "e1" ? p.e1 !== null : kind === "assist" ? p.minW > 0 : true))
                    .map((p) => ({ ...p, v: metric.of(p) }));
                  const pts = all.slice(-12);
                  const selIdx = chartPt !== null && chartPt < pts.length ? chartPt : pts.length - 1;
                  const p = pts[selIdx];
                  /* the all-time best can predate the 12-session window */
                  const beats = (a, b) => (kind === "assist" ? a < b : a > b);
                  const bestPt = all.reduce((a, b) => (beats(b.v, a.v) ? b : a));
                  return (
                    <section style={{ background: C.card, borderRadius: 16, boxShadow: shadow, padding: "14px 16px", marginBottom: 10 }}>
                      <div style={{ fontSize: 12, color: C.sub, fontWeight: 600, marginBottom: 8 }}>
                        {metric.title} · tap a dot for details
                      </div>
                      <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 8, WebkitOverflowScrolling: "touch" }}>
                        {exHistory.map((ex) => (
                          <button key={ex.id} onClick={() => { setProgressEx(ex.id); setChartPt(null); }}
                            style={{ padding: "6px 12px", borderRadius: 999, fontSize: 13, fontWeight: 500, border: "none", whiteSpace: "nowrap", flexShrink: 0,
                              background: ex.id === sel.id ? C.btn : C.fill, color: ex.id === sel.id ? "#fff" : C.sub }}>
                            {ex.name}
                          </button>
                        ))}
                      </div>
                      {hasE1 && (
                        <div style={{ display: "flex", background: C.line, borderRadius: 9, padding: 2, marginBottom: 6 }}>
                          {[[false, "Top weight"], [true, "Est. 1-rep max"]].map(([on, label]) => (
                            <button key={label} aria-pressed={showE1 === on} onClick={() => { setShowE1(on); setChartPt(null); }}
                              style={{ flex: 1, padding: "7px 0", borderRadius: 7, border: "none", fontSize: 13, fontWeight: 600, background: showE1 === on ? C.card : "transparent", color: showE1 === on ? C.ink : C.sub }}>
                              {label}
                            </button>
                          ))}
                        </div>
                      )}
                      <TrendChart pts={pts} selected={selIdx} onSelect={setChartPt} fmt={(n) => `${n}${metric.unit}`} />
                      <div style={{ fontSize: 13, color: C.sub, marginTop: 6 }}>
                        <strong style={{ color: C.ink }}>{p.date}</strong> · {metric.detail(p)}
                        {p.ef ? ` · felt ${EFFORT_WORD[p.ef]}` : ""}{p.light ? " · light day" : ""}
                        {all.length > pts.length ? ` · last ${pts.length} of ${all.length} sessions` : ""}
                      </div>
                      {pts.every((pt) => beats(bestPt.v, pt.v)) && (
                        <div style={{ fontSize: 12, color: C.sub, marginTop: 2 }}>
                          All-time best: {bestPt.v}{metric.unit} · {bestPt.date}
                        </div>
                      )}
                      {pts.length === 1 && (
                        <div style={{ fontSize: 12, color: C.sub, marginTop: 2 }}>One session so far — the line appears at two.</div>
                      )}
                    </section>
                  );
                })()}
              </>
            )}
          </>
        )}

        {view === "settings" && (
          <>
            {/* gym scoping */}
            <section style={{ background: C.card, borderRadius: 16, boxShadow: shadow, padding: "14px 18px 16px", marginBottom: 10 }}>
              <div style={{ fontSize: 12, color: C.sub, fontWeight: 600, margin: "0 0 8px", textTransform: "uppercase", letterSpacing: "0.05em" }}>This gym has</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {[["barbell", "Barbell"], ["machines", "Machines"], ["cables", "Cables"], ["dumbbells", "Dumbbells"], ["bench", "Bench"], ["dip", "Dip station"], ["pullup", "Pull-up bar"]].map(([k, label]) => (
                  <button key={k} onClick={() => toggleEq(k)}
                    style={{ padding: "7px 14px", borderRadius: 999, fontSize: 14, fontWeight: 500, border: "none", background: equipment[k] ? C.btn : C.fill, color: equipment[k] ? "#fff" : C.sub, transition: "all .15s" }}>
                    {label}
                  </button>
                ))}
              </div>
              <div style={{ fontSize: 12, color: C.sub, marginTop: 8, lineHeight: 1.4 }}>
                Today's exercises come only from what's on. Anything you've already logged today stays put.
              </div>
            </section>

            {/* body & fuel */}
            <section style={{ background: C.card, borderRadius: 16, boxShadow: shadow, padding: "14px 18px 16px", marginBottom: 10 }}>
              <div style={{ fontSize: 12, color: C.sub, fontWeight: 600, margin: "0 0 8px", textTransform: "uppercase", letterSpacing: "0.05em" }}>Body & fuel</div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <input inputMode="decimal" placeholder="weight" value={bw} onChange={(e) => changeBw(e.target.value.replace(",", "."))} style={inputStyle} />
                <button onClick={toggleUnits} style={{ padding: "8px 14px", borderRadius: 10, border: `1px solid ${C.line}`, background: C.fill, color: C.ink, fontSize: 14, fontWeight: 600 }}>
                  {units}
                </button>
                {proteinG && (
                  <span style={{ fontSize: 13, color: C.sub }}>
                    ≥ <strong style={{ color: C.ink }}>{proteinG}g</strong> protein · ~{calsMaint} kcal (+200 to build)
                  </span>
                )}
              </div>
            </section>

            {/* backup */}
            <section style={{ background: C.card, borderRadius: 16, boxShadow: shadow, padding: "14px 18px 16px", marginBottom: 10 }}>
              <div style={{ fontSize: 12, color: C.sub, fontWeight: 600, margin: "0 0 8px", textTransform: "uppercase", letterSpacing: "0.05em" }}>Backup</div>
              <button onClick={exportData}
                style={{ width: "100%", padding: "9px 0", borderRadius: 10, border: "none", background: C.fill, color: C.blue, fontWeight: 600, fontSize: 14 }}>
                Export data
              </button>
              {backupText && (
                <>
                  <textarea readOnly value={backupText} onFocus={(e) => e.target.select()}
                    style={{ ...font, width: "100%", height: 72, marginTop: 8, fontSize: 11, borderRadius: 10, border: `1px solid ${C.line}`, background: C.fill, color: C.ink, padding: 8, boxSizing: "border-box" }} />
                  <div style={{ fontSize: 12, color: C.sub, marginTop: 4 }}>Tap the box, copy all, paste somewhere safe (Notes, a message to yourself).</div>
                </>
              )}
              <textarea placeholder="Paste exported data here to restore…" value={importText} onChange={(e) => setImportText(e.target.value)}
                style={{ ...font, width: "100%", height: 48, marginTop: 10, fontSize: 11, borderRadius: 10, border: `1px solid ${C.line}`, background: C.fill, color: C.ink, padding: 8, boxSizing: "border-box" }} />
              {importText && (
                <button onClick={importData}
                  style={{ marginTop: 6, width: "100%", padding: "9px 0", borderRadius: 10, border: "none", background: C.btn, color: "#fff", fontWeight: 600, fontSize: 14 }}>
                  Restore from backup
                </button>
              )}
              {importMsg && <div style={{ fontSize: 12, color: importMsg.includes("✓") ? C.greenDark : C.errText, marginTop: 6 }}>{importMsg}</div>}
              <div style={{ fontSize: 12, color: C.sub, marginTop: 8, lineHeight: 1.4 }}>
                Everything lives on this phone — the export is your only backup.
              </div>
            </section>

            {/* share */}
            <section style={{ background: C.card, borderRadius: 16, boxShadow: shadow, padding: "14px 18px 16px", marginBottom: 10 }}>
              <div style={{ fontSize: 12, color: C.sub, fontWeight: 600, margin: "0 0 8px", textTransform: "uppercase", letterSpacing: "0.05em" }}>Share</div>
              <button onClick={shareApp}
                style={{ width: "100%", padding: "9px 0", borderRadius: 10, border: "none", background: C.fill, color: C.blue, fontWeight: 600, fontSize: 14 }}>
                {shareMsg || "Share this app with a friend"}
              </button>
              <div style={{ fontSize: 12, color: C.sub, marginTop: 4 }}>Sends them the link. They get their own copy — your log stays on your phone.</div>
            </section>

            {/* the welcome text, recessed here permanently */}
            <section style={{ background: C.card, borderRadius: 16, boxShadow: shadow, padding: "14px 18px 16px", marginBottom: 10 }}>
              <div style={{ fontSize: 12, color: C.sub, fontWeight: 600, margin: "0 0 8px", textTransform: "uppercase", letterSpacing: "0.05em" }}>How it works</div>
              <p style={{ fontSize: 13.5, color: C.sub, lineHeight: 1.55, margin: 0 }}>
                Adapt Trainer plans each workout from what you actually did over the last 7 days — no program to pick.
                Log your sets, and tap the <strong style={{ color: C.ink }}>effort</strong> chip (Easy → Max) after a set
                so the weights adjust themselves; when most of a week's sets felt Hard or Max it schedules a deliberately
                lighter day. Cardio is tracked but never changes your lifting plan. Everything stays on this device —
                nothing is uploaded, ever.
              </p>
            </section>
          </>
        )}

        {view === "history" && (
          <>
            <p style={{ fontSize: 13, color: C.sub, margin: "0 0 12px" }}>
              {freq7} session{freq7 === 1 ? "" : "s"} in the last 7 days — this is what drives your programming.
            </p>
            {!sessions.length && (
              <p style={{ color: C.sub, fontSize: 14, textAlign: "center", marginTop: 40 }}>
                Nothing logged yet. Your first session becomes the baseline everything adapts around.
              </p>
            )}
            {[...sessions].reverse().map((s) => (
              <section key={s.id} style={{ background: C.card, borderRadius: 16, boxShadow: shadow, padding: "14px 18px", marginBottom: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                  <div style={{ fontSize: 16, fontWeight: 600 }}>
                    {s.type === "CARDIO" ? "Cardio" : TEMPLATES[s.type] ? TEMPLATES[s.type].label : s.type}
                    {s.light ? <span style={{ color: C.sub, fontWeight: 400, fontSize: 12, marginLeft: 6 }}>light</span> : null}
                    <span style={{ color: C.sub, fontWeight: 400, fontSize: 13, marginLeft: 8 }}>{s.date}</span>
                  </div>
                  <button onClick={() => (confirmDelete === s.id ? deleteSession(s.id) : setConfirmDelete(s.id))}
                    style={{ background: "transparent", border: "none", color: confirmDelete === s.id ? C.errText : C.sub, fontWeight: confirmDelete === s.id ? 600 : 400, fontSize: 12, padding: "10px 0 10px 12px", flexShrink: 0 }}>
                    {confirmDelete === s.id ? "Tap again to delete" : "Delete"}
                  </button>
                </div>
                <div style={{ marginTop: 6, fontSize: 13, lineHeight: 1.7, color: C.sub }}>
                  {s.type === "CARDIO"
                    ? s.entries.map((e) => <div key={e.exId}><span style={{ color: C.ink, fontWeight: 500 }}>{e.name}</span> · {e.minutes} min</div>)
                    : s.entries.map((e) => (
                        <div key={e.exId}>
                          <span style={{ color: C.ink, fontWeight: 500 }}>{nameOf(e)}</span>: {e.sets.map((x) => fmtSet(x, variantOf(e))).join(", ")}{effortSummary(e.sets)}
                        </div>
                      ))}
                </div>
              </section>
            ))}
          </>
        )}
      </main>
    </div>
  );
}
