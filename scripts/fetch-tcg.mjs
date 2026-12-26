// Collection TCG : lit le résumé du TCG dashboard (lien « agent » en lecture seule) et l'enregistre chiffré.
// Tout ce qui est écrit est chiffré avec la clé publique du coffre, y compris les quelques objets montrés dans l'appli ; rien dans le journal.
// Secrets : TCG_LIEN (adresse /agent/… donnée dans Réglages du TCG dashboard) et TCG_MDP (son mot de passe).
// Chaque passage ajoute un relevé du jour (remplacé s'il existe déjà) : on ne peut pas relire les anciens, ils sont chiffrés.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { sealFor } from '../app/vault.js';
import { hasJP, loadNames, translate } from './noms-japonais.mjs';

let link = (process.env.TCG_LIEN || '').trim(); const pass = (process.env.TCG_MDP || '').trim();
if (!link || !pass) { console.log('TCG : non configuré, rien à faire.'); process.exit(0); }
// Le lien répond en texte par défaut : on demande le JSON.
try { const u = new URL(link); u.searchParams.set('format', 'json'); u.searchParams.delete('mdp'); link = u.toString(); } catch { console.log('TCG : TCG_LIEN n\'est pas une adresse valide.'); process.exit(0); }
const pubKey = JSON.parse(fs.readFileSync('config/prices-key.json', 'utf8')).publicJwk;

// Le serveur gratuit dort : le premier appel peut prendre une minute.
// Le journal du dépôt public ne doit jamais citer un bout de la réponse (le message d'une réponse illisible le ferait).
const why = (e) => (e instanceof SyntaxError ? 'réponse illisible' : e.message);
async function get() {
  for (let i = 1; i <= 3; i++) {
    try {
      const r = await fetch(link, { headers: { Authorization: `Bearer ${pass}`, Accept: 'application/json' }, signal: AbortSignal.timeout(100_000) });
      if (r.status === 401 || r.status === 403 || r.status === 429) throw Object.assign(new Error(`refusé (${r.status})`), { fatal: true });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) { if (e.fatal || i === 3) throw e; console.log(`TCG : essai ${i} raté (${why(e)}), nouvel essai.`); await new Promise((res) => setTimeout(res, 15_000)); }
  }
}
// Photos des objets montrés : téléchargées ici, puis chiffrées. L'appli ne demande donc jamais une image à un autre site.
// L'étiquette (code secret des adresses) évite de réécrire le fichier quand les photos n'ont pas changé, sans rien révéler.
const code = (x) => crypto.createHmac('sha256', pass).update(x).digest('hex').slice(0, 16);
async function savePhotos(items, all) {
  const byName = new Map(all.filter((x) => x.u).map((x) => [x.n, x.u])); const urls = new Set();
  for (const x of [items.top, items.up, items.down, items.last, ...Object.values(items.list)].flat()) {
    const u = x.u || byName.get(x.n); delete x.u; if (x.ph) continue; if (typeof u !== 'string' || !/^https:\/\//.test(u)) continue;
    const small = u.replace(/_\d+w\.jpg$/, '_200w.jpg').replace(/s-l\d+\.(jpe?g|png|webp)$/i, 's-l300.$1'); if (urls.size >= 120 && !urls.has(small)) continue; x.ph = code(small); urls.add(small);
  }
  const f = 'data/tcg-photos.json'; const tag = (l) => code([...l].sort().join('\n')); const old = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).tag : null;
  if (!urls.size || tag(urls) === old) return;
  const photos = {}; const got = [];
  for (const u of urls) {
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(20_000) }); const type = (r.headers.get('content-type') || '').split(';')[0]; const b = Buffer.from(await r.arrayBuffer());
      if (r.ok && /^image\/(jpeg|png|webp)$/.test(type) && b.length < 200_000) { photos[code(u)] = `data:${type};base64,${b.toString('base64')}`; got.push(u); }
    } catch { /* photo injoignable : l'objet s'affiche sans elle, nouvel essai au prochain passage */ }
  }
  if (got.length && tag(got) !== old) fs.writeFileSync(f, JSON.stringify({ ...(await sealFor(pubKey, photos)), tag: tag(got) }));
}
const num = (x) => (typeof x === 'number' && isFinite(x) ? Math.round(x * 100) / 100 : null);
let j;
try { j = await get(); } catch (e) { console.log(`TCG : indisponible (${why(e)}). Ancien relevé conservé.`); process.exit(0); }
const s = j?.summary;
if (!s || num(s.valueEur) == null || num(s.paidEur) == null) { console.log('TCG : réponse sans résumé exploitable.'); process.exit(0); }
// Répartition comme dans le TCG dashboard : Investissement = scellé, Collection = cartes (gradées, brutes, One Piece).
const tot = (arr, f) => (Array.isArray(arr) ? arr.reduce((a, x) => a + (Number(f(x)) || 0), 0) : 0);
const types = {
  scelle: tot(j.sealed, (x) => (x.unitValueEur || 0) * (x.quantity || 1)),
  gradees: tot(j.graded, (x) => (x.unitValueEur || 0) * (x.quantity || 1)),
  cartes: tot(j.rawCards, (x) => x.valueEur),
  onepiece: tot(j.onePiece, (x) => (x.unitEstimateEur || 0) * (x.quantity || 1)),
};
const paidBy = (goal) => tot((j.purchases || []).filter((x) => x.goal === goal), (x) => (x.unitPaidEur || 0) * (x.quantity || 1));
const invValue = num(types.scelle); const value = num(s.valueEur);
const cats = {
  investissement: { value: invValue, paid: num(paidBy('Investissement')) },
  collection: { value: num(value - invValue), paid: num(paidBy('Collection')) },
};
const snap = { updated: new Date().toISOString(), date: s.date || null, portfolioUpdatedAt: j.portfolioUpdatedAt || null, value, paid: num(s.paidEur), value7: num(s.value7dAgoEur), value30: num(s.value30dAgoEur),
  cats, types: Object.fromEntries(Object.entries(types).map(([k, v]) => [k, num(v)])) };
