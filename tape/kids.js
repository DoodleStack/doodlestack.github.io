// Covers that are not for children: who counts as a child here, which covers it sees, the grown-ups' code, and the PC's
// list of covers to look at. One area of the player. The marks themselves are made and kept by the PC (covermarks.py).
// This keeps pictures away in normal use. It is not a lock: whoever can open the music folder can see everything in it.

/** Only these covers are shown to a child: nothing speaks against them, or a grown-up said they are fine. Not known (null) is not shown. */
export const childMaySee = (song) => !!song && (song.coverMark === "" || song.coverMark === "fine");

/**
 * Is a child looking? `me` is who is listening, `list` everyone, `ready` whether that was read yet, `screen` this
 * device's setting "children watch this screen", `where` "pc" (the PC itself), "lan", "drive" or "browser" (songs of this browser only).
 * Nobody chosen counts as a child once there is one in the house, except on the PC itself, where the people are managed.
 */
export function childLooks({ me, list = [], ready = true, screen = false, where }) {
  if (where === "browser") return false;
  if (!ready || screen) return true;
  if (me) return !!(list.find((p) => p.id === me.id) || me).child;
  return where !== "pc" && list.some((p) => p.child);
}

const album = (s) => (s.album ? `${s.album}|${s.artist || ""}`.trim().toLowerCase() : "");
/** Which songs a mark reaches: the same picture; "hide" also the same album (as the PC does it). */
export function markReaches(songs, song, mark) {
  const a = mark === "hide" ? album(song) : "";
  return songs.filter((s) => s.pic && (s.pic === song.pic || (a && album(s) === a)));
}
/** What the song's menu offers: the mark a tap sets, and its words. */
export const nextMark = (song) => (song.coverMark === "hide" || song.coverMark === "suspect" ? { mark: "fine", label: "Children may see this cover" } : { mark: "hide", label: "Cover not for children" });

/** The code as the PC keeps it: PBKDF2-SHA256, hex (profiles.py, code_hash). */
export const CODE_ROUNDS = 100000;
export async function codeHash(code, salt, subtle = crypto.subtle) {
  const enc = new TextEncoder(), key = await subtle.importKey("raw", enc.encode(code), "PBKDF2", false, ["deriveBits"]);
  const bits = await subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: CODE_ROUNDS }, key, 256);
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const SHOWN = 60;                                  // covers per page in the PC's list
const FILTERS = [["suspect", "To look at"], ["hide", "Hidden"], ["fine", "Fine"], ["", "No sign"]];
const inFilter = (c, f) => (c.mark ?? "suspect") === f;

/**
 * @param {object} page
 *   $, state, settings, people, where() (see childLooks), change(song, {coverMark}) (saves a mark), postJson, follow (a PC job),
 *   toast, button, repaint() (draws every cover again), reload(), readPeople() (everyone as the PC has it now, or null)
 */
