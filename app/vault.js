// Coffre chiffré de bout en bout. Rien ne sort en clair de l'appareil.
// - Les données sont chiffrées en AES-256-GCM avec une clé de données aléatoire (DEK).
// - La DEK est enveloppée par une clé dérivée de la phrase de secours (PBKDF2-SHA-256, 600 000 itérations)
//   et, sur l'iPhone, par une clé dérivée d'un passkey Face ID (extension WebAuthn PRF + HKDF).
// Fonctionne dans le navigateur et dans Node 20+ (globalThis.crypto).

const subtle = globalThis.crypto.subtle;
const enc = new TextEncoder();
const dec = new TextDecoder();
export const b64 = (buf) => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
export const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const rand = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));

export const PBKDF2_ITER = 600000;

async function kekFromPassphrase(pass, salt, iter = PBKDF2_ITER) {
  const base = await subtle.importKey('raw', enc.encode(pass.normalize('NFKC').trim()), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function kekFromSecret(secret, info) {
  const base = await subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode(info) }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
const importDek = (raw) => subtle.importKey('raw', raw, { name: 'AES-GCM' }, true, ['encrypt', 'decrypt']);

async function wrap(kek, dekRaw) { const iv = rand(12); const ct = await subtle.encrypt({ name: 'AES-GCM', iv }, kek, dekRaw); return { iv: b64(iv), wrapped: b64(ct) }; }
async function unwrap(kek, w) { return new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: unb64(w.iv) }, kek, unb64(w.wrapped))); }

export async function sealJson(dek, obj) {
  const iv = rand(12);
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv }, dek, enc.encode(JSON.stringify(obj)));
  return { iv: b64(iv), ct: b64(ct) };
}
export async function openJson(dek, box) {
  const pt = await subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, dek, unb64(box.ct));
  return JSON.parse(dec.decode(pt));
}

// Crée un coffre neuf à partir de données en clair et d'une phrase de secours.
export async function createVault(data, passphrase) {
  const dekRaw = rand(32);
  const dek = await importDek(dekRaw);
  const salt = rand(16);
  const kek = await kekFromPassphrase(passphrase, salt);
  const w = await wrap(kek, dekRaw);
  return { format: 'pb-vault-1', created: new Date().toISOString(), data: await sealJson(dek, data), keys: [{ kind: 'passphrase', salt: b64(salt), iter: PBKDF2_ITER, ...w }] };
}

// Re-scelle de nouvelles données avec la même clé de données (les enveloppes restent valides).
export async function resealVault(vault, dek, data) {
  return { ...vault, updated: new Date().toISOString(), data: await sealJson(dek, data) };
}

export async function unlockWithPassphrase(vault, passphrase) {
  const k = vault.keys.find((x) => x.kind === 'passphrase');
  const kek = await kekFromPassphrase(passphrase, unb64(k.salt), k.iter);
  const dekRaw = await unwrap(kek, k); // lève une erreur si la phrase est fausse
  const dek = await importDek(dekRaw);
  return { dek, dekRaw, data: await openJson(dek, vault.data) };
}

export async function unlockWithRaw(vault, dekRaw) {
  const dek = await importDek(dekRaw);
  return { dek, dekRaw, data: await openJson(dek, vault.data) };
}

// ---------- Passkey Face ID (WebAuthn PRF) ----------
const PRF_INFO = 'portefeuille-boursier/passkey-kek/v1';

export function passkeySupported() {
  return !!(globalThis.PublicKeyCredential && navigator.credentials && globalThis.isSecureContext);
}

// Crée un passkey et enveloppe la DEK avec la clé issue de son PRF. Retourne l'enveloppe à garder sur l'appareil.
export async function enrollPasskey(dekRaw, label = 'Portefeuille Boursier') {
  const prfSalt = rand(32);
  const cred = await navigator.credentials.create({
    publicKey: {
      challenge: rand(32),
      rp: { name: 'Portefeuille Boursier', id: location.hostname },
      user: { id: rand(16), name: label, displayName: label },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
      extensions: { prf: { eval: { first: prfSalt } } },
    },
  });
  const ext = cred.getClientExtensionResults?.() || {};
  if (ext.prf && ext.prf.enabled === false) throw new Error('PRF indisponible sur cet appareil');
  const credId = new Uint8Array(cred.rawId);
  // Sur iOS, le PRF n'est souvent livré qu'à l'authentification : on enchaîne une assertion.
  let secret = ext.prf?.results?.first;
  if (!secret) secret = await prfAssert(credId, prfSalt);
  const kek = await kekFromSecret(secret, PRF_INFO);
  return { kind: 'passkey', credId: b64(credId), prfSalt: b64(prfSalt), ...(await wrap(kek, dekRaw)) };
}

async function prfAssert(credId, prfSalt) {
  const a = await navigator.credentials.get({
    publicKey: {
      challenge: rand(32), rpId: location.hostname, userVerification: 'required',
      allowCredentials: credId ? [{ type: 'public-key', id: credId }] : [],
      extensions: { prf: { eval: { first: prfSalt } } },
    },
  });
  const r = a.getClientExtensionResults?.()?.prf?.results?.first;
  if (!r) throw new Error('Face ID n\'a pas renvoyé de clé (PRF)');
  return r;
}

