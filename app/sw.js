// Hors ligne : l'appli et le coffre chiffré restent disponibles ; le réseau est toujours essayé d'abord.
const CACHE = 'pb-v12';
const SHELL = ['./', 'index.html', 'styles.css', 'app.js', 'main.js', 'engine.js', 'vault.js', 'manifest.webmanifest'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // Réseau d'abord, mais sans attendre plus de 2,5 s un réseau lent quand une copie existe (ouverture plus rapide).
  const net = fetch(e.request).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); } return r; });
  const slow = new Promise((res) => setTimeout(res, 2500)).then(() => caches.match(e.request)).then((hit) => hit || net);
  e.respondWith(Promise.race([net, slow]).catch(() => caches.match(e.request).then((hit) => hit || net)));
});
