// The tests behind "Check this device". Each one tries the real thing in this browser and answers in the shape
// devcheck.js expects. Everything the tests need from the player comes in as `deps`, so nothing here reaches into the page's
// own state. Sound made here goes through the volume guard like every other sound in TAPE.
import { WORKS, FAILS, NA } from "./devcheck.js";

/** How loud the test song plays, as a part of TAPE's volume. */
export const TEST_LEVEL = 0.12;
export const PLAY_MS = 12000, SEEK_MS = 10000, MIC_MS = 20000, FRAME_MS = 9000;
/** Addresses the two site windows are tried with (the first YouTube video; the track from SoundCloud's own examples). */
export const YOUTUBE_TEST = "https://www.youtube.com/watch?v=jNQXAC9IVRw", SOUNDCLOUD_TEST = "https://soundcloud.com/forss/flickermood";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** Resolves true as soon as `test()` holds, false after `ms`. */
async function until(test, ms, step = 150) {
  for (const end = Date.now() + ms; Date.now() < end; await wait(step)) if (test()) return true;
  return test();
}

/**
 * deps: guard, win, sourceKind ("drive" | "pc" | "browser"), quiet(), tones(), volumeAnswer(yes) -> {ok, text, note, next},
 * testSong() -> song or null, audioUrl(song) -> {url, owned} or null, counts() -> usage counters,
 * saveTest() -> {waiting} (throws with a reason), frame, cover, embedUrl(url).
 */
