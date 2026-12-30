// Run: node web/player/dev/test_shuffle.mjs
import assert from "node:assert/strict";
import { MODES, DEFAULT_MODE, FAV_TIMES, SET_SIZE, modeOf, modeName, leadArtist, albumKey, modeWeight, pickShuffled } from "../shuffle.js";
import { nextId } from "../library.js";

/** A repeatable stand-in for Math.random. */
function seeded(seed = 1) { let x = seed; return () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; }; }
const NOW = Date.UTC(2026, 11, 30), DAY = 86400000;
const S = (id, artist, extra = {}) => ({ id, title: "Song " + id, artist, album: "", added: NOW - 400 * DAY, plays: 0, lastPlayed: 0, fav: false, ...extra });
const lib = (songs) => { const m = new Map(songs.map((s) => [s.id, s])); return (id) => m.get(id); };
/** Play a whole list through from `first`: every song once. Returns the ids in the order played. */
function playAll(songs, mode, first, random = seeded(7), extra = {}) {
  const song = lib(songs), played = new Set([first]), trail = [first];
  for (;;) {
    const cur = trail[trail.length - 1], pool = songs.map((s) => s.id).filter((id) => id !== cur && !played.has(id));
    if (!pool.length) return trail;
    const id = pickShuffled(pool, { mode, song, current: cur, recent: trail.slice(-12), random, now: NOW, ...extra });
    assert.ok(pool.includes(id), `${mode}: picked a song that may not play`);
    played.add(id); trail.push(id);
  }
}
/** How often each id is picked as the very next song. */
function tally(songs, mode, current, extra = {}, n = 4000) {
  const song = lib(songs), random = seeded(3), count = {};
  const pool = songs.map((s) => s.id).filter((id) => id !== current);
  for (let i = 0; i < n; i++) { const id = pickShuffled(pool, { mode, song, current, recent: current ? [current] : [], random, now: NOW, ...extra }); count[id] = (count[id] || 0) + 1; }
  return count;
}

// the list of modes
assert.equal(MODES[0].id, DEFAULT_MODE);
assert.equal(new Set(MODES.map((m) => m.id)).size, MODES.length);
for (const m of MODES) assert.ok(m.name && m.hint && m.hint.length <= 70, m.id);          // a hint fits on one line of the list
assert.equal(modeOf("albums"), "albums"); assert.equal(modeOf("nonsense"), "mix"); assert.equal(modeOf(undefined), "mix"); assert.equal(modeOf(true), "mix");
assert.equal(modeName("artists"), "Spread artists"); assert.equal(modeName("?"), "Mix");

// who the artist is, which album
assert.equal(leadArtist({ artist: "Kygo feat. Selena Gomez" }), "kygo");
assert.equal(leadArtist({ artist: "KYGO & Sasha Sloan" }), "kygo");
assert.equal(leadArtist({ artist: "Kygo, Ellie Goulding" }), "kygo");
assert.equal(leadArtist({ artist: "Aurora" }), leadArtist({ artist: "AURORA" }));
assert.equal(leadArtist({ artist: "Without You" }), "without you");                       // "with" inside a word is not a separator
assert.equal(leadArtist({ artist: "" }), ""); assert.equal(leadArtist(null), "");
assert.equal(albumKey({ album: "", artist: "Kygo" }), "");
assert.notEqual(albumKey({ album: "Greatest Hits", artist: "ABBA" }), albumKey({ album: "Greatest Hits", artist: "Queen" }));
assert.equal(albumKey({ album: "Kids", artist: "Kygo" }), albumKey({ album: "KIDS", artist: "Kygo feat. X" }));

// every mode: each song exactly once, whatever the library looks like (no artist, no album, one song, all the same artist)
const odd = [S("1", ""), S("2", "", { album: "A" }), S("3", "X", { album: "A" }), S("4", "X"), S("5", "X", { fav: true, plays: 50, lastPlayed: NOW - DAY }), S("6", "Y", { added: NOW })];
for (const m of MODES) {
  for (const set of [odd, odd.slice(0, 1), odd.slice(2, 5), odd.slice(0, 2)]) {
    const order = playAll(set, m.id, set[0].id);
    assert.deepEqual([...order].sort(), set.map((s) => s.id).sort(), m.id);
  }
  assert.equal(pickShuffled([], { mode: m.id, song: lib(odd), current: "1" }), null);
}
// an unknown mode behaves as Mix instead of failing
assert.ok(["2", "3"].includes(pickShuffled(["2", "3"], { mode: "nonsense", song: lib(odd), current: "1" })));

