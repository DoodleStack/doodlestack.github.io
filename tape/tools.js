// Library tools on the PC, the window with its tabs: import with past imports, watched folders, followed links, duplicates, low
// quality, naming songs, checking songs, covers, export, what the devices sent, marked for deletion, activity. One area of the
// player, taken out of app.js as it was. What it needs from the page comes in as `page`, what others may use is what
// createTools gives back. Three tabs have files of their own (songs.js, details.js, kids.js) and are opened through `load`.
import { clock, size, songKey } from "./library.js";
import { postJson, rowOf, button } from "./parts.js";
import * as Check from "./devcheck.js";

/**
 * @param {object} page
 *   $ (element by id), state (the page's shared state), settings (this device's store), onPc() (the music is this PC's folder),
 *   selectTab(ids, chosen), toast, reload (read the songs again), refresh, startFrom(id) (play a song), lyricsFor(song),
 *   forgetCovers() (covers are asked for anew), recognitionChanged() (the switches of song recognition were changed),
 *   load ({moved, details, kids}: opens the tabs with files of their own)
 */
export function createTools({ $, state, settings, onPc, selectTab, toast, reload, refresh, startFrom, lyricsFor, forgetCovers, recognitionChanged, load }) {
  // ---------- library tools on the PC: import, duplicates, low quality ----------
  const TOOL_TABS = { usage: "tTabUsage", marked: "tTabMarked", moved: "tTabMoved", details: "tTabDetails", name: "tTabName", activity: "tTabActivity", import: "tTabImport", watch: "tTabWatch", follow: "tTabFollow", dup: "tTabDup", low: "tTabLow", check: "tTabCheck", covers: "tTabCovers", kids: "tTabKids", export: "tTabExport" };
  const TOOL_BOXES = { usage: "tUsageBox", marked: "tMarkedBox", moved: "tMovedBox", details: "tDetailsBox", name: "tNameBox", activity: "tActivityBox", import: "tImportBox", watch: "tWatchBox", follow: "tFollowBox", low: "tLowBox", check: "tCheckBox", covers: "tCoversBox", kids: "tKidsBox", export: "tExportBox" };
  const CHECK_LABELS = { cover: "Cover", album: "Album", year: "Year", genre: "Genre", language: "Language", popularity: "Views", loudness: "Loudness", lyrics: "Lyrics" };
  const ACTION_LABEL = { upgrade: "Get a better copy", copy: "Copy in", skip: "Skip" };
  const tools = { tab: "import", places: null, job: null, timer: 0, scan: null, scanId: "", choice: new Map(), names: new Map(),
                  filter: "all", dups: [], keep: new Map(), low: [], lowPick: new Set() };
  function toolsTab(tab) {
    tools.tab = tab;
    selectTab(Object.values(TOOL_TABS), TOOL_TABS[tab]);
    for (const [t, box] of Object.entries(TOOL_BOXES)) $(box).classList.toggle("hide", tab !== t);
    if (tab === "activity") loadActivity();
    if (tab === "name") loadRec();
    if (tab === "marked") loadMarked();
    if (tab === "moved") load.moved();
    if (tab === "details") load.details();
    if (tab === "usage") loadUsage();
    if (tab === "dup") loadDups();
    if (tab === "follow") loadFollows();
    if (tab === "watch") loadWatched();
    if (tab === "export") loadExport();
    if (tab === "check") loadCheck();
    if (tab === "kids") load.kids();
    renderTools();
  }
  function follow(job, done) {                       // poll a job until it ends
    clearInterval(tools.timer);
    tools.job = job; $("tProgress").classList.remove("hide");
    const tick = async () => {
      let j;
      try { j = await (await fetch("api/jobs/" + job.id, { cache: "no-store" })).json(); } catch (e) { return; }
      tools.job = j;
      $("tBar").value = j.total ? j.done / j.total : 0; if (!j.total) $("tBar").removeAttribute("value");
      $("tStatus").textContent = j.total ? `${j.message || "Working"} · ${j.done} / ${j.total}` : j.message || "Working…";
      if (j.state === "running") return;
      clearInterval(tools.timer); $("tProgress").classList.add("hide"); $("tBar").value = 0;
      if (j.state === "failed" || j.state === "stopped") {
        renderTools(); $("tStatus").textContent = j.state === "failed" ? "Stopped: " + j.error : "Stopped."; return;
      }
      done(j);
    };
    tools.timer = setInterval(tick, 600); tick();
  }
  $("tStop").onclick = () => { if (tools.job) postJson("api/jobs/" + tools.job.id, { action: "stop" }).catch(() => {}); };
  function renderPlaces() {
    const box = $("tPlaces"); box.replaceChildren();
    for (const p of (tools.places && tools.places.places) || []) {
      const b = document.createElement("button"); b.textContent = p.name; b.title = p.path;
      b.onclick = () => { $("tFolder").value = p.path; $("tDisk").checked = /^[A-Z]:\\?$/i.test(p.path) || p.name === "Documents" || p.name === "OneDrive"; };
      box.append(b);
    }
  }
  $("tools").onclick = async () => {
    renderPlaces(); toolsTab(tools.tab); $("toolsDialog").showModal(); loadRuns();
    const running = await settings.get("importJob", "");                    // an import still running after a reload: show it again
    if (running && !tools.job) {
      try {
        const j = await (await fetch("api/jobs/" + running, { cache: "no-store" })).json();
        if (j.state === "running") { toolsTab("import"); follow(j, () => { settings.set("importJob", ""); loadRuns(); reload(); $("tStatus").textContent = "Import finished. See Past imports."; }); }
        else settings.set("importJob", "");
      } catch (e) { /* the PC restarted: nothing to show */ }
    }
  };
  // ---------- past imports: what came in, what failed and why, where it went ----------
  const RUN_RESULTS = { failed: "Failed", skipped: "Skipped", copied: "Copied in", requested: "Better copy requested" };
  const runView = { run: null, show: "failed" };
  async function loadRuns() {
    if (!onPc()) return;
    let runs = [];
    try { runs = await (await fetch("api/tools/imports", { cache: "no-store" })).json(); } catch (e) { return; }
    $("tHistory").classList.toggle("hide", !runs.length);
    $("tRuns").replaceChildren(...runs.map((r) => {
      const c = r.counts || {}, b = document.createElement("button"); b.type = "button"; b.className = "runRow";
      const when = (r.started || "").replace("T", " ").slice(0, 16), from = (r.from || "").split(/[\\/]/).filter(Boolean).pop() || r.from || "";
      b.innerHTML = ""; const t = document.createElement("b"); t.textContent = `${when} · ${from}${r.mode === "retry" ? " (again)" : ""}`;
      const s = document.createElement("span"); s.className = "dim";
      s.textContent = [c.copied && `${c.copied} copied`, c.requested && `${c.requested} better copies requested`, c.failed && `${c.failed} failed`, c.skipped && `${c.skipped} skipped`, !r.finished && "running"].filter(Boolean).join(" · ") || "nothing";
      b.append(t, s); b.onclick = () => openRun(r.id); return b;
    }));
  }
  async function openRun(id) {
    try { runView.run = await (await fetch("api/tools/imports/" + id, { cache: "no-store" })).json(); } catch (e) { toast("Could not read that import"); return; }
    const r = runView.run, c = r.counts || {};
    runView.show = c.failed ? "failed" : c.copied ? "copied" : "all";
    $("ruTitle").textContent = "Import of " + (r.started || "").replace("T", " ").slice(0, 16);
    $("ruInfo").textContent = `From ${r.from || "?"} · ${r.keepFolders ? "source folders kept under Imported" : "placed like downloads"}`;
    $("ruRetry").classList.toggle("hide", !c.failed);
    renderRun(); $("runDialog").showModal();
  }
  function renderRun() {
    const r = runView.run, items = r.items || [];
    $("ruFilter").replaceChildren(...[["all", "All"], ...Object.entries(RUN_RESULTS)].map(([k, label]) => {
      const n = k === "all" ? items.length : items.filter((i) => i.result === k).length;
      const b = document.createElement("button"); b.type = "button"; b.textContent = `${label} ${n}`; b.setAttribute("aria-pressed", String(runView.show === k));
      b.disabled = !n; b.onclick = () => { runView.show = k; renderRun(); }; return b;
    }));
    $("ruList").replaceChildren(...items.filter((i) => runView.show === "all" || i.result === runView.show).map((i) => {
      const row = document.createElement("div"); row.className = "frow runItem " + i.result;
      const text = document.createElement("div"); text.className = "text";
      const t = document.createElement("div"); t.className = "title"; t.textContent = i.artist ? `${i.title} · ${i.artist}` : i.title || i.source.split(/[\\/]/).pop();
      const a = document.createElement("div"); a.className = "artist"; a.textContent = `${RUN_RESULTS[i.result] || i.result}${i.reason ? ": " + i.reason : ""}`;
      const f = document.createElement("div"); f.className = "dim small"; f.textContent = (i.to ? "→ " + i.to : "From " + i.source) + (i.kbps ? ` · ${i.kbps} kbps` : "") + (i.fake ? " · sounds converted" : "");
      text.append(t, a, f); row.append(text); return row;
    }));
  }
  $("ruRetry").onclick = async () => {
    try {
      const job = await postJson(`api/tools/imports/${runView.run.id}/retry`, {});
      $("runDialog").close(); toolsTab("import"); settings.set("importJob", job.id);
      follow(job, async (j) => { settings.set("importJob", ""); const r = j.result; $("tStatus").textContent = `${r.copied} copied in · ${r.failed} failed again`; await reload(); loadRuns(); });
    } catch (e) { toast(e.message); }
  };
  $("tClose").onclick = () => $("toolsDialog").close();
  for (const [t, id] of Object.entries(TOOL_TABS)) $(id).onclick = () => toolsTab(t);
  $("tScan").onclick = async () => {
    const folder = $("tFolder").value.trim(); if (!folder) { $("tFolder").focus(); return; }
    tools.scan = null; renderTools();
    try {
      const job = await postJson("api/tools/import/scan", { folder, disk: $("tDisk").checked, checkFake: $("tFake").checked });
      follow(job, (j) => {
        tools.scan = j.result; tools.scanId = j.id; tools.filter = "all"; tools.names = new Map();
        tools.choice = new Map(j.result.items.map((it) => [it.n, it.action]));
        renderTools();
      });
    } catch (e) { $("tStatus").textContent = e.message; }
  };
  function importCounts() {
    const c = { all: 0, upgrade: 0, copy: 0, skip: 0 };
    for (const it of tools.scan.items) { c.all++; c[tools.choice.get(it.n)]++; }
    return c;
  }
  function importRow(it) {
    const row = document.createElement("div"); row.className = "frow";
    const name = tools.names.get(it.n) || { artist: it.artist, title: it.title };
    const text = document.createElement("div"); text.className = "text";
    const title = document.createElement("div"); title.className = "title"; title.textContent = name.title || "(no title)";
    const sub = document.createElement("div"); sub.className = "artist";
    sub.textContent = [name.artist || "Unknown artist", it.ext.replace(".", "").toUpperCase(), it.kbps ? it.kbps + " kbps" : "", it.duration ? clock(it.duration) : ""].filter(Boolean).join(" · ");
    const why = document.createElement("div"); why.className = "state"; why.textContent = (tools.names.has(it.n) ? "Name corrected by you" : it.reason) + " — " + it.path; why.title = it.path;
    text.append(title, sub, why);
    const edit = document.createElement("button"); edit.textContent = "✎"; edit.title = "Correct the name"; edit.setAttribute("aria-label", "Correct the name");
    edit.onclick = () => {
      const v = prompt("Artist - Title", `${name.artist || ""} - ${name.title || ""}`); if (!v) return;
      const [a, ...t] = v.split(" - "); const fixed = { artist: a.trim(), title: t.join(" - ").trim() };
      if (!fixed.artist || !fixed.title) { toast("Write it as Artist - Title"); return; }
      tools.names.set(it.n, fixed);
      if (tools.choice.get(it.n) === "skip" && !it.reason.startsWith("Already")) tools.choice.set(it.n, "copy");
      renderTools();
    };
    const sel = document.createElement("select"); sel.setAttribute("aria-label", "What to do");
    for (const a of ["copy", "upgrade", "skip"]) { const o = document.createElement("option"); o.value = a; o.textContent = ACTION_LABEL[a]; sel.append(o); }
    sel.value = tools.choice.get(it.n);
    sel.onchange = () => { tools.choice.set(it.n, sel.value); renderTools(); };
    row.append(text, edit, sel);
    return row;
  }
  function renderImport() {
    const sc = tools.scan;
    $("tFilters").classList.toggle("hide", !sc); $("tGo").classList.toggle("hide", !sc);
    $("tImportBox").classList.toggle("hide", !!sc || (tools.job && tools.job.state === "running" && tools.job.kind === "import-scan"));
    if (!sc) { $("tList").replaceChildren(); return; }
    const c = importCounts();
    const f = $("tFilters"); f.replaceChildren();
    for (const [k, label] of [["all", "All"], ["upgrade", "Better copy"], ["copy", "Copy in"], ["skip", "Skip"]]) {
      const b = document.createElement("button"); b.textContent = `${label} ${c[k]}`; b.setAttribute("aria-pressed", String(tools.filter === k));
      b.onclick = () => { tools.filter = k; renderTools(); }; f.append(b);
    }
    const again = document.createElement("button"); again.textContent = "Another folder…";
    again.onclick = () => { tools.scan = null; renderTools(); }; f.append(again);
    const shown = sc.items.filter((it) => tools.filter === "all" || tools.choice.get(it.n) === tools.filter);
    $("tList").replaceChildren(...shown.slice(0, 500).map(importRow));
    $("tStatus").textContent = sc.items.length
      ? `${sc.items.length} file(s) in ${sc.folder}` + (sc.short ? ` · ${sc.short} short sound(s) left out` : "") + (sc.cut ? ` · ${sc.cut} more not shown` : "") +
        ". Choose what to do with each; skipped files stay where they are."
      : "No songs found there.";
    const n = c.copy + c.upgrade;
    $("tGo").textContent = n ? `Import ${n}` : "Nothing to import"; $("tGo").disabled = !n;
  }
  async function loadDups() {
    $("tStatus").textContent = "Looking for songs you have more than once…"; tools.dups = [];
    try { tools.dups = await (await fetch("api/tools/duplicates", { cache: "no-store" })).json(); } catch (e) { $("tStatus").textContent = e.message; return; }
    tools.keep = new Map(tools.dups.map((g, i) => [i, g[0].id]));
    renderTools();
  }
  function dupExtras() { return tools.dups.flatMap((g, i) => g.filter((x) => x.id !== tools.keep.get(i)).map((x) => x.id)); }
  function renderDups() {
    const box = $("tList"); box.replaceChildren();
    tools.dups.forEach((g, i) => {
      const grp = document.createElement("div"); grp.className = "dgroup";
      const h = document.createElement("h4"); h.textContent = `${g[0].title} · ${g[0].artist || "Unknown artist"}`; grp.append(h);
      for (const x of g) {
        const row = document.createElement("label"); row.className = "frow";
        const r = document.createElement("input"); r.type = "radio"; r.name = "dup" + i; r.checked = tools.keep.get(i) === x.id;
        r.onchange = () => { tools.keep.set(i, x.id); renderTools(); };
        const text = document.createElement("div"); text.className = "text";
        const t = document.createElement("div"); t.className = "title"; t.textContent = x.file;
        const sub = document.createElement("div"); sub.className = "artist"; sub.textContent = `${x.format.toUpperCase()} · ${size(x.size)}` + (r.checked ? " · keep" : " · moved aside");
        text.append(t, sub);
        const play = document.createElement("button"); play.textContent = "▶"; play.setAttribute("aria-label", "Listen"); play.onclick = (e) => { e.preventDefault(); startFrom(x.id); };
        row.append(r, text, play); grp.append(row);
      }
      box.append(grp);
    });
    const n = dupExtras().length;
    $("tStatus").textContent = tools.dups.length ? `${tools.dups.length} song(s) with copies · ${n} extra file(s). Extras go to _duplicates in the music folder; nothing is deleted.` : "No duplicates found.";
    $("tGo").classList.toggle("hide", !n); $("tGo").textContent = `Move ${n} extra(s)`; $("tGo").disabled = !n;
  }
  $("tLowScan").onclick = async () => {
    tools.low = []; renderTools();
    try {
      follow(await postJson("api/tools/quality/scan"), (j) => { tools.low = j.result; tools.lowPick = new Set(j.result.map((x) => x.id)); tools.lowDone = true; renderTools(); });
    } catch (e) { $("tStatus").textContent = e.message; }
  };
  function renderLow() {
    $("tList").replaceChildren(...tools.low.map((x) => {
      const row = document.createElement("label"); row.className = "frow";
      const box = document.createElement("input"); box.type = "checkbox"; box.checked = tools.lowPick.has(x.id);
      box.onchange = () => { if (box.checked) tools.lowPick.add(x.id); else tools.lowPick.delete(x.id); renderTools(); };
      const text = document.createElement("div"); text.className = "text";
      const t = document.createElement("div"); t.className = "title"; t.textContent = x.title;
      const sub = document.createElement("div"); sub.className = "artist"; sub.textContent = `${x.artist} · ${x.issue}`;
      text.append(t, sub);
      const play = document.createElement("button"); play.textContent = "▶"; play.setAttribute("aria-label", "Listen"); play.onclick = (e) => { e.preventDefault(); startFrom(x.id); };
      row.append(box, text, play); return row;
    }));
    if (tools.lowDone && !(tools.job && tools.job.state === "running")) $("tStatus").textContent = tools.low.length ? `${tools.low.length} song(s) could sound better.` : "All your songs are fine.";
    const n = tools.lowPick.size;
    $("tGo").classList.toggle("hide", !tools.low.length); $("tGo").textContent = `Replace ${n}`; $("tGo").disabled = !n;
  }
  function renderTools() {
    $("tFilters").classList.add("hide"); $("tGo").classList.add("hide");
    if (!(tools.job && tools.job.state === "running")) $("tStatus").textContent = "";
    const draw = { usage: renderUsage, marked: renderMarked, name: renderNames, import: renderImport, dup: renderDups, low: renderLow, follow: renderFollows, watch: renderWatched, check: renderCheck }[tools.tab];
    if (draw) draw(); else $("tList").replaceChildren();
  }
  // name songs: listen to files without a proper name and propose the right one
  tools.named = []; tools.namePick = new Set(); tools.rec = null;
  async function loadRec() {
    try { tools.rec = await (await fetch("api/tools/recognize", { cache: "no-store" })).json(); } catch (e) { tools.rec = null; }
    if (tools.rec && !tools.rec.shazam) tools.rec = null;                 // not this PC: the tools answer "only on this PC"
    const on = tools.rec && Object.values(tools.rec).some((e) => e.on && e.ready);
    $("tNameState").textContent = on ? "" : "Switch song recognition on first: Settings → Set up → Song recognition.";
    $("tNameScan").disabled = !on;
    renderRec();
  }
  const AGREE = { true: "both services agree", false: "the services disagree: check before fixing", null: "one service" };
  function renderNames() {
    $("tList").replaceChildren(...tools.named.map((x) => {
      const row = document.createElement("label"); row.className = "frow";
      const box = document.createElement("input"); box.type = "checkbox"; box.disabled = !x.match; box.checked = tools.namePick.has(x.id);
      box.onchange = () => { if (box.checked) tools.namePick.add(x.id); else tools.namePick.delete(x.id); renderTools(); };
      const text = document.createElement("div"); text.className = "text"; const m = x.match;
      const t = document.createElement("div"); t.className = "title"; t.textContent = m ? `${m.title} · ${m.artist}` : "Not recognised";
      const sub = document.createElement("div"); sub.className = "artist";
      sub.textContent = m ? [m.album, m.year, AGREE[String(x.agree)], x.dup && "already in your library under this name"].filter(Boolean).join(" · ") : Object.values(x.errors || {}).join("; ");
      const was = document.createElement("div"); was.className = "dim small"; was.textContent = "now: " + (x.file || x.title) + (x.other ? ` · other answer: ${x.other.title} · ${x.other.artist}` : "");
      text.append(t, sub, was);
      const play = document.createElement("button"); play.textContent = "▶"; play.setAttribute("aria-label", "Listen"); play.onclick = (e) => { e.preventDefault(); startFrom(x.id); };
      row.append(box, text, play); return row;
    }));
    const n = tools.namePick.size;
    $("tGo").classList.toggle("hide", !tools.named.length); $("tGo").textContent = `Fix ${n} name${n === 1 ? "" : "s"}`; $("tGo").disabled = !n;
  }
  $("tNameScan").onclick = async () => {
    tools.named = []; renderTools();
    try {
      follow(await postJson("api/tools/identify/scan", {}), (j) => {
        tools.named = j.result.items; tools.namePick = new Set(j.result.items.filter((x) => x.match && x.agree !== false && !x.dup).map((x) => x.id)); renderTools();
        $("tStatus").textContent = j.result.items.length ? `${j.result.found} recognised, ${j.result.missed} not.` : "Every song has a proper name.";
      });
    } catch (e) { $("tStatus").textContent = e.message; }
  };
  function renderRec() {
    const r = tools.rec; if (!r || !r.shazam) return;
    $("recShazam").checked = r.shazam.on; $("recAcoust").checked = r.acoustid.on;
    $("recShazamWhy").textContent = r.shazam.ready ? "Ready." : r.shazam.why; $("recAcoustWhy").textContent = r.acoustid.ready ? "Ready." : r.acoustid.why;
    $("recKey").placeholder = r.acoustid.key ? "a key is saved" : "from acoustid.org → New application";
  }
  async function saveRec(extra = {}) {
    try { tools.rec = await postJson("api/tools/recognize", { shazam: $("recShazam").checked, acoustid: $("recAcoust").checked, ...extra }); $("recState").textContent = "Saved."; }
    catch (e) { $("recState").textContent = e.message; }
    renderRec(); recognitionChanged();
  }
  $("recShazam").onchange = () => saveRec(); $("recAcoust").onchange = () => saveRec();
  $("recSave").onclick = () => { saveRec({ acoustid_key: $("recKey").value.trim() }); $("recKey").value = ""; };
  // check songs: what is missing, and fix it
  async function loadCheck() {
    $("tStatus").textContent = "Checking…";
    try { tools.check = await (await fetch("api/tools/check", { cache: "no-store" })).json(); } catch (e) { $("tStatus").textContent = e.message; return; }
    for (const c of tools.check) {
      const s = state.byId.get(c.id), known = s ? await settings.get("lyr:" + songKey(s.artist, s.title), null) : null;
      if (!(known && (known.synced || known.plain))) c.missing.push("lyrics");
    }
    tools.checkPick = tools.checkPick || new Set(); tools.checkFilter = tools.checkFilter || "";
    renderTools();
  }
  function checkShown() { return (tools.check || []).filter((c) => (tools.checkFilter ? c.missing.includes(tools.checkFilter) : c.missing.length)); }
  function renderCheck() {
    if (!tools.check) return;
    const counts = {}; for (const c of tools.check) for (const m of c.missing) counts[m] = (counts[m] || 0) + 1;
    const chip = (key, label) => { const b = document.createElement("button"); b.type = "button"; b.textContent = label; b.setAttribute("aria-pressed", String(tools.checkFilter === key));
      b.onclick = () => { tools.checkFilter = key; tools.checkPick.clear(); renderTools(); }; return b; };
    $("tCheckFilters").replaceChildren(chip("", `Anything missing ${tools.check.filter((c) => c.missing.length).length}`),
      ...Object.keys(CHECK_LABELS).filter((k) => counts[k]).map((k) => chip(k, `${CHECK_LABELS[k]} ${counts[k]}`)));
    const shown = checkShown();
    $("tList").replaceChildren(...shown.slice(0, 400).map((c) => {
      const row = document.createElement("label"); row.className = "frow";
      const box = document.createElement("input"); box.type = "checkbox"; box.checked = tools.checkPick.has(c.id);
      box.onchange = () => { if (box.checked) tools.checkPick.add(c.id); else tools.checkPick.delete(c.id); renderCheckButtons(); };
      const text = document.createElement("div"); text.className = "text";
      const t = document.createElement("div"); t.className = "title"; t.textContent = c.title;
      const sub = document.createElement("div"); sub.className = "artist"; sub.textContent = c.artist || "Unknown artist";
      const miss = document.createElement("div"); miss.className = "state warn"; miss.textContent = c.missing.length ? "Missing: " + c.missing.map((m) => CHECK_LABELS[m]).join(", ") : "Complete";
      text.append(t, sub, miss);
      const lang = button("Language", () => { state.menuFor = c.id; $("sdLang").click(); }, "Set the language of " + c.title);
      row.append(box, text, lang); return row;
    }));
    $("tStatus").textContent = `${tools.check.length} songs · ${shown.length} shown` + (shown.length > 400 ? " (first 400)" : "") + ". Views and loudness come from the PC; cover and album from the music catalogue.";
    $("tCheckAll").checked = shown.length > 0 && shown.every((c) => tools.checkPick.has(c.id));
    renderCheckButtons();
  }
  function renderCheckButtons() {
    const n = tools.checkPick.size, what = n ? `${n} ticked` : "all shown";
    for (const id of ["tFixCovers", "tFixPop", "tFixLoud", "tFixLyrics"]) $(id).title = "For " + what;
  }
  const checkIds = () => tools.checkPick.size ? [...tools.checkPick] : checkShown().map((c) => c.id);
  $("tCheckAll").onchange = () => { tools.checkPick = new Set($("tCheckAll").checked ? checkShown().map((c) => c.id) : []); renderTools(); };
  $("tFixCovers").onclick = async () => follow(await postJson("api/tools/covers", { mode: "missing", ids: checkIds() }), async (j) => {
    forgetCovers(); await reload(); await loadCheck();
    $("tStatus").textContent = `${j.result.updated} updated · ${j.result.no_match} not found in the catalogue · ${j.result.failed} failed`; });
  $("tFixPop").onclick = async () => follow(await postJson("api/tools/popularity", { ids: checkIds() }), async (j) => {
    await reload(); await loadCheck(); $("tStatus").textContent = `Views found for ${j.result.found} · nothing found for ${j.result.none} · ${j.result.failed} failed`; });
  $("tFixLoud").onclick = async () => follow(await postJson("api/tools/loudness", { ids: checkIds() }), async (j) => {
    await reload(); await loadCheck(); $("tStatus").textContent = `${j.result.measured} measured · ${j.result.failed} could not be measured`; });
  $("tFixLyrics").onclick = async () => {
    const ids = checkIds().filter((id) => (tools.check.find((c) => c.id === id) || { missing: [] }).missing.includes("lyrics"));
    let found = 0, n = 0;
    for (const id of ids) {
      const s = state.byId.get(id); if (!s) continue;
      n++; $("tStatus").textContent = `Lyrics ${n} / ${ids.length}: ${s.title}`;
      try { await settings.set("lyr:" + songKey(s.artist, s.title), null); if (await lyricsFor(s)) found++; } catch (e) { break; }
    }
    await loadCheck(); $("tStatus").textContent = `Lyrics found for ${found} of ${n} songs.`;
  };

  // followed links
  async function loadFollows() {
    try { tools.follows = await (await fetch("api/tools/follows", { cache: "no-store" })).json(); } catch (e) { $("tStatus").textContent = e.message; return; }
    $("tFollowAuto").checked = tools.follows.auto; renderTools();
  }
  function renderFollows() {
    const f = tools.follows; if (!f) return;
    $("tList").replaceChildren(...f.follows.map((x) => rowOf(x.title,
      `${x.source} · checked ${x.last_check ? x.last_check.slice(0, 16).replace("T", " ") : "never"} · ${x.new_total} new so far`,
      [button("Stop following", async () => { tools.follows = await postJson("api/tools/follows", { remove: x.url }); renderTools(); }, "Stop following " + x.title)])));
    if (!f.follows.length && !(tools.job && tools.job.state === "running")) $("tStatus").textContent = "Nothing followed yet. Paste a playlist, album or channel link above.";
  }
  $("tFollowAdd").onclick = async () => {
    const url = $("tFollowIn").value.trim(); if (!url) { $("tFollowIn").focus(); return; }
    $("tStatus").textContent = "Reading the link…"; $("tFollowAdd").disabled = true;
    try {
      const r = await postJson("api/tools/follows", { url, catchUp: $("tFollowCatch").checked });
      $("tFollowIn").value = ""; await loadFollows();
      $("tStatus").textContent = `Following ${r.follows[0].title}.` + (r.requested ? ` ${r.requested} missing song(s) requested.` : " New songs are fetched when it is checked.");
    } catch (e) { $("tStatus").textContent = "Could not follow it: " + e.message; }
    $("tFollowAdd").disabled = false;
  };
  $("tFollowAuto").onchange = async () => { tools.follows = await postJson("api/tools/follows", { auto: $("tFollowAuto").checked }); };
  $("tFollowCheck").onclick = async () => {
    try {
      follow(await postJson("api/tools/follows/check"), async (j) => {
        const r = j.result; await loadFollows();
        $("tStatus").textContent = `${r.checked} link(s) checked · ${r.new} new song(s), ${r.requested} requested (see Find music → Requests)` + (r.errors.length ? " · " + r.errors.join("; ") : "");
      });
    } catch (e) { $("tStatus").textContent = e.message; }
  };
  // watched folders
  async function loadWatched() {
    try { tools.watched = await (await fetch("api/tools/watched", { cache: "no-store" })).json(); } catch (e) { $("tStatus").textContent = e.message; return; }
    $("tWatchAuto").checked = tools.watched.auto; renderTools();
  }
  function renderWatched() {
    const w = tools.watched; if (!w) return;
    $("tList").replaceChildren(...w.folders.map((f) => rowOf(f, "Watched", [button("Stop watching", async () => { tools.watched = await postJson("api/tools/watched", { remove: f }); renderTools(); }, "Stop watching " + f)])));
    if (!w.folders.length && !(tools.job && tools.job.state === "running")) $("tStatus").textContent = "No watched folders yet.";
  }
  $("tWatchAdd").onclick = async () => {
    const add = $("tWatchIn").value.trim(); if (!add) { $("tWatchIn").focus(); return; }
    try { tools.watched = await postJson("api/tools/watched", { add }); $("tWatchIn").value = ""; renderTools(); $("tStatus").textContent = "Watching it. Check now to import what is there already."; }
    catch (e) { $("tStatus").textContent = e.message; }
  };
  $("tWatchAuto").onchange = async () => { tools.watched = await postJson("api/tools/watched", { auto: $("tWatchAuto").checked }); };
  $("tWatchCheck").onclick = async () => {
    try {
      follow(await postJson("api/tools/watched/check"), async (j) => {
        const r = j.result; renderTools();
        $("tStatus").textContent = `${r.new} new file(s) · ${r.imported} copied in · ${r.requested} better cop${r.requested === 1 ? "y" : "ies"} requested` + (r.errors.length ? " · " + r.errors.slice(0, 5).join("; ") : "");
        if (r.imported) await reload();
      });
    } catch (e) { $("tStatus").textContent = e.message; }
  };
  // covers
  for (const [id, mode] of [["tCoversMissing", "missing"], ["tCoversUpgrade", "upgrade"]]) {
    $(id).onclick = async () => {
      try {
        follow(await postJson("api/tools/covers", { mode }), async (j) => {
          const r = j.result;
          $("tStatus").textContent = `${r.updated} updated · ${r.no_match} not found in the catalogue · ${r.skipped} skipped (done before, or not MP3/M4A) · ${r.failed} failed` + (r.errors.length ? ": " + r.errors.slice(0, 3).join("; ") : "");
          if (r.updated) { forgetCovers(); await reload(); }
        });
      } catch (e) { $("tStatus").textContent = e.message; }
    };
  }
  // export
  async function loadExport() {
    await reload();                                  // counts include songs that arrived meanwhile
    let o; try { o = await (await fetch("api/tools/export", { cache: "no-store" })).json(); } catch (e) { $("tStatus").textContent = e.message; return; }
    const sel = $("tExpWhat"), keep = sel.value; sel.replaceChildren(new Option(`All songs (${state.all.length})`, "all"), new Option(`Favourites (${state.all.filter((x) => x.fav).length})`, "fav"));
    for (const p of o.playlists) sel.add(new Option(`Playlist: ${p.name} (${p.count})`, "pl:" + p.id));
    if (keep && [...sel.options].some((x) => x.value === keep)) sel.value = keep;
    if (!$("tExpStrip").children.length) {
      $("tExpStrip").replaceChildren(...o.strip.map((x) => {
        const l = document.createElement("label"); l.className = "check";
        const c = document.createElement("input"); c.type = "checkbox"; c.value = x.key; c.checked = x.on;
        l.append(c, " " + x.label); return l;
      }));
    }
  }
  $("tExpGo").onclick = async () => {
    const dest = $("tExpDest").value.trim(); if (!dest) { $("tExpDest").focus(); return; }
    const remove = [...$("tExpStrip").querySelectorAll("input:checked")].map((c) => c.value);
    try {
      follow(await postJson("api/tools/export", { source: $("tExpWhat").value, dest, names: $("tExpNames").value, remove }), (j) => {
        const r = j.result;
        $("tStatus").textContent = `${r.exported} song(s) copied to ${r.dest}` + (r.failed ? ` · ${r.failed} failed: ${r.errors.slice(0, 3).join("; ")}` : "");
      });
    } catch (e) { $("tStatus").textContent = e.message; }
  };
  $("tGo").onclick = async () => {
    $("tGo").disabled = true;
    try {
      if (tools.tab === "name") {
        const items = tools.named.filter((x) => x.match && tools.namePick.has(x.id)).map((x) => ({ id: x.id, ...x.match }));
        const r = await postJson("api/tools/identify/apply", { items, better: $("tNameBetter").checked });
        tools.named = tools.named.filter((x) => !tools.namePick.has(x.id) || r.failed.some((f) => f.id === x.id)); tools.namePick = new Set();
        await reload(); renderTools();
        $("tStatus").textContent = `${r.renamed} named` + (r.queued ? ` · ${r.queued} better cop${r.queued === 1 ? "y" : "ies"} requested` : "") + (r.failed.length ? ` · ${r.failed.length} failed: ${r.failed[0].reason}` : "");
        return;
      }
      if (tools.tab === "import") {
        const picks = tools.scan.items.filter((it) => tools.choice.get(it.n) !== "skip")
          .map((it) => ({ n: it.n, action: tools.choice.get(it.n), ...(tools.names.get(it.n) || {}) }));
        const job = await postJson("api/tools/import/run", { scan: tools.scanId, picks, keepFolders: $("tKeep").checked });
        settings.set("importJob", job.id);
        follow(job, async (j) => {
          settings.set("importJob", "");
          const r = j.result; tools.scan = null; renderTools();
          $("tStatus").textContent = `${r.copied} copied in · ${r.requested} better cop${r.requested === 1 ? "y" : "ies"} requested (see Find music → Requests) · ${r.failed} failed` +
            (r.errors.length ? ": " + r.errors.slice(0, 5).join("; ") : "");
          await reload(); loadRuns();
        });
      } else if (tools.tab === "dup") {
        const r = await postJson("api/tools/duplicates", { move: dupExtras() });
        toast(`Moved ${r.moved} extra(s) to _duplicates` + (r.errors.length ? ` · ${r.errors.length} could not be moved` : ""));
        await reload(); await loadDups();
      } else {
        const r = await postJson("api/tools/quality/replace", { ids: [...tools.lowPick] });
        toast(`${r.added} better cop${r.added === 1 ? "y" : "ies"} requested`); tools.low = tools.low.filter((x) => !tools.lowPick.has(x.id)); tools.lowPick = new Set(); renderTools();
      }
    } catch (e) { toast(e.message); $("tGo").disabled = false; }
  };

  // what the devices sent (telemetry.js)
  async function loadUsage() {
    let list; try { list = await (await fetch("api/tools/telemetry", { cache: "no-store" })).json(); } catch (e) { $("tStatus").textContent = e.message; return; }
    tools.usage = list.devices || []; renderTools();
  }
  function renderUsage() {
    const box = $("tList"), hm = (s) => (s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min` : `${Math.round(s / 60)} min`);
    const when = (t) => new Date(t).toLocaleString();
    box.replaceChildren(...(tools.usage || []).map((r) => {
      const card = document.createElement("div"); card.className = "usageCard";
      const h = document.createElement("h3"); h.textContent = `${r.name}${r.person ? " · " + r.person : ""}`;
      const c = r.counts || {}, line = (t) => { const p = document.createElement("p"); p.className = "dim"; p.textContent = t; return p; };
      const peak = (r.hours || []).reduce((best, v, i, a) => (v > a[best] ? i : best), 0);
      const parts = [h, line(`${r.source} · ${r.look} · ${r.screen} · last sent ${when(r.sent)} · notes since ${when(r.since)}`),
        line(`Listened ${hm(r.listening?.seconds || 0)} · started ${c["play:start"] || 0}, finished ${c["play:complete"] || 0}, skipped ${c["play:skip"] || 0}` + ((r.hours || []).some((v) => v) ? ` · most around ${peak}:00` : ""))];
      const list = (title, rows) => { if (!rows.length) return; const b = document.createElement("b"); b.textContent = title; const ol = document.createElement("ol"); ol.className = "habitList";
        for (const t of rows) { const li = document.createElement("li"); li.textContent = t; ol.append(li); } parts.push(b, ol); };
      list("Most played", (r.listening?.songs || []).slice(0, 5).map(([n, s]) => `${n} (${hm(s)})`));
      list("Skipped often", (r.listening?.skipped || []).slice(0, 5).map(([n, sk, st]) => `${n} (${sk} of ${st})`));
      list("Used most", Object.entries(c).filter(([k]) => !k.startsWith("play:")).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => `${k.replace(/^btn:/, "").replace(/^swipe:/, "swipe ").replace(/^tab:/, "tab ")} ×${n}`));
      if (Check.isRecord(r.check)) {
        const k = r.check, bad = k.lines.filter((l) => l && l.state !== Check.WORKS);
        const b = document.createElement("b"); b.className = "usageCheck"; b.textContent = `Device check ${when(k.at)} · TAPE ${k.version || "?"} · ${k.browser || "?"} · ${Check.tally(k)}`; parts.push(b);
        if (bad.length) { const ol = document.createElement("ol"); ol.className = "habitList"; for (const l of bad) { const li = document.createElement("li"); li.textContent = Check.lineText(l); ol.append(li); } parts.push(ol); }
      } else parts.push(line("Device check: not run on this device yet."));
      list("Errors", (r.errors || []).slice(-5).reverse().map((e) => `${e.m} (×${e.n}, last ${when(e.last)})`));
      card.append(...parts); return card;
    }));
    if (!(tools.usage || []).length) box.textContent = "No device has sent anything yet.";
  }
  // PC: songs marked for deletion, and the trash
  async function loadMarked() {
    let d; try { d = await (await fetch("api/tools/deletions", { cache: "no-store" })).json(); } catch (e) { $("tStatus").textContent = e.message; return; }
    tools.marked = d; renderTools();
  }
  async function markedDo(body) {
    try { tools.marked = await postJson("api/tools/deletions", body); } catch (e) { toast(e.message); }
    renderTools(); await reload(); refresh(false);
  }
  function renderMarked() {
    const d = tools.marked || { marked: [], trash: [], keepDays: 30 };
    $("tTrashDays").textContent = String(d.keepDays);
    const when = (t) => (t || "").replace("T", " ").slice(0, 16);
    $("tList").replaceChildren(...d.marked.map((m) => rowOf(m.title ? `${m.title} · ${m.artist}` : m.file, `${m.by} asked · ${when(m.at)}`, [
      ...(m.id ? [button("▶", () => startFrom(m.id), "Listen")] : []),
      button("Keep", () => markedDo({ action: "keep", file: m.file }), "Keep " + m.file),
      Object.assign(button("Delete", () => markedDo({ action: "delete", file: m.file }), "Delete " + m.file), { className: "danger" })])));
    if (!d.marked.length) $("tList").textContent = "Nothing marked.";
    $("tTrash").replaceChildren(...d.trash.map((t) => rowOf(t.file.split("/").pop(), `deleted ${when(t.at)}`, [button("Restore", () => markedDo({ action: "restore", to: t.to }), "Restore " + t.file)])));
    if (!d.trash.length) $("tTrash").textContent = "Empty.";
  }
  // who asked for what
  async function loadActivity() {
    let data; try { data = await (await fetch("api/tools/activity", { cache: "no-store" })).json(); } catch (e) { return; }
    $("acSummary").replaceChildren(...(data.summary || []).map((s) => {
      const d = document.createElement("div"); d.className = "acWho";
      const b = document.createElement("b"); b.textContent = s.by;
      const t = document.createElement("span"); t.className = "dim";
      t.textContent = [s.requested && `${s.requested} asked for`, s.added && `${s.added} added`, s.failed && `${s.failed} failed`, s.uploaded && `${s.uploaded} uploaded`].filter(Boolean).join(" · ") + (s.last ? ` · last ${s.last.replace("T", " ").slice(0, 16)}` : "");
      d.append(b, t); return d;
    }));
    const RESULT = { done: "added", have: "already there", failed: "failed" };
    $("acList").replaceChildren(...(data.entries || []).map((e) => {
      const row = document.createElement("div"); row.className = "frow runItem " + (e.result === "failed" ? "failed" : "copied");
      const text = document.createElement("div"); text.className = "text";
      const t = document.createElement("div"); t.className = "title"; t.textContent = e.artist ? `${e.title} · ${e.artist}` : e.title;
      const a = document.createElement("div"); a.className = "artist"; a.textContent = `${e.by} ${e.action === "uploaded" ? "uploaded it" : "asked for it"}${e.result ? ": " + (RESULT[e.result] || e.result) : ""}`;
      const f = document.createElement("div"); f.className = "dim small"; f.textContent = e.at.replace("T", " ").slice(0, 16) + (e.result === "failed" && e.detail ? " · " + e.detail : "");
      text.append(t, a, f); row.append(text); return row;
    }));
    if (!(data.entries || []).length) $("acList").textContent = "Nothing yet. Requests and uploads appear here as they finish.";
  }

  return {
    /** Show one tab (a key of TOOL_TABS). */
    tab: toolsTab,
    /** Poll a job of the PC until it ends, with its progress in this window; then done(job). */
    follow,
    /** Read the switches of song recognition from the PC. */
    loadRecognition: loadRec,
    /** The PC's folders to pick from; null means this is not the PC itself. */
    hasPlaces: () => !!tools.places,
    setPlaces(places) { tools.places = places; },
  };
}
