/* Pure training math: no React, no storage. Unit-tested in tests/progression.test.mjs. */

export const MAIN_SLOTS = ["hpush", "vpush", "vpull", "hpull", "squat", "singleleg", "hinge"];
export const topReps = (slot) => (MAIN_SLOTS.includes(slot) ? 10 : 15);
export const HOLD_TOP_SECS = 45;

/* `v` is an exercise variant from VARIANTS. Every helper tolerates an empty
   object: history can reference an exercise that no longer exists. */
export const isBarbell = (v) => !!v.eq && v.eq.includes("barbell");
/* The logged weight is only the ADDED load, so percentages of it mean nothing. */
export const isBodyweight = (v) =>
  !!v.bw || (!!v.eq && (v.eq.length === 0 || v.eq.includes("pullup") || v.eq.includes("dip")));
const isPlainLoad = (v) => !!v.eq && !v.timed && !v.assist && !isBodyweight(v);

export const schemeFor = (slot, reentry, light, v = {}) => {
  if (v.timed) return reentry ? "2 × 15–30 sec, easy" : light ? "2 × 20–30 sec, stop early" : `3 × 20–${HOLD_TOP_SECS} sec`;
  const main = MAIN_SLOTS.includes(slot);
  return reentry ? "2 × 8–12, easy"
    : light ? (main ? "2 × 6–10, leave 2 in the tank" : "2 × 10–15, leave 2 in the tank")
    : main ? "4 × 6–10" : "3 × 10–15";
};

export const setEffort = (s) => (s.ef ? Number(s.ef) : null);
/* Hardest set carries the signal. */
export const hardestEffort = (sets) => {
  const v = sets.map(setEffort).filter((x) => x !== null);
  return v.length ? Math.max(...v) : null;
};

/* Comma-locale number pads type "32,5". */
export const num = (x) => parseFloat(String(x ?? "").replace(",", "."));
const reps = (s) => parseInt(s.r, 10) || 0;

export const fmtSet = (s, v = {}) =>
  v.timed ? `${s.w ? `${s.w}×` : ""}${s.r}s` : `${s.w || "bw"}×${s.r}`;

/* Smallest honest jump. A barbell loads in pairs, so it can't move by less
   than two of the smallest common plate. */
const increment = (w, units, v) => {
  if (units === "kg") return isBarbell(v) || w >= 40 ? 2.5 : 1;
  return isBarbell(v) || w >= 80 ? 5 : 2.5;
};

/* Progressive overload autopilot → { text, load } or null with no history.
   `load` is today's working weight as a number, null when it isn't one. */
export function nextTarget(perf, slot, units, light, v = {}) {
  if (!perf) return null;
  const sets = perf.sets.filter((s) => s.r);
  if (!sets.length) return null;
  /* Judge the working sets only: the heaviest weight used, or for assisted
     moves the least help. Lighter build-up sets say nothing about progress. */
  const loads = sets.map((s) => num(s.w) || 0);
  const w = v.assist ? Math.min(...loads) : Math.max(...loads);
  const work = sets.filter((_, i) => loads[i] === w);
  const last = w > 0 ? w : null;
  const minR = Math.min(...work.map(reps));
  const effort = hardestEffort(sets); // null when effort wasn't logged

  if (v.timed) {
    if (light) return { text: "Light day: hold about two-thirds of last time.", load: last };
    if (minR >= HOLD_TOP_SECS) return { text: `Held ${HOLD_TOP_SECS}s on every set — add load or a harder variation`, load: last };
    if (effort === 4) return { text: `Repeat ${minR}s holds — last time was all-out. Own it first.`, load: last };
    return { text: `Today: hold ${Math.min(HOLD_TOP_SECS, minR + (effort === 1 ? 10 : 5))}s+ every set`, load: last };
  }

  /* On a deliberate light day the target is capped, not progressed. */
  if (light) return { text: "Light day: same weight as last time, stop 2–3 reps short.", load: last };

  const allTop = work.every((s) => reps(s) >= topReps(slot));
  if (allTop) {
    if (!last) return { text: v.assist ? "No assistance needed — swap to real pull-ups" : "Maxed at bodyweight — add load or a harder variation", load: null };
    /* Hit every rep but it was all-out: bank the weight before changing it. */
    if (effort === 4) return { text: `Repeat ${w} ${units} — you hit the reps but it was all-out. Own it first.`, load: w };
    /* Hit every rep and it felt easy: the load, not the effort, is limiting. */
    const easy = effort === 1;
    const inc = increment(w, units, v) * (easy ? 2 : 1);
    const why = easy ? " — last time felt easy" : "";
    if (v.assist) {
      const next = +(w - inc).toFixed(1);
      return next > 0
        ? { text: `Less help: ${next} ${units} assistance today${why}`, load: next }
        : { text: "Try it with no assistance today", load: null };
    }
    const next = +(w + inc).toFixed(1);
    return { text: `Go up: ${next} ${units} today${why}`, load: next };
  }
  /* Short of target but it felt easy: that's an effort problem, not a load one. */
  if (effort === 1) return { text: `Same weight — last time felt easy. Push to ${minR + 2}+ this time.`, load: last };
  /* All-out and still short: hold the load — demanding more programs failure-chasing. */
  if (effort === 4)
    return { text: `Repeat ${last ? `${last} ${units}` : "same weight"} × ${minR}+ — last time was all-out. Recover it before you push it.`, load: last };
  return { text: `Today: ${last ? `${last} ${units}` : "same"} × ${minR + 1}+ every set`, load: last };
}

const BAR = { lb: 45, kg: 20 };
const PLATES = { lb: [45, 35, 25, 10, 5, 2.5], kg: [25, 20, 15, 10, 5, 2.5, 1.25] };

/* Warm-up sets for a working weight: [{ w, r }], or null when a ramp is
   meaningless (bodyweight, assisted, timed) or the weight is already light. */
export function rampSteps(load, units, v = {}) {
  if (!isPlainLoad(v) || !(load >= (units === "kg" ? 10 : 20))) return null;
  const step = units === "kg" ? 2.5 : 5;
  const floor = isBarbell(v) ? BAR[units] : step;
  const out = [];
  for (const [pct, r] of [[0.5, 8], [0.75, 4]]) {
    const w = Math.max(floor, Math.round((load * pct) / step) * step);
    if (w < load && !out.some((s) => s.w === w)) out.push({ w, r });
  }
  return out.length ? out : null;
}

/* Plates for ONE side of a standard bar: [] is the empty bar, null means the
   weight can't be built from common plates (or it isn't a barbell lift). */
export function platesPerSide(load, units, v = {}) {
  if (!isBarbell(v) || !(load >= BAR[units])) return null;
  let left = (load - BAR[units]) / 2;
  const out = [];
  for (const p of PLATES[units]) while (left >= p) { out.push(p); left -= p; }
  return left === 0 ? out : null;
}

/* Epley. Past ~12 reps the estimate is mostly noise, so those sets don't count. */
export function bestE1RM(sets, v = {}) {
  if (!isPlainLoad(v)) return null;
  let best = null;
  for (const s of sets) {
    const w = num(s.w), r = reps(s);
    if (!(w > 0) || r < 1 || r > 12) continue;
    const e = r === 1 ? w : w * (1 + r / 30);
    if (best === null || e > best) best = e;
  }
  return best === null ? null : Math.round(best);
}
