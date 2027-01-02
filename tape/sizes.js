/* How big everything is. One pure function works out every size from the screen, the view (Auto, Compact, Large) and the
   owner's own sliders; app.js puts the answer on the page as the style tokens that app.css and tape.css read.
   The same tokens in the two style sheets are only what shows before this file has run.

   Between the measured screens (a phone, a car at 1280 x 720) sizes are blended, so there is no jump at one width; on a
   touch screen larger than that they grow with it. Nothing here may make the page unusable: every size has a floor a finger
   (or a mouse) can still hit, and what would not fit the screen is held back and named in `held`. */

/** The sliders, in the order shown. min, max in percent; 100 = what the view gives. */
export const SLIDERS = [
  { id: "all", name: "Everything", min: 70, max: 150 },
  { id: "text", name: "Text", min: 80, max: 160 },
  { id: "icons", name: "Icons and buttons", min: 70, max: 170 },
  { id: "covers", name: "Covers", min: 60, max: 220 },
  { id: "space", name: "Spacing", min: 50, max: 180 },
  { id: "bar", name: "Player bar", min: 80, max: 160 },
  { id: "big", name: "Big player", min: 70, max: 150 },
  { id: "side", name: "Side player width", min: 60, max: 180, beside: true },   // only where the big player stands beside the songs
  { id: "lyrics", name: "Lyrics", min: 70, max: 180 },
];
export const STEP = 5;
export const VIEWS = ["auto", "compact", "large"];

/* One set per kind of screen. text: title size, small, large; tile: text under a cover (title, artist). */
const SETS = {
  mouse: { fs: 15, fsS: 13, fsL: 17, ctl: 36, ctlS: 30, icon: 20, row: 60, cover: 44, gap: 8, play: 50, tile: 132, tileText: 46, pad: 20, pill: 34, round: 44, mini: 64, dot: 32, tileFs: 13, tileFsS: 12 },
  mouseCompact: { fs: 14, fsS: 12.5, fsL: 16, ctl: 34, ctlS: 28, icon: 19, row: 54, cover: 40, gap: 8, play: 46, tile: 112, tileText: 42, pad: 16, pill: 32, round: 40, mini: 58, dot: 30, tileFs: 12.5, tileFsS: 11.5 },
  phone: { fs: 16, fsS: 13.5, fsL: 18, ctl: 44, ctlS: 36, icon: 22, row: 64, cover: 46, gap: 8, play: 56, tile: 132, tileText: 46, pad: 20, pill: 40, round: 44, mini: 64, dot: 32, tileFs: 13.5, tileFsS: 12.5 },
  phoneCompact: { fs: 14, fsS: 12.5, fsL: 16, ctl: 40, ctlS: 32, icon: 19, row: 56, cover: 40, gap: 8, play: 48, tile: 112, tileText: 42, pad: 16, pill: 34, round: 40, mini: 58, dot: 30, tileFs: 12.5, tileFsS: 11.5 },
  phoneLarge: { fs: 19, fsS: 16, fsL: 22, ctl: 52, ctlS: 42, icon: 27, row: 80, cover: 58, gap: 10, play: 66, tile: 160, tileText: 58, pad: 18, pill: 46, round: 50, mini: 76, dot: 38, tileFs: 17, tileFsS: 14.5 },
  car: { fs: 19, fsS: 16, fsL: 22, ctl: 64, ctlS: 56, icon: 30, row: 84, cover: 62, gap: 12, play: 84, tile: 190, tileText: 68, pad: 32, pill: 56, round: 60, mini: 88, dot: 32, tileFs: 19, tileFsS: 15 },
  carCompact: { fs: 16.5, fsS: 14.5, fsL: 19, ctl: 56, ctlS: 48, icon: 26, row: 70, cover: 52, gap: 10, play: 68, tile: 150, tileText: 58, pad: 24, pill: 48, round: 52, mini: 74, dot: 32, tileFs: 16, tileFsS: 13.5 },
  carLarge: { fs: 23, fsS: 19, fsL: 27, ctl: 76, ctlS: 64, icon: 36, row: 102, cover: 76, gap: 14, play: 100, tile: 240, tileText: 82, pad: 32, pill: 66, round: 70, mini: 104, dot: 40, tileFs: 23, tileFsS: 18 },
};
const TEXT = ["fs", "fsS", "fsL", "tileFs", "tileFsS", "tileText"], BUTTONS = ["ctl", "ctlS", "icon", "play", "pill", "round", "dot"];
const COVERS = ["cover", "tile"], SPACE = ["gap", "pad"];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const mix = (a, b, t) => Object.fromEntries(Object.keys(a).map((k) => [k, a[k] + (b[k] - a[k]) * t]));
const px = (v) => Math.round(v * 2) / 2 + "px", ratio = (v) => String(Math.round(v * 1000) / 1000);

