// The volume guard's rules, each on its own, in a stand-in browser window that writes down what really happens: the
// loudness an element has at the moment the browser starts it, and what it is told in between two events. (The browser
// check tests/ui/check_volume_guard.py sees the whole; a rule that another rule covers up a moment later only shows here.)
import assert from "node:assert/strict";
import { makeGuard, START_VOLUME, UNKNOWN_LEVEL, EASE_MS, WATCH_MS } from "../volume.js";

/** kind: "takes" the volume, "deaf" (always reads 1), "liar" (takes it, but reads back full once `lying`). gain: is there Web Audio? */
function makeWindow({ kind = "takes", gain = true, saved = {} } = {}) {
  let now = 1000; const timers = [], on = {}, docOn = {}, store = { ...saved };
  const w = { log: [], gains: [], lying: false };
  class HTMLMediaElement {
    constructor() { this._v = 1; this._m = false; this.paused = true; this._on = {}; }
    addEventListener(ev, f) { (this._on[ev] ??= []).push(f); }
    fire(ev) { for (const f of this._on[ev] || []) f({ target: this }); }
    pause() { this.paused = true; w.log.push("pause"); }
    play() { this.paused = false; w.log.push({ started: true, volume: this._v, muted: this._m, routed: !!this._gain }); return Promise.resolve(); }
  }
  Object.defineProperty(HTMLMediaElement.prototype, "volume", { configurable: true, enumerable: true,
    get() { return kind === "deaf" || (kind === "liar" && w.lying) ? 1 : this._v; }, set(v) { w.log.push({ told: v }); if (kind !== "deaf") this._v = v; } });
  Object.defineProperty(HTMLMediaElement.prototype, "muted", { configurable: true, enumerable: true, get() { return this._m; }, set(v) { this._m = v; } });
  class AudioContext {
    constructor() { this.state = "running"; this.destination = {}; }
    createGain() { const g = { gain: { value: 1, cancelScheduledValues() {} }, connect(to) { w.log.push({ gainOpenAt: g.gain.value, to: to === undefined ? "" : "out" }); } }; w.gains.push(g); return g; }
    createMediaElementSource(el) { return { connect: (g) => { el._gain = g; } }; }
    resume() { return Promise.resolve(); }
  }
  Object.assign(w, {
    HTMLMediaElement, DOMException: class extends Error { constructor(m, n) { super(m); this.name = n; } }, navigator: {}, performance: { now: () => now },
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    document: { createElement: () => new HTMLMediaElement(), querySelectorAll: () => [], addEventListener: (ev, f) => { (docOn[ev] ??= []).push(f); } },
    addEventListener: (ev, f) => { (on[ev] ??= []).push(f); }, removeEventListener: (ev, f) => { on[ev] = (on[ev] || []).filter((x) => x !== f); },
    setInterval: (f, ms) => { timers.push({ f, ms, at: now + ms, again: true }); }, setTimeout: (f, ms) => { timers.push({ f, ms, at: now + ms }); },
    pass(ms) { for (const end = now + ms; now < end;) { now += 20; for (const t of [...timers]) if (now >= t.at) { if (t.again) t.at = now + t.ms; else timers.splice(timers.indexOf(t), 1); t.f(); } } },
    message(from, origin, data) { for (const f of on.message || []) f({ source: from, origin, data: JSON.stringify(data) }); },
    store,
  });
  if (gain) w.AudioContext = AudioContext;
  return w;
}
const near = (a, b, why) => assert.ok(Math.abs(a - b) < 0.002, `${why}: ${a} is not ${b}`);
const starts = (w) => w.log.filter((x) => x.started);
const element = (w) => new w.HTMLMediaElement();

