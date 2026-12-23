// Synchronisation entre appareils : ordres « effectués » et lignes modifiées.
// Un seul fichier, chiffré avec la clé du coffre, dans un dépôt GitHub privé réservé à cela.
// GitHub ne voit que du chiffré ; la clé d'accès, limitée à ce dépôt, est gardée chiffrée sur chaque appareil.
import * as V from './vault.js?v=58';

export const SYNC_REPO = 'Dyybs9/portefeuille-synchro';
const API = `https://api.github.com/repos/${SYNC_REPO}`;
const FILE = `${API}/contents/synchro.json`;

// ---------- Fusion (calcul pur, testé) ----------
export const emptyLocal = () => ({ events: [], overrides: {}, added: [], removed: [], stamps: {} });
export const eventKey = (e) => `${e.type}|${e.versement}|${e.due}`;
// Le même ordre validé sur deux appareils ne compte qu'une fois : la première validation est gardée.
export function mergeEvents(...lists) {
  const by = new Map();
  for (const e of lists.flat()) { const k = eventKey(e); const o = by.get(k); if (!o || (e.at || '') < (o.at || '')) by.set(k, e); }
  return [...by.values()];
}
// Ligne par ligne, la modification la plus récente l'emporte, suppression comprise. L'ordre des arguments ne change rien.
export function mergeLocal(a, b) {
  const A = { ...emptyLocal(), ...a }; const B = { ...emptyLocal(), ...b };
  const state = (L, id) => ({ o: L.overrides[id], n: L.added.find((x) => x.id === id), r: L.removed.includes(id) });
  const rank = (L, id) => { const s = state(L, id); return [L.stamps[id] || '', s.o || s.n || s.r ? 1 : 0, JSON.stringify(s)]; };
  const ids = [...new Set([A, B].flatMap((L) => [...Object.keys(L.overrides), ...L.added.map((x) => x.id), ...L.removed, ...Object.keys(L.stamps)]))].sort();
  const out = emptyLocal();
  for (const id of ids) {
    const x = rank(A, id); const y = rank(B, id); const i = x.findIndex((v, k) => v !== y[k]);
    const L = i >= 0 && y[i] > x[i] ? B : A; const s = state(L, id);
    if (s.o) out.overrides[id] = s.o;
    if (s.n) out.added.push(s.n);
    if (s.r) out.removed.push(id);
    if (L.stamps[id]) out.stamps[id] = L.stamps[id];
  }
  out.events = mergeEvents(A.events, B.events).sort((p, q) => (eventKey(p) < eventKey(q) ? -1 : 1));
  return out;
}
export const sameLocal = (a, b) => JSON.stringify(mergeLocal(a, {})) === JSON.stringify(mergeLocal(b, {}));
// Date de modification d'une ligne, toujours après la précédente même si l'horloge d'un appareil retarde.
export function stamp(local, id) {
  const last = Date.parse(local.stamps?.[id] || '') || 0;
  local.stamps = { ...local.stamps, [id]: new Date(Math.max(Date.now(), last + 1)).toISOString() };
}

// ---------- Échanges avec GitHub ----------
class SyncError extends Error { constructor(kind) { super(kind); this.kind = kind; } }
async function call(token, url, opts = {}) {
  let r;
  try { r = await fetch(url, { ...opts, cache: 'no-store', signal: AbortSignal.timeout(15000), headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, ...(opts.body ? { 'Content-Type': 'application/json' } : {}) } }); } catch { throw new SyncError('offline'); }
  if (r.status === 401 || r.status === 403) throw new SyncError('refused');
  return r;
}
// Vérifie la clé avant de la garder : elle doit voir le dépôt, et le dépôt doit être privé.
export async function checkToken(token) {
  const r = await call(token, API);
  if (r.status === 404) throw new SyncError('norepo');
  if (!r.ok) throw new SyncError('error');
  if ((await r.json()).private !== true) throw new SyncError('public');
}
// Lit la copie commune, la fusionne avec l'appareil, puis renvoie le résultat s'il apporte du nouveau.
// receive(copie) fusionne dans l'appareil et rend son état à jour.
export async function syncOnce({ token, dek, vault, receive }) {
  for (let n = 0; n < 4; n++) {
    const r = await call(token, FILE);
    if (!r.ok && r.status !== 404) throw new SyncError('error');
    const f = r.ok ? await r.json() : null; let remote = null;
    if (f) {
      let box; try { box = JSON.parse(atob(f.content.replace(/\s/g, ''))); } catch { throw new SyncError('error'); }
      if (box.format !== 'pb-synchro-1' || box.vault > vault) throw new SyncError(box.format === 'pb-synchro-1' ? 'vault' : 'error');
      // Copie d'un coffre plus ancien (phrase changée ici, tout a déjà été repris dans le nouveau) : on la remplace.
      if (box.vault === vault) { try { remote = await V.openJson(dek, box); } catch { throw new SyncError('error'); } }
    }
    const local = await receive(remote || emptyLocal());
    if (remote && sameLocal(remote, local)) return;
    const box = { format: 'pb-synchro-1', vault, ...(await V.sealJson(dek, local)) };
    const w = await call(token, FILE, { method: 'PUT', body: JSON.stringify({ message: 'Synchro', content: btoa(JSON.stringify(box)), ...(f ? { sha: f.sha } : {}) }) });
    if (w.ok) return;
    if (w.status === 404) throw new SyncError('norepo');
    if (w.status !== 409 && w.status !== 422) throw new SyncError('error');
    // Un autre appareil a écrit entre-temps : on relit et on refusionne.
  }
  throw new SyncError('error');
}
