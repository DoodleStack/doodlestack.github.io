import assert from "node:assert/strict";
import { STEPS, WORKS, FAILS, NA, STATE_TEXT, TEST_MS, line, runCheck, browserOf, record, isRecord, tally, lineText, older, shouldOffer } from "../devcheck.js";

// ---- D2: the tests and their order
assert.deepEqual(STEPS.map((s) => s.id), ["volume", "drive", "seek", "locked", "offline", "save", "mic", "youtube", "soundcloud"]);
for (const s of STEPS) assert.ok(s.name && s.next && /\.$/.test(s.next), "every test has a name and a next step: " + s.id);
assert.deepEqual(STATE_TEXT, { works: "Works", fails: "Does not work", na: "Not possible here" });

// ---- D3: a line ends in one of three states; anything but Works carries exactly one next step
const S = STEPS[2];
assert.deepEqual(line(S, { state: WORKS, next: "ignored" }), { id: "seek", name: "Seeking", state: WORKS, next: "" });
assert.deepEqual(line(S, { state: FAILS }), { id: "seek", name: "Seeking", state: FAILS, next: S.next });
assert.deepEqual(line(S, { state: NA, next: " Do  this. ", note: "why" }), { id: "seek", name: "Seeking", state: NA, next: "Do this.", note: "why" });
assert.equal(line(S, { state: "great" }).state, FAILS, "an unknown state is never shown as working");
assert.equal(line(S, undefined).state, FAILS);
assert.equal(line(S, { state: FAILS, next: "x".repeat(500) }).next.length, 200);

// ---- the run: one after the other, in order; questions; a test that throws, hangs or is missing still gets its line
const order = [], asked = [], shown = [];
const probes = {
  volume: async () => { order.push("volume"); return { question: "Quieter?", yes: () => ({ state: WORKS }), no: { state: FAILS, next: "Other browser." } }; },
  drive: async () => { order.push("drive"); await new Promise((r) => setTimeout(r, 20)); return { state: NA, next: "Not from Drive." }; },
  seek: async () => { order.push("seek"); throw new Error("boom"); },
  locked: async () => { order.push("locked"); return { question: "Next song?", yes: { state: WORKS }, no: { state: FAILS } }; },
  offline: async () => { order.push("offline"); return { state: WORKS, note: "copy kept" }; },
  save: async () => { order.push("save"); return { question: "Skipped?", yes: { state: WORKS }, no: { state: FAILS } }; },
  mic: () => { order.push("mic"); return new Promise(() => {}); },          // never answers
  youtube: async () => { order.push("youtube"); return { state: "odd" }; },
};
const answers = { volume: true, locked: false, save: null };
const lines = await runCheck({ probes, ms: 60, ask: async (step, q) => { asked.push([step.id, q]); return answers[step.id]; }, show: (l, id) => shown.push([l.length, id]) });
assert.deepEqual(order, ["volume", "drive", "seek", "locked", "offline", "save", "mic", "youtube"], "one after the other, in the order of the list");
assert.deepEqual(asked, [["volume", "Quieter?"], ["locked", "Next song?"], ["save", "Skipped?"]]);
assert.deepEqual(lines.map((l) => l.state), [WORKS, NA, FAILS, FAILS, WORKS, NA, FAILS, FAILS, NA]);
assert.equal(lines[2].note, "boom");
assert.equal(lines[5].note, "not answered", "a skipped question is Not possible here, never Works");
assert.equal(lines[6].note, "no answer in time");
assert.equal(lines[8].id, "soundcloud");
for (const l of lines) assert.equal(!!l.next, l.state !== WORKS, "a next step exactly when it does not work: " + l.id);
assert.deepEqual(shown[0], [0, "volume"]); assert.deepEqual(shown.at(-1), [9, ""]);
assert.equal(shown.length, 10, "the screen is told before each test and once at the end");
assert.ok(TEST_MS >= 20000);
// stopped in the middle: no more tests are started
const few = await runCheck({ probes: { volume: async () => ({ state: WORKS }) }, ask: async () => true, stopped: (() => { let n = 0; return () => n++ > 0; })() });
assert.equal(few.length, 1);

// ---- D4: the record
assert.equal(browserOf("Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"), "Chrome 131");
assert.equal(browserOf("Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0"), "Edge 130");
assert.equal(browserOf("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1"), "Safari 18");
assert.equal(browserOf("Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0"), "Firefox 133");
assert.equal(browserOf("Mozilla/5.0 (Linux; Android 13; SAMSUNG) AppleWebKit/537.36 SamsungBrowser/25.0 Chrome/121.0.0.0 Safari/537.36"), "Samsung Internet 25");
assert.equal(browserOf(""), "Unknown browser");
const rec = record({ lines, name: "  Car ", ua: "x Chrome/131.0 Safari/537.36", version: "2.31.0", source: "drive", now: 1700000000000 });
assert.deepEqual({ ...rec, lines: 0 }, { at: 1700000000000, name: "Car", browser: "Chrome 131", version: "2.31.0", source: "drive", lines: 0 });
assert.equal(rec.lines.length, 9);
assert.equal(record({ lines: [], name: "", ua: "", version: "", source: "" }).name, "Device");
assert.ok(isRecord(rec)); assert.ok(!isRecord(null)); assert.ok(!isRecord({ at: "x", lines: [] })); assert.ok(!isRecord({ at: 1 }));
assert.equal(tally(rec), "2 of 9 work"); assert.equal(tally(null), "0 of 0 work");
assert.equal(lineText(rec.lines[0]), "Volume: Works.");
assert.equal(lineText(rec.lines[1]), "Playing from Drive: Not possible here. Not from Drive.");
// a record from another device's file is cleaned on the way in: states it does not know never read as Works
assert.equal(record({ lines: [{ id: "volume", state: "super" }, { id: "new-test", name: "New", state: WORKS }] }).lines[0].state, FAILS);

// ---- D5: offered once after an update that matters, never while music plays
assert.ok(older("2.9.0", "2.10.0")); assert.ok(!older("2.10.0", "2.9.0")); assert.ok(!older("2.30.0", "2.30.0")); assert.ok(older("", "2.30.0")); assert.ok(older("2.30", "2.30.1"));
const last = (version) => ({ at: 1, version, lines: [] });
assert.equal(shouldOffer({ mark: "2.30.0", offered: "", last: last("2.29.0"), playing: false }), true);
assert.equal(shouldOffer({ mark: "2.30.0", offered: "", last: last("2.29.0"), playing: true }), false, "never while music plays");
assert.equal(shouldOffer({ mark: "2.30.0", offered: "2.30.0", last: last("2.29.0"), playing: false }), false, "only once for an update");
assert.equal(shouldOffer({ mark: "2.30.0", offered: "2.28.0", last: last("2.29.0"), playing: false }), true, "again after the next update that matters");
assert.equal(shouldOffer({ mark: "2.30.0", offered: "", last: last("2.30.0"), playing: false }), false, "already checked with this TAPE");
assert.equal(shouldOffer({ mark: "2.30.0", offered: "", last: last("2.31.0"), playing: false }), false);
assert.equal(shouldOffer({ mark: "2.30.0", offered: "", last: null, playing: false }), true, "never checked");
assert.equal(shouldOffer({ mark: "", offered: "", last: null, playing: false }), false);
console.log("devcheck ok");