const day = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
// Rien de nouveau depuis le dernier passage du jour : on n'écrit rien (le robot passe souvent, les cotes changent une fois par jour au plus).
// L'empreinte est un code secret : elle dit seulement « pareil » ou « différent ».
const histFile = 'data/tcg-history.json'; let mark = null;
const same = (...x) => { mark = code(JSON.stringify([day, { ...snap, updated: 0, portfolioUpdatedAt: (snap.portfolioUpdatedAt || '').slice(0, 10) }, ...x])); return fs.existsSync(histFile) && JSON.parse(fs.readFileSync(histFile, 'utf8')).tag === mark; };
const file = 'data/tcg.json';
async function saveSnap() {
  const prev = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
  const snaps = (prev?.format === 'pb-tcg-1' ? prev.snaps : []).filter((x) => x.d !== day);
  snaps.push({ d: day, s: await sealFor(pubKey, snap) });
  fs.writeFileSync(file, JSON.stringify({ format: 'pb-tcg-1', snaps: snaps.slice(-1100) }));
}
// Historique jour par jour tenu par le TCG dashboard (si son lien agent le fournit) : un seul fichier chiffré, réécrit à chaque passage.
// On y ajoute le total payé cumulé à chaque date d'achat (sans les noms), pour remonter avant le premier relevé.
if (Array.isArray(j.history) && j.history.length) {
  const h = j.history.map((x) => [x.date, num(x.valueEur), num(x.paidEur)]).filter((x) => x[0] && x[1] != null);
  const ps = (j.purchases || []).map((x) => [x.date || null, (x.unitPaidEur || 0) * (x.quantity || 1)]);
  let cum = ps.filter((x) => !x[0]).reduce((a, x) => a + x[1], 0); const byDay = new Map();
  for (const [d, v] of ps.filter((x) => x[0]).sort((a, b) => (a[0] < b[0] ? -1 : 1))) { cum += v; byDay.set(d.slice(0, 10), num(cum)); }
  // Quelques objets pour la page TCG : les plus chers, les meilleures et pires plus-values, les derniers achats. Valeur et prix payé par ligne.
  // Noms japonais traduits en français (la liste des noms n'est lue que s'il y en a).
  if ([...(j.sealed || []), ...(j.graded || []), ...(j.purchases || [])].some((x) => hasJP(x.name)) && !(await loadNames())) console.log('TCG : liste des noms japonais injoignable, noms lus en lettres latines.');
  const fr = (n) => translate(n) || n; const ja = (x) => (hasJP(x.name) || /^(ja|jp|jap)/i.test(x.lang || '') ? 'japonais' : '');
  const set = (n) => { const t = n && fr(n); return t && !hasJP(t) ? t : null; };
  const all = [
    ...(j.sealed || []).map((x) => ({ n: fr(x.name), t: [x.type || 'Scellé', ja(x)].filter(Boolean).join(' · '), q: x.quantity || 1, v: num((x.unitValueEur || 0) * (x.quantity || 1)), p: num(x.paidEur), u: x.image, k: 'scelle' })),
    ...(j.graded || []).map((x) => ({ n: [fr(x.name), x.number].filter(Boolean).join(' '), t: [ja(x) ? 'Carte japonaise gradée' : 'Carte gradée', x.grade].filter(Boolean).join(' '), q: x.quantity || 1, v: num((x.unitValueEur || 0) * (x.quantity || 1)), p: num(x.paidEur), u: x.image, k: 'gradees', s: [x.grade, set(x.set), ja(x)].filter(Boolean).join(' · ') })),
  ].filter((x) => x.n && x.v > 0);
  const known = all.filter((x) => x.p > 0).sort((a, b) => (b.v - b.p) - (a.v - a.p));
  const items = { top: [...all].sort((a, b) => b.v - a.v).slice(0, 6), up: known.filter((x) => x.v > x.p).slice(0, 3), down: known.filter((x) => x.v < x.p).slice(-3).reverse(),
    last: (j.purchases || []).filter((x) => x.date && x.name).slice(0, 5).map((x) => ({ n: fr(x.name), d: x.date.slice(0, 10), q: x.quantity || 1, p: num((x.unitPaidEur || 0) * (x.quantity || 1)), u: x.image })),
    // Tout, catégorie par catégorie, du plus cher au moins cher.
    list: { ...Object.fromEntries(['scelle', 'gradees'].map((k) => [k, all.filter((x) => x.k === k).sort((a, b) => b.v - a.v).map(({ k: _, ...x }) => x)])),
      onepiece: (j.onePiece || []).filter((x) => x.name).map((x) => ({ n: fr(x.name), t: x.type || '', q: x.quantity || 1, v: num((x.unitEstimateEur || 0) * (x.quantity || 1)), p: x.unitPaidEur != null ? num(x.unitPaidEur * (x.quantity || 1)) : null, u: x.image })).sort((a, b) => b.v - a.v),
      cartes: (j.rawCards || []).map((x) => ({ l: x.lang, q: x.copies || 0, v: num(x.valueEur) })).filter((x) => x.q > 0) } };
  for (const x of all) delete x.k;
  if (same(h, [...byDay], items, all.map((x) => x.u || null))) { console.log('TCG : rien de nouveau.'); process.exit(0); }
  await savePhotos(items, all);
  fs.writeFileSync(histFile, JSON.stringify({ ...(await sealFor(pubKey, { h, spent: [...byDay], items })), tag: mark }));
}
await saveSnap();
console.log(`TCG : relevé du ${day} enregistré${Array.isArray(j.history) ? ', historique inclus' : ''}.`);