/** The sliders as stored, made safe: unknown names go, numbers stay within their range. */
export function cleanTune(raw) {
  let t = raw; if (typeof t === "string") { try { t = JSON.parse(t); } catch (e) { t = null; } }
  const out = {};
  for (const s of SLIDERS) { const v = Math.round(Number(t && typeof t === "object" ? t[s.id] : NaN)); if (v && v !== 100) out[s.id] = clamp(v, s.min, s.max); }
  return out;
}

/** What Auto takes this screen for, and how far it is between a phone (0) and a car's screen (1). */
export function screenKind(w, h, touch) {
  if (!touch) return { name: "computer", t: w >= 1000 ? 1 : clamp((w - 600) / 400, 0, 1) };
  // A phone on its side is wide but low: it stays a phone. From 1000 px the page has its wide layout, made for car sizes.
  const t = w >= 1000 ? 1 : Math.min(clamp((w - 600) / 400, 0, 1), clamp((h - 400) / 200, 0, 1));
  return { name: t === 1 ? "car or large tablet" : t > 0 ? "tablet" : "phone", t };
}

/** A song's row when the sizes leave its name too little room: what gives way, in this order. 0 nothing, 1 the language label,
    2 also the heart (it stays in the song's ⋮ menu and under a swipe). `width` is the list's own width in px. */
export function tightness(css, width) {
  const v = (name) => parseFloat(css[name]), name = width - v("--pad") - v("--cover") - 2 * v("--ctl") - 36, enough = 5 * v("--fs"), label = 5.6 * v("--fs-s");
  return name - label >= enough ? 0 : name >= enough ? 1 : 2;
}

/** Every size for one screen. `coarse`: the browser itself says it is a touch screen; some cars say they have a mouse and get the
    touch sizes after the first touch, but keep the half-screen player.
    Returns { css: {token: value}, held: [slider ids that reached what fits], kind, beside: the big player leaves room for the songs }. */
