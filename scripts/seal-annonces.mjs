// Chiffre les annonces comparables (relevées par la tâche hebdomadaire) pour le coffre : data/annonces.json.
// Entrée : un fichier JSON en clair { "items": [{ "p": prix, "s": surface m², "r": pièces, "d": "AAAA-MM-JJ", "src": "site", "u": "https://…",
// "res": true si l'annonce dit elle-même être dans la résidence du bien, "probable" si la zone indiquée tombe dessus, "maj": "AAAA-MM-JJ" date affichée par le site }] }.
// Seules les annonces vérifiables (prix, surface, lien) passent ; tout le reste est écarté. Journal : compteurs seulement.
import fs from 'node:fs';
import { sealFor } from '../app/vault.js';

const input = process.argv[2];
if (!input) { console.error('Usage : node scripts/seal-annonces.mjs annonces.json'); process.exit(1); }
const raw = JSON.parse(fs.readFileSync(input, 'utf8'));
const pubKey = JSON.parse(fs.readFileSync(process.env.PB_PUBKEY_FILE || 'config/prices-key.json', 'utf8')).publicJwk;
const seen = new Set(); const items = [];
for (const x of Array.isArray(raw.items) ? raw.items : []) {
  const p = Math.round(+x.p); const s = +x.s; const r = x.r == null ? null : Math.round(+x.r);
  if (!(p >= 30000 && p <= 2000000) || !(s >= 15 && s <= 250)) continue;
  const u = typeof x.u === 'string' && /^https:\/\/[^\s"'<>]+$/.test(x.u) && x.u.length <= 300 ? x.u : null;
  const key = u || `${p}-${s}`; if (seen.has(key)) continue; seen.add(key);
  items.push({ p, s, r: r >= 1 && r <= 8 ? r : null, d: /^\d{4}-\d{2}-\d{2}$/.test(x.d || '') ? x.d : new Date().toISOString().slice(0, 10),
    src: typeof x.src === 'string' ? x.src.slice(0, 30) : null, u,
    ...(x.res === true || x.res === 'probable' ? { res: x.res } : {}), ...(/^\d{4}-\d{2}-\d{2}$/.test(x.maj || '') ? { maj: x.maj } : {}) });
  if (items.length >= 40) break;
}
fs.mkdirSync('data', { recursive: true });
fs.writeFileSync('data/annonces.json', JSON.stringify(await sealFor(pubKey, { updated: new Date().toISOString(), discount: 0.05, items }, { zip: true })));
console.log(`Annonces : ${items.length} retenue(s) sur ${Array.isArray(raw.items) ? raw.items.length : 0}.`);
