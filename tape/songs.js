// Library tools, "Moved songs": songs whose file is gone from its place although a playlist or a heart still names it.
// The PC finds a moved or renamed file again by its sound and needs nobody for that; here a person helps with the rest.

/**
 * @param {object} h  What the page hands over: `$`, `button`, `rowOf`, `postJson`, `toast`, `reload` (the songs again).
 * @returns {{load: Function}} `load` reads the state from the PC and draws it.
 */
export function createSongs({ $, button, rowOf, postJson, toast, reload }) {
  const plural = (n, one, many) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
  const base = (f) => f.split("/").pop();
  const day = (at) => new Date(at * 1000).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
  /** Lost songs with exactly one guess: only these can be put back together. */
  const sure = (lost) => lost.filter((x) => x.guess.length === 1);

  async function put(pairs) {
    try {
      const d = await postJson("api/tools/songs", { put: pairs });
      draw(d); toast(`${plural(pairs.length, "song is", "songs are")} back in place`);
      await reload();
    } catch (e) { toast(e.message); }
  }
  function lostRow(x) {
    const where = [...x.lists.map((n) => `playlist ${n}`), ...(x.heart ? ["someone's hearts or hidden songs"] : [])].join(", ");
    const row = rowOf(x.name, `was ${x.file} · in ${where}`);
    if (!x.guess.length) { row.append(Object.assign(document.createElement("span"), { className: "dim", textContent: "No such song in the library" })); return row; }
    const pick = document.createElement("select"); pick.setAttribute("aria-label", "Which file is " + x.name);
    pick.append(...x.guess.map((g) => new Option(`${g.file} (${g.why})`, g.file)));
    row.append(pick, button("That is it", () => put([{ from: x.file, to: pick.value }]), `${x.name}: that is it`));
    return row;
  }
  function draw(d) {
    $("sgState").textContent = `${plural(d.songs, "song", "songs")} known by sound` + (d.away ? `, ${d.away} without a file right now` : "") +
      (d.reading.total ? `. Listening to ${plural(d.reading.total, "new file", "new files")}: ${d.reading.done} done.` : ".");
    const one = sure(d.lost);
    $("sgAll").classList.toggle("hide", one.length < 2);
    $("sgAll").textContent = `Put back all ${one.length} with one match`;
    $("sgAll").onclick = () => { if (confirm(`Put ${one.length} songs back where the only match is? Look through the list first.`)) put(one.map((x) => ({ from: x.file, to: x.guess[0].file }))); };
    $("sgLost").replaceChildren(...d.lost.slice(0, 500).map(lostRow));
    if (!d.lost.length) $("sgLost").textContent = "Nothing is lost.";
    $("sgLog").replaceChildren(...d.log.filter((l) => l.what === "moved").map((l) => rowOf(base(l.to), `${day(l.at)} · ${l.from} → ${l.to} · ${l.why}`)));
    if (!$("sgLog").childElementCount) $("sgLog").textContent = "Nothing has moved yet.";
  }
  async function load() {
    $("sgState").textContent = "Looking…";
    try {
      const r = await fetch("api/tools/songs", { cache: "no-store" }), d = await r.json();
      if (!r.ok) throw new Error(d.error || "error " + r.status);
      draw(d);
    } catch (e) { $("sgState").textContent = e.message; }
  }
  return { load };
}