export function makeProbes(deps) {
  const { guard, win } = deps, nav = win.navigator;
  let heard = null;                                        // the test song, kept from "playing" for "seeking"

  async function startSong() {
    const song = await deps.testSong();
    if (!song) return { none: true };
    const got = await deps.audioUrl(song);
    if (!got) return { why: "the song could not be opened" };
    const a = new win.Audio(); guard.setLevel(a, () => TEST_LEVEL); a.preload = "auto"; a.src = got.url;
    heard = { a, got };
    try { await a.play(); } catch (e) { return { why: e?.message || "the browser would not play it" }; }
    return (await until(() => a.currentTime >= 0.8, PLAY_MS)) ? { ok: true } : { why: "no sound started in " + PLAY_MS / 1000 + " seconds" };
  }
  function endSong() {
    if (!heard) return;
    const { a, got } = heard; heard = null;
    a.pause(); a.removeAttribute("src"); a.load();
    if (got.owned) win.URL.revokeObjectURL(got.url);
  }

  async function site(address, name) {
    if (nav.onLine === false) return { state: NA, next: "Connect to the internet, then run the check again." };
    if (guard.strong) return { state: NA, note: "TAPE turns the sound down itself in this browser and cannot do that inside another site's window" };
    const src = deps.embedUrl(address);
    let failed = false, close = () => {};
    try {
      close = guard.openFrame(deps.frame, deps.cover, src, () => { failed = true; }, FRAME_MS);
      const ok = await until(() => failed || deps.cover.classList.contains("hide"), FRAME_MS + 2000, 60);
      return ok && !failed ? { state: WORKS } : { state: FAILS, note: `the ${name} window did not answer` };
    } finally { close(); deps.frame.src = "about:blank"; deps.cover.classList.remove("hide"); }
  }

  return {
    async volume() {
      deps.quiet(); await deps.tones();
      return { question: "Two soft tones were played. Was the second tone much quieter than the first?",
               yes: () => { deps.volumeAnswer(true); return { state: WORKS }; },
               no: () => { const said = deps.volumeAnswer(false); return { state: FAILS, note: said.note, next: said.next }; } };
    },
    async drive() {
      if (deps.sourceKind !== "drive") return { state: NA, next: "Nothing to do here: this device does not play from Google Drive." };
      deps.quiet();
      const r = await startSong();
      if (r.none) return { state: NA, next: "Add a song to the Drive folder, then run the check again." };
      return r.ok ? { state: WORKS } : { state: FAILS, note: r.why };
    },
    async seek() {
      try {
        if (!heard) { deps.quiet(); const r = await startSong(); if (r.none) return { state: NA, next: "Add a song, then run the check again." }; if (!r.ok) return { state: FAILS, note: r.why }; }
        const a = heard.a;
        if (!(await until(() => Number.isFinite(a.duration) && a.duration > 0, SEEK_MS))) return { state: FAILS, note: "the length of the song is not known" };
        if (a.duration < 4) return { state: NA, next: "The test song is too short. Play a longer song once, then run the check again." };
        const to = Math.min(a.duration / 2, a.currentTime + 60);
        a.currentTime = to;
        const there = await until(() => !a.seeking && a.currentTime >= to - 0.5, SEEK_MS);
        const on = there && await until(() => a.currentTime >= to + 0.4, SEEK_MS);
        return on ? { state: WORKS } : { state: FAILS, note: there ? "the song stopped after the jump" : "the song did not jump" };
      } finally { endSong(); }
    },
    async locked() {
      if ((deps.counts()["play:next-hidden"] || 0) > 0) return { state: WORKS, note: "seen on this device" };
      return { question: "Has the next song started by itself while this screen was locked or TAPE was behind another app? If you have not tried it, skip this test.",
               yes: { state: WORKS }, no: { state: FAILS, next: "Keep TAPE on the screen while it plays, and tell whoever looks after TAPE." } };
    },
    async offline() {
      if (!nav.serviceWorker || !win.caches) return { state: NA, next: "This browser keeps no copy of TAPE at this address. Keep the internet on when you open it." };
      const files = ["./", "app.js", "app.css"].map((f) => new win.URL(f, win.location.href).href);
      const kept = await Promise.all(files.map((f) => win.caches.match(f, { ignoreSearch: true })));
      if (kept.every(Boolean) && nav.serviceWorker.controller) return { state: WORKS };
      return { state: FAILS, note: nav.serviceWorker.controller ? "the copy is not complete yet" : "the copy is not in use yet" };
    },
    async save() {
      let r;
      try { r = await deps.saveTest(); } catch (e) {
        return { state: FAILS, note: e?.message || String(e), next: deps.sourceKind === "pc" ? "Tell whoever looks after TAPE that the playlists on the PC need a look."
          : deps.sourceKind === "browser" ? "Free some space on this device, then run the check again." : "" };
      }
      if (r.waiting) return { state: FAILS, note: `${r.waiting} playlist change${r.waiting === 1 ? " is" : "s are"} not saved yet`, next: "Keep TAPE open with internet until the dot on Playlists is gone, then run the check again." };
      return { state: WORKS };
    },
    async mic() {
      if (!nav.mediaDevices?.getUserMedia) return { state: NA, next: "This browser gives TAPE no microphone. Type instead of speaking here." };
      let stream;
      try {
        stream = await Promise.race([nav.mediaDevices.getUserMedia({ audio: true }), wait(MIC_MS).then(() => { throw new Error("no answer to the microphone question"); })]);
        const live = stream.getAudioTracks().some((t) => t.readyState === "live");
        return live ? { state: WORKS } : { state: FAILS, note: "the microphone gave no sound", next: "Check that a microphone is connected, then run the check again." };
      } catch (e) {
        if (e?.name === "NotFoundError") return { state: NA, next: "No microphone was found. Connect one, then run the check again." };
        return { state: FAILS, note: e?.name === "NotAllowedError" ? "not allowed" : e?.message || String(e) };
      } finally { stream?.getTracks().forEach((t) => t.stop()); }
    },
    youtube: () => site(YOUTUBE_TEST, "YouTube"),
    soundcloud: () => site(SOUNDCLOUD_TEST, "SoundCloud"),
    /** Stops anything a test left sounding (the window was closed in the middle). */
    stop() { endSong(); },
  };
}
