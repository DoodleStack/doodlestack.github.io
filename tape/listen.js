// Listen: name the song that is playing around you. Ten seconds from the microphone go to the PC, which knows the services;
// with the Drive library they wait there as a clip until the PC picks them up. One area of the player, taken out of app.js as it was.
import { postJson } from "./parts.js";

/**
 * @param {object} page
 *   $ (element by id), onPc() and onDrive() (where the music is), drive (the Drive library), whoBy, toast, pollRequests,
 *   kids (kids.outside: a child gets no pictures from outside the library)
 */
export function createListen({ $, onPc, onDrive, drive, whoBy, toast, pollRequests, kids }) {
  // ---------- listen: name the song that is playing around you ----------
  const LISTEN_MS = 10000;
  const heardNow = { stream: null, match: null };
  function renderListen() {
    const can = !!(navigator.mediaDevices && window.MediaRecorder) && (onDrive() || onPc());
    $("fListen").classList.toggle("hide", !can);
  }
  function listenStop() { heardNow.stream?.getTracks().forEach((t) => t.stop()); heardNow.stream = null; $("lsMeter").classList.remove("on"); }
  async function listenStart() {
    heardNow.match = null;
    for (const id of ["lsFound", "lsGet", "lsAgain"]) $(id).classList.add("hide");
    $("lsText").textContent = "Hold the device towards the music."; if (!$("heardDialog").open) $("heardDialog").showModal();
    let blob;
    try {
      heardNow.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      const rec = new MediaRecorder(heardNow.stream), parts = [];
      rec.ondataavailable = (e) => parts.push(e.data);
      const done = new Promise((ok) => { rec.onstop = ok; });
      rec.start(); $("lsMeter").classList.add("on"); $("lsMeter").style.setProperty("--ms", LISTEN_MS + "ms");
      await new Promise((ok) => setTimeout(ok, LISTEN_MS));
      if (rec.state !== "inactive") rec.stop(); await done;
      blob = new Blob(parts, { type: rec.mimeType || "audio/webm" });
    } catch (e) { listenStop(); $("lsText").textContent = "The microphone could not be used: " + e.message; $("lsAgain").classList.remove("hide"); return; }
    listenStop();
    if (!$("heardDialog").open) return;
    try {
      if (onDrive()) {
        const name = `heard-${Date.now()}.${blob.type.includes("mp4") ? "m4a" : blob.type.includes("ogg") ? "ogg" : "webm"}`;
        await drive.leaveClip(new File([blob], name, { type: blob.type }), name);
        await drive.drop([{ type: "change", listen: name, by: whoBy() }]);
        $("lsText").textContent = "Sent to your PC. It names the song and gets it; look under Requests in a moment."; $("lsAgain").classList.remove("hide"); return;
      }
      $("lsText").textContent = "Looking it up…";
      const audio = await new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(",")[1]); fr.readAsDataURL(blob); });
      const got = await postJson("api/identify", { audio, mime: blob.type });
      if (!got.match) { $("lsText").textContent = "Not recognised. " + Object.values(got.errors || {}).join("; "); $("lsAgain").classList.remove("hide"); return; }
      heardNow.match = got.match;
      $("lsTitle").textContent = got.match.title; $("lsArtist").textContent = got.match.artist; $("lsAlbum").textContent = [got.match.album, got.match.year].filter(Boolean).join(" · ");
      const pic = kids.outside(got.match.cover_url); $("lsCover").hidden = !pic; if (pic) $("lsCover").src = pic; else $("lsCover").removeAttribute("src");
      $("lsFound").classList.remove("hide"); $("lsText").textContent = got.have ? "You already have this song." : "";
      $("lsGet").classList.toggle("hide", !!got.have); $("lsAgain").classList.remove("hide");
    } catch (e) { $("lsText").textContent = "Could not look it up: " + e.message; $("lsAgain").classList.remove("hide"); }
  }
  $("fListen").onclick = listenStart; $("lsAgain").onclick = listenStart;
  $("lsClose").onclick = () => $("heardDialog").close();
  $("heardDialog").addEventListener("close", listenStop);
  $("lsGet").onclick = async () => {
    const m = heardNow.match; if (!m) return;
    try { await postJson("api/requests", { artist: m.artist, title: m.title, by: whoBy() }); $("heardDialog").close(); toast(`Requested ${m.title}`); pollRequests(); }
    catch (e) { $("lsText").textContent = e.message; }
  };

  return { /** Show or hide the button, for where the music is now. */ render: renderListen };
}