// Mix: every song gets its turn about equally often
{ const c = tally([S("a", "A"), S("b", "B"), S("c", "C"), S("d", "D"), S("e", "E")], "mix", "a");
  for (const id of ["b", "c", "d", "e"]) assert.ok(c[id] > 850 && c[id] < 1150, `mix ${id} ${c[id]}`); }

// listening habits count in every mode: a song that is skipped a lot comes up less
for (const m of MODES.filter((x) => !["albums"].includes(x.id))) {
  const c = tally([S("a", "A"), S("b", "B"), S("c", "C")], m.id, "a", { weight: (id) => (id === "b" ? 0.15 : 1) });
  assert.ok((c.b || 0) < c.c / 3, `${m.id}: skipped song ${c.b} of ${c.c}`);
}

// Spread artists: never the same artist twice in a row while another artist is left; never the same album back to back
{
  const songs = []; let n = 0;
  for (const [artist, k] of [["A", 6], ["B", 6], ["C", 6], ["D", 6]]) for (let i = 0; i < k; i++) songs.push(S(String(++n), artist));
  for (let seed = 1; seed <= 20; seed++) {
    const order = playAll(songs, "artists", "1", seeded(seed)), song = lib(songs);
    for (let i = 1; i < order.length; i++) assert.notEqual(song(order[i]).artist, song(order[i - 1]).artist, `seed ${seed} at ${i}`);
  }
  // Mix, for comparison, does put one artist twice in a row in this library
  const song = lib(songs); let twice = 0;
  for (let seed = 1; seed <= 20; seed++) { const o = playAll(songs, "mix", "1", seeded(seed)); for (let i = 1; i < o.length; i++) if (song(o[i]).artist === song(o[i - 1]).artist) twice++; }
  assert.ok(twice > 20, "mix repeats artists: " + twice);
  // "feat." counts as the same artist; with one artist only it still plays everything
  const feat = [S("1", "Kygo"), S("2", "Kygo feat. Z"), S("3", "Sigrid")];
  assert.equal(pickShuffled(["2", "3"], { mode: "artists", song: lib(feat), current: "1", recent: ["1"], random: seeded(1) }), "3");
  assert.equal(pickShuffled(["2"], { mode: "artists", song: lib(feat), current: "1", recent: ["1"], random: seeded(1) }), "2");
  // the last three artists stay away when the list is big enough
  const many = "ABCDEFGH".split("").flatMap((a, i) => [S("x" + i, a), S("y" + i, a), S("z" + i, a)]);
  const o = playAll(many, "artists", "x0", seeded(5)), sm = lib(many);
  for (let i = 3; i < 15; i++) assert.ok(![1, 2, 3].some((b) => sm(o[i - b]).artist === sm(o[i]).artist), "artist came back within three at " + i);
}

// Favourites more often: about three times as often, and the others still play
{ const c = tally([S("a", "A"), S("f", "F", { fav: true }), S("n", "N")], "favourites", "a");
  assert.ok(c.f / c.n > FAV_TIMES * 0.8 && c.f / c.n < FAV_TIMES * 1.25, `fav ${c.f} : ${c.n}`); assert.ok(c.n > 500);
  // the heart can come from elsewhere (each person's own hearts)
  const d = tally([S("a", "A"), S("f", "F"), S("n", "N")], "favourites", "a", { fav: (s) => s.id === "n" });
  assert.ok(d.n > d.f * 2); }

// Least played: never played first, then seldom played; Most played the other way round
{ const songs = [S("a", "A"), S("never", "B"), S("once", "C", { plays: 1 }), S("often", "D", { plays: 30 })];
  const c = tally(songs, "rare", "a");
  assert.ok(c.never > c.once * 3 && c.once > (c.often || 0) * 20, JSON.stringify(c));
  const order = playAll(songs, "rare", "a", seeded(2)); assert.equal(order[order.length - 1], "often");
  const t = tally(songs, "top", "a"); assert.ok(t.often > t.once * 5 && t.once > t.never, JSON.stringify(t)); }

// Not heard lately: long ago before yesterday; never played counts as long ago
{ const c = tally([S("a", "A"), S("yesterday", "B", { lastPlayed: NOW - DAY, plays: 3 }), S("spring", "C", { lastPlayed: NOW - 200 * DAY, plays: 3 }), S("never", "D")], "forgotten", "a");
  assert.ok(c.spring > (c.yesterday || 0) * 50 && c.never > c.spring, JSON.stringify(c)); }

