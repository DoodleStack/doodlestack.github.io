// Run: node web/player/dev/test_sizes.mjs
import assert from "node:assert/strict";
import { SLIDERS, cleanTune, sizesFor, tightness } from "../sizes.js";

const n = (r, name) => parseFloat(r.css[name]);
const PHONE = { w: 390, h: 800, touch: true }, CAR = { w: 1280, h: 720, touch: true }, PC = { w: 1280, h: 800, touch: false };
const SCREENS = []; for (const touch of [true, false]) for (const w of [320, 360, 390, 480, 600, 760, 820, 1000, 1180, 1280, 1536, 1920, 2560]) for (const h of [360, 640, 800, 1080, 1440]) SCREENS.push({ w, h, touch });

// ---- without sliders: the sizes each device had
for (const [screen, want] of [[PHONE, { "--fs": 16, "--ctl": 44, "--row": 64, "--cover": 46, "--v2-mini": 64, "--tile": 132 }], [CAR, { "--fs": 19, "--ctl": 64, "--ctl-s": 56, "--row": 84, "--tile": 190, "--v2-mini": 88, "--np-w": 397, "--k-big-b": 1, "--hit": 13 }],
                              [PC, { "--fs": 15, "--ctl": 36, "--row": 60, "--cover": 44, "--v2-mini": 64 }]])
  for (const [k, v] of Object.entries(want)) assert.equal(n(sizesFor(screen), k), v, `${screen.w}: ${k}`);

// ---- Compact is smaller and Large is larger than Auto on every kind of screen, for text, buttons, covers, bar and big player
for (const screen of [PHONE, CAR, PC, { w: 820, h: 1180, touch: true }, { w: 1920, h: 1080, touch: true }])
  for (const k of ["--fs", "--ctl", "--row", "--tile", "--v2-mini", "--k-big", "--k-lyrics"]) {
    const [c, a, l] = ["compact", "auto", "large"].map((view) => n(sizesFor({ ...screen, view }), k));
    assert.ok(c < a && a < l, `${screen.w} ${k}: ${c} ${a} ${l}`);
  }

// ---- Auto: no jump between widths, and a larger touch screen gets larger sizes
for (let w = 330; w < 2600; w += 10) {
  const a = n(sizesFor({ w, h: 900, touch: true }), "--ctl"), b = n(sizesFor({ w: w + 10, h: 900, touch: true }), "--ctl");
  assert.ok(b >= a && b - a <= 1, `${w}: ${a} ${b}`);
}
assert.ok(n(sizesFor({ w: 1920, h: 1080, touch: true }), "--ctl") > 1.2 * 64);
assert.equal(n(sizesFor({ w: 932, h: 400, touch: true }), "--ctl"), 44, "a phone on its side is still a phone");

// ---- each slider moves its own thing and, where there is room, by what it says
const MAIN = { all: "--fs", text: "--fs", icons: "--icon", covers: "--tile", space: "--gap", bar: "--v2-mini", big: "--np-w", lyrics: "--k-lyrics" };
for (const s of SLIDERS) {
  const k = MAIN[s.id], at = (v) => n(sizesFor({ ...CAR, tune: { [s.id]: v } }), k);
  assert.ok(Math.abs(at(110) / at(100) - 1.1) < 0.03, `${s.id}: ${at(100)} ${at(110)}`);
  let was = 0; for (let v = s.min; v <= s.max; v += 5) { assert.ok(at(v) >= was, s.id); was = at(v); }
}
const big = sizesFor({ ...CAR, tune: { text: 130 } }), plain = sizesFor(CAR);
for (const k of ["--icon", "--tile", "--gap", "--ctl"]) assert.equal(big.css[k], plain.css[k], k);

// ---- whatever the sliders say, on any screen: numbers, a finger's size, rows that hold what is in them, buttons on a cover that do not meet
const ALL = (which) => Object.fromEntries(SLIDERS.map((s) => [s.id, s[which]]));
for (const screen of SCREENS) for (const view of ["auto", "compact", "large"]) for (const tune of [{}, ALL("min"), ALL("max"), ...SLIDERS.map((s) => ({ [s.id]: s.max })), ...SLIDERS.map((s) => ({ [s.id]: s.min }))]) {
  const r = sizesFor({ ...screen, view, tune }), why = JSON.stringify({ ...screen, view, tune });
  for (const [k, v] of Object.entries(r.css)) assert.ok(Number.isFinite(parseFloat(v)) && parseFloat(v) >= 0, `${k} ${v} ${why}`);
  assert.ok(n(r, "--ctl") >= (screen.touch ? (screen.w >= 1000 ? 44 : 36) : 26), why);
  assert.ok(n(r, "--fs") >= 12 && n(r, "--fs-s") >= 11, why);
  assert.ok(n(r, "--row") >= n(r, "--cover") + 5 && n(r, "--row") >= (n(r, "--fs") + n(r, "--fs-s")) * 1.4, why);
  assert.ok(n(r, "--tile") - 20 >= 2 * n(r, "--dot") + 10 && n(r, "--tile") <= screen.w, why);
  assert.ok(n(r, "--np-w") <= Math.max(300, screen.w * 0.42 + 1), why);
}

// ---- what reached its limit is named, and nothing is named without a slider
assert.deepEqual(sizesFor(CAR).held, []); assert.deepEqual(sizesFor(PHONE).held, []);
assert.ok(sizesFor({ ...PHONE, tune: { bar: 160 } }).held.includes("bar"));
assert.ok(!sizesFor({ ...PHONE, tune: { lyrics: 180 } }).held.length);

// ---- the name of a song keeps its room: first the label goes, then the heart
assert.equal(tightness(sizesFor(PHONE).css, 390), 0);
assert.ok(tightness(sizesFor({ ...PHONE, tune: { icons: 170 } }).css, 390) >= 1);
assert.equal(tightness(sizesFor({ ...PHONE, tune: ALL("max") }).css, 390), 2);

// ---- stored settings that are damaged, out of range or from another version
assert.deepEqual(cleanTune("{broken"), {}); assert.deepEqual(cleanTune(null), {}); assert.deepEqual(cleanTune("7"), {});
assert.deepEqual(cleanTune({ text: 999, icons: "120", covers: 100, space: NaN, other: 5, big: -4 }), { text: 160, icons: 120, big: 70 });
console.log("sizes: all checks passed");
