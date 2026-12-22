// Noms japonais des cartes -> noms lisibles en français. Même méthode que le TCG dashboard (jp.js), sans rien de personnel :
// 1) Pokémon : liste officielle des espèces (PokéAPI, fichier public) ; 2) dresseurs et mots courants : petite liste ci-dessous ;
// 3) le reste écrit en kana est lu (ヒロシマ -> Hiroshima) ; 4) « A の B » devient « B de A ».
const URL_NAMES = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/pokemon_species_names.csv';
const JP = /[぀-ヿ㐀-鿿]/;
let dict = new Map(); let keys = [];
export const hasJP = (s) => JP.test(s || '');
export function learn(csv) {
  const by = new Map();
  for (const line of csv.split('\n').slice(1)) {
    const [id, lang, name] = line.trim().split(','); if (!name) continue;
    const e = by.get(id) || { ja: [] }; by.set(id, e);
    if (lang === '1' || lang === '11') e.ja.push(name); else if (lang === '5') e.fr = name; else if (lang === '9') e.en = name;
  }
  dict = new Map(); for (const e of by.values()) for (const j of e.ja) if (e.fr || e.en) dict.set(j, e.fr || e.en);
  for (const [j, f] of Object.entries(WORDS)) dict.set(j, f);
  keys = [...dict.keys()].sort((a, b) => b.length - a.length);
}
// Liste injoignable : les noms de Pokémon sont alors lus en lettres latines, le relevé continue.
export async function loadNames() {
  try { const r = await fetch(URL_NAMES, { signal: AbortSignal.timeout(25_000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); learn(await r.text()); return true; } catch { learn(''); return false; }
}
const K = { ア:'a',イ:'i',ウ:'u',エ:'e',オ:'o',カ:'ka',キ:'ki',ク:'ku',ケ:'ke',コ:'ko',サ:'sa',シ:'shi',ス:'su',セ:'se',ソ:'so',タ:'ta',チ:'chi',ツ:'tsu',テ:'te',ト:'to',
  ナ:'na',ニ:'ni',ヌ:'nu',ネ:'ne',ノ:'no',ハ:'ha',ヒ:'hi',フ:'fu',ヘ:'he',ホ:'ho',マ:'ma',ミ:'mi',ム:'mu',メ:'me',モ:'mo',ヤ:'ya',ユ:'yu',ヨ:'yo',ラ:'ra',リ:'ri',ル:'ru',レ:'re',ロ:'ro',
  ワ:'wa',ヲ:'o',ン:'n',ガ:'ga',ギ:'gi',グ:'gu',ゲ:'ge',ゴ:'go',ザ:'za',ジ:'ji',ズ:'zu',ゼ:'ze',ゾ:'zo',ダ:'da',ヂ:'ji',ヅ:'zu',デ:'de',ド:'do',バ:'ba',ビ:'bi',ブ:'bu',ベ:'be',ボ:'bo',
  パ:'pa',ピ:'pi',プ:'pu',ペ:'pe',ポ:'po',ヴ:'vu',ァ:'a',ィ:'i',ゥ:'u',ェ:'e',ォ:'o' };
const Y = { ャ:'a', ュ:'u', ョ:'o' };
function romaji(s) {
  s = s.replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60));
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i], n = s[i + 1];
    if (c === 'ッ') { const nx = K[n]; if (nx) out += nx[0] === 'c' ? 't' : nx[0]; continue; }
    if (c === 'ー') continue; // voyelle longue : « Tōkyō » s'écrit Tokyo
    let r = K[c]; if (r == null) { out += c; continue; }
    if (Y[n]) { r = (r === 'shi' ? 'sh' : r === 'chi' ? 'ch' : r === 'ji' ? 'j' : r.slice(0, -1) + 'y') + Y[n]; i++; }
    else if ('ァィゥェォ'.includes(n) && r.length > 1) { r = r.slice(0, -1) + K[n]; i++; } // ティ -> ti, ファ -> fa
    out += r;
  }
  return out.replace(/ou(?=[^aeiou]|$)/g, 'o').replace(/uu/g, 'u');
}
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const WORDS = {
  'ナンジャモ': 'Mashynn',
  'リーリエ': 'Lilie',
  'マリィ': 'Rosemary',
  'シロナ': 'Cynthia',
  'カトレア': 'Catleya',
  'アセロラ': 'Margie',
  'ボタン': 'Pania',
  'ネモ': 'Menzi',
  'ペパー': 'Pepper',
  'エリカ': 'Erika',
  'カスミ': 'Ondine',
  'タケシ': 'Pierre',
  'サカキ': 'Giovanni',
  'ロケット団': 'Team Rocket', '博士の研究': 'Recherches Professorales', 'ボスの指令': 'Ordres du Boss', '基本': '', 'エネルギー': 'Énergie', '拡張パック': 'Extension', '強化拡張パック': 'Extension', 'ハイクラスパック': 'High Class Pack',
  'スターターセット': 'Starter Set', 'プロモ': 'Promo', 'ボックス': 'Display', 'ポケモンカード': 'Carte Pokémon', 'ポケモンカードゲーム': 'JCC Pokémon', 'ポケモンセンター': 'Pokémon Center', 'ポケモン': 'Pokémon', 'ポンチョを着た': 'Poncho', 'ポンチョ': 'Poncho',
  'かがやく': 'Radieux', 'ひかる': 'Brillant', 'わるい': 'Obscur', 'オーガポン': 'Ogerpon', 'アローラ': 'Alola', 'ガラル': 'Galar', 'ヒスイ': 'Hisui', 'パルデア': 'Paldea', 'ブラックボルト': 'Foudre Noire', 'ホワイトフレア': 'Flamme Blanche', 'ブラック': 'Noir', 'ホワイト': 'Blanc',
};
function part(s) {
  let out = ''; let i = 0;
  while (i < s.length) {
    const k = keys.find((x) => s.startsWith(x, i));
    if (k) { out += ` ${dict.get(k)} `; i += k.length; continue; }
    if (s.startsWith('メガ', i) && /[゠-ヿ]/.test(s[i + 2] || '')) { out += ' Méga '; i += 2; continue; }
    // Kana inconnus : lus jusqu'au prochain mot connu.
    let j = i; while (j < s.length && /[゠-ヿ぀-ゟ]/.test(s[j]) && (j === i || !keys.some((x) => s.startsWith(x, j)))) j++;
    if (j > i) { out += ` ${cap(romaji(s.slice(i, j)))} `; i = j; continue; }
    out += s[i++];
  }
  return out;
}
const tidy = (s) => s.replace(/[（(]\s*/g, '(').replace(/\s*[）)]/g, ')').replace(/[「」『』【】・]/g, ' ').replace(/\b([XY])(ex|EX)\b/g, '$1 $2').replace(/\s+/g, ' ').trim();
// Nom français, ou null si le nom n'a rien de japonais.
export function translate(name) {
  if (!hasJP(name)) return null;
  const whole = keys.find((x) => x.includes('の') && name.includes(x));
  const m = whole ? null : /^([^の]+)の(.+)$/.exec(name);
  if (m) { const a = tidy(part(m[1])); return tidy(`${tidy(part(m[2]))} ${/^[AEIOUYÉÈH]/i.test(a) && !/^H/i.test(a) ? 'd\'' : 'de '}${a}`); }
  return tidy(part(name));
}