export function sizesFor({ w, h, touch = false, coarse = touch, view = "auto", tune = {} }) {
  const { name, t } = screenKind(w, h, touch), k = {};
  for (const s of SLIDERS) k[s.id] = (cleanTune(tune)[s.id] || 100) / 100;
  const held = new Set(), cap = (v, max, ...ids) => { if (v <= max + 0.01) return v; for (const id of ids) if (k[id] > 1) held.add(id); return max; };
  const floor = (v, min, ...ids) => { if (v >= min - 0.01) return v; for (const id of ids) if (k[id] < 1) held.add(id); return min; };

  let s = view === "large" ? mix(SETS.phoneLarge, SETS.carLarge, touch ? t : 0)
    : !touch ? (view === "compact" ? SETS.mouseCompact : SETS.mouse)
    : view === "compact" ? mix(SETS.phoneCompact, SETS.carCompact, t) : mix(SETS.phone, SETS.car, t);
  // Larger screens than the ones the sets were measured on: part of the extra room goes into size, the rest shows more songs.
  const grow = touch ? (t === 1 ? 1 + clamp(Math.min(w / 1280, h / 720) - 1, 0, 0.7) * 0.6 : 1) : 1 + clamp(Math.min(w / 1920, h / 1000) - 1, 0, 0.6) * 0.5;
  s = { ...s };
  const tileBase = s.tile * grow;
  for (const key of Object.keys(s)) s[key] *= grow * k.all;
  const wide = touch && w >= 1000, beside = w > 900;               // beside: the big player stands next to the songs (app.css: from 901 px)
  const slim = wide && coarse;                                     // there it is the car's panel (tape.css), elsewhere half the screen
  const panel0 = clamp(w * 0.31, 360, 560 * grow);

  const beforeRow = s.row - s.cover;
  for (const key of TEXT) s[key] *= k.text;
  for (const key of BUTTONS) s[key] *= k.icons;
  for (const key of COVERS) s[key] *= k.covers;
  for (const key of SPACE) s[key] *= k.space;
  // floors: what an eye can read and a finger or a mouse can hit
  s.fsS = floor(s.fsS, 11, "all", "text"); s.fs = floor(s.fs, 12, "all", "text"); s.fsL = Math.max(s.fsL, s.fs + 1); s.tileFsS = Math.max(s.tileFsS, 11); s.tileFs = Math.max(s.tileFs, 11.5);
  s.ctl = floor(s.ctl, wide ? 44 : touch ? 36 : 26, "all", "icons"); s.ctlS = floor(s.ctlS, wide ? 40 : touch ? 30 : 22, "all", "icons");
  s.round = Math.max(s.round, s.ctl * 0.9); s.icon = Math.max(s.icon, 14);

  s.pad = cap(s.pad, w * 0.06, "space", "all");

  // the big player: its panel grows to the side, its contents only as far as the height holds them, its buttons as far as five fit beside each other
  const used = slim ? 400 : 425, still = slim ? 140 : 105, coverMin = h * 0.13;
  const bigMax = Math.max(0.6, (h - still - coverMin) / used), viewBig = view === "large" ? 1.1 : view === "compact" ? 0.88 : 1;
  const bigWant = k.big * k.all * viewBig, big = cap(bigWant * (wide ? grow : 1), bigMax, "big", "all");
  const carPanel = cap(clamp(panel0 * bigWant * (1 + Math.max(0, k.icons - 1) / 2), 300, 1e4), w * 0.42, ...(slim ? ["big", "all"] : []));
  // its own slider works on top of that; the songs keep enough for their own top row: 44 % of a touch screen and 480 px, 36 % and 380 px with a mouse
  const sideways = (base) => (k.side === 1 ? base : cap(floor(base * k.side, 300, "side"), Math.max(base, touch ? Math.min(w * 0.56, w - 480) : Math.min(w * 0.64, w - 380)), "side"));
  const panel = !beside ? w : sideways(slim ? carPanel : w / 2);
  const five = (panel - 56) / (slim ? 330 : 290);
  const bigB = Math.max(cap(big * k.icons, Math.min(bigMax, five), "icons", "big"), slim ? 0.65 : h < 500 ? 0.6 : 0.75), bigT = Math.max(Math.min(big * k.text, bigMax * 1.1), 0.7);

  // the top: on a phone the round buttons have their own row, on a wide screen they share one with the tabs; beside a half-screen player there is half the room
  const left = w - (slim || (beside && !touch) ? panel : wide ? carPanel * Math.max(1, k.side) : 0);
  if (k.side > 1 && beside) s.pad = cap(s.pad, left * 0.06, "space", "all");
  const room0 = left - 2 * s.pad;
  s.round = cap(s.round, Math.max(wide ? (room0 * 0.62 - 50) / 7.4 : (room0 - 40) / 5.6, 32), "icons", "all");
  s.pill = Math.max(cap(s.pill, wide ? room0 * 0.075 : w * 0.17, "icons", "all"), s.fsS * 1.4 + 8);
  s.cover = cap(s.cover, Math.min(w * 0.24, h * 0.3), "covers", "all");
  s.tile = floor(s.tile, touch ? 96 : 84, "covers", "all");
  s.tile = cap(s.tile, (wide ? left : w) * 0.9, "covers", "all");
  // the two round buttons on a cover never meet, and the invisible margin for a finger around them (app and car sizes) ends before the other one
  s.dot = Math.max(Math.min(s.dot, (s.tile - 20) * 0.34), 24);
  const hit = (wide && view !== "compact") || view === "large" ? clamp((s.tile - 40 - 2 * s.dot) / 2, 0, 13) : 0;
  const lines = (s.fs + s.fsS) * 1.4 + 6;
  s.row = Math.max(s.cover + beforeRow * k.space, s.cover + 6, lines, s.ctl + 2);
  s.tileText = Math.max(s.tileText, (s.tileFs + s.tileFsS) * 1.4 + 9 * grow);

  // the player bar: everything in it grows together, and stops when the width is used up (app.css shows more buttons on wider screens).
  // The name keeps room for about ten letters.
  const n = w < 480 ? 2 : w < 900 ? 5 : w < 1100 ? 7 : w < 1280 || touch ? 9 : 12;
  s.mini = Math.max(s.mini, s.ctl + 12);
  const need = n * s.ctl + 2 * (s.mini - 16) + 5 * s.fs + (w >= 900 ? 6.5 * s.fsS : 0), room = w - 50 - n * 12 - (n === 12 ? 110 : 0);
  const bar = cap(k.bar, Math.max(room / need, 0.4), "bar", "icons", "text", "all");
  s.mini = Math.max(s.mini * bar, (s.fs + s.fsS) * bar * 1.3 + 14);

  // the songs keep a good part of the height: what stands above and below them gives way first
  const around = (wide ? s.round + s.pill + 70 : 2 * s.round + 2 * s.pill + s.fsL * 1.6 + s.fsS * 1.4 * (k.text > 1 ? 1 : 0) + s.mini + 70), most = h * (wide ? 0.5 : 0.56);
  if (around > most && (k.all > 1 || k.icons > 1 || k.bar > 1 || k.text > 1)) {
    const f = Math.max(0.6, most / around); s.round *= f; s.pill = Math.max(s.pill * f, s.fsS * 1.4 + 4);
    for (const id of ["all", "icons"]) if (k[id] > 1) held.add(id);
  }

  const css = {
    "--fs": px(s.fs), "--fs-s": px(s.fsS), "--fs-l": px(s.fsL), "--ctl": px(s.ctl), "--ctl-s": px(s.ctlS), "--icon": px(s.icon), "--row": Math.round(s.row) + "px", "--cover": px(s.cover),
    "--gap": px(s.gap), "--v2-gap": px(s.gap * 1.2), "--pad": px(s.pad), "--play": px(s.play), "--tile": Math.round(s.tile) + "px", "--tile-base": Math.round(tileBase) + "px", "--tile-text": Math.round(s.tileText) + "px",
    "--tile-fs": px(s.tileFs), "--tile-fs-s": px(s.tileFsS), "--dot": px(s.dot), "--hit": px(hit), "--v2-pill": px(s.pill), "--v2-round": px(s.round), "--v2-mini": px(s.mini),
    "--bar-ctl": px(Math.max(s.ctl * bar, touch ? 32 : 24)), "--bar-ctl-s": px(Math.max(s.ctlS * bar, touch ? 30 : 22)), "--bar-icon": px(s.icon * bar), "--bar-fs": px(s.fs * bar), "--bar-fs-s": px(s.fsS * bar),
    "--k-icons": ratio(s.icon / 20), "--k-space": ratio(k.space), "--k-big": ratio(big), "--k-big-b": ratio(bigB), "--k-big-i": ratio(Math.max(0.6, Math.min(big * k.icons, bigB * 1.35))), "--k-big-t": ratio(bigT),
    "--k-lyrics": ratio(clamp(k.lyrics * k.text * k.all * (wide ? grow : 1) * (view === "large" ? 1.1 : view === "compact" ? 0.88 : 1), 0.5, 2.4)),
    "--np-w": Math.round(panel) + "px", "--np-cover": Math.round(clamp(h - still - used * Math.max(bigB, big), coverMin, h * 0.25 * Math.max(1, big, slim ? k.side : 1))) + "px",
  };
  return { css, held: [...held], kind: name, beside };
}
