// "Check this device": the tests, their order, how one test ends, and the record that is kept. No screen and no browser
// calls in here; devprobes.js does the testing and the page shows it. Each test ends as Works, Does not work or Not
// possible here, and anything but Works carries exactly one next step. What only a person can judge comes back from a
// test as one yes or no question.

export const WORKS = "works", FAILS = "fails", NA = "na";
export const STATE_TEXT = { [WORKS]: "Works", [FAILS]: "Does not work", [NA]: "Not possible here" };
/** The newest version that changed sound, sign-in or storage: after it, TAPE offers the check once. Raise it in such a release. */
export const CHECK_AFTER = "2.30.0";
/** A test that gives no answer for this long ends as Does not work. A question waits for the person without a limit. */
export const TEST_MS = 25000;

/** The tests, in the order they run. `next` is the next step when a test gives none of its own. */
export const STEPS = [
  { id: "volume", name: "Volume", next: "Run the check again somewhere quiet." },
  { id: "drive", name: "Playing from Drive", next: "Sign in to Google again in Settings, then run the check again." },
  { id: "seek", name: "Seeking", next: "Reload TAPE once, then run the check again." },
  { id: "locked", name: "Next song with the screen locked", next: "Lock the screen near the end of a song once, then run the check again." },
  { id: "offline", name: "Starting without internet", next: "Open TAPE once with internet, wait a minute, then run the check again." },
  { id: "save", name: "Saving a playlist", next: "Check the internet and the sign-in, then run the check again." },
  { id: "mic", name: "Microphone", next: "Allow the microphone for TAPE in the browser's site settings, then run the check again." },
  { id: "youtube", name: "YouTube window", next: "Use the link that opens the song on YouTube instead." },
  { id: "soundcloud", name: "SoundCloud window", next: "Use the link that opens the song on SoundCloud instead." },
];

const text = (v, max) => String(v || "").replace(/\s+/g, " ").trim().slice(0, max);

/** One finished line: a known state, and one next step unless it works. */
export function line(step, result) {
  const state = [WORKS, FAILS, NA].includes(result?.state) ? result.state : FAILS;
  const out = { id: step.id, name: step.name, state, next: state === WORKS ? "" : text(result?.next, 200) || step.next };
  const note = text(result?.note, 160); if (note) out.note = note;
  return out;
}

const within = (promise, ms, timer) => new Promise((resolve, reject) => {
  const t = timer(() => reject(new Error("no answer in time")), ms);
  Promise.resolve(promise).then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
});

/**
 * Run every test, one after the other. `probes[id]()` gives `{state, next?, note?}` or `{question, yes, no}` (each a
 * result, or a function that gives one). `ask(step, question)` resolves to true, false or null (skipped).
 * `show(lines, runningId)` is called before each test and at the end. A test that throws or is missing still gets a line.
 */
export async function runCheck({ probes, ask, show = () => {}, stopped = () => false, ms = TEST_MS, timer = setTimeout }) {
  const lines = [];
  for (const step of STEPS) {
    if (stopped()) break;
    show(lines, step.id);
    let r;
    try {
      if (!probes[step.id]) r = { state: NA, next: "Update TAPE, then run the check again." };
      else {
        r = await within(probes[step.id](), ms, timer);
        if (r && r.question) {
          const said = await ask(step, text(r.question, 240));
          const pick = said === null || said === undefined ? { state: NA, note: "not answered" } : said ? r.yes : r.no;
          r = typeof pick === "function" ? await pick() : pick;
        }
      }
    } catch (e) { r = { state: FAILS, note: text(e?.message || e, 160) }; }
    lines.push(line(step, r));
  }
  show(lines, "");
  return lines;
}

/** The browser's name and main version from its user agent, e.g. "Chrome 131". Order matters: most say Safari and Chrome. */
export function browserOf(ua) {
  const s = String(ua || ""), hit = (re) => (re.exec(s) || [])[1];
  for (const [name, re] of [["Edge", /Edg(?:e|A|iOS)?\/(\d+)/], ["Samsung Internet", /SamsungBrowser\/(\d+)/], ["Opera", /OPR\/(\d+)/], ["Firefox", /(?:Firefox|FxiOS)\/(\d+)/],
                            ["Chrome", /(?:Chrome|CriOS)\/(\d+)/], ["Safari", /Version\/(\d+)[\d.]* .*Safari/]]) {
    const v = hit(re); if (v) return `${name} ${v}`;
  }
  return "Unknown browser";
}

/** The record that is kept and sent with the usage notes: which device, browser, when, which TAPE, and every line. */
export function record({ lines, name, ua, version, source, now = Date.now() }) {
  return { at: now, name: text(name, 40) || "Device", browser: browserOf(ua), version: text(version, 20), source: text(source, 20),
           lines: (lines || []).slice(0, STEPS.length).map((l) => line(STEPS.find((s) => s.id === l.id) || { id: text(l.id, 20), name: text(l.name, 60), next: "Run the check again." }, l)) };
}

/** Is this a record a device could have made? (What the PC shows comes from files other devices wrote.) */
export const isRecord = (r) => !!r && typeof r === "object" && Number.isFinite(r.at) && Array.isArray(r.lines);

/** "7 of 9 work" */
export function tally(rec) {
  const all = rec?.lines || [], ok = all.filter((l) => l.state === WORKS).length;
  return `${ok} of ${all.length} work`;
}

/** One line as text: "Seeking: Does not work. Reload TAPE once, then run the check again." */
export const lineText = (l) => `${l.name}: ${STATE_TEXT[l.state] || STATE_TEXT[FAILS]}.` + (l.next ? " " + l.next : "");

/** Is version a older than b? ("2.9.0" is older than "2.10.0"; anything unreadable counts as 0.) */
export function older(a, b) {
  const p = (v) => String(v || "").split(".").map((n) => parseInt(n, 10) || 0);
  const x = p(a), y = p(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0); }
  return false;
}

/**
 * Offer the check now? Once per update that touched sound, sign-in or storage (`mark` is the newest such version),
 * only when the last check was made with an older TAPE, and never while music plays.
 */
export function shouldOffer({ mark, offered, last, playing }) {
  if (playing || !mark) return false;
  if (offered && !older(offered, mark)) return false;             // already offered for this update
  return !isRecord(last) || older(last.version, mark);
}