export function createKids({ $, state, settings, people, where, change, postJson, follow, toast, button, repaint, reload, readPeople }) {
  let screen = false, ready = false, early = null, painted = null;              // early: who was here last time, until the people are read
  const on = () => childLooks({ me: people.me, list: people.list, ready, screen, where: where(), ...(ready ? {} : early) });
  const drawnFor = () => (painted = on());
  const anyChild = () => people.list.some((p) => p.child);
  /** Draw the covers again when it changed who is looking. */
  function look() { if (painted !== null && on() !== painted) { drawnFor(); repaint(); } }

  // ---------- the grown-ups' code ----------
  let answer = null;
  async function codeRight(code) {
    if (where() !== "drive") return !!(await postJson("api/profiles", { action: "code", code })).ok;
    return await codeHash(code, people.childCode.salt) === people.childCode.hash;
  }
  /** Is a grown-up here? Asks for the code when there is one. */
  function grownUp() {
    if (!people.childCode) return Promise.resolve(true);
    $("kcCode").value = ""; $("kcCodeSays").textContent = ""; $("codeDialog").showModal(); $("kcCode").focus();
    return new Promise((resolve) => { answer = resolve; });
  }
  const answered = (ok) => { const a = answer; answer = null; if (a) a(ok); };
  $("kcCodeGo").onclick = async () => {
    try {
      if (await codeRight($("kcCode").value.trim())) { answered(true); $("codeDialog").close(); return; }
      $("kcCodeSays").textContent = "That is not the code."; $("kcCode").select();
    } catch (e) { $("kcCodeSays").textContent = "Could not check the code: " + e.message; }
  };
  $("kcCode").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); $("kcCodeGo").click(); } });
  $("kcCodeNo").onclick = () => $("codeDialog").close();
  $("codeDialog").addEventListener("close", () => answered(false));

  // ---------- Settings ----------
  $("kidScreen").onchange = async () => {
    const want = $("kidScreen").checked;
    if (!want && !(await grownUp())) { $("kidScreen").checked = true; return; }
    screen = want; await settings.set("kidScreen", screen); look();
  };
  function renderSettings() {
    $("kidScreenLine").classList.toggle("hide", where() === "browser" || !(anyChild() || screen)); $("kidScreen").checked = screen;
    $("kidBox").classList.toggle("hide", !anyChild());
    $("kidCodeSays").textContent = people.childCode ? "A code is set. An empty box takes it away." : "No code: anyone can choose another person.";
  }
  $("kidCodeSet").onclick = async () => {
    try {
      const { on: set } = await postJson("api/profiles", { action: "setCode", code: $("kidCode").value.trim() });
      people.childCode = set; $("kidCode").value = ""; renderSettings(); toast(set ? "Code set" : "No code any more");
    } catch (e) { toast(e.message); }
  };

  // ---------- one song's cover ----------
  function showInMenu(song) {
    $("sdKids").classList.toggle("hide", where() === "browser" || !anyChild() || on() || !song.pic);
    $("sdKids").textContent = nextMark(song).label;
  }
  async function mark(song, to) {
    const reach = markReaches(state.all, song, to), before = reach.map((s) => [s, s.coverMark]), was1 = song.coverMark;
    for (const s of reach) s.coverMark = to;
    try { await change(song, { coverMark: to }); } catch (e) { for (const [s, m] of before) s.coverMark = m; toast("Not saved: " + e.message); return; }
    const n = reach.length === 1 ? "" : ` (${reach.length} songs)`;
    toast(to === "hide" ? `Children no longer see this cover${n}` : to === "fine" ? `Children may see this cover${n}` : "As it was",
          to ? { label: "Undo", run: async () => { await mark(song, was1 === "hide" || was1 === "fine" ? was1 : ""); if (was1 === "suspect") for (const [s, m] of before) s.coverMark = m; } } : undefined);
  }

  // ---------- the PC's list of covers ----------
  let covers = [], filter = "suspect", shown = SHOWN;
  async function loadReview() {
    $("kcSays").textContent = "Reading the covers…"; $("kcGrid").replaceChildren();
    try {
      const r = await fetch("api/tools/covers/review", { cache: "no-store" }), got = await r.json();
      if (!r.ok) throw new Error(got.error || r.status);
      covers = got.covers;
    } catch (e) { $("kcSays").textContent = "Could not read the covers: " + e.message; return; }
    shown = SHOWN; renderReview();
  }
  function renderReview() {
    if (on()) {                                                                  // a child sits at the PC
      $("kcFilters").replaceChildren(); $("kcGrid").replaceChildren(); $("kcMore").classList.add("hide");
      $("kcSays").textContent = "Choose a grown-up under Settings, Who is listening, to see this list."; return;
    }
    $("kcFilters").replaceChildren(...FILTERS.map(([key, label]) => {
      const b = button(`${label} ${covers.filter((c) => inFilter(c, key)).length}`, () => { filter = key; shown = SHOWN; renderReview(); });
      b.type = "button"; b.setAttribute("aria-pressed", String(filter === key)); return b;
    }));
    const list = covers.filter((c) => inFilter(c, filter));
    $("kcGrid").replaceChildren(...list.slice(0, shown).map((c) => {
      const card = document.createElement("div"); card.className = "kcCard";
      const img = new Image(); img.loading = "lazy"; img.alt = `Cover of ${c.album || c.title}`; img.src = `api/cover/${encodeURIComponent(c.id)}?p=${c.pic}`;
      const name = document.createElement("span"); name.textContent = `${c.artist ? c.artist + " · " : ""}${c.album || c.title}` + (c.songs > 1 ? ` (${c.songs} songs)` : "");
      const why = document.createElement("span"); why.className = "dim"; why.textContent = c.mark === "suspect" || c.mark == null ? c.why : "";
      const act = document.createElement("div"); act.className = "bar";
      if (c.mark !== "fine") act.append(button("Fine", () => say(c, "fine"), `Children may see the cover of ${c.album || c.title}`));
      if (c.mark !== "hide") act.append(button("Hide", () => say(c, "hide"), `Hide the cover of ${c.album || c.title} from children`));
      card.append(img, name, why, act); return card;
    }));
    $("kcMore").classList.toggle("hide", list.length <= shown);
    $("kcSays").textContent = list.length ? "" : filter === "suspect" ? "Nothing to look at." : "None.";
  }
  async function say(c, to) {
    const song = state.byId.get(c.id) || { id: c.id };
    try { await change(song, { coverMark: to }); } catch (e) { $("kcSays").textContent = "Not saved: " + e.message; return; }
    await reload();
    try { covers = (await (await fetch("api/tools/covers/review", { cache: "no-store" })).json()).covers || covers; } catch (e) { c.mark = to; }
    renderReview();
  }
  $("kcMore").onclick = () => { shown += SHOWN; renderReview(); };
  $("kcCheck").onclick = async () => {
    try {
      follow(await postJson("api/tools/covers/check"), async (j) => {
        const r = j.result; await reload(); await loadReview();
        $("tStatus").textContent = `${r.asked} songs asked about · ${r.found} marked explicit · ${r.unknown} not in the catalogue` + (r.failed ? ` · ${r.failed} without an answer, asked again next time` : "") + (r.left ? ` · ${r.left} still to ask` : "");
      });
    } catch (e) { $("tStatus").textContent = e.message; }
  };

  /** Everyone was read (or what this device saw last): from now on it is known who is looking. */
  function peopleRead() { ready = true; look(); }
  /** Has the PC changed who is a child, or the code, while this page stayed open? */
  async function readAgain() {
    if (!ready || document.hidden || where() === "browser") return;
    let got = null; try { got = await readPeople(); } catch (e) { return; }
    if (!got || !Array.isArray(got.profiles)) return;
    people.list = got.profiles; people.childCode = got.childCode || null;
    if (people.me) people.me = got.profiles.find((p) => p.id === people.me.id) || people.me;
    look();
  }
  const READ_AGAIN_MS = 5 * 60 * 1000;
  setInterval(readAgain, READ_AGAIN_MS);
  document.addEventListener("visibilitychange", readAgain);

  return {
    on, grownUp, renderSettings, showInMenu, loadReview, peopleRead,
    /** Is this song's cover kept from whoever is looking? */
    hides: (song) => drawnFor() && !childMaySee(song),
    /** A picture from outside the library (a shop, YouTube): nobody has looked at it, so a child gets none. */
    outside: (url) => (url && !drawnFor() ? url : ""),
    /** Leaving a child for a grown-up needs the code; between children it does not. */
    mayBecome: async (p) => screen || p.child || !on() || grownUp(),
    markFromMenu: (song) => mark(song, nextMark(song).mark),
    async start() {
      screen = await settings.get("kidScreen", false) === true;
      const known = await settings.get("peopleKnown", null);
      if (known) early = { me: await settings.get("profile", null), list: known.list || [], ready: true };
    },
  };
}
