// Keeps the whole app on the device, so that it opens without internet. Only its own files; what goes to a cloud or to the machine is not touched.
const NAME = "bead-sorter-7.8.0-4e866f4ed9", FILES = ["./","./app.css","./app.js","./fonts/fredoka-latin-wght-normal.woff2","./fonts/noto-nastaliq-urdu-arabic-wght-normal.woff2","./fonts/nunito-latin-wght-normal.woff2","./icon-180.png","./icon-192.png","./icon-512.png","./icon-mask-512.png","./icon.svg","./lang/en.json","./lang/nb.json","./lang/ur.json","./manifest.webmanifest","./privacy.html"];
addEventListener("install", e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.map(f => new Request(f, {cache: "reload"})))).then(() => skipWaiting())));
addEventListener("activate", e => e.waitUntil(caches.keys().then(L => Promise.all(L.filter(n => n.startsWith("bead-sorter-") && n !== NAME).map(n => caches.delete(n)))).then(() => clients.claim())));
addEventListener("fetch", e => {
  const u = new URL(e.request.url), home = new URL("./", location); if (e.request.method !== "GET" || u.origin !== location.origin || !u.pathname.startsWith(home.pathname)) return;
  if (u.pathname.endsWith("/config.json")) return e.respondWith(fetch(e.request).then(async r => { if (r.ok) (await caches.open(NAME)).put("./config.json", r.clone()); return r; }).catch(async () => await caches.match("./config.json") || new Response("{}", {headers: {"Content-Type": "application/json"}})));
  e.respondWith(caches.open(NAME).then(async c => await c.match(u.pathname === home.pathname || u.pathname === home.pathname + "index.html" ? "./" : e.request, {ignoreSearch: true}) || fetch(e.request)));
});
