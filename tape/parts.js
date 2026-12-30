// Small parts that several windows build from, and the call to the PC that they share. No state.

/** Send body to the PC as JSON; its answer, or an error with the PC's own words. */
export async function postJson(url, body) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "error " + r.status);
  return j;
}
/** A row of a list: two lines of text and its buttons. */
export function rowOf(title, sub, buttons = []) {
  const row = document.createElement("div"); row.className = "frow";
  const text = document.createElement("div"); text.className = "text";
  const t = document.createElement("div"); t.className = "title"; t.textContent = title;
  const s = document.createElement("div"); s.className = "artist"; s.textContent = sub;
  text.append(t, s); row.append(text, ...buttons);
  return row;
}
/** A button with a label; aria is what a screen reader says instead. */
export function button(label, onclick, aria) {
  const b = document.createElement("button"); b.textContent = label; b.onclick = onclick; if (aria) b.setAttribute("aria-label", aria);
  return b;
}
