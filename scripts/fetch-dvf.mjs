// Ventes réelles comparables (DVF, données ouvertes de l'État) autour du bien.
// Le profil du bien vient d'un secret du dépôt (IMMO_PROFIL) : il n'apparaît nulle part en clair, ni ici ni dans le journal.
// Écrit data/immo-dvf.json, chiffré avec la clé publique : seul le coffre peut le lire.
// Profil : { "insee": "<code INSEE de la commune>", "voie": "<nom de rue, sans numéro>", "surface": <m²>, "rooms": <pièces> }
import fs from 'node:fs';
import { sealFor } from '../app/vault.js';

const raw = process.env.IMMO_PROFIL || '';
if (!raw) { console.log('Secret IMMO_PROFIL absent : rien à faire.'); process.exit(0); }
const P = JSON.parse(raw);
const pubKey = JSON.parse(fs.readFileSync(process.env.PB_PUBKEY_FILE || 'config/prices-key.json', 'utf8')).publicJwk;
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; portefeuille-dvf/1.0)' };

function parseCsv(text) {
  const out = []; let row = []; let f = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f); out.push(row); row = []; f = ''; }
    else if (c !== '\r') f += c;
  }
  if (f || row.length) { row.push(f); out.push(row); }
  const head = out.shift(); return out.filter((r) => r.length === head.length).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
const meters = (lon1, lat1, lon2, lat2) => { const R = 6371000, t = Math.PI / 180; const dx = (lon2 - lon1) * t * Math.cos(((lat1 + lat2) / 2) * t); const dy = (lat2 - lat1) * t; return R * Math.hypot(dx, dy); };

const dept = P.insee.startsWith('97') ? P.insee.slice(0, 3) : P.insee.slice(0, 2);
const thisYear = new Date().getUTCFullYear();
let rows = []; let years = 0;
for (const y of [thisYear, thisYear - 1, thisYear - 2, thisYear - 3]) {
  try {
    const r = await fetch(`https://files.data.gouv.fr/geo-dvf/latest/csv/${y}/communes/${dept}/${P.insee}.csv`, { headers: UA, signal: AbortSignal.timeout(60000) });
    if (!r.ok) continue; // l'année n'est pas encore publiée
    rows = rows.concat(parseCsv(await r.text())); years++;
  } catch { /* année absente */ }
}
if (!rows.length) { console.log('DVF : aucune donnée récupérée, fichier inchangé.'); process.exit(0); }

// Point de référence : le centre des ventes de la rue indiquée (à défaut, toute la commune).
const key = String(P.voie || '').toUpperCase();
const onStreet = key ? rows.filter((r) => r.longitude && (r.adresse_nom_voie || '').toUpperCase().includes(key)) : [];
const ref = onStreet.length >= 3 ? [median(onStreet.map((r) => +r.longitude)), median(onStreet.map((r) => +r.latitude))] : null;

// Une vente = une mutation avec un seul appartement et rien d'autre de principal (maison, local) : le prix est celui du bien.
const byMut = new Map();
for (const r of rows) { if (!byMut.has(r.id_mutation)) byMut.set(r.id_mutation, []); byMut.get(r.id_mutation).push(r); }
const comps = [];
for (const rs of byMut.values()) {
  if (rs[0].nature_mutation !== 'Vente') continue; // hors VEFA, échanges, adjudications
  const ap = rs.filter((r) => r.type_local === 'Appartement');
  if (ap.length !== 1 || rs.some((r) => r.type_local === 'Maison' || r.type_local.startsWith('Local'))) continue;
  const a = ap[0]; const s = +a.surface_reelle_bati; const v = +a.valeur_fonciere; const n = +a.nombre_pieces_principales;
  if (!(s >= P.surface * 0.7 && s <= P.surface * 1.35) || !(v >= 30000) || !n || Math.abs(n - (P.rooms || n)) > 1) continue;
  const m = ref && a.longitude ? Math.round(meters(ref[0], ref[1], +a.longitude, +a.latitude) / 50) * 50 : null;
  const addr = [a.adresse_numero, a.adresse_suffixe, a.adresse_nom_voie].filter(Boolean).join(' ').trim();
  const place = [a.code_postal, a.nom_commune].filter(Boolean).join(' ');
  // [date, prix, surface, pièces, distance, adresse, latitude, longitude] : les 5 premiers champs servent au calcul, les autres aux liens.
  comps.push([a.date_mutation, Math.round(v), s, n, m, addr ? `${addr}${place ? ', ' + place : ''}` : null, a.latitude ? +(+a.latitude).toFixed(5) : null, a.longitude ? +(+a.longitude).toFixed(5) : null]);
}
comps.sort((x, y) => (x[0] < y[0] ? -1 : 1));
const out = { updated: new Date().toISOString(), through: comps.length ? comps[comps.length - 1][0] : null, comps };
fs.mkdirSync('data', { recursive: true });
fs.writeFileSync('data/immo-dvf.json', JSON.stringify(await sealFor(pubKey, out, { zip: true })));
// Journal minimal : des compteurs seulement (les journaux d'un dépôt public sont publics).
console.log(`DVF : ${years} année(s), ${comps.length} ventes comparables, rue ${ref ? 'repérée' : 'non repérée'}, dernière vente ${out.through ? 'trouvée' : 'aucune'}.`);
