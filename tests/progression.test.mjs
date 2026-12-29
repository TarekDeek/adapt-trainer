import test from "node:test";
import assert from "node:assert/strict";
import { schemeFor, fmtSet, nextTarget, rampSteps, platesPerSide, bestE1RM } from "../src/progression.js";

const perf = (...sets) => ({ sets: sets.map(([w, r, ef]) => ({ w: String(w), r: String(r), ...(ef ? { ef } : {}) })) });
const DB = { eq: ["dumbbells"] }, BB = { eq: ["barbell"] }, BW = { eq: [] };
const HOLD = { eq: [], timed: true }, ASSIST = { eq: ["machines"], assist: true };
const t = (p, v = DB, { slot = "hpush", units = "lb", light = false } = {}) => nextTarget(p, slot, units, light, v);

test("no history gives no target", () => {
  assert.equal(t(null), null);
  assert.equal(t(perf([30, ""])), null);
});

test("progression follows reps and effort", () => {
  assert.equal(t(perf([30, 10])).load, 32.5);
  assert.equal(t(perf([30, 10, 2])).load, 32.5);
  assert.equal(t(perf([30, 10, 1])).load, 35);
  assert.equal(t(perf([30, 10, 4])).load, 30);
  assert.equal(t(perf([80, 10])).load, 85);
  assert.match(t(perf([30, 8])).text, /30 lb × 9\+/);
  assert.match(t(perf([30, 8, 1])).text, /Push to 10\+/);
  assert.match(t(perf([30, 8, 4])).text, /Repeat 30 lb × 8\+/);
  assert.match(t(perf(["", 10]), BW).text, /Maxed at bodyweight/);
  assert.equal(t(perf([15, 12]), DB, { slot: "biceps" }).load, 15);
});

test("a stale `e` field is ignored, never read as effort", () => {
  assert.equal(nextTarget({ sets: [{ w: "30", r: "10", e: 3 }] }, "hpush", "lb", false, DB).load, 32.5);
});

test("light days hold the weight", () => {
  const x = t(perf([30, 10, 1]), DB, { light: true });
  assert.equal(x.load, 30);
  assert.match(x.text, /Light day/);
});

test("barbell jumps are always loadable in pairs", () => {
  assert.equal(t(perf([55, 10]), BB).load, 60);
  assert.equal(t(perf([30, 10]), BB, { units: "kg" }).load, 32.5);
  for (let w = 45; w <= 315; w += 5) assert.ok(platesPerSide(t(perf([w, 10]), BB).load, "lb", BB), `${w}`);
});

test("assistance goes down, not up", () => {
  assert.equal(t(perf([50, 10]), ASSIST, { slot: "vpull" }).load, 47.5);
  assert.equal(t(perf([50, 10, 1]), ASSIST, { slot: "vpull" }).load, 45);
  assert.match(t(perf([2.5, 10]), ASSIST, { slot: "vpull" }).text, /no assistance/);
});

test("timed holds progress in seconds and are not maxed at 15", () => {
  const core = { slot: "core" };
  assert.match(t(perf(["", 15]), HOLD, core).text, /hold 20s\+/);
  assert.match(t(perf(["", 30, 1]), HOLD, core).text, /hold 40s\+/);
  assert.match(t(perf(["", 30, 4]), HOLD, core).text, /Repeat 30s/);
  assert.match(t(perf(["", 45]), HOLD, core).text, /harder variation/);
  assert.match(schemeFor("core", false, false, HOLD), /sec/);
  assert.equal(fmtSet({ w: "", r: "30" }, HOLD), "30s");
  assert.equal(fmtSet({ w: "", r: "8" }, BW), "bw×8");
});

test("warm-up ramp", () => {
  assert.deepEqual(rampSteps(50, "lb", DB), [{ w: 25, r: 8 }, { w: 40, r: 4 }]);
  assert.deepEqual(rampSteps(65, "lb", BB), [{ w: 45, r: 8 }, { w: 50, r: 4 }]);
  assert.equal(rampSteps(45, "lb", BB), null);
  assert.equal(rampSteps(10, "lb", DB), null);
  assert.equal(rampSteps(null, "lb", DB), null);
  for (const v of [BW, HOLD, ASSIST, { eq: ["pullup"] }, {}]) assert.equal(rampSteps(100, "lb", v), null);
});

test("plates per side", () => {
  assert.deepEqual(platesPerSide(135, "lb", BB), [45]);
  assert.deepEqual(platesPerSide(155, "lb", BB), [45, 10]);
  assert.deepEqual(platesPerSide(45, "lb", BB), []);
  assert.deepEqual(platesPerSide(62.5, "kg", BB), [20, 1.25]);
  assert.equal(platesPerSide(47.5, "lb", BB), null);
  assert.equal(platesPerSide(40, "lb", BB), null);
  assert.equal(platesPerSide(135, "lb", DB), null);
});

test("estimated 1RM", () => {
  assert.equal(bestE1RM(perf([100, 10]).sets, DB), 133);
  assert.equal(bestE1RM(perf([100, 1]).sets, DB), 100);
  assert.equal(bestE1RM(perf([100, 15]).sets, DB), null);
  for (const v of [HOLD, ASSIST, BW, { eq: ["dip"] }, {}]) assert.equal(bestE1RM(perf([100, 5]).sets, v), null);
});

test("targets come from the working sets, not the build-up", () => {
  assert.equal(t(perf([45, 10], [95, 10], [135, 10]), BB).load, 140);
  assert.match(t(perf([45, 10], [135, 6]), BB).text, /135 lb × 7\+/);
  assert.equal(t(perf([60, 10], [40, 10]), ASSIST, { slot: "vpull" }).load, 37.5);
});

test("decimal commas keep their fraction", () => {
  assert.equal(t(perf(["32,5", 10]), DB, { units: "kg" }).load, 33.5);
});
