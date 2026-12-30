// Who counts as a child, which covers a child sees, how far a mark reaches, and the grown-ups' code.
import assert from "node:assert/strict";
import { childLooks, childMaySee, markReaches, nextMark, codeHash } from "../kids.js";

const kid = { id: "kid1", child: true }, mum = { id: "mum1" }, list = [kid, mum];
const who = (o) => childLooks({ list, where: "drive", ...o });
assert.equal(who({ me: kid }), true);
assert.equal(who({ me: mum }), false);
assert.equal(who({ me: mum, screen: true }), true, "children watch this screen");
assert.equal(who({ me: mum, ready: false }), true, "not known yet: careful");
assert.equal(who({ me: null }), true, "nobody chosen, a child in the house");
assert.equal(who({ me: null, list: [mum] }), false, "no child in the house: nothing changes");
assert.equal(who({ me: null, where: "pc" }), false, "the PC itself, where the people are managed");
assert.equal(who({ me: kid, where: "pc" }), true);
assert.equal(who({ me: kid, where: "browser" }), false, "songs of this browser only have no marks");
assert.equal(who({ me: { id: "kid1" } }), true, "the list knows better than the copy on the device");
assert.equal(who({ me: { id: "kid1", child: true }, list: [{ id: "kid1" }] }), false, "no child any more");
assert.equal(who({ me: { id: "kid2", child: true }, list: [] }), true, "offline: what the device keeps");

for (const [m, sees] of [["", true], ["fine", true], ["hide", false], ["suspect", false], [null, false], [undefined, false]]) assert.equal(childMaySee({ coverMark: m }), sees, String(m));
assert.equal(childMaySee(null), false);

const s = (id, pic, album = "", artist = "A") => ({ id, pic, album, artist });
const songs = [s(1, "x", "LP"), s(2, "y", "lp"), s(3, "x", "Hits", "B"), s(4, "z", "LP", "B"), s(5, "", "LP")];
assert.deepEqual(markReaches(songs, songs[0], "hide").map((q) => q.id), [1, 2, 3]);
assert.deepEqual(markReaches(songs, songs[0], "fine").map((q) => q.id), [1, 3]);
assert.deepEqual(["", "fine", "hide", "suspect", null].map((m) => nextMark({ coverMark: m }).mark), ["hide", "hide", "fine", "fine", "hide"]);

assert.equal(await codeHash("4711", "salt"), "83b411ce1948ff24af80825bb147fff33d43da26cefdb317be51d5ac67ce7dc0");      // the same value stands in tests/test_covermarks.py
console.log("kids ok");
