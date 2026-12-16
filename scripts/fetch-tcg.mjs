// Collection TCG : lit le résumé du TCG dashboard (lien « agent » en lecture seule) et l'enregistre chiffré.
// Seuls la valeur, le montant investi et leur date sont gardés ; le détail de la collection n'est jamais écrit.
// Secrets : TCG_LIEN (adresse /agent/… donnée dans Réglages du TCG dashboard) et TCG_MDP (son mot de passe).
// Chaque passage ajoute un relevé du jour (remplacé s'il existe déjà) : on ne peut pas relire les anciens, ils sont chiffrés.
import fs from 'node:fs';
import { sealFor } from '../app/vault.js';

let link = (process.env.TCG_LIEN || '').trim(); const pass = (process.env.TCG_MDP || '').trim();
if (!link || !pass) { console.log('TCG : non configuré, rien à faire.'); process.exit(0); }
// Le lien répond en texte par défaut : on demande le JSON.
try { const u = new URL(link); u.searchParams.set('format', 'json'); u.searchParams.delete('mdp'); link = u.toString(); } catch { console.log('TCG : TCG_LIEN n\'est pas une adresse valide.'); process.exit(0); }
const pubKey = JSON.parse(fs.readFileSync('config/prices-key.json', 'utf8')).publicJwk;

// Le serveur gratuit dort : le premier appel peut prendre une minute.
async function get() {
  for (let i = 1; i <= 3; i++) {
    try {
      const r = await fetch(link, { headers: { Authorization: `Bearer ${pass}`, Accept: 'application/json' }, signal: AbortSignal.timeout(100_000) });
      if (r.status === 401 || r.status === 403 || r.status === 429) throw Object.assign(new Error(`refusé (${r.status})`), { fatal: true });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) { if (e.fatal || i === 3) throw e; console.log(`TCG : essai ${i} raté (${e.message}), nouvel essai.`); await new Promise((res) => setTimeout(res, 15_000)); }
  }
}
const num = (x) => (typeof x === 'number' && isFinite(x) ? Math.round(x * 100) / 100 : null);
let j;
try { j = await get(); } catch (e) { console.log(`TCG : indisponible (${e.message}). Ancien relevé conservé.`); process.exit(0); }
const s = j?.summary;
if (!s || num(s.valueEur) == null || num(s.paidEur) == null) { console.log('TCG : réponse sans résumé exploitable.'); process.exit(0); }
const snap = { updated: new Date().toISOString(), date: s.date || null, portfolioUpdatedAt: j.portfolioUpdatedAt || null, value: num(s.valueEur), paid: num(s.paidEur), value7: num(s.value7dAgoEur), value30: num(s.value30dAgoEur) };
const day = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
const file = 'data/tcg.json';
const prev = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
const snaps = (prev?.format === 'pb-tcg-1' ? prev.snaps : []).filter((x) => x.d !== day);
snaps.push({ d: day, s: await sealFor(pubKey, snap) });
fs.writeFileSync(file, JSON.stringify({ format: 'pb-tcg-1', snaps: snaps.slice(-1100) }));
console.log(`TCG : relevé du ${day} enregistré (${snaps.length} au total).`);