{ // ---- an element is at its limit when the browser starts it, not a moment later
  const w = makeWindow({ saved: { tapeVolume: "0.4" } }), g = makeGuard(w), a = element(w);
  g.setLevel(a, () => 0.5); await a.play(); a.fire("playing"); w.pass(EASE_MS + 100); near(a._v, 0.2, "master × level");
  a._v = 0.9;                                              // something turned it up behind our back while it stood still
  a.paused = true; a.fire("pause"); w.log.length = 0;
  await a.play();
  near(starts(w)[0].volume, 0.2, "the volume at the moment play() reaches the browser");
}
{ // ---- the first sound after opening the page comes up slowly, from nothing
  const w = makeWindow({ saved: { tapeVolume: "1" } }), g = makeGuard(w), a = element(w); g.setLevel(a, () => 1);
  await a.play(); assert.equal(starts(w)[0].volume, 0); a.fire("playing");
  w.pass(EASE_MS / 2); assert.ok(a._v > 0.3 && a._v < 0.7, "half way: " + a._v);
  w.pass(EASE_MS); assert.equal(a._v, 1);
}
{ // ---- whoever sets a volume: it never reaches the browser, not even for a moment
  const w = makeWindow({ saved: { tapeVolume: "0.3" } }), g = makeGuard(w), a = element(w); g.setLevel(a, () => 1);
  await a.play(); a.fire("playing"); w.pass(EASE_MS + 100); w.log.length = 0;
  a.volume = 1;
  assert.ok(w.log.every((x) => !(x.told > 0.302)), "told the browser: " + JSON.stringify(w.log)); near(a._v, 0.3, "stays at its limit");
}
{ // ---- turned up behind our back: noticed within one look, and counted
  const w = makeWindow({ saved: { tapeVolume: "0.3" } }), g = makeGuard(w), a = element(w); g.setLevel(a, () => 1);
  await a.play(); a.fire("playing"); w.pass(EASE_MS + 100); const before = g.caught;
  a._v = 1; w.pass(WATCH_MS + 40); near(a._v, 0.3, "brought back"); assert.equal(g.caught, before + 1);
}
{ // ---- nothing sounds before the saved volume has been read; not found within 3 seconds: the start volume
  const w = makeWindow(), g = makeGuard(w), a = element(w); g.setLevel(a, () => 1);
  await a.play(); a.fire("playing"); w.pass(EASE_MS + 500);
  assert.equal(a._v, 0, "silent while the saved volume is not known");
  w.pass(1500); near(a._v, START_VOLUME, "then the start volume");
  const w2 = makeWindow(), g2 = makeGuard(w2), b = element(w2); g2.setLevel(b, () => 1);
  g2.settle(0.25); await b.play(); b.fire("playing"); w2.pass(EASE_MS + 100); near(b._v, 0.25, "the volume from the player's own storage");
  const c = element(w2); await c.play(); w2.pass(300); near(c._v, 0.25 * UNKNOWN_LEVEL, "an element nobody gave a level");
}
{ // ---- a browser that does not take the volume: our own gain, in place and at the limit before the first sound
  const w = makeWindow({ kind: "deaf", saved: { tapeVolume: "0.5" } }), g = makeGuard(w), a = element(w); g.setLevel(a, () => 0.5);
  assert.equal(g.strong, true);
  await a.play(); assert.equal(starts(w)[0].routed, true, "routed through our gain before the browser starts it");
  assert.equal(w.log.find((x) => x.to === "out").gainOpenAt, 0, "the gain is closed when it is connected");
  a.fire("playing"); w.pass(EASE_MS + 100); near(w.gains[0].gain.value, 0.25, "the gain does the turning down");
  g.setMuted(true); assert.equal(w.gains[0].gain.value, 0); assert.equal(a._m, true);
}
{ // ---- neither a volume nor a gain: it is not played at all
  const w = makeWindow({ kind: "deaf", gain: false, saved: { tapeVolume: "0.5" } }), g = makeGuard(w), a = element(w), told = []; g.on((what) => told.push(what));
  await assert.rejects(a.play(), (e) => e.name === "NotSupportedError");
  assert.equal(starts(w).length, 0, "never started"); assert.equal(a._m, true); assert.ok(told.includes("blocked") && g.blocked);
}
{ // ---- it says it plays at something else than we set: not trusted any more, our gain takes over
  const w = makeWindow({ kind: "liar", saved: { tapeVolume: "0.5" } }), g = makeGuard(w), a = element(w); g.setLevel(a, () => 1);
  assert.equal(g.strong, false); await a.play(); a.fire("playing"); w.pass(EASE_MS + 100);
  w.lying = true; w.pass(WATCH_MS + 40);
  assert.equal(g.strong, true); assert.ok(a._gain, "routed"); near(a._gain.gain.value, 0.5, "through the gain");
}
{ // ---- players of other sites: covered until they report our volume, closed when they do not
  const frameOf = () => { const box = new Set(["hide"]); const sent = [];
    return { sent, frame: { src: "", contentWindow: { postMessage: (m) => sent.push(JSON.parse(m)) } }, cover: { classList: { add: (c) => box.add(c), remove: (c) => box.delete(c) }, get off() { return box.has("hide"); } } }; };
  const URL_YT = "https://www.youtube-nocookie.com/embed/abcdefg?autoplay=1", FROM = "https://www.youtube-nocookie.com";
  const w = makeWindow({ saved: { tapeVolume: "0.5" } }), g = makeGuard(w), want = Math.round(0.5 * UNKNOWN_LEVEL * 100);
  let failed = 0; const f = frameOf(); g.openFrame(f.frame, f.cover, URL_YT, () => { failed++; }, 2000);
  assert.equal(f.cover.off, false, "covered from the start"); assert.ok(f.frame.src.includes("mute=1"));
  w.message(f.frame.contentWindow, FROM, { info: { volume: 100 } });
  assert.equal(f.cover.off, false, "still covered while it is loud"); assert.deepEqual(f.sent.at(-1).args, [want]); assert.ok(!f.sent.some((m) => m.func === "unMute"));
  w.message(f.frame.contentWindow, "https://evil.example", { info: { volume: want } }); assert.equal(f.cover.off, false, "another site cannot answer for it");
  w.message(f.frame.contentWindow, FROM, { info: { volume: want } });
  assert.equal(f.cover.off, true); assert.equal(f.sent.at(-1).func, "unMute");
  const caught = g.caught; w.message(f.frame.contentWindow, FROM, { info: { volume: 90 } });
  assert.deepEqual(f.sent.at(-1).args, [want], "turned itself up: set back"); assert.equal(g.caught, caught + 1);
  w.pass(5000); assert.equal(failed, 0);
  const s = frameOf(); g.openFrame(s.frame, s.cover, URL_YT, () => { failed++; }, 2000); w.pass(2300);
  assert.equal(failed, 1, "no answer: given up"); assert.equal(s.frame.src, "about:blank"); assert.equal(s.cover.off, false);
  // where TAPE turns the sound down itself it cannot do that inside another site: not opened
  const w2 = makeWindow({ kind: "deaf", saved: { tapeVolume: "0.5" } }), g2 = makeGuard(w2), n = frameOf(); let no = 0;
  g2.openFrame(n.frame, n.cover, URL_YT, () => { no++; }, 2000); assert.equal(no, 1); assert.equal(n.frame.src, "", "never opened");
  g.openFrame(n.frame, n.cover, "https://evil.example/x", () => { no++; }, 2000); assert.equal(no, 2); assert.equal(n.frame.src, "");
}
console.log("volume guard: all rules hold");
