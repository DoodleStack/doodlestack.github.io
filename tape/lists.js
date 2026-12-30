// The playlists on the screen: the playlist window, a playlist's own window, adding songs to playlists (the sheet with the
// ticks, a long press on +), what is not saved yet, and Restore in Settings. One area of the player, taken out of app.js as
// it was. What it needs from the page comes in as `page`, what others may use is what createLists gives back.
// The rules of saving are not here: liststore.js (this device's side) and listsync.js (several devices).
import { createListStore } from "./liststore.js";
import { playlists, m3u, LIST_ICONS, fold } from "./library.js";
import { rankLists, noteUse, TAP_GUARD_MS } from "./playback.js";
import * as People from "./people.js";

/**
 * @param {object} page
 *   $ (element by id), svg (icon by name), state (the page's shared state), settings (this device's store), people,
 *   rowsBox (the song list), source() (where the music is), sourceKind() ("drive" | "pc" | "browser"), driveSignedOut(),
 *   coverUrl(song) (the cover this person may see), refresh, toast, download, newId, whoBy, showPlaylist, stationId(), longPressMs()
 */
export function createLists({ $, svg, state, settings, people, rowsBox, source, sourceKind, driveSignedOut,
                              coverUrl, refresh, toast, download, newId, whoBy, showPlaylist, stationId, longPressMs }) {
  /** A new playlist: mine, shared as the PC's rules say. */
  function makeList(list, id, name) {
    const out = playlists.create(list, id, name);
    return people.me ? out.map((p) => (p.id === id ? { ...p, owner: people.me.id, share: People.newShare(people.policy) } : p)) : out;
  }
  const canSeeList = (pl) => People.canSee(pl, people.me?.id || "", people.admin);
  const canEditList = (pl) => People.canEdit(pl, people.me?.id || "", people.admin);
  /**
   * Playlists are never written from memory as a whole (listsync.js, liststore.js): a change becomes small steps that are kept
   * on the device until they are in the stored playlists, and other devices' changes are taken in when they are seen.
   */
  const listStore = createListStore({
    settings, source, device: () => whoBy(),
    show(lists, outside, status) {
      state.lists = lists; showListState(status);
      if (!outside) return;
      if (state.playlistId && state.playlistId !== stationId() && !lists.some((p) => p.id === state.playlistId)) state.playlistId = "";   // deleted on another device
      refresh(false);
      if ($("listsDialog").open) renderLists();
    },
    say: (text) => toast(text),
  });
  const saveLists = (list) => listStore.save(list);
  async function loadLists() {
    const failed = await listStore.load();
    if (failed && state.all.length && !(driveSignedOut())) toast("Playlists could not be read (" + failed.message + "). Showing the ones this device saw last.");
  }
  /** What is waiting, where the person looks: a dot on the Playlists button, a line in the playlist window and in Settings. */
  function showListState({ waiting, read }) {
    const text = waiting ? `${waiting} playlist change${waiting === 1 ? "" : "s"} not saved yet. Kept on this device and sent by itself.`
      : !read ? "The playlists could not be read yet. Nothing is written until they are." : "";
    $("lists").classList.toggle("waiting", !!waiting);
    $("lists").title = waiting ? `Playlists (${waiting} change${waiting === 1 ? "" : "s"} not saved yet)` : "Playlists";
    $("plWaiting").textContent = text; $("plWaiting").classList.toggle("hide", !text);
    $("listState").textContent = text || "Every playlist change is saved.";
  }
  const LIST_POLL_MS = { pc: 15000, drive: 45000 };
  /** Look for playlist changes from other devices, and send what is waiting. Never while the page is hidden. */
  function pollLists() { if (!document.hidden && sourceKind() !== "browser") listStore.poll(); }
  addEventListener("online", pollLists);

  // ---------- going back: versions of the playlists and deleted playlists (Settings) ----------
  const whenText = (t) => new Date(t).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const WHY_TEXT = { day: "before the first change that day", combine: "before changes from two devices were combined", restore: "before going back to an earlier version" };
  async function openRestore() {
    const dl = $("rsDeleted"), vs = $("rsVersions");
    dl.replaceChildren(); vs.replaceChildren(); $("rsStatus").textContent = "Reading…"; $("rsDeletedHead").classList.add("hide"); $("restoreDialog").showModal();
    let safety;
    try { safety = await listStore.safety(); } catch (e) { $("rsStatus").textContent = "Could not be read: " + e.message; return; }
    $("rsStatus").textContent = "";
    const row = (title, sub, label, run) => {
      const r = document.createElement("div"); r.className = "rsRow";
      const t = document.createElement("div"); const b = document.createElement("b"); b.textContent = title; const sm = document.createElement("small"); sm.textContent = sub; t.append(b, sm);
      const go = document.createElement("button"); go.type = "button"; go.textContent = label; go.onclick = run;
      r.append(t, go); return r;
    };
    const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
    $("rsDeletedHead").classList.toggle("hide", !safety.deleted.length);
    for (const d of safety.deleted) {
      dl.append(row(String(d.list.name || "Playlist"), `${count((d.list[source().listsKey] || []).length, "song")} · deleted ${whenText(d.at)}${d.device ? " on " + d.device : ""}`, "Bring back", async () => {
        $("restoreDialog").close(); const ok = await listStore.bringBack(d.list); refresh(false); toast(ok ? `Back: ${d.list.name}` : `${d.list.name} comes back when the playlists can be saved`);
      }));
    }
    if (!safety.versions.length) { const p = document.createElement("p"); p.className = "dim"; p.textContent = "No earlier version yet. One is kept before the first playlist change of each day."; vs.append(p); }
    for (const v of safety.versions) {
      vs.append(row(whenText(v.at), `${count(v.lists.length, "playlist")} · ${WHY_TEXT[v.why] || "kept"}${v.device ? " on " + v.device : ""}`, "Restore", async () => {
        if (!confirm(`Go back to the playlists of ${whenText(v.at)}? The playlists as they are now are kept as a version first.`)) return;
        $("restoreDialog").close();
        try { const ok = await listStore.restore(v.lists); refresh(false); toast(ok ? "Playlists restored" : "The playlists go back when they can be saved"); }
        catch (e) { toast("Not restored: " + e.message); }
      }));
    }
  }
  $("listRestore").onclick = openRestore;
  $("rsClose").onclick = () => $("restoreDialog").close();

  function renderLists() {
    const box = $("plList"); box.replaceChildren();
    if (!state.lists.length) { const p = document.createElement("p"); p.className = "dim"; p.textContent = "No playlists yet. Name one below."; box.append(p); }
    const seen = state.lists.filter(canSeeList), me = people.me?.id;
    const groups = me ? [["Mine", seen.filter((p) => p.owner === me)], ["Shared", seen.filter((p) => p.owner !== me)]] : [["", seen]];
    for (const [head, group] of groups) {
    if (head && group.length) { const h = document.createElement("h3"); h.textContent = head; box.append(h); }
    for (const pl of group) {
      const row = document.createElement("div"); row.className = "plRow";
      const open = document.createElement("button"); open.className = "plOpen";
      const nm = document.createElement("b"); nm.textContent = `${pl.icon ? pl.icon + "  " : ""}${pl.name}`;
      const cnt = document.createElement("small"); cnt.textContent = `${pl.ids.length} song${pl.ids.length === 1 ? "" : "s"}`;
      open.append(nm, cnt);
      open.onclick = () => { $("listsDialog").close(); showPlaylist(pl.id); };
      if (pl.owner && pl.owner !== people.me?.id) open.title = (people.nameOf(pl.owner) || "Someone") + "'s playlist";
      const more = document.createElement("button"); more.className = "icon"; more.innerHTML = svg("more"); more.setAttribute("aria-label", "More for " + pl.name);
      more.onclick = () => { $("listsDialog").close(); openPlaylistMenu(pl); };
      row.append(open, more); box.append(row);
    }
    }
  }
  $("lists").onclick = () => { renderLists(); $("plName").value = ""; $("listsDialog").showModal(); };
  $("plClose").onclick = () => $("listsDialog").close();
  $("plCreate").onclick = async () => {
    const name = $("plName").value.trim(); if (!name) { $("plName").focus(); return; }
    await saveLists(makeList(state.lists, newId(), name)); $("plName").value = ""; renderLists();
  };
  function openPlaylistMenu(pl) {
    state.menuList = pl.id; $("pdIcon").value = pl.icon || "";
    $("pdIcons").replaceChildren(...LIST_ICONS.map((ic) => { const b = document.createElement("button"); b.type = "button"; b.textContent = ic; b.setAttribute("aria-pressed", String(pl.icon === ic)); b.onclick = () => setListIcon(ic); return b; }));
    $("pdTitle").textContent = pl.name; $("pdName").value = pl.name;
    $("pdKeep").classList.toggle("hide", sourceKind() !== "drive");
    const mineOrAdmin = people.admin || (people.me && (!pl.owner || pl.owner === people.me.id)), edit = canEditList(pl);
    $("pdOwner").textContent = pl.owner ? (pl.owner === people.me?.id ? "Your playlist" : `${people.nameOf(pl.owner) || "Someone"}'s playlist`) + (pl.share ? " · " + People.SHARES[pl.share] : "") : "";
    for (const id of ["pdName", "pdRename", "pdDelete", "pdIcon", "pdIconOff"]) $(id).disabled = !edit;
    $("pdIcons").classList.toggle("hide", !edit);
    $("pdShareLine").classList.toggle("hide", !(people.me && mineOrAdmin && pl.owner));
    $("pdShare").replaceChildren(...People.sharesAllowed(people.policy).concat(pl.share && !People.sharesAllowed(people.policy).includes(pl.share) ? [pl.share] : [])
      .map((v) => new Option(People.SHARES[v], v, false, v === (pl.share || "all"))));
    $("plDialog").showModal();
  }
  async function setListIcon(icon) {
    await saveLists(playlists.setIcon(state.lists, state.menuList, icon));
    const pl = state.lists.find((p) => p.id === state.menuList); if (pl) openPlaylistMenu(pl);
    refresh(false);
  }
  $("pdIcon").onchange = () => setListIcon($("pdIcon").value);
  $("pdShare").onchange = async () => { await saveLists(state.lists.map((p) => (p.id === state.menuList ? { ...p, share: $("pdShare").value } : p))); toast(People.SHARES[$("pdShare").value]); };
  $("pdIconOff").onclick = () => setListIcon("");
  $("pdClose").onclick = () => $("plDialog").close();
  $("pdRename").onclick = async () => { await saveLists(playlists.rename(state.lists, state.menuList, $("pdName").value)); $("pdTitle").textContent = $("pdName").value.trim() || $("pdTitle").textContent; refresh(false); };
  $("pdDelete").onclick = async () => {
    const pl = state.lists.find((p) => p.id === state.menuList); $("plDialog").close();
    if (!pl || !confirm(`Delete the playlist "${pl.name}"? Its songs stay in the library.`)) return;
    const whole = source().listsTo([pl])[0];
    await saveLists(playlists.remove(state.lists, pl.id));
    if (state.playlistId === pl.id) state.playlistId = "";
    refresh(false);
    toast("Playlist deleted", { label: "Undo", run: async () => { await listStore.bringBack(whole); refresh(false); } });
  };
  $("pdExport").onclick = () => {
    const pl = state.lists.find((p) => p.id === state.menuList); if (!pl) return;
    const songs = pl.ids.map((id) => state.byId.get(id)).filter(Boolean);
    download(pl.name.replace(/[\\/:*?"<>|]+/g, " ").trim() + ".m3u8", m3u(songs), "audio/x-mpegurl");
    toast("Saved. Put the file in the music folder next to the songs to use it in other players.");
  };
  // ---------- adding to playlists: the ones used last are one tap away ----------
  const QUICK_LISTS = 4, LIST_SEARCH_FROM = 8;
  let listUse = {};
  const holds = (pl, ids) => ids.every((id) => pl.ids.includes(id));
  const what = (ids) => (ids.length === 1 ? (state.byId.get(ids[0])?.title || "") : `${ids.length} songs`);
  /** Add to a playlist (or take out when all are in it already), remember the use, offer Undo. */
  async function toggleInList(listId, ids, { stay } = {}) {
    const pl = state.lists.find((p) => p.id === listId); if (!pl || !ids.length) return;
    const before = pl.ids, out = holds(pl, ids);
    let next = state.lists;
    if (out) for (const id of ids) next = playlists.take(next, listId, id); else next = playlists.add(next, listId, ids);
    await saveLists(next);
    if (!out) { listUse = noteUse(listUse, listId); settings.set("playlistUse", listUse); }
    toast(out ? `Taken out of ${pl.name}` : `Added to ${pl.name}`, { label: "Undo", run: async () => {
      await saveLists(state.lists.map((p) => (p.id === listId ? { ...p, ids: before } : p))); refresh(false); } });
    refresh(false);
  }
  /** The one sheet for playlists: every playlist with a tick (tap to add or take out; it stays open), newest use first, and a new one. */
  function openQuick(ids) {
    ids = ids.filter((id) => state.byId.has(id)); if (!ids.length) return;
    state.addIds = ids; $("qkInfo").textContent = what(ids);
    $("qkNewRow").classList.add("hide"); $("qkName").value = "";
    renderQuick();
    if (!$("quickDialog").open) $("quickDialog").showModal();
  }
  function renderQuick() {
    const ids = state.addIds, q = fold($("qkSearch").value.trim());
    $("qkSearch").classList.toggle("hide", state.lists.length <= LIST_SEARCH_FROM);
    $("qkList").replaceChildren(...rankLists(state.lists.filter((p) => canSeeList(p) && canEditList(p)), listUse).map((id) => state.lists.find((p) => p.id === id)).filter((pl) => !q || fold(pl.name).includes(q)).map((pl) => {
      const inIt = holds(pl, ids), some = !inIt && ids.some((id) => pl.ids.includes(id));
      const b = document.createElement("button"); b.type = "button"; b.className = "qkRow"; b.setAttribute("role", "checkbox"); b.setAttribute("aria-checked", inIt ? "true" : some ? "mixed" : "false");
      const art = document.createElement("span"); art.className = "qkArt"; const first = state.byId.get(pl.ids[0]);
      if (pl.icon) { art.textContent = pl.icon; art.classList.add("emoji"); }
      else if (first) Promise.resolve(coverUrl(first)).then((u) => { if (u) art.style.backgroundImage = `url("${u}")`; }).catch(() => {});
      const text = document.createElement("span"); text.className = "qkText";
      const name = document.createElement("b"); name.textContent = pl.name; const n = document.createElement("small"); n.textContent = `${pl.ids.length} song${pl.ids.length === 1 ? "" : "s"}`;
      text.append(name, n); const tick = document.createElement("span"); tick.className = "qkTick";
      b.append(art, text, tick);
      b.onclick = async () => { await toggleInList(pl.id, ids); renderQuick(); };
      return b;
    }));
    $("qkEmpty").classList.toggle("hide", state.lists.length > 0);
  }
  $("qkSearch").oninput = renderQuick;
  $("qkNew").onclick = () => { $("qkNewRow").classList.toggle("hide"); if (!$("qkNewRow").classList.contains("hide")) $("qkName").focus(); };
  async function quickCreate() {
    const name = $("qkName").value.trim(); if (!name) return;
    const id = newId(); await saveLists(playlists.add(makeList(state.lists, id, name), id, state.addIds));
    listUse = noteUse(listUse, id); settings.set("playlistUse", listUse);
    $("qkName").value = ""; $("qkNewRow").classList.add("hide"); renderQuick(); refresh(false); toast(`Added to ${name}`);
  }
  $("qkCreate").onclick = quickCreate;
  $("qkName").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); quickCreate(); } });
  $("qkDone").onclick = () => $("quickDialog").close();
  /** A long press on + adds to the playlist used last, without a window. */
  async function addToLast(ids) {
    const last = rankLists(state.lists.filter((p) => canSeeList(p) && canEditList(p)), listUse)[0];
    if (!last) { openQuick(ids); return; }
    const pl = state.lists.find((p) => p.id === last);
    if (holds(pl, ids)) { toast(`Already in ${pl.name}`); return; }
    navigator.vibrate?.(15); toggleInList(last, ids);
  }
  function holdButton(el, ids, short) {
    let timer = 0, held = false;
    el.addEventListener("pointerdown", () => { held = false; timer = setTimeout(() => { held = true; addToLast(ids()); }, longPressMs()); });
    for (const ev of ["pointerup", "pointerleave", "pointercancel"]) el.addEventListener(ev, () => clearTimeout(timer));
    el.addEventListener("click", (e) => { if (held) { e.stopPropagation(); e.preventDefault(); held = false; return; } short(); });
  }
  $("npAdd").innerHTML = svg("plus");
  holdButton($("npAdd"), () => (state.current ? [state.current] : []), () => state.current && openQuick([state.current]));
  rowsBox.addEventListener("pointerdown", (e) => {
    const b = e.target.closest('[data-act="add"]'); if (!b) return;
    const id = b.closest(".row").dataset.id;
    rowHold.timer = setTimeout(() => { rowHold.id = id; addToLast([id]); }, longPressMs());
  });
  for (const ev of ["pointerup", "pointercancel", "pointerleave"]) rowsBox.addEventListener(ev, () => {
    clearTimeout(rowHold.timer);
    if (rowHold.id) setTimeout(() => { rowHold.id = ""; }, TAP_GUARD_MS);      // the click that ends a hold may never come (the row was redrawn)
  });
  const rowHold = { timer: 0, id: "" };
  function openAddTo(ids) {
    state.addIds = ids;
    $("atInfo").textContent = what(ids);
    const search = state.lists.length > LIST_SEARCH_FROM; $("atSearch").classList.toggle("hide", !search); $("atSearch").value = "";
    const draw = () => {
      const q = fold($("atSearch").value.trim());
      const box = $("atList"); box.replaceChildren();
      for (const id of rankLists(state.lists, listUse)) {
        const pl = state.lists.find((p) => p.id === id); if (q && !fold(pl.name).includes(q)) continue;
        const inIt = holds(pl, ids), b = document.createElement("button"); b.className = "big"; b.setAttribute("aria-pressed", String(inIt));
        b.textContent = `${inIt ? "✓ " : ""}${pl.icon ? pl.icon + " " : ""}${pl.name} (${pl.ids.length} song${pl.ids.length === 1 ? "" : "s"})`; b.title = inIt ? "Tap to take out" : "Tap to add";
        b.onclick = async () => { $("addToDialog").close(); await toggleInList(id, ids); };
        box.append(b);
      }
    };
    $("atSearch").oninput = draw; draw();
    $("atName").value = "";
    $("addToDialog").showModal();
  }
  $("atClose").onclick = () => $("addToDialog").close();
  $("atCreate").onclick = async () => {
    const name = $("atName").value.trim(); if (!name) { $("atName").focus(); return; }
    const id = newId();
    await saveLists(playlists.add(makeList(state.lists, id, name), id, state.addIds));
    $("addToDialog").close(); toast("Added to " + name); refresh(false);
  };

  return {
    makeList,
    save: saveLists,
    load: loadLists,
    poll: pollLists,
    /** Milliseconds between two looks for other devices' changes. */
    pollMs: () => (sourceKind() === "drive" ? LIST_POLL_MS.drive : LIST_POLL_MS.pc),
    /** What still waits to be saved: {waiting, read}. */
    status: () => listStore.status(),
    /** Which playlists were used last (read once at start). */
    async loadUse() { listUse = await settings.get("playlistUse", {}); },
    openMenu: openPlaylistMenu,
    openQuick,
    /** The + of a song in the list was tapped; the tap that ends a long press does nothing. */
    addTapped(id) { if (rowHold.id === id) rowHold.id = ""; else openQuick([id]); },
  };
}
