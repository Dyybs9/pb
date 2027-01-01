// Hors ligne : l'appli et le coffre chiffré restent disponibles.
// Fichiers de l'appli versionnés (?v=) : servis depuis la copie locale, donc l'ouverture est instantanée et
// jamais un mélange d'anciennes et de nouvelles versions. Page et données : réseau d'abord.
const V = '100';
const CACHE = 'pb-v' + V;
const DATA = 'pb-donnees'; // données chiffrées : gardées d'une version à l'autre, l'appli s'ouvre tout de suite même après une mise à jour
const SHELL = ['./', 'index.html', 'manifest.webmanifest', ...['styles.css', 'main.js', 'app.js', 'engine.js', 'vault.js', 'plan3d.js', 'dehors.js', 'reel.js', 'visite.js'].map((f) => f + '?v=' + V)];
// La page est redemandée au réseau : le navigateur la garde 10 min et l'ancienne aurait pu se glisser dans la nouvelle copie.
const fresh = (f) => (/\?v=/.test(f) ? f : new Request(f, { cache: 'reload' }));
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map(fresh)))); self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => /^pb-/.test(k) && k !== CACHE && k !== DATA).map((k) => caches.delete(k))))); self.clients.claim(); });
const put = (req, r) => { if (r.ok) { const copy = r.clone(); caches.open(/\/data\/[^/]+\.json$/.test(new URL(req.url).pathname) ? DATA : CACHE).then((c) => c.put(req, copy)); } return r; };
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.searchParams.has('v')) { e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => put(e.request, r)))); return; }
  // Réseau d'abord, mais sans attendre plus de 3 s (1 s pour la page) un réseau lent quand une copie existe.
  // GitHub Pages fait garder la page 10 min par le navigateur : on revalide toujours (sinon l'ancienne version reste).
  const net = fetch(url.href, { cache: 'no-cache', credentials: 'same-origin' }).then((r) => put(e.request, r));
  const slow = new Promise((res) => setTimeout(res, e.request.mode === 'navigate' ? 1000 : 3000)).then(() => caches.match(e.request)).then((hit) => hit || net);
  e.respondWith(Promise.race([net, slow]).catch(() => caches.match(e.request).then((hit) => hit || net)));
});