// Newest first: added this week before last year; equal dates are equal
{ const c = tally([S("a", "A"), S("today", "B", { added: NOW }), S("month", "C", { added: NOW - 30 * DAY }), S("old", "D")], "new", "a");
  assert.ok(c.today > c.month * 5 && c.month > (c.old || 0) * 5, JSON.stringify(c));
  const e = tally([S("a", "A"), S("b", "B"), S("c", "C")], "new", "a"); assert.ok(Math.abs(e.b - e.c) < 300); }
assert.equal(modeWeight("new", S("x", "X", { added: NOW + 5 * DAY }), { now: NOW }), 1);          // a clock that is wrong does not break it
assert.equal(modeWeight("rare", S("x", "X", { plays: -3 }), { now: NOW }), 1);
assert.equal(modeWeight("mix", null), 1);

// Stay in the mood: the same language and genre before something else, and not the same artist straight away
{ const cur = S("a", "A", { langs: ["ur"], genre: "Pop", year: "2015" });
  const songs = [cur, S("like", "B", { langs: ["ur"], genre: "Pop", year: "2016" }), S("far", "C", { langs: ["no"], genre: "Metal", year: "1980" }), S("same", "A", { langs: ["ur"], genre: "Pop", year: "2015" })];
  const c = tally(songs, "mood", "a");
  assert.ok(c.like > (c.far || 0) * 20, JSON.stringify(c)); assert.equal(c.same, undefined); }

// Whole albums: an album plays to its end in the order of the list, then another one starts at its first song
{
  const songs = [S("k1", "Kygo", { album: "Kids" }), S("s1", "Sigrid", { album: "Sucker" }), S("k2", "Kygo", { album: "Kids" }), S("lone", "Atif"),
                 S("s2", "Sigrid", { album: "Sucker" }), S("k3", "Kygo feat. X", { album: "Kids" }), S("s3", "Sigrid", { album: "Sucker" })];
  for (let seed = 1; seed <= 12; seed++) {
    const o = playAll(songs, "albums", "k2", seeded(seed)).join(" ");
    assert.ok(o.startsWith("k2 k1 k3"), o);                                    // started inside the album: the rest of it follows, first song first
    assert.ok(o.includes("s1 s2 s3"), o);                                      // the next album starts at its first song and plays whole
  }
  assert.equal(pickShuffled(["s1", "k2", "s2", "s3"], { mode: "albums", song: lib(songs), current: null, random: () => 0.99 }), "s1");      // the start of a shuffled list too
}

// Artist sets: three by one artist, then another artist
{
  const songs = []; let n = 0;
  for (const artist of ["A", "B", "C"]) for (let i = 0; i < 6; i++) songs.push(S(String(++n), artist));
  for (let seed = 1; seed <= 12; seed++) {
    const o = playAll(songs, "sets", "1", seeded(seed)), song = lib(songs), runs = [];
    for (const id of o) { const a = song(id).artist; if (runs.length && runs[runs.length - 1][0] === a) runs[runs.length - 1][1]++; else runs.push([a, 1]); }
    assert.ok(runs.slice(0, 4).every(([, k]) => k === SET_SIZE), `seed ${seed}: ${JSON.stringify(runs)}`);
    assert.ok(runs.every(([, k], i) => k <= SET_SIZE || i === runs.length - 1), JSON.stringify(runs));      // only the last artist left may run longer
  }
}

// nextId hands the choice to the mode, and keeps its own rules: nothing twice, stop at the end, start over with repeat
{
  const order = ["a", "b", "c"], seen = [];
  const opt = (o) => ({ shuffle: true, repeat: "off", manual: false, played: new Set(), pick: (pool) => { seen.push(pool.join("")); return pool[pool.length - 1]; }, ...o });
  assert.equal(nextId(order, "a", opt()), "c"); assert.equal(seen.pop(), "bc");
  assert.equal(nextId(order, "a", opt({ played: new Set(["c"]) })), "b");
  seen.length = 0;
  assert.equal(nextId(order, "a", opt({ played: new Set(["b", "c"]) })), null); assert.equal(seen.length, 0);
  assert.equal(nextId(order, "a", opt({ played: new Set(["b", "c"]), repeat: "all" })), "c");
  assert.equal(nextId(order, "a", opt({ repeat: "one" })), "a");
  assert.equal(nextId(order, "a", opt({ shuffle: false })), "b");
}
console.log("shuffle: ok");
