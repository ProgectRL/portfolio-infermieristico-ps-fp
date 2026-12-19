// Service worker: permette l'installazione e apre l'app anche con rete lenta.
// I dati (Supabase) non vengono mai salvati in cache: si leggono sempre aggiornati.
const VERSIONE = "portfolio-v44";
const FILE = ["./", "index.html", "style.css", "app.js", "avatars.js", "cambiturno.js", "personale.js", "quiz.js", "home.js", "segnalazioni.js", "casi.js", "allenamento.js", "info.js", "convegni.js", "allenamento/premi.json", "allenamento/schede.json", "config.js", "pro.js", "pro.css", "icone-linea.js", "font/inter.woff2",
  "manifest.webmanifest", "icone/icona-180.png", "icone/icona-192.png", "icone/icona-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSIONE).then((c) => c.addAll(FILE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((k) => Promise.all(k.filter((n) => n !== VERSIONE).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

// Prima la rete (cosi' gli aggiornamenti arrivano subito), poi la copia salvata
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  e.respondWith(
    // "no-cache": chiede sempre al server se il file e' cambiato (niente versioni vecchie)
    fetch(e.request, { cache: "no-cache" })
      .then((r) => { const copia = r.clone(); caches.open(VERSIONE).then((c) => c.put(e.request, copia)); return r; })
      .catch(() => caches.match(e.request))
  );
});
