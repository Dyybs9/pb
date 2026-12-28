// Garde-fou : refuse tout fichier du dépôt qui contiendrait des données personnelles en clair.
// Lancé en CI et en hook pre-commit. Les marqueurs viennent d'une variable d'environnement
// ou d'un fichier local hors dépôt, jamais du dépôt lui-même.
import fs from 'node:fs';
import { execSync } from 'node:child_process';

const files = execSync('git ls-files -co --exclude-standard', { encoding: 'utf8' }).split('\n').filter(Boolean);
const markers = (process.env.PB_GUARD_MARKERS || '').split('|').filter((m) => m.length >= 4);
const problems = [];
for (const f of files) {
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) continue;
  if (/\.(png|jpg|ico|woff2?)$/.test(f)) continue;
  const s = fs.readFileSync(f, 'utf8');
  if (f.startsWith('demo/')) continue; // données fictives
  // Un coffre ne contient que du chiffré.
  if (f === 'data/logos.json' && JSON.parse(s).format !== 'pb-sealed-1') problems.push(`${f} : icônes non chiffrées`);
  if (f === 'data/tcg-photos.json' && JSON.parse(s).format !== 'pb-sealed-1') problems.push(`${f} : photos non chiffrées`);
  if (f === 'data/ajouts.json' && JSON.parse(s).format !== 'pb-sealed-1') problems.push(`${f} : lignes non chiffrées`);
  if (f === 'data/objectifs.json' && JSON.parse(s).format !== 'pb-sealed-1') problems.push(`${f} : objectifs non chiffrés`);
  if (f === 'data/rendements.json' && JSON.parse(s).format !== 'pb-sealed-1') problems.push(`${f} : rendements non chiffrés`);
  if (f === 'data/passe.json' && JSON.parse(s).format !== 'pb-sealed-1') problems.push(`${f} : passé non chiffré`);
  if (f === 'data/plan3d.json' && JSON.parse(s).format !== 'pb-sealed-1') problems.push(`${f} : plan non chiffré`);
  if (f === 'data/interieur.json' && JSON.parse(s).format !== 'pb-sealed-1') problems.push(`${f} : intérieur non chiffré`);
  if (f === 'data/quartier.json' && JSON.parse(s).format !== 'pb-sealed-1') problems.push(`${f} : quartier non chiffré`);
  if (f === 'data/vault.json') { const v = JSON.parse(s); if (v.format !== 'pb-vault-1' || !v.data?.ct || Object.keys(v).some((k) => !['format', 'created', 'updated', 'data', 'keys', 'sealPublic'].includes(k))) problems.push(`${f} : format de coffre inattendu`);
    const p = v.sealPublic; if (p && (p.d || (fs.existsSync('config/prices-key.json') && JSON.parse(fs.readFileSync('config/prices-key.json', 'utf8')).publicJwk.x !== p.x))) problems.push(`${f} : clé publique du coffre différente de config/prices-key.json, ou clé privée en clair`);
    continue; }
  if (/"positions"\s*:\s*\[/.test(s) && /"qty"\s*:/.test(s)) problems.push(`${f} : ressemble à des positions en clair`);
  if (/"loan"\s*:\s*\{/.test(s) && /"principal"/.test(s)) problems.push(`${f} : ressemble à un prêt en clair`);
  for (const m of markers) if (s.includes(m)) problems.push(`${f} : contient un marqueur privé`);
}
if (problems.length) { console.error('Données en clair détectées :\n' + problems.join('\n')); process.exit(1); }
console.log(`Garde-fou OK (${files.length} fichiers).`);