// Face ID seul : rend la clé des données (n'a pas besoin du coffre, qui peut encore être en chargement).
export async function dekFromPasskey(envelope) {
  const secret = await prfAssert(unb64(envelope.credId), unb64(envelope.prfSalt));
  const kek = await kekFromSecret(secret, PRF_INFO);
  return unwrap(kek, envelope);
}
export async function unlockWithPasskey(vault, envelope) {
  return unlockWithRaw(vault, await dekFromPasskey(envelope));
}

// ---------- iPhone de confiance (ouverture directe, sur choix de l'utilisateur) ----------
// La clé des données est chiffrée par une clé AES non exportable créée par cet appareil et rangée dans
// IndexedDB : le navigateur s'en sert, mais personne ne peut la lire ni la copier ailleurs. Durée limitée.
const IDB = 'pb-trust';
function idb() {
  return new Promise((res, rej) => { const r = indexedDB.open(IDB, 1); r.onupgradeneeded = () => r.result.createObjectStore('k'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
async function idbDo(mode, fn) {
  const db = await idb();
  try { return await new Promise((res, rej) => { const tx = db.transaction('k', mode); const q = fn(tx.objectStore('k')); tx.oncomplete = () => res(q?.result); tx.onerror = () => rej(tx.error); }); } finally { db.close(); }
}
export async function trustDevice(dekRaw, ms) {
  const key = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const iv = rand(12); const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, key, dekRaw));
  await idbDo('readwrite', (st) => st.put({ key, iv, ct, until: Date.now() + ms }, 'dek'));
}
export async function dekFromTrust() {
  if (!globalThis.indexedDB) return null;
  const t = await idbDo('readonly', (st) => st.get('dek')).catch(() => null);
  if (!t) return null;
  if (!(t.until > Date.now())) { await forgetTrust(); return null; }
  return new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: t.iv }, t.key, t.ct));
}
export async function forgetTrust() { if (globalThis.indexedDB) await idbDo('readwrite', (st) => st.delete('dek')).catch(() => {}); }

// Phrase de secours lisible : 5 groupes de 5 caractères sans ambiguïté (≈ 120 bits).
export function generatePassphrase() {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = rand(40); let out = '';
  let n = 0; for (const b of bytes) { if (b >= 248) continue; out += alphabet[b % alphabet.length]; n++; if (n === 25) break; if (n % 5 === 0) out += '-'; }
  return out;
}

// ---------- Cours chiffrés pour le coffre (ECDH P-256 + HKDF + AES-GCM) ----------
// Le robot des cours n'a que la clé publique : il chiffre, seul le coffre déchiffre.
const SEAL_INFO = 'portefeuille-boursier/prices/v1';
async function sealKey(priv, pub, usage) {
  const bits = await subtle.deriveBits({ name: 'ECDH', public: pub }, priv, 256);
  return kekFromSecret(new Uint8Array(bits), SEAL_INFO).then((k) => k);
}
export async function generateSealKeys() {
  const kp = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  return { publicJwk: await subtle.exportKey('jwk', kp.publicKey), privateJwk: await subtle.exportKey('jwk', kp.privateKey) };
}
// Compression gzip avant chiffrement (le chiffré ne se compresse plus ensuite) : historique ~5 fois plus léger.
async function gz(bytes, unzip) {
  const st = new Blob([bytes]).stream().pipeThrough(unzip ? new DecompressionStream('gzip') : new CompressionStream('gzip'));
  return new Uint8Array(await new Response(st).arrayBuffer());
}
export async function sealFor(publicJwk, obj, opts = {}) {
  const pub = await subtle.importKey('jwk', publicJwk, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const eph = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const key = await sealKey(eph.privateKey, pub);
  const iv = rand(12);
  const raw = enc.encode(JSON.stringify(obj));
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv }, key, opts.zip ? await gz(raw) : raw);
  const epk = await subtle.exportKey('jwk', eph.publicKey);
  return { format: 'pb-sealed-1', ...(opts.zip ? { z: 1 } : {}), epk: { kty: epk.kty, crv: epk.crv, x: epk.x, y: epk.y }, iv: b64(iv), ct: b64(ct) };
}
// Nouvelles clés pour les fichiers publiés (au changement de phrase). La clé privée reste dans le coffre, la publique
// voyage avec lui (sealPublic). Les anciennes restent aussi dans le coffre, pour lire ce qui est déjà publié.
export async function renewSealKeys(data) {
  const { publicJwk: { kty, crv, x, y }, privateJwk } = await generateSealKeys();
  const old = [data.pricesKey, ...(data.oldPricesKeys || [])].filter(Boolean);
  return { data: { ...data, pricesKey: privateJwk, oldPricesKeys: old }, sealPublic: { kty, crv, x, y } };
}
// Ouvre un fichier publié avec la clé du coffre, ou une clé d'avant si le fichier date d'avant le changement.
export async function openData(data, box) {
  let fail;
  for (const k of [data.pricesKey, ...(data.oldPricesKeys || [])]) {
    try { return await openSealed(k, box); } catch (e) { fail = e; }
  }
  throw fail;
}
const privCache = new Map();
export async function openSealed(privateJwk, box) {
  const id = privateJwk.d;
  if (!privCache.has(id)) privCache.set(id, subtle.importKey('jwk', privateJwk, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']));
  const priv = await privCache.get(id);
  const epk = await subtle.importKey('jwk', box.epk, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const key = await sealKey(priv, epk);
  const pt = new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, key, unb64(box.ct)));
  return JSON.parse(dec.decode(box.z ? await gz(pt, true) : pt));
}
