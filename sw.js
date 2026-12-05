/* ACC SermonCast — fonctionnement hors ligne
   - la page est prise sur Internet quand c'est possible, sinon la dernière copie est utilisée ;
   - les bibliothèques (pdf.js, Supabase, polices…) sont gardées sur l'appareil ;
   - les données de l'église (Supabase) ne sont jamais mises en cache ici. */
const CACHE = "acc-sermoncast-v6";
const LIBS = [
  "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"
];
const CDN = /^https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com)\//;
 
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(async c => {
    await c.addAll(["./", "./index.html", "./manifest.webmanifest", "./icone-192.png", "./icone-512.png"]).catch(() => {});
    await Promise.all(LIBS.map(u => fetch(u, { mode: "cors" }).then(r => { if (!r.ok) throw r; return r; }).then(r => c.put(u, r)).catch(() => {})));
  }));
  self.skipWaiting();
});
 
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim()));
});
 
self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET") return;
  const u = r.url;
  if (/supabase\.co\//.test(u)) return;                       // données : toujours en direct
  if (r.mode === "navigate" || u.startsWith(self.registration.scope)) {
    // page et fichiers du site : Internet d'abord, copie locale si hors ligne
    // (v6 : chaque page garde sa propre copie, pour que direct.html ne remplace jamais l'appli)
    const p = new URL(u).pathname, appli = r.mode === "navigate" && (p.endsWith("/") || p.endsWith("/index.html"));
    const cle = appli ? "./index.html" : u.split("#")[0].split("?")[0];
    e.respondWith(fetch(r).then(res => {
      if (res && res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(cle, cp)); }
      return res;
    }).catch(() => caches.match(cle).then(x => x || (appli ? caches.match("./") : Response.error()))));
    return;
  }
  if (CDN.test(u)) {
    // bibliothèques et polices : copie locale d'abord
    e.respondWith(caches.match(r).then(x => x || fetch(r).then(res => {
      // on ne garde que les réponses valides (jamais une page d'erreur du CDN)
      if (res && (res.ok || res.type === "opaque")) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(r, cp)); }
      return res;
    })));
  }
});
 
// ----- Notifications : « le direct commence » et rappel la veille du culte -----
self.addEventListener("push", e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || "ACC SermonCast", {
    body: d.body || "",
    icon: "icone-192.png",
    badge: "icone-192.png",
    tag: d.tag || "acc-direct",
    renotify: true,
    data: { url: d.url || self.registration.scope }
  }));
});
 
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || self.registration.scope;
  e.waitUntil(clients.openWindow(url));
});
 
