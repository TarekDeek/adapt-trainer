/* Drives the BUILT app (bundle.js) in Chromium from a Pages-style sub-path.
   SHOTS=<dir> also saves screenshots there. */
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const VIEW = { viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const EQ = { machines: true, cables: true, dumbbells: true, bench: true, dip: false, pullup: false };
let server, browser, BASE;

before(async () => {
  server = http.createServer(async (req, res) => {
    const rel = new URL(req.url, "http://x").pathname.replace(/^\/adapt-trainer\//, "") || "index.html";
    try {
      const body = await readFile(path.join(ROOT, path.normalize(rel)));
      res.writeHead(200, { "content-type": TYPES[path.extname(rel)] || "text/plain" }).end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  BASE = `http://127.0.0.1:${server.address().port}/adapt-trainer/`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

const iso = (daysAgo) => {
  const d = new Date(); d.setDate(d.getDate() - daysAgo);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const lift = (id, daysAgo, type, entries) => ({
  id, date: iso(daysAgo), type,
  entries: entries.map(([slot, exId, name, ...sets]) => ({ slot, exId, name, sets: sets.map(([w, r, ef]) => ({ w: String(w), r: String(r), ...(ef ? { ef } : {}) })) })),
});
const bench = (id, d, type, ...sets) => lift(id, d, type, [["hpush", "db_bench", "Dumbbell Bench Press", ...sets]]);
const THREE = [
  bench(1, 6, "FULL_A", [25, 10, 2], [25, 10, 2]),
  bench(2, 3, "FULL_B", [30, 10, 3], [30, 9, 3]),
  bench(3, 1, "FULL_A", [32.5, 8, 4], [32.5, 8]),
  { id: 4, date: iso(1), type: "CARDIO", entries: [{ exId: "cardio", name: "Bike", minutes: 25, sets: [] }] },
];

/* Opens the app, runs `fn`, and fails on any page or console error. */
async function app(opts, fn) {
  const { sessions, equipment = {}, keys = {}, init, clock, ...ctxOpts } = opts;
  const ctx = await browser.newContext({ ...VIEW, ...ctxOpts });
  const page = await ctx.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  if (clock) await page.clock.install();
  const store = { "adapt:hideInstallHint": "1", ...keys };
  if (sessions) store["adapt:v1"] = JSON.stringify({ sessions, equipment: { ...EQ, ...equipment }, units: "lb", bw: "" });
  await page.addInitScript((s) => {
    if (localStorage.getItem("seeded")) return;
    localStorage.setItem("seeded", "1");
    for (const [k, v] of Object.entries(s)) if (v !== null) localStorage.setItem(k, v);
  }, store);
  if (init) await page.addInitScript(init);
  await page.goto(BASE);
  await page.getByRole("heading", { level: 1 }).waitFor();
  try { await fn(page, ctx); } finally { await ctx.close(); }
  assert.deepEqual(errors, []);
}
const sees = (page, text) => page.getByText(text).first().waitFor();
const gone = async (page, text) => assert.equal(await page.getByText(text).count(), 0, `should not show ${text}`);
const tab = (page, name) => page.getByRole("button", { name, exact: true }).click();
const setType = async (page, type) => { await tab(page, "Change"); await page.locator("select").selectOption(type); };
const logSet = async (page, w, r) => {
  await tab(page, "+ Add set");
  if (w !== null) await page.getByLabel(/^Set \d+ (weight|assistance)/).last().fill(String(w));
  await page.getByLabel(/^Set \d+ (reps|seconds)/).last().fill(String(r));
};
const holdFinish = async (page, ms = 1200) => {
  const b = await page.getByRole("button", { name: /^Finish workout/ }).boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down(); await page.waitForTimeout(ms); await page.mouse.up();
};
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("adapt:v1") || '{"sessions":[]}').sessions);
const shot = (page, name) => process.env.SHOTS && page.screenshot({ path: path.join(process.env.SHOTS, `${name}.png`) });

test("first run: cards dismiss for good", () => app({ keys: { "adapt:hideInstallHint": null } }, async (page) => {
  await sees(page, "Put it on your Home Screen");
  await page.getByLabel("dismiss install hint").click();
  await page.getByLabel("dismiss welcome").click();
  await page.reload();
  await sees(page, /First logged session/);
  await gone(page, /Welcome/);
  await gone(page, "Put it on your Home Screen");
}));

test("install hint: iOS wording, hidden once installed", async () => {
  await app({ userAgent: IOS, keys: { "adapt:hideInstallHint": null } }, (page) => sees(page, /separate data/));
  await app({
    userAgent: IOS, keys: { "adapt:hideInstallHint": null },
    init: () => Object.defineProperty(navigator, "standalone", { get: () => true }),
  }, (page) => gone(page, "Put it on your Home Screen"));
});

test("finish needs a full hold", () => app({}, async (page) => {
  await logSet(page, 30, 10);
  await holdFinish(page, 50);
  await sees(page, "Hold to finish");
  await holdFinish(page, 400);
  assert.equal((await saved(page)).length, 0);
  await holdFinish(page);
  await sees(page, "Saved ✓");
  assert.equal((await saved(page)).length, 1);
  await sees(page, /Finish · 0 sets|Saved/);
  assert.equal(await page.getByLabel(/^Set 1 weight/).count(), 0);
  await tab(page, "+ Add set");
  assert.equal(await page.getByLabel(/^Set 1 weight/).inputValue(), "32.5");
}));

test("effort chip cycles and clears", () => app({}, async (page) => {
  await logSet(page, 30, 10);
  const chip = page.getByLabel(/^Effort/);
  for (const want of ["E", "M", "H", "X", "effort"]) { await chip.click(); assert.equal(await chip.textContent(), want); }
}));

test("a reload mid-workout keeps the sets", () => app({}, async (page) => {
  await logSet(page, 30, 10);
  await page.waitForTimeout(1500);
  await page.reload();
  assert.equal(await page.getByLabel(/^Set 1 weight/).inputValue(), "30");
}));

test("a deleted set stays deleted after a reload", () => app({}, async (page) => {
  await logSet(page, 30, 10);
  await page.waitForTimeout(1500);
  await page.getByLabel("remove set").click();
  await page.waitForTimeout(1500);
  await page.reload();
  await sees(page, "Finish · 0 sets");
}));

test("a failed save keeps the draft", () => app({
  init: () => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (k === "adapt:v1") throw new Error("full"); return set.call(this, k, v); };
  },
}, async (page) => {
  await logSet(page, 30, 10);
  await page.waitForTimeout(1500);
  await holdFinish(page);
  await sees(page, /Saving isn't working/);
  await page.waitForTimeout(1500);
  await page.reload();
  await sees(page, "Finish · 1 set");
}));

test("a new day replans without a reload", () => app({ clock: true }, async (page) => {
  await logSet(page, 30, 10);
  const b = await page.getByRole("button", { name: /^Finish workout/ }).boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down(); await page.clock.runFor(1000); await page.mouse.up();
  await sees(page, /Already logged today/);
  await page.clock.fastForward("24:00:00");
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await sees(page, "Full Body B");
  await gone(page, /Already logged today/);
}));

test("a damaged backup is refused", () => app({ sessions: THREE }, async (page) => {
  await page.getByLabel("Settings").click();
  for (const bad of ['{"sessions":[null]}', '{"sessions":[{"date":"2026-01-01","type":"PUSH"}]}', "null", "nope"]) {
    await page.locator("textarea").fill(bad);
    await tab(page, "Restore from backup");
    await sees(page, /Couldn't read that/);
  }
  assert.equal((await saved(page)).length, 4);
}));

test("logged sets survive equipment, session-type and history changes", () => app({ sessions: THREE }, async (page) => {
  await sees(page, /3 sessions this week/);
  await logSet(page, 35, 8);
  await page.getByLabel("Settings").click();
  await tab(page, "Barbell");
  await tab(page, "Today");
  await sees(page, "Dumbbell Bench Press");
  await sees(page, "Finish · 1 set");
  await sees(page, "Barbell Overhead Press");
  await setType(page, "PULL");
  await sees(page, "Finish · 1 set");
  await tab(page, "History");
  const del = page.getByRole("button", { name: "Delete", exact: true }).last();
  await del.click();
  assert.equal((await saved(page)).length, 4);
  await tab(page, "Tap again to delete");
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("adapt:v1")).sessions.length === 3);
  await tab(page, "Today");
  await sees(page, "Finish · 1 set");
}));

test("rest timer counts down and announces the end", () => app({ clock: true }, async (page) => {
  await tab(page, "Rest 2:00");
  await page.clock.runFor(1000);
  await sees(page, /1:5\d ✕/);
  await page.clock.runFor(120000);
  await sees(page, "Go ✓");
  await page.clock.runFor(7000);
  await sees(page, "Rest 2:00");
}));

test("progress: totals, chart readout, estimated 1RM", () => app({ sessions: THREE }, async (page) => {
  await tab(page, "Progress");
  await sees(page, "1,590");
  await sees(page, /32.5 lb × 8/);
  await page.locator("svg rect").first().click();
  await sees(page, /25 lb × 10/);
  await tab(page, "Est. 1-rep max");
  await sees(page, /about 41 lb for one rep/);
  await shot(page, "progress-1rm");
}));

test("swap picker lists muscles and swaps", () => app({ sessions: THREE }, async (page) => {
  await tab(page, "Swap");
  await sees(page, "current ✓");
  await page.getByRole("button", { name: /^Machine Chest Press/ }).click();
  await gone(page, "Dumbbell Bench Press");
}));

test("defaults never shift for equipment saved before the barbell toggle", () => app({ sessions: [] }, async (page) => {
  for (const [type, names] of Object.entries({
    UPPER: ["Dumbbell Bench Press", "Lat Pulldown", "Seated DB Shoulder Press", "Seated Cable Row", "DB Curl", "Cable Pushdown"],
    LEGS: ["Leg Press", "Leg Curl Machine", "Bulgarian Split Squat", "Standing Calf Raise (machine)", "Hollow Hold"],
  })) {
    await setType(page, type);
    for (const n of names) await sees(page, n);
  }
}));

test("barbell: plates per side and warm-up weights", () => app({
  equipment: { barbell: true },
  sessions: [lift(1, 2, "FULL_B", [["hpush", "bb_bench", "Barbell Bench Press", [130, 10, 2]]])],
}, async (page) => {
  await sees(page, "Go up: 135 lb today");
  await sees(page, /135 lb = bar \+ 45 per side/);
  await page.getByRole("button", { name: /Warm-up/ }).click();
  await sees(page, /Barbell Bench Press: 70 lb × 8, then 100 lb × 4/);
  await shot(page, "barbell");
  await tab(page, "+ Add set");
  assert.equal(await page.getByLabel(/^Set 1 weight/).inputValue(), "135");
  await sees(page, /135 lb = bar \+ 45 per side/);
  await logSet(page, 155, 5);
  await sees(page, /155 lb = bar \+ 45 \+ 10 per side/);
}));

test("timed holds read as seconds everywhere", () => app({
  sessions: [lift(1, 2, "FULL_B", [["core", "hollow", "Hollow Hold (secs)", ["", 20], ["", 20]]])],
}, async (page) => {
  await page.getByRole("button", { name: /Hollow Hold/ }).click();
  await sees(page, /3 × 20–45 sec/);
  await sees(page, "20s, 20s");
  await sees(page, "Today: hold 25s+ every set");
  await logSet(page, null, 25);
  await holdFinish(page);
  await sees(page, /25s hold — was 20s/);
  await tab(page, "History");
  await sees(page, /Hollow Hold: 25s/);
  await gone(page, /\(secs\)/);
  await tab(page, "Progress");
  await sees(page, /Longest hold per session/);
}));

test("assisted pull-ups treat less help as progress", () => app({
  sessions: [lift(1, 2, "FULL_A", [["vpull", "assist_pu", "Assisted Pull-Up Machine", [50, 10], [50, 10]]])],
}, async (page) => {
  await page.getByRole("button", { name: /Lat Pulldown/ }).click();
  await tab(page, "Swap");
  await page.getByRole("button", { name: /^Assisted Pull-Up Machine/ }).click();
  await sees(page, "Less help: 47.5 lb assistance today");
  await logSet(page, 45, 8);
  await holdFinish(page);
  await sees(page, /45 lb assistance — was 50/);
}));

test("backup: nudge, export, restore round trip", () => {
  const eight = Array.from({ length: 8 }, (_, i) => bench(i + 1, 16 - i * 2, i % 2 ? "FULL_B" : "FULL_A", [23 + i, 10, 2]));
  return app({ sessions: eight }, async (page) => {
    await sees(page, "Back up your log");
    await tab(page, "Export now");
    const text = await page.locator("textarea[readonly]").inputValue();
    assert.equal(JSON.parse(text).sessions.length, 8);
    await page.evaluate(() => localStorage.removeItem("adapt:v1"));
    await page.reload();
    await page.getByLabel("Settings").click();
    await page.locator("textarea").fill(text);
    await tab(page, "Restore from backup");
    await sees(page, /Restored 8 sessions/);
    assert.equal((await saved(page)).length, 8);
    await page.reload();
    await gone(page, "Back up your log");
    await logSet(page, 35, 8);
    await holdFinish(page);
    await sees(page, /35 lb — was 30/);
  });
});

test("share falls back to copying the link", () => app({
  permissions: ["clipboard-read", "clipboard-write"],
  init: () => { Object.defineProperty(navigator, "share", { value: undefined }); },
}, async (page) => {
  await page.getByLabel("Settings").click();
  await tab(page, "Share this app with a friend");
  await sees(page, "Link copied ✓");
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), BASE);
}));

/* Every visible text node against its nearest opaque background. */
const lowContrast = () => {
  const rgba = (c) => { const m = c.match(/[\d.]+/g).map(Number); return m.length < 4 ? [...m, 1] : m; };
  const lum = (c) => { const [r, g, b] = c.map((x) => { x /= 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const bad = [];
  const walk = document.createTreeWalker(document.getElementById("root"), NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const el = walk.currentNode.parentElement, text = walk.currentNode.data.trim();
    if (!text || el.closest("style, option, svg") || !el.getClientRects().length) continue;
    let bg = el; while (bg && rgba(getComputedStyle(bg).backgroundColor)[3] < 0.9) bg = bg.parentElement;
    if (!bg) continue;
    const [a, b] = [lum(rgba(getComputedStyle(el).color)), lum(rgba(getComputedStyle(bg).backgroundColor))].sort((x, y) => y - x);
    const ratio = (a + 0.05) / (b + 0.05);
    if (ratio < 4.5) bad.push(`${ratio.toFixed(2)} "${text.slice(0, 40)}"`);
  }
  return bad;
};
for (const colorScheme of ["light", "dark"])
  test(`${colorScheme} mode: all text is readable`, () => app({ sessions: THREE, colorScheme }, async (page) => {
    const bg = await page.evaluate(() => getComputedStyle(document.querySelector("#root > div")).backgroundColor);
    assert.equal(bg, colorScheme === "dark" ? "rgb(0, 0, 0)" : "rgb(242, 242, 247)");
    await logSet(page, 35, 8);
    await page.getByLabel(/^Effort/).click();
    for (const view of ["Today", "Progress", "History", "Settings"]) {
      await (view === "Settings" ? page.getByLabel("Settings").click() : tab(page, view));
      await page.waitForTimeout(250);
      assert.deepEqual(await page.evaluate(lowContrast), [], view);
      await shot(page, `${colorScheme}-${view}`);
    }
  }));

test("appearance switches live", () => app({ colorScheme: "dark" }, async (page) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.waitForFunction(() => getComputedStyle(document.querySelector("#root > div")).backgroundColor === "rgb(242, 242, 247)");
}));

test("works offline after one visit, with no outside requests", () => app({ sessions: THREE }, async (page, ctx) => {
  const outside = [];
  page.on("request", (r) => r.url().startsWith(BASE) || outside.push(r.url()));
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await ctx.setOffline(true);
  await page.reload();
  await sees(page, /3 sessions this week/);
  assert.deepEqual(outside, []);
}));
