// Shuffle modes: how the next song is chosen while shuffle is on. Pure functions; app.js gives them the songs.
// Every mode keeps the two rules shuffle already had: no song twice until all have played (the caller passes only
// songs not yet played), and songs that are often skipped come up less (`weight`, from the listening habits).
import { fold, likeness, weightedPick } from "./library.js";

/** The modes, in the order of the list. `id` is what is saved; `name` and `hint` are shown. */
export const MODES = [
  { id: "mix", name: "Mix", hint: "Any song, in any order." },
  { id: "artists", name: "Spread artists", hint: "Not the same artist or album twice in a row." },
  { id: "favourites", name: "Favourites more often", hint: "Songs with a heart come up about three times as often." },
  { id: "rare", name: "Least played", hint: "Songs you have never or seldom played come first." },
  { id: "forgotten", name: "Not heard lately", hint: "Songs you have not played for a long time come first." },
  { id: "new", name: "Newest first", hint: "Songs you added most recently come first." },
  { id: "top", name: "Most played", hint: "Your most played songs come up more often." },
  { id: "mood", name: "Stay in the mood", hint: "The next song is like this one: language, genre, years." },
  { id: "albums", name: "Whole albums", hint: "One album from start to end, then another one by chance." },
  { id: "sets", name: "Artist sets", hint: "Three songs by one artist, then another artist." },
];
export const DEFAULT_MODE = "mix";
export const FAV_TIMES = 3;            // a favourite is this many times as likely
export const SPREAD = 3;               // "Spread artists": none of the last this-many artists again, when the list allows it
export const SET_SIZE = 3;             // "Artist sets": songs in a row by one artist
const DAY = 86400000, YEAR_DAYS = 365;

/** A saved value as a mode id; anything unknown is the default. */
export const modeOf = (id) => (MODES.some((m) => m.id === id) ? id : DEFAULT_MODE);
export const modeName = (id) => MODES.find((m) => m.id === modeOf(id)).name;

/** The first artist named: "Kygo feat. Selena Gomez" and "Kygo & Sasha Sloan" are both Kygo. Empty for an unknown artist. */
export function leadArtist(song) {
  return fold((song && song.artist) || "").split(/\s*(?:,|;|&|\+|\/|\bfeat\.?\s|\bft\.?\s|\bfeaturing\s|\bwith\s)\s*/)[0].trim();
}
/** Album and its first artist together, so two albums called "Greatest Hits" stay apart. Empty when the song has no album. */
export function albumKey(song) { return song && fold(song.album || "") ? fold(song.album) + "|" + leadArtist(song) : ""; }

/** How much a mode likes a song, before the listening habits. 1 is neutral. */
export function modeWeight(mode, song, { fav = (s) => !!s.fav, now = Date.now(), current = null } = {}) {
  if (!song) return 1;
  const plays = Math.max(0, Number(song.plays) || 0);
  if (mode === "favourites") return fav(song) ? FAV_TIMES : 1;
  if (mode === "rare") return 1 / (1 + plays) ** 2;                                   // never played 1, once 1/4, nine times 1/100
  if (mode === "top") return (1 + plays) ** 1.2;
  if (mode === "forgotten") {                                                         // never played counts as a year ago
    const days = song.lastPlayed > 0 ? Math.min(YEAR_DAYS, Math.max(0, (now - song.lastPlayed) / DAY)) : YEAR_DAYS;
    return (1 + days) ** 1.5;
  }
  if (mode === "new") return 1 / (1 + Math.max(0, (now - (Number(song.added) || 0)) / DAY) / 7) ** 1.5;       // a week old: about a third
  if (mode === "mood") return current ? (0.5 + likeness(current, song)) ** 2 : 1;
  return 1;
}

/**
 * The next song for shuffle.
 * @param {string[]} pool   Ids that may play now (not the current one, none already played), in the order of the list.
 * @param {object} ctx
 * @param {string} ctx.mode             One of MODES.
 * @param {(id:string)=>object} ctx.song  The song for an id (title, artist, album, plays, lastPlayed, added, langs, genre, year).
 * @param {string|null} [ctx.current]   Id playing now.
 * @param {string[]} [ctx.recent]       Ids played before, oldest first, ending with the current one.
 * @param {(song:object)=>boolean} [ctx.fav]
 * @param {(id:string)=>number} [ctx.weight]  Listening habits: below 1 for songs often skipped.
 * @returns {string|null}
 */
export function pickShuffled(pool, ctx) {
  if (!pool.length) return null;
  const { song, current = null, recent = [], weight = () => 1, random = Math.random, now = Date.now(), fav } = ctx;
  const mode = modeOf(ctx.mode), cur = current ? song(current) : null;
  const pick = (ids, w = () => 1) => weightedPick(ids, ids.map((id) => Math.max(1e-9, w(id) * weight(id))), random);
  const liked = (id) => modeWeight(mode, song(id), { fav, now, current: cur });

  if (mode === "albums") {
    const key = albumKey(cur);
    const rest = key ? pool.filter((id) => albumKey(song(id)) === key) : [];
    if (rest.length) return rest[0];                                                  // the album goes on, in the order of the list
    const start = albumKey(song(pick(pool)));                                         // another album by chance (a song without one plays alone)
    return start ? pool.find((id) => albumKey(song(id)) === start) : pick(pool);
  }
  if (mode === "sets") {
    const artist = leadArtist(cur);
    let run = 0;
    for (let i = recent.length - 1; i >= 0 && artist && leadArtist(song(recent[i])) === artist; i--) run++;
    const same = artist ? pool.filter((id) => leadArtist(song(id)) === artist) : [];
    if (same.length && run < SET_SIZE) return pick(same);
    const others = pool.filter((id) => !artist || leadArtist(song(id)) !== artist);
    return pick(others.length ? others : pool);
  }
  if (mode === "artists" || mode === "mood") {
    // Leave out the artists just heard (and the album playing); when the list is too small for that, leave out fewer.
    const album = albumKey(cur);
    const heard = recent.slice(-(mode === "mood" ? 1 : SPREAD)).map((id) => leadArtist(song(id))).filter(Boolean);
    for (let n = heard.length; n >= 0; n--) {
      const avoid = new Set(heard.slice(heard.length - n));
      const ok = pool.filter((id) => !avoid.has(leadArtist(song(id))) && !(n && album && albumKey(song(id)) === album));
      if (ok.length) return pick(ok, liked);
    }
  }
  return pick(pool, liked);
}
