// Library tools, "Song details": songs named by their sound. Sure answers show at once; for the rest a person decides here.
// Everything found is kept in TAPE's own data, and written into the music files where they have nothing (songtags.py) unless switched off.

/**
 * @param {object} h  What the page hands over: `$`, `button`, `rowOf`, `postJson`, `toast`, `follow` (polls a job until
 *                    it ends), `listen` (plays a song by id), `reload` (the songs again).
 * @returns {{load: Function}} `load` reads the state from the PC and draws it.
 */
export function createDetails({ $, button, rowOf, postJson, toast, follow, listen, reload }) {
  const n = (x) => x.toLocaleString();
  const line = (c) => [`${c.title} · ${c.artist}`, c.album, c.year].filter(Boolean).join(" · ");
  let followed = "";

  async function answer(x, body, said) {
    try { draw(await postJson("api/tools/details", { file: x.file, ...body })); toast(said); await reload(); } catch (e) { toast(e.message); }
  }
  const play = (x) => button("▶", () => listen(x.id), `Listen to ${x.title}`);
  function askRow(x) {
    const c = x.card, row = rowOf(line(c), `your file: ${x.file} · ${c.why}`);
    row.append(play(x), button("Right", () => answer(x, { yes: true }, "Details kept"), `${c.title}: right`));
    if (c.other) row.append(button(`No, it is ${c.other.title} · ${c.other.artist}`, () => answer(x, { yes: true, other: true }, "Details kept")));
    row.append(button("Not this song", () => answer(x, { yes: false }, "Not this song"), `${c.title}: not this song`));
    return row;
  }
  function foundRow(x) {
    const c = x.card, row = rowOf(line(c), `${x.file} · ${c.why}`);
    row.append(play(x), button("Not this song", () => answer(x, { yes: false }, "Details removed"), `${c.title}: not this song`));
    return row;
  }
  function draw(d) {
    $("sdtState").textContent = `${n(d.sure)} of ${n(d.songs)} songs have details. ${n(d.ask)} wait for you, ${n(d.none)} are not known to the services, ${n(d.left)} not tried yet.` +
      (d.ready ? "" : " Switch song recognition on first: Settings → Set up → Song recognition.");
    const find = d.ready && d.left;
    $("sdtGo").disabled = !!d.job || !(find || d.toWrite);
    $("sdtTags").checked = d.tags;
    $("sdtGo").textContent = d.job ? "Working…" : !find && d.toWrite ? `Write details into ${n(d.toWrite)} file${d.toWrite === 1 ? "" : "s"}` : d.left ? `Find details for ${n(d.left)} song${d.left === 1 ? "" : "s"}` : "Nothing left to find";
    $("sdtAuto").checked = d.auto; $("sdtAuto").disabled = !d.ready;
    $("sdtAsk").replaceChildren(...d.asks.map(askRow));
    if (!d.asks.length) $("sdtAsk").textContent = "Nothing to decide.";
    $("sdtFound").replaceChildren(...d.found.map(foundRow));
    if (!d.found.length) $("sdtFound").textContent = "Nothing yet.";
    if (d.job && d.job.id !== followed) watch(d.job);
  }
  function watch(job) {
    followed = job.id;
    follow(job, async (j) => {
      const r = j.result;
      $("tStatus").textContent = r.gave_up ? `Stopped: the service does not answer (${r.gave_up}). What was found is kept; go on later.`
        : `${n(r.sure)} found, ${n(r.ask)} for you to decide, ${n(r.none)} not known` + (r.failed ? `, ${n(r.failed)} could not be checked` : "") +
          (r.written || r.later || r.unfit ? `. Written into ${n(r.written)} file${r.written === 1 ? "" : "s"}` : "") + (r.later ? `, ${n(r.later)} later (in use)` : "") + (r.unfit ? `, ${n(r.unfit)} cannot take them` : "") + ".";
      await load(); await reload();
    });
  }
  async function load() {
    $("sdtState").textContent = "Looking…";
    try {
      const r = await fetch("api/tools/details", { cache: "no-store" }), d = await r.json();
      if (!r.ok) throw new Error(d.error || "error " + r.status);
      draw(d);
    } catch (e) { $("sdtState").textContent = e.message; }
  }
  $("sdtGo").onclick = async () => { $("sdtGo").disabled = true; try { watch(await postJson("api/tools/details", { start: true })); } catch (e) { $("tStatus").textContent = e.message; load(); } };
  $("sdtAuto").onchange = async () => { try { draw(await postJson("api/tools/details", { auto: $("sdtAuto").checked })); } catch (e) { toast(e.message); load(); } };
  $("sdtTags").onchange = async () => { try { draw(await postJson("api/tools/details", { tags: $("sdtTags").checked })); } catch (e) { toast(e.message); load(); } };
  return { load };
}
