import * as E from './engine.js?v=92';
import * as V from './vault.js?v=92';
import * as P3 from './plan3d.js?v=92';

// ============ Formats ============
// Espace insécable pleine largeur : l'espace fine d'Intl (U+202F) rend « 17 000 » presque collé sur iPhone.
const NBSP = '\u00a0';
const wide = (t) => t.replace(/[\u202f\u00a0]/g, NBSP);
const nf = (d) => { const f = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }); return { format: (x) => wide(f.format(x)) }; };
const NFc = {}; const NF = new Proxy({}, { get: (_, d) => (NFc[d] ||= nf(Number(d))) });
// Un montant qui s'arrondit à zéro s'écrit « 0 », jamais « −0 » ni « +0 ».
const nul = (x, d) => Math.abs(x) * 10 ** d < 0.5;
const eur = (x, d = 2) => (x == null || isNaN(x) ? '—' : S.hide ? `••••${NBSP}€` : `${NF[d].format(nul(x, d) ? 0 : d === 0 ? Math.round(x) : x).replace('-', '−')}${NBSP}€`);
const seur = (x, d = 2) => (x == null ? '—' : (x > 0 && !nul(x, d) ? '+' : '') + eur(x, d));
const moins = (x, d = 0) => seur(-x, d); // ce qu'on retire : « −750 € », et « 0 € » quand il n'y a rien à retirer
const pct = (x, d = 1) => (x == null || !isFinite(x) ? '—' : `${NF[d].format(nul(x * 100, d) ? 0 : x * 100).replace('-', '−')}${NBSP}%`);
const spct = (x, d = 1) => (x == null || !isFinite(x) ? '—' : (x > 0 && !nul(x * 100, d) ? '+' : '') + pct(x, d));
const cls = (x) => (x == null ? '' : x > 0.004 ? 'pos' : x < -0.004 ? 'neg' : '');
const QTY = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 6 });
const qty = (x) => wide(QTY.format(x));
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const MONTHS_L = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const toD = (s) => (s instanceof Date ? s : new Date(s.length <= 10 ? s + 'T00:00:00Z' : s));
const dShort = (s, y = true) => { const d = toD(s); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${y ? ' ' + d.getUTCFullYear() : ''}`; };
const dMonth = (d) => `${MONTHS_L[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
const dTime = (s) => { const d = new Date(s); return `${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'Europe/Paris' })} à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' })}`; };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function bigEur(x) { if (x == null) return '—'; if (S.hide) return eur(x); const s = eur(x); const i = s.lastIndexOf(','); return `${s.slice(0, i)}<span class="c">${s.slice(i)}</span>`; }

const ICON = {
  eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10.6 5.6A9.6 9.6 0 0 1 12 5.5C18 5.5 21.5 12 21.5 12a17 17 0 0 1-2.7 3.5M6.5 7.2C4 9 2.5 12 2.5 12S6 18.5 12 18.5c1.8 0 3.3-.5 4.6-1.3"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4"/></svg>',
  chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/></svg>',
  chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 20V11M12 20V5M19 20v-6"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/></svg>',
  build: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 20V5h9v15M14 10h5v10M3 20h18"/></svg>',
};

// ============ État ============
// Choix de Dylan (16/12/2026) : ouverture directe 7 jours par défaut.
const APP_V = new URL(import.meta.url).searchParams.get('v') || '?';
const TRUST = { off: 0, '30m': 30 * 60e3, '7j': 7 * 864e5 };
const LS = { trust: 'pb.trust', theme: 'pb.theme', mode: 'pb.mode', passkey: 'pb.passkey', cache: 'pb.vault', pending: 'pb.vault.pending', local: 'pb.local', scen: 'pb.scenario' };
const noEdits = () => ({ events: [], overrides: {}, added: [], removed: [], gone: {}, cash: {} }); // corrections faites sur l'appareil
const S = {
  vault: null, dek: null, dekRaw: null, base: null, local: noEdits(), prices: null, history: null,
  hide: localStorage.getItem('pb.hide') === '1', tcgMode: localStorage.getItem('pb.tcgMode') || 'value', tcg: null, tab: 'apercu', mode: localStorage.getItem(LS.mode) || null, bilanMode: localStorage.getItem('pb.bilanMode') || 'pv', filters: new Set(), period: '1A', analyse: 'stats', scenario: localStorage.getItem(LS.scen) || 'reference',
  scroll: { apercu: 0, analyse: { stats: 0, dividendes: 0, projections: 0 }, immo: 0 }, demo: false,
};
const $ = (sel, el = document) => el.querySelector(sel);
const app = () => $('#app');

// ============ Thème ============
function applyTheme() {
  const t = localStorage.getItem(LS.theme) || 'auto';
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  // Tout change de couleur d'un coup : sans cela les boutons restaient clairs un instant sur la page déjà sombre.
  const rt = document.documentElement; rt.classList.add('still'); rt.dataset.theme = dark ? 'dark' : 'light'; void rt.offsetHeight; rt.classList.remove('still');
  $('meta[name="theme-color"]')?.setAttribute('content', dark ? '#1a1f3f' : '#dfe3fa');
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
applyTheme();

// ============ Données ============
function merged() {
  const b = E.withConfirmed(E.withPast(E.withExtras(S.base, S.extra), S.past), S.past?.confirmed); const L = S.local;
  // was : quantité d'avant la correction ; la courbe garde ainsi le passé tel qu'il était. Une ligne retirée y reste aussi (gone).
  const mine = b.positions.map((p) => { const o = L.overrides[p.id]; return o ? { ...p, ...o, ...(o.qtyAsOf ? { was: p.qty } : {}) } : p; }).concat(L.added.map((p) => (p.qtyAsOf ? { ...p, was: p.q0 ?? 0 } : p)));
  const positions = mine.filter((p) => !L.removed.includes(p.id) && !L.gone[p.id]);
  const gone = [...(b.gone || []), ...mine.filter((p) => L.gone[p.id]).map((p) => ({ ...p, gone: L.gone[p.id] }))];
  const cash = b.cash.map((c) => (L.cash[c.id] ? { ...c, ...L.cash[c.id], was: c.amount, wasDate: c.date } : c));
  return { ...b, targets: S.targets, positions, gone, cash, events: [...(b.events || []), ...L.events] };
}

function priceAtFactory(history) {
  if (!history?.dates) return null;
  return (id, day) => {
    const s = history.series?.[id]; if (!s) return null;
    let i = history.dates.length - 1; while (i >= 0 && history.dates[i] > day) i--;
    while (i >= 0 && s[i] == null) i--;
    if (i < 0) i = s.findIndex((x) => x != null); // avant le premier cours connu : ce cours, comme la courbe
    return i >= 0 ? { price: s[i], date: history.dates[i] } : null;
  };
}

let C = null; // résultats calculés
const memo = new Map(); // courbes déjà reconstituées pour ce calcul (la courbe et sa note de bas de page demandent la même)
function compute() {
  const data = merged();
  const now = new Date();
  const asOf = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const priced = { ...data, positions: E.applyPrices(data.positions, S.prices?.quotes), gone: E.applyPrices(data.gone, S.prices?.quotes) };
  const flows = E.runFlows(priced, asOf, priceAtFactory(S.history), S.prices);
  const fin = E.computeFinancial(priced, flows.positions, flows.cash);
  const alloc = E.computeAllocation(priced, fin, E.pocketFlows(priced));
  const immoAsOf = asOf;
  // Estimation du bien : ventes réelles + annonces comparables, calée sur l'estimation du coffre (sans données de marché : inchangée).
  const market = data.immo && S.dvf ? E.marketEstimate(data.immo, S.dvf, S.ann, E.ymd(now)) : null;
  if (market?.ok) priced.immo = E.applyMarket(data.immo, market);
  const immo = data.immo ? E.computeImmo(priced, immoAsOf, S.scenario === 'requis' ? 'reference' : S.scenario) : null;
  const wealth = immo ? E.computeWealth(fin, immo) : { before: fin.total.value, net: fin.total.net };
  const tcg = S.tcg ? (() => { const t = S.tcg; const byPaid = S.tcgMode === 'paid'; return { ...t, byPaid, counted: byPaid ? t.paid : t.value, pv: E.r2(t.value - t.paid), pvPct: t.paid ? (t.value - t.paid) / t.paid : null }; })() : null;
  C = { data: priced, flows, fin, alloc, immo, wealth, asOf, tcg }; memo.clear();
  if (!S.mode) S.mode = data.settings?.defaultMode === 'avant' ? 'avant' : 'net';
  return C;
}
const NET = () => S.mode === 'net';

// ============ Grands écrans ============
// iPad vertical (« wide ») : barre en bas, cartes sur deux colonnes. iPad horizontal et ordinateur (« large ») :
// navigation à gauche, grand chiffre et courbe toujours au même endroit, détails à droite.
// Un iPhone, même couché (moins de 480 px de haut), garde sa mise en page.
const DEVICE = /iPhone/.test(navigator.userAgent) ? 'cet iPhone' : 'cet appareil';
// Ordinateur : souris, et pas un iPad (qui se présente comme un Mac, mais avec un écran tactile).
const DESK = matchMedia('(pointer: fine)').matches && !(/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
const mqWide = matchMedia('(min-width: 744px) and (min-height: 480px)');
const mqLarge = matchMedia('(min-width: 1000px) and (min-height: 480px)');
const WIDE = () => mqWide.matches;
function applySize() {
  document.documentElement.classList.toggle('wide', mqWide.matches);
  document.documentElement.classList.toggle('large', mqLarge.matches);
  document.documentElement.classList.toggle('desk', mqWide.matches && DESK);
}
applySize();
for (const m of [mqWide, mqLarge]) m.addEventListener('change', () => { applySize(); if (S.base && $('main.app')) rerenderKeep(); });
// Blocs [zone, html] dans l'ordre de lecture de l'iPhone. Zones : top (chiffre et courbe), a (dessous), b (à côté), foot (bas de page).
function layout(blocks, cl = '') {
  if (!WIDE()) return blocks.map(([, h]) => h).join('\n  ');
  const z = (k) => blocks.filter((x) => x[0] === k).map((x) => x[1]).join('').trim();
  const a = z('a'); const b = z('b'); const foot = z('foot');
  return `<div class="cols${a ? '' : ' no-a'}${b ? '' : ' no-b'}"><div class="z-top">${z('top')}</div>${a ? `<div class="z-a ${cl}">${a}</div>` : ''}${b ? `<div class="z-b ${cl}">${b}</div>` : ''}</div>${foot}`;
}

// ============ Rendu général ============
// Appli de l'écran d'accueil : la page ne défile pas, seul #scroller défile (comme le TCG dashboard).
// Sinon iOS 26 peut laisser la barre d'onglets en plein milieu de l'écran après un défilement.
const PWA = () => document.documentElement.classList.contains('pwa');
const SC = () => (PWA() ? document.getElementById('scroller') : null);
const getY = () => (SC() ? SC().scrollTop : window.scrollY);
const setY = (y, smooth) => { const sc = SC(); const o = { top: y, behavior: smooth ? 'smooth' : 'instant' }; if (sc) sc.scrollTo(o); else window.scrollTo(o); };
const toTop = () => setY(0, !reduced());
const byY = (d) => setY(getY() + d);
function render() {
  compute();
  const y = getY();
  const view = { apercu: vApercu, analyse: vAnalyse, immo: vImmo }[S.tab]();
  const before = knobRects();
  // Les barres restent en place d'un rendu à l'autre : seul le choix en cours change. Les recréer à chaque
  // toucher refaisait tout le flou et saccadait la pastille.
  if (!document.getElementById('chrome')) app().innerHTML = `<div id="scroller"></div><div id="chrome">${segmented()}${tabbar()}</div>`;
  const kept = keepImages();
  document.getElementById('scroller').innerHTML = `<div id="band" aria-hidden="true"></div><main class="app">${view}</main>`;
  placeImages(kept);
  document.querySelectorAll('#chrome [data-mode]').forEach((x) => x.setAttribute('aria-pressed', (x.dataset.mode === 'net') === NET()));
  document.querySelectorAll('#chrome [data-tab]').forEach((x) => (x.dataset.tab === S.tab ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current')));
  bind(); mountPlan();
  setY(y); placeKnobs(); markStuck();
  glide(before);
}
// Logos et photos : l'image déjà à l'écran est reprise telle quelle au rendu suivant. La recréer la faisait
// redécoder à chaque toucher, donc clignoter. Dans la page, une image s'écrit <img data-img="logo:<ligne>">.
function keepImages() {
  const m = new Map();
  document.querySelectorAll('main img[data-img]').forEach((x) => { const k = x.dataset.img; m.has(k) ? m.get(k).push(x) : m.set(k, [x]); });
  return m;
}
function placeImages(kept) {
  document.querySelectorAll('main img[data-img]').forEach((x) => {
    const [kind, id] = x.dataset.img.split(/:(.*)/s); const src = kind === 'logo' ? S.logos?.logos?.[id]?.src : S.tcgPhotos?.[id];
    const old = kept.get(x.dataset.img)?.pop();
    if (old && old.src === src) x.replaceWith(old); else if (src) x.src = src;
  });
}
// Re-rendu sans bouger : la carte au milieu de l'écran (graphique…) reste exactement à la même place,
// même si des cartes apparaissent ou disparaissent au-dessus. Les volets ouverts le restent.
// Volets déjà ouverts avant le rendu : rouverts d'un coup, sans rejouer leur ouverture.
function reopen(ids) {
  if (!ids.length) return;
  const rt = document.documentElement; rt.classList.add('still');
  for (const id of ids) { const c = document.getElementById(id); if (c) { c.classList.add('open'); c.querySelector(':scope > .fold')?.classList.add('open'); c.querySelector(':scope > [data-fold]')?.setAttribute('aria-expanded', 'true'); } }
  void rt.offsetHeight; rt.classList.remove('still');
}
function rerenderKeep() {
  const mid = innerHeight * 0.45;
  const seen = [...app().querySelectorAll('section[id]')].map((el) => { const r = el.getBoundingClientRect(); return { id: el.id, top: r.top, vis: r.bottom > 0 && r.top < innerHeight, d: r.top <= mid && r.bottom >= mid ? 0 : Math.min(Math.abs(r.top - mid), Math.abs(r.bottom - mid)) }; })
    .filter((x) => x.vis).sort((a, b) => a.d - b.d);
  const opened = [...app().querySelectorAll('.open[id]')].map((x) => x.id);
  render();
  reopen(opened);
  const a = seen.find((x) => document.getElementById(x.id));
  if (a) byY(document.getElementById(a.id).getBoundingClientRect().top - a.top);
}

function freshness() {
  const m = C.data.meta || {};
  const pd = S.prices?.updated || m.pricesAsOf;
  // Seule la date des cours compte ici (les quantités suivent les versements automatiquement) ; un toucher actualise.
  return `<button class="fresh${S.refreshing ? ' busy' : ''}" data-act="refresh" aria-label="Actualiser les cours">${pd ? `Cours du ${dTime(pd)}` : 'Cours'}<span class="fresh-i" aria-hidden="true">${ICON.refresh}</span></button>`;
}
function header(title, sub = freshness(), extra = '') {
  return `<div class="head"><h1>${title}</h1><div class="head-btns">${extra}<button class="roundbtn" data-act="hide" aria-label="${S.hide ? 'Afficher les montants' : 'Masquer les montants'}" aria-pressed="${!!S.hide}">${S.hide ? ICON.eyeOff : ICON.eye}</button><button class="roundbtn" data-act="settings" aria-label="Paramètres">${ICON.gear}</button></div></div><div class="sub">${sub}</div>`;
}
// Bloc du haut, identique sur chaque onglet : un grand chiffre, une ligne d'explication, une barre fine ou l'anneau.
function hero(label, big, sub, right = '', after = '') {
  return `<section class="hero" id="cHero" aria-label="${esc(label)}"><div class="hero-t"><div><div class="label">${label}</div><div class="big num">${big}</div><div class="hero-s">${sub}</div></div>${right}</div>${after}</section>`;
}
const pbar = (parts, label) => `<div class="pbar" role="img" aria-label="${esc(label)}">${parts.filter((x) => x[0] > 0).map(([w, c]) => `<i style="flex:${w} 0 0;background:${c}"></i>`).join('')}</div>`;
function donut(parts) {
  const T = parts.reduce((a, x) => a + x.v, 0); if (!(T > 0)) return '';
  const R = 34.5; const L = 2 * Math.PI * R; let acc = 0; const gap = parts.length > 1 ? 2 : 0;
  const arcs = parts.map((x) => { const l = L * x.v / T; const a = `<circle cx="39" cy="39" r="${R}" fill="none" stroke="var(--${x.k})" stroke-width="9" stroke-dasharray="${Math.max(0.5, l - gap).toFixed(2)} ${L.toFixed(2)}" stroke-dashoffset="${(-(acc + gap / 2)).toFixed(2)}" transform="rotate(-90 39 39)"/>`; acc += l; return a; }).join('');
  return `<svg class="donut" width="78" height="78" viewBox="0 0 78 78" role="img" aria-label="${parts.map((x) => `${x.l} ${pct(x.v / T, 0)}`).join(', ')}">${arcs}</svg>`;
}
function segmented() {
  return `<div class="seg glass" id="seg" role="group" aria-label="Mode d'affichage"><span class="knob"></span>
    <button data-mode="net" aria-pressed="${NET()}">Net estimé</button><button data-mode="avant" aria-pressed="${!NET()}">Avant déductions</button></div>`;
}
function tabbar() {
  const t = [['apercu', 'Aperçu', ICON.home], ['analyse', 'Analyse', ICON.chart], ['immo', 'Immo', ICON.build]];
  return `<div class="tabbar"><nav class="glass" aria-label="Navigation"><span class="tab-lens" aria-hidden="true"></span>${t.map(([k, l, i]) => `<button data-tab="${k}" ${S.tab === k ? 'aria-current="page"' : ''}>${i}<span>${l}</span></button>`).join('')}</nav></div>`;
}
function placeKnobs() {
  // Toutes les mesures d'abord, toutes les écritures ensuite : l'écran n'est mis en page qu'une fois.
  const px = (v) => v + 'px'; const todo = []; const v = mqLarge.matches;
  const put = (k, on, st) => { if (k) todo.push([k, on ? st(on) : { display: 'none' }]); };
  const flat = (on) => ({ display: 'block', left: px(on.offsetLeft), width: px(on.offsetWidth) });
  const box = (on) => ({ left: px(on.offsetLeft), top: px(on.offsetTop), width: px(on.offsetWidth), height: px(on.offsetHeight) });
  put($('.tabbar .tab-lens'), $('.tabbar [aria-current]'), box);
  put($('#seg .knob'), $('#seg [aria-pressed="true"]'), (on) => (v ? { ...box(on), bottom: 'auto' } : { ...flat(on), top: '', height: '', bottom: '' }));
  put($('.scen .sknob'), $('.scen .three [aria-pressed="true"]'), flat);
  put($('.tabs3 .ul'), $('.tabs3 [aria-selected="true"]'), flat);
  document.querySelectorAll('.flatsel .fknob').forEach((k) => put(k, k.parentElement.querySelector('[aria-pressed="true"]'), flat));
  for (const [k, st] of todo) Object.assign(k.style, st);
}

// Indicateurs qui glissent d'un choix à l'autre (barre du bas, Net/Avant, sections d'Analyse, scénarios Immo).
const KNOBS = { lens: '.tabbar .tab-lens', knob: '#seg .knob', ul: '.tabs3 .ul', scen: '.scen .three .sknob', period: '.f-period .fknob' };
// Position visible au moment du toucher, glissement en cours compris : un second toucher repart de là, sans saut.
function knobRects() {
  const r = {};
  for (const [k, q] of Object.entries(KNOBS)) {
    const el = document.querySelector(q); if (!el || !el.offsetWidth) continue;
    const t = getComputedStyle(el).transform; const m = t && t !== 'none' ? new DOMMatrixReadOnly(t) : { e: 0, f: 0 };
    r[k] = { x: el.offsetLeft + m.e, y: el.offsetTop + m.f };
  }
  return r;
}
// Sélecteurs des Paramètres : même pastille, même glissement que dans la page.
function pick(btn) {
  const g = btn.parentElement; const k = g.querySelector('.fknob'); const from = k.getBoundingClientRect().left;
  g.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === btn));
  k.getAnimations().forEach((x) => x.cancel()); placeKnobs();
  const d = from - k.getBoundingClientRect().left;
  if (!reduced() && Math.abs(d) >= 1) k.animate([{ transform: `translate3d(${d}px, 0, 0)` }, { transform: 'none' }], { duration: 340, easing: EASE });
}
const EASE = 'cubic-bezier(.32,.72,0,1)';
const mqStill = matchMedia('(prefers-reduced-motion: reduce)');
const reduced = () => mqStill.matches;
// Un seul mouvement pour toutes les pastilles : un déplacement (transform), que l'iPhone anime sans recalculer la page.
function glide(prev) {
  if (reduced()) return;
  for (const [k, q] of Object.entries(KNOBS)) {
    const el = document.querySelector(q); const a = prev[k]; if (!el || !a || !el.animate) continue;
    const dx = a.x - el.offsetLeft, dy = a.y - el.offsetTop;
    el.getAnimations().forEach((x) => x.cancel());
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
    el.animate([{ transform: `translate3d(${dx}px, ${dy}px, 0)` }, { transform: 'translate3d(0, 0, 0)' }], { duration: 340, easing: EASE });
  }
}

// ============ Animations ============
// Un seul vocabulaire : même courbe, arrivée douce, jamais de rebond ni de chiffre qui défile (un montant affiché est toujours le vrai).
// Seuls transform et opacity bougent (et la découpe de la courbe), sur les blocs visibles : rien ne recalcule la page.
const anim = (el, from, o = {}) => el?.animate?.([from, { opacity: 1, transform: 'none' }], { duration: 320, easing: EASE, fill: 'backwards', ...o });
const BLOCKS = '.hero, .edge, .tiles, .allrows, .card, .foot, .addpos';
function visibleBlocks(after) {
  return [...document.querySelectorAll(`main.app :is(${BLOCKS})`)].filter((el) => {
    if (el.parentElement.closest(BLOCKS) || (after && !(after.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING))) return false;
    const r = el.getBoundingClientRect(); return r.height > 0 && r.bottom > 0 && r.top < innerHeight;
  });
}
// La courbe se dessine de gauche à droite.
const drawLine = () => document.querySelectorAll('main .edge .chart svg, main #pchart svg').forEach((x) => x.animate?.([{ clipPath: 'inset(-12px 100% -12px 0)', opacity: 0.3 }, { clipPath: 'inset(-12px -12px -12px 0)', opacity: 1 }], { duration: 620, easing: 'cubic-bezier(.4,0,.1,1)' }));
// Seulement ce qui est à l'écran : une liste de 35 lignes lançait sinon plus de cent animations invisibles.
const onScreen = (q) => [...document.querySelectorAll(q)].filter((x) => { const r = x.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.width > 0; });
const growBars = () => onScreen('main :is(.pbar, .bar, .gauge i, .alloc .fill)').forEach((x) => { x.style.transformOrigin = 'left'; x.animate?.([{ transform: 'scaleX(0)' }, { transform: 'none' }], { duration: 560, easing: EASE, delay: 60, fill: 'backwards' }); });
const softFade = (q, o = 0.25) => onScreen(q).filter((x, _, l) => !l.includes(x.parentElement)).forEach((x) => x.animate?.([{ opacity: o }, { opacity: 1 }], { duration: 260, easing: 'ease-out' }));
// kind : page (onglet), section (Analyse), filter (poche), chart (période, scénario), mode (Net/Avant). dir : sens du déplacement.
function motion(kind, dir = 0) {
  if (reduced()) return;
  if (kind === 'mode') return softFade('main :is(.big, .hero-s, .tile-v, .tile-s, .card .num)');
  if (kind === 'chart') { drawLine(); return softFade('main .chart-legend'); }
  const st = kind === 'section' ? $('.sticky') : null;
  const from = dir ? `translate3d(${dir * 18}px, 0, 0)` : 'translate3d(0, 10px, 0)';
  // Filtre : le sélecteur qu'on vient de toucher reste net, seule sa pastille glisse.
  visibleBlocks(st).filter((el) => kind !== 'filter' || !el.matches('.edge')).forEach((el, i) => anim(el, { opacity: kind === 'filter' && el.matches('.hero') ? 0.25 : 0, transform: from }, { delay: Math.min(i, 5) * 28 }));
  if (st) softFade('main .hero');
  if (kind === 'page') softFade('main .head h1, main .sub', 0);
  if (kind === 'filter') softFade('main .chart-legend');
  drawLine(); growBars();
}
const TABS = ['apercu', 'analyse', 'immo'];
const SECS = ['stats', 'dividendes', 'projections'];
// Filtres : les pastilles voisines se décalent en douceur quand le ✕ apparaît ou disparaît.
const chipX = () => Object.fromEntries([...document.querySelectorAll('.chip')].map((c) => [c.dataset.k, c.offsetLeft]));
function shiftChips(prev) {
  if (reduced()) return;
  document.querySelectorAll('.chip').forEach((c) => { const d = (prev[c.dataset.k] ?? c.offsetLeft) - c.offsetLeft; if (Math.abs(d) >= 1) c.animate?.([{ transform: `translate3d(${d}px, 0, 0)` }, { transform: 'none' }], { duration: 300, easing: EASE }); });
}

// ============ Aperçu ============
const sel = (k) => S.filters.size === 0 || S.filters.has(k);
const LABELS = { bourse: 'Bourse', crypto: 'Crypto', immo: 'Immobilier', or: 'Or', tcg: 'TCG' };
const CHIP = { bourse: 'Bourse', crypto: 'Crypto', immo: 'Immo', or: 'Or', tcg: 'TCG' };
const LAB = { bourse: 'Bourse', crypto: 'Crypto', or: 'Or' };
const POCKETS = ['bourse', 'immo', 'crypto', 'or', 'tcg']; // même ordre partout : filtres, tuiles, anneau, légendes
const FIN = ['bourse', 'crypto', 'or'];
function vApercu() {
  const { fin, immo } = C;
  const tcg = C.tcg; const showI = sel('immo') && immo; const showT = sel('tcg') && tcg;
  const fk = FIN.filter((k) => sel(k) && finPart(k).n); // poches financières affichées
  const finSum = fk.reduce((t, k) => t + pocketPart(k).v, 0);
  const immoPart = showI ? (NET() ? immo.today.netWithAgency : immo.today.beforeFees) : 0;
  const tcgPart = showT ? tcg.counted : 0;
  const total = E.r2(finSum + immoPart + tcgPart);
  // TCG : les achats du jour ne sont pas un gain.
  const tdDay = showT ? tcgDelta(1) : null; const td = tdDay && { dv: tcg.byPaid ? 0 : E.r2(tdDay.dv - tdDay.dp) };
  const finDay = fk.length && S.prices?.quotes && Object.values(S.prices.quotes).some((q) => q.prev);
  const move = finDay ? E.dayMove(fin.lines.filter((l) => fk.includes(famOf(l)))) : { day: 0, date: null };
  const dayBase = move.day + (td ? td.dv : 0);
  const hasDay = finDay || !!td;
  const scope = S.filters.size === 0 ? 'Patrimoine' : S.filters.size > 1 && allFin() ? 'Financier' : POCKETS.filter((k) => S.filters.has(k)).map((k) => LABELS[k]).join(' + ');
  const heroLabel = `${scope} ${NET() ? 'net estimé' : 'avant déductions'}`;
  const dayPrevTotal = total - dayBase;
  const chips = POCKETS.filter((k) => (k === 'tcg' ? tcg : k === 'immo' ? immo : finPart(k).n)).map((k) => `<button class="chip ${S.filters.has(k) ? 'on' : ''}" data-chip="${k}" data-k="${k}" aria-pressed="${S.filters.has(k)}"><span><i class="dot d-${k}"></i>${CHIP[k]}<i class="x" aria-hidden="true">×</i></span></button>`).join('');
  const tiles = pocketTiles();
  const onlyT = showT && S.filters.size === 1; // les cotes TCG changent une fois par jour au plus : pas de ligne « 0 € aujourd'hui »
  const day = onlyT && !(Math.abs(dayBase) >= 0.5) ? '' : hasDay ? `<span class="${cls(dayBase)} num">${seur(dayBase)} (${spct(dayPrevTotal ? dayBase / dayPrevTotal : 0, 2)})</span> <span class="muted">${dayWord(move.date)}</span>` : showI && !fk.length && !showT && immo.loan.next ? `<span class="muted">Prochaine mensualité le ${dShort(immo.loan.next.date, false)}</span>` : '<span class="muted small">Variation du jour après la première actualisation des cours.</span>';
  // Même en-tête pour toutes les poches : aujourd'hui, depuis l'achat, puis la période de la courbe.
  // Immobilier : valeur affichée moins l'argent mis (apport, frais d'achat compris, et capital remboursé).
  const gains = S.filters.size ? [...fk.map(pocketPart), ...(showI ? [{ pv: E.r2(immoPart - immo.today.engaged), cost: immo.today.engaged }] : []), ...(showT ? [{ pv: tcg.pv, cost: tcg.paid }] : [])] : [];
  const pv = gains.length ? gains.reduce((t, p) => ({ pv: t.pv + p.pv, cost: t.cost + p.cost }), { pv: 0, cost: 0 }) : null;
  const since = pv?.cost > 0 ? `${day ? '<br>' : ''}<span class="${cls(pv.pv)} num">${seur(pv.pv)} (${spct(pv.pv / pv.cost)})</span> <span class="muted">depuis l'achat</span>` : '';
  const body = S.filters.size ? pocketBlocks(fk, showI, showT) : [
    ['top', `<div class="tiles pockets">${tiles.map((x, i) => `<button class="tile${tiles.length % 2 && tiles.length > 3 ? (i < 2 ? ' w3' : ' w2') : tiles.length === 3 ? ' w2' : tiles.length === 1 ? ' w6' : ' w3'}" data-tile="${x.k}" style="--c:var(--${x.k})" aria-label="${x.l}, ouvrir la poche"><span class="tile-h"><span><i class="dot d-${x.k}"></i>${x.l}</span><span class="muted tile-p">${pct(total > 0 ? x.v / total : null, 0)}</span></span><span class="tile-v num">${eur(x.v, 0)}</span><span class="tile-s">${x.s}</span></button>`).join('')}</div>
    <button class="allrows" data-act="all-lines">Voir toutes mes lignes <span class="muted">${lineCount(finKeys())}</span><span class="go" aria-hidden="true">${ICON.chev}</span></button>`],
    ['a', cardManual(fk)], ['b', cardUpcoming(fk)]];
  // iPad vertical : une seule colonne, sauf quand deux listes se lisent côte à côte.
  const bil = S.filters.size ? '' : cardBilan();
  const cols = S.filters.size && (fk.length > 1 || (S.filters.size === 1 && !fk.length));
  return `${header('Aperçu')}
  <div class="chips" role="group" aria-label="Filtres">${chips}</div>
  ${layout([['top', hero(heroLabel, bigEur(total), day + since, tiles.length > 1 ? donut(tiles) : '')], ['top', cardChart()], ...body.flatMap((x, i) => (i === 1 && bil ? [[WIDE() ? 'b' : 'a', bil], x] : [x])), ['foot', chartNote()]], cols ? '' : 'stack')}`;
}

// Jour auquel se rapporte la variation : les cours d'hier ne sont pas ceux d'« aujourd'hui ».
const dayWord = (d) => { const t = E.ymd(C.asOf); return !d || d >= t ? "aujourd'hui" : d === E.ymd(new Date(C.asOf - 864e5)) ? 'hier' : `le ${dShort(d, false)}`; };
// Une tuile par poche ; l'or, compté dans Bourse par les calculs, a la sienne. La somme des tuiles fait le total.
const famOf = (l) => (l.pocket === 'crypto' ? 'crypto' : l.pocket === 'or' ? 'or' : 'bourse');
// Une poche financière. L'or est sorti de la Bourse : ses lignes portent déjà leur part d'impôt.
function finPart(k) {
  const { fin } = C;
  const or = fin.lines.filter((l) => famOf(l) === 'or'); const sum = (f) => or.reduce((s, l) => s + (f(l) ?? 0), 0);
  const o = { n: or.length, value: sum((l) => l.value), net: sum((l) => l.net), tax: sum((l) => l.value - l.net), pv: sum((l) => l.pv), cost: sum((l) => (l.pv == null ? 0 : l.cost)), unknown: sum((l) => (l.pv == null ? l.value : 0)) };
  if (k === 'or') return o;
  const f = fin[k]; const p = { value: f.value, net: f.net, tax: f.tax, pv: f.pv, cost: f.cost, unknown: f.unknownValue, n: 1 };
  if (k === 'bourse') for (const x of ['value', 'net', 'tax', 'pv', 'cost', 'unknown']) p[x] -= o[x];
  return p;
}
function pocketPart(k) {
  const p = finPart(k); const net = NET();
  return { v: net ? p.net : p.value, pv: net ? p.pv - p.tax : p.pv, cost: p.cost, n: p.n };
}
function pocketTiles() {
  const out = []; const { immo, tcg } = C; const net = NET();
  const from = periodStart(); const P = seriesWealth(undefined, net).pts.filter((p) => p.t >= from);
  const gain = (k) => { const r = pocketChange(P, k, from); return r == null ? '<span class="muted">—</span>' : `<span class="${cls(r)} num">${spct(r)}</span> <span class="muted tile-per">${S.period === 'Tout' ? 'total' : S.period}</span>`; };
  if (sel('bourse')) { const p = pocketPart('bourse'); out.push({ k: 'bourse', l: 'Bourse', v: p.v, s: gain('bourse') }); }
  if (sel('immo') && immo) out.push({ k: 'immo', l: 'Immo', v: net ? immo.today.netWithAgency : immo.today.beforeFees, s: `<span class="muted">${eur(immo.today.crd, 0)} à rembourser</span>` });
  if (sel('crypto')) { const p = pocketPart('crypto'); out.push({ k: 'crypto', l: 'Crypto', v: p.v, s: gain('crypto') }); }
  if (sel('or')) { const p = pocketPart('or'); if (p.n) out.push({ k: 'or', l: 'Or', v: p.v, s: gain('or') }); }
  if (sel('tcg') && tcg) out.push({ k: 'tcg', l: 'TCG', v: tcg.counted, s: gain('tcg') });
  return out;
}
const TCG_TYPES = [['scelle', 'Scellé', 'var(--tcg)'], ['gradees', 'Gradées', 'color-mix(in srgb, var(--tcg) 62%, var(--solid))'], ['cartes', 'Cartes', 'color-mix(in srgb, var(--tcg) 36%, var(--solid))'], ['onepiece', 'One Piece', 'var(--grey2)']];
function cardTcg() {
  const t = C.tcg; const one = S.filters.size === 1; // seule à l'écran : son total et son gain sont déjà en tête de page
  const cat = (k, l, sub) => { const c = t.cats?.[k]; if (!c) return ''; const pv = c.value - c.paid;
    return `<div class="row"><div class="l">${l}<div class="tiny muted">${sub}, ${t.byPaid ? `estimé ${eur(c.value, 0)}` : `payé ${eur(c.paid, 0)}`}</div></div><div class="r"><div class="num">${eur(t.byPaid ? c.paid : c.value, 0)}</div><div class="tiny num ${cls(pv)}">${seur(pv, 0)} (${spct(c.paid ? pv / c.paid : null)})</div></div></div>`; };
  const ty = TCG_TYPES.map(([k, l, col]) => [k, l, col, t.types?.[k] || 0]).filter((x) => x[3] > 0); const tyTot = ty.reduce((a, x) => a + x[3], 0);
  return `<section class="card" id="cTcg" aria-label="TCG">
    ${one ? '<div class="h2">Par catégorie</div>' : `<div class="label"><i class="dot d-tcg"></i> TCG · ${t.byPaid ? 'montant payé' : 'valeur estimée'}</div>
    <div class="mid num" style="margin-top:6px">${eur(t.counted, 0)}</div>`}
    ${tyTot ? `<div class="bar" aria-hidden="true">${ty.map(([, , col, v]) => `<i style="background:${col};width:${(v / tyTot * 100).toFixed(2)}%"></i>`).join('')}</div>${t.items?.list ? '' : `<div class="legend">${ty.map(([, l, col, v]) => `<span><i class="dot" style="background:${col}"></i>${l} ${pct(v / tyTot, 0)}</span>`).join('')}</div>`}` : ''}
    ${t.items?.list ? tcgCats() : ''}
    <div class="rows" style="margin-top:10px">${t.cats && !t.items?.list ? `${cat('investissement', 'Investissement', 'Scellé')}${cat('collection', 'Collection', 'Cartes')}` : ''}
      ${one && !t.byPaid ? '' : `<div class="row total"><div class="l">Plus-value<div class="tiny muted" style="font-weight:400">${t.byPaid ? `estimé ${eur(t.value, 0)}` : `payé ${eur(t.paid, 0)}`} en tout</div></div><div class="r num ${cls(t.pv)}">${seur(t.pv, 0)} (${spct(t.pvPct)})</div></div>`}</div>
    <p class="hint">Cotes PokéItem et Cardmarket${t.portfolioUpdatedAt ? ` du ${dShort(t.portfolioUpdatedAt.slice(0, 10))}` : ''}. Aucun impôt à déduire : la revente d'un objet à 5${NBSP}000${NBSP}€ ou moins est exonérée.</p>
  </section>${t.items?.list ? tcgList() : ''}`;
}
// Détail comme dans le TCG dashboard : une tuile par catégorie ; la toucher ouvre sa liste juste en dessous, la retoucher la referme.
const TCG_NAME = { scelle: ['Scellé', 'produit'], gradees: ['Cartes gradées', 'carte'], cartes: ['Non gradées', 'carte'], onepiece: ['One Piece', 'objet'] };
const tcgOf = (k) => C.tcg.items?.list?.[k] || [];
function tcgCats() {
  const ks = TCG_TYPES.filter(([k]) => tcgOf(k).length);
  return `<div class="tiles info in">${ks.map(([k, , col], i) => {
    const l = tcgOf(k); const n = l.reduce((s, x) => s + x.q, 0); const known = l.filter((x) => x.p > 0 && x.v > 0); const paid = known.reduce((s, x) => s + x.p, 0); const pv = known.reduce((s, x) => s + x.v, 0) - paid;
    return `<button class="tile ${ks.length % 2 && i === ks.length - 1 ? 'w6' : 'w3'}" data-tcat="${k}" aria-pressed="${S.tcgCat === k}" style="--c:${col}"><span class="tile-h"><span><i class="dot" style="background:${col}"></i>${TCG_NAME[k][0]}</span></span><span class="tile-v num">${eur(l.reduce((s, x) => s + (x.v || 0), 0), 0)}</span><span class="tile-s muted">${qty(n)} ${TCG_NAME[k][1]}${n > 1 ? 's' : ''}${paid > 0 ? `<br><span class="nw num">${tone(pv, `${seur(pv, 0)} (${spct(pv / paid)})`)}</span>` : ''}</span></button>`;
  }).join('')}</div><p class="hint">Touche une catégorie pour voir tes objets.</p>`;
}
const LANGS = { FR: 'Françaises', JP: 'Japonaises', JA: 'Japonaises', EN: 'Anglaises' };
function tcgList() {
  const k = S.tcgCat; const l = k ? tcgOf(k) : []; if (!l.length) return '';
  const max = 8; const show = S.tcgAll || l.length <= max + 2 ? l : l.slice(0, max);
  const rows = k === 'cartes' ? l.map((x) => `<div class="row"><div class="l">${esc(LANGS[String(x.l).toUpperCase()] || x.l || 'Autres')}<div class="tiny muted">${qty(x.q)} cartes en classeur</div></div><div class="r num"><b>${eur(x.v, 0)}</b></div></div>`) : show.map((x) => tcgObj(x, true));
  return `<section class="card" id="cTcgL"><div class="row"><div class="h2">${TCG_NAME[k][0]}</div><button class="detail-btn" data-tcat="${k}">Fermer</button></div><div class="rows" style="margin-top:6px">${rows.join('')}</div>${show.length < l.length && k !== 'cartes' ? `<button class="detail-btn" data-act="tcg-all">Voir les ${l.length - show.length} autres <span class="pm">+</span></button>` : ''}</section>`;
}
// Vignette d'un objet : place gardée pendant le chargement des photos ; rien du tout si aucune photo n'existe.
const tcgPh = (x) => { const P = S.tcgPhotos || (C.tcg.items?.top?.some((o) => o.ph) ? {} : null); return P ? `<span class="ph">${P[x.ph] ? `<img data-img="photo:${esc(x.ph)}" alt="">` : ''}</span>` : ''; };
const tcgRow = () => (S.tcgPhotos || C.tcg.items?.top?.some((o) => o.ph) ? 'row phr' : 'row');
function tcgObj(x, detail) {
  const pv = x.p > 0 && x.v > 0 ? x.v - x.p : null; const sub = [(detail && x.s) || x.t, x.q > 1 ? `× ${x.q}` : '', detail && x.p > 0 ? `payé${NBSP}${eur(x.p, 0)}` : ''].filter(Boolean).join(' · ');
  // Hors de la liste détaillée, pas de gain : la carte « Gains et pertes » le donne déjà.
  return `<div class="${tcgRow()} big1">${tcgPh(x)}<div class="l">${esc(x.n)}<div class="tiny muted">${esc(sub)}</div></div><div class="r"><div class="num"><b>${x.v > 0 ? eur(x.v, 0) : '—'}</b></div>${detail ? `<div class="tiny num ${pv == null ? 'muted' : cls(pv)}">${pv == null ? (x.v > 0 ? 'prix payé inconnu' : 'non estimé') : `${seur(pv, 0)} (${spct(pv / x.p)})`}</div>` : ''}</div></div>`;
}
function cardImmo() {
  const t = C.immo.today; const net = NET();
  const main = net ? t.netWithAgency : t.beforeFees;
  return `<section class="card" id="cImmoA" aria-label="Immobilier">
    <div class="label"><i class="dot d-immo"></i> Immobilier · ${net ? 'produit net de revente' : 'valeur nette avant frais de revente'}</div>
    <div class="mid num" style="margin-top:6px">${eur(main, 0)}</div>
    <div class="rows" style="margin-top:10px">
      <div class="row"><div class="l">Estimation <div class="tiny muted">au ${dShort(C.data.immo.estimateDate)}, ${C.data.immo.market ? 'ventes + annonces' : 'ventes DVF'}</div></div><div class="r num">${eur(t.estimate, 0)}</div></div>
      <div class="row"><div class="l">Reste à rembourser</div><div class="r num">${moins(t.crd)}</div></div>
      <div class="row"><div class="l">Frais de revente ${net ? '' : '<span class="tiny muted">non déduits</span>'}</div><div class="r num ${net ? '' : 'muted'}">${moins(t.fees.total)}</div></div>
      <div class="row total"><div class="l">= ${net ? 'Produit net de revente' : 'Valeur nette avant frais'}</div><div class="r num">${eur(main, 0)}</div></div>
    </div>
  </section>`;
}

// Valeur passée, poche par poche (null = poche non affichée) : à chaque date, les quantités détenues ce jour-là.
// Avant le relevé des positions du coffre (trueStart), on ne connaît que les quantités de départ.
const trueStart = () => (C.data.meta?.positionsAsOf || S.vault?.created || '').slice(0, 10);
// Poche dont tous les achats sont connus (data/passe.json) : sa courbe est vraie depuis le premier.
function knownStart(k) {
  if (!memo.has(`start-${k}`)) {
    const l = [...C.data.positions, ...C.data.gone].filter((p) => famOf(p) === k);
    memo.set(`start-${k}`, l.length && l.every((p) => p.orders || p.since) ? l.map((p) => [p.orders?.[0]?.[0], p.restDay, p.since].filter(Boolean).sort()[0]).sort()[0] : null);
  }
  return memo.get(`start-${k}`);
}
// Jour avant lequel la courbe d'une poche est reconstruite avec les quantités de départ (vide : jamais, ses achats sont connus).
const startOf = (k) => (FIN.includes(k) && knownStart(k) ? '' : trueStart());
// net : après impôt latent et frais de revente (la courbe suit le choix « Net estimé » ; les tuiles restent avant déductions).
function seriesWealth(only, net = false) {
  const key = `${net}|${only ? only.join() : `*${[...S.filters].sort().join()}`}`;
  if (!memo.has(key)) memo.set(key, buildSeries(only, net));
  return memo.get(key);
}
// Toutes les lignes, vendues et espèces comprises, avec leur valeur à chaque date de l'historique.
function pastLines() {
  if (!memo.has('lines')) {
    const H = S.history; const all = [...C.data.positions, ...C.data.gone, ...C.data.cash.map((c) => ({ ...c, isCash: true }))];
    memo.set('lines', all.map((p) => { const h = C.flows.hold[p.id]; return { id: p.id, name: p.name, k: p.isCash ? 'bourse' : famOf(p), h, blind: !p.isCash && !H.series[p.id], v: E.valueSeries(h, H.dates, H.series[p.id], p) }; }));
  }
  return memo.get('lines');
}
// Argent apporté (ou retiré) après le jour a et jusqu'au jour z, pour ces poches : jamais un gain.
const flowsIn = (ks, a, z = '9') => pastFlows().filter((f) => ks.includes(f.k) && f.d > a && f.d <= z);
const paidIn = (ks, a, z) => flowsIn(ks, a, z).reduce((t, f) => t + f.a, 0);
function pastFlows() {
  if (!memo.has('flows')) {
    const all = [...C.data.positions, ...C.data.gone, ...C.data.cash.map((c) => ({ ...c, isCash: true }))];
    memo.set('flows', all.flatMap((p) => C.flows.hold[p.id].steps.filter((x) => Math.abs(x[2]) >= 0.005).map(([d, , a]) => ({ d, a, id: p.id, name: p.name, k: p.isCash ? 'bourse' : famOf(p) }))).sort((a, b) => a.d.localeCompare(b.d)));
  }
  return memo.get('flows');
}
// Valeur nette de chaque ligne à chaque date (même ordre que pastLines).
function pastNet() {
  if (!memo.has('net')) {
    const ls = pastLines(); const byId = Object.fromEntries([...C.data.positions, ...C.data.gone, ...C.flows.positions].map((p) => [p.id, p]));
    const cash = Object.fromEntries(C.data.cash.map((c) => [c.id, c]));
    const n = E.netSeries(C.data, ls.map((l) => ({ id: l.id, h: l.h, v: l.v, account: (byId[l.id] || cash[l.id])?.account, pru: byId[l.id]?.pru, face: byId[l.id]?.face })), S.history.dates, C.flows.dividends);
    memo.set('net', new Map(ls.map((l, i) => [l, n[i]])));
  }
  return memo.get('net');
}
function buildSeries(only, net) {
  const on = only ? (k) => only.includes(k) : sel; const H = S.history;
  const fk = FIN.filter((k) => on(k) && finPart(k).n); const showI = on('immo') && !!C.immo; const showT = on('tcg') && !!C.tcg;
  const out = []; const missing = new Set();
  const sum = (parts) => Object.values(parts).reduce((s, x) => s + (x ?? 0), 0);
  const onlyT = showT && !fk.length && !showI;
  if (onlyT) for (const x of C.tcg.hist || []) { const tv = tcgAt(x[0]); out.push({ t: x[0], v: tv, tcg: tv, est: !!x[3], parts: { tcg: tv } }); }
  else if (H?.dates?.length) {
    const ls = pastLines().filter((l) => fk.includes(l.k)); for (const l of ls) if (l.blind) missing.add(l.name);
    H.dates.forEach((d, i) => {
      const fin = Object.fromEntries(fk.map((k) => [k, 0])); for (const l of ls) fin[l.k] += net ? pastNet().get(l)[i] : l.v[i];
      const parts = { ...fin, immo: showI ? immoAt(d, net) : null, tcg: showT ? tcgAt(d) : null };
      out.push({ t: d, v: sum(parts), tcg: parts.tcg, parts });
    });
  }
  // dernier point = maintenant, valeurs affichées
  const parts = { ...Object.fromEntries(fk.map((k) => [k, net ? finPart(k).net : finPart(k).value])), immo: showI ? (net ? C.immo.today.netWithAgency : C.immo.today.beforeFees) : null, tcg: showT ? C.tcg.counted : null };
  if (out.at(-1)?.t === E.ymd(new Date())) out.pop();
  out.push({ t: E.ymd(new Date()), v: sum(parts), tcg: parts.tcg, parts });
  return { pts: out, missing: [...missing] };
}
// La même poche si elle avait toujours contenu ce qu'elle contient aujourd'hui (« Au meilleur moment »).
function sameQtySeries(k) {
  const H = S.history; const ls = C.fin.lines.filter((l) => famOf(l) === k).map((l) => E.valueSeries({ start: l.qty, steps: [] }, H.dates, H.series[l.id], l));
  const min = E.ymd(E.addMonths(C.asOf, -36)); // « Au meilleur moment » : sur trois ans
  return H.dates.map((t, i) => ({ t, v: ls.reduce((s, v) => s + v[i], 0) })).filter((x) => x.t >= min);
}
// Avant le premier relevé de valeur du TCG dashboard : le payé est exact (dates d'achat), la valeur est estimée
// au même rapport valeur/payé que le premier relevé. Ces points sont marqués comme estimés.
function backfillTcg(h, spent) {
  if (!h?.length || !spent?.length) return h;
  const [d0, v0, p0] = h[0]; if (!p0) return h;
  const before = spent.filter(([d]) => d < d0).map(([d, c]) => [d, E.r2(c * v0 / p0), c, 1]);
  return [...before, ...h];
}
// Variation TCG depuis le relevé d'il y a n jours (ou le plus proche avant) : valeur, et part due aux achats.
function tcgDelta(days) {
  const t = C.tcg; const h = t?.hist; if (!h?.length) return null;
  const cut = E.ymd(new Date(Date.now() - days * 864e5)); let r = null;
  for (const x of h) { if (x[0] <= cut) r = x; else break; }
  if (!r) return null;
  const v0 = t.byPaid ? r[2] : r[1]; if (v0 == null) return null;
  const dv = E.r2(t.counted - v0); const dp = r[2] != null ? E.r2(t.paid - r[2]) : 0;
  return { dv, dp: t.byPaid ? 0 : dp, base: v0 };
}
// Valeur TCG à une date (dernier relevé connu ; avant le premier relevé, le premier sert de référence).
function tcgAt(day) {
  const h = C.tcg?.hist; if (!h?.length) return C.tcg?.counted ?? null;
  if (day < h[0][0] && h[0][3]) return 0; // avant le premier achat connu : rien
  let r = h[0]; for (const x of h) { if (x[0] <= day) r = x; else break; }
  return C.tcg.byPaid ? (r[2] ?? C.tcg.paid) : r[1];
}
// Relevé TCG à une date : valeur, total payé, et si la valeur est estimée (rien avant le premier achat connu).
function tcgRef(day) {
  const h = C.tcg?.hist; if (!h?.length || h[0][2] == null) return null;
  if (day < h[0][0] && h[0][3]) return { v: 0, paid: 0 };
  const x = h.filter((y) => y[0] <= day).at(-1) || h[0];
  return x[2] == null ? null : { v: C.tcg.byPaid ? x[2] : x[1], paid: x[2], est: !!x[3] && x[2] > 0 };
}
// Gain TCG hors achats depuis une date, en euros et en part de la mise. Si l'historique est plus court que la période, on part de
// son début, et la date est donnée : premier achat, ou premier relevé réel quand la valeur d'avant est seulement estimée.
function tcgSpan(from) {
  const t = C.tcg; const h = t.hist || []; let x = tcgRef(from); if (!x || t.byPaid) return null; let since = null; let first = false;
  if (!x.paid) { since = h.find((y) => y[2] > 0)?.[0] || null; first = true; }
  else if (x.est) { since = h.find((y) => !y[3] && y[2] > 0 && y[0] > from)?.[0]; if (!since) return null; x = tcgRef(since); }
  const dp = t.paid - x.paid; const g = E.r2(t.value - x.v - dp); const base = x.v + dp;
  return { g, r: base > 0 ? g / base : null, since, first };
}
// Reste dû à une date : échéances passées à ce jour, calées sur le reste dû affiché (relevé de la banque s'il existe).
// Jour d'achat du bien (vide : inconnu).
const immoFrom = () => { const d = C.data.immo?.purchaseDate; return d?.length === 7 ? `${d}-01` : d || null; };
function immoAt(day, net) {
  if (immoFrom() && day < immoFrom()) return 0; // pas encore acheté
  const { rows, nPaid } = C.immo.loan; const P = C.data.loan.principal; const d = E.parseDay(day); const crd = (n) => (n ? rows[n - 1].crd : P);
  let n = 0; while (n < rows.length && rows[n].date <= d) n++;
  const price = E.pastPrice(C.data.immo, day, E.ymd(C.asOf)); const owed = crd(n) + (n ? C.immo.today.crd - crd(nPaid) : 0);
  return price - owed - (net ? E.resaleFees(C.data.immo, C.data.resale, price, owed, C.data.loan.rate / 12).total : 0);
}

const PERIODS = ['1M', '6M', 'YTD', '1A', '3A', 'Tout'];
const span = () => (S.period === 'Tout' ? 'depuis le début' : `sur ${S.period}`);
// YTD part du 31 décembre, dernier cours de l'année passée : le 1er janvier a donc déjà sa courbe.
function periodStart() {
  if (S.period === 'Tout') return ''; // depuis le tout premier achat
  const now = new Date(); const from = new Date(now);
  ({ '1M': () => from.setDate(from.getDate() - 30), '6M': () => from.setMonth(from.getMonth() - 6), YTD: () => from.setMonth(0, 0), '1A': () => from.setFullYear(from.getFullYear() - 1), '3A': () => from.setFullYear(from.getFullYear() - 3) })[S.period]();
  return E.ymd(from);
}
function cardChart() {
  const { pts } = seriesWealth(undefined, NET()); const f = periodStart();
  let P = pts.filter((p) => p.t >= f);
  if (!f) P = P.slice(Math.max(0, P.findIndex((p) => Math.abs(p.v) >= 0.005))); // « Tout » commence au premier euro
  const enough = P.length >= 2;
  // Acheter des cartes fait monter la valeur sans rien faire gagner : les achats TCG de la période sont retirés du gain
  // et ajoutés à la mise de départ. Une poche partie de presque zéro n'affiche donc plus +2 000 %.
  const hasT = sel('tcg') && !!C.tcg; const onlyT = hasT && S.filters.size === 1;
  const ref0 = hasT && enough ? tcgRef(P[0].t) : null; const dpT = ref0 ? C.tcg.paid - ref0.paid : 0;
  // De même, un versement ou un ordre d'achat apporte de l'argent : il est ajouté à la mise de départ, pas au gain.
  const fk = FIN.filter((k) => sel(k) && finPart(k).n); const evo = (a, b, dp, more = 0) => { const base = a + dp + more; return { g: E.r2(b - a - dp), r: base > 0 ? (b - a - dp) / base : null }; };
  // L'achat du bien pendant la période : ce qu'il ajoute ce jour-là est de l'argent mis, pas un gain.
  const bought = sel('immo') && C.immo ? immoFrom() : null;
  const home = enough && bought && bought > P[0].t && bought <= P.at(-1).t ? { d: bought, a: E.r2(immoAt(bought, NET())), k: 'immo' } : null;
  const flows = enough ? E.r2(paidIn(fk, P[0].t)) : 0; const paid = E.r2(flows + (home?.a || 0));
  // En net, les frais de revente peuvent rendre le bien négatif à l'achat : le pourcentage se rapporte à sa valeur avant déductions.
  const fees = (d) => (NET() && sel('immo') && C.immo ? immoAt(d) - immoAt(d, true) : 0);
  const ch = enough && !onlyT ? evo(P[0].v, P.at(-1).v, dpT + paid, fees(home ? home.d : P[0].t)) : { g: 0, r: null };
  // Plusieurs filtres : une courbe par poche ; aucun ou un seul : une courbe (le total sans filtre).
  const keys = S.filters.size >= 2 ? POCKETS.filter((k) => S.filters.has(k) && P.some((p) => p.parts?.[k] != null)) : [];
  const chg = (k) => pocketChange(P, k, f, k === 'immo' ? fees : null);
  const tcgHead = () => {
    const x = tcgSpan(f); if (!x) return '<span class="muted">Total payé au fil des achats</span>';
    const y = x.since && x.since.slice(0, 4) !== E.ymd(new Date()).slice(0, 4);
    return `<b class="num ${cls(x.g)}">${seur(x.g, 0)} (${spct(x.r)})</b> <span class="muted">${span()}, hors achats</span>${x.since ? `<br><span class="tiny muted">${x.first ? 'Tes données commencent' : 'Cotes connues'} ${x.first ? 'le' : 'depuis le'} ${dShort(x.since, x.first || y)}</span>` : ''}`;
  };
  const head = onlyT ? `<div class="chart-legend">${tcgHead()}</div>` : keys.length ? `<div class="legend chart-legend">${keys.map((k) => `<span><i class="dot d-${k}"></i>${CHIP[k]} <b class="num ${cls(chg(k))}">${chg(k) == null ? '—' : spct(chg(k))}</b></span>`).join('')}<span class="muted">${span()}${keys.every((k) => k === 'tcg') ? '' : NET() ? ', net estimé' : ', avant déductions'}${paid ? ', hors versements' : ''}${keys.includes('tcg') && !C.tcg.byPaid ? ', TCG hors achats' : ''}</span></div>`
    : `<div class="chart-legend"><b class="num ${cls(ch.g)}">${ch.r != null ? `${seur(ch.g, 0)} (${spct(ch.r)})` : enough && ch.g ? seur(ch.g, 0) : '—'}</b> <span class="muted">${span()}, ${NET() ? 'net estimé' : 'avant déductions'}</span>${flows || home ? `<br><span class="tiny muted">${flows > 0 ? `Sans compter tes <span class="num">${eur(flows, 0)}</span> de versements${home ? " ni l'achat du bien" : ''}` : `${flows < 0 ? `En tenant compte des <span class="num">${eur(-flows, 0)}</span> retirés${home ? ", sans compter l'achat du bien" : ''}` : "Sans compter l'achat du bien"}`}</span>` : ''}</div>`;
  const r2 = (x) => (x == null ? null : Math.round(x * 100) / 100);
  const moves = enough && (fk.length || home) ? JSON.stringify(Object.values([...flowsIn(fk, P[0].t), ...(home ? [home] : [])].reduce((o, x) => { const j = Math.max(0, keys.indexOf(x.k)); const k = `${x.d}|${j}`; o[k] = [x.d, r2((o[k]?.[1] || 0) + x.a), j]; return o; }, {})).filter((x) => x[1] >= 1)) : '[]';
  return `<section class="edge" id="cChart" aria-label="Évolution">
    ${enough ? `${head}
    <div class="chart" id="wchart" data-from='${JSON.stringify(!fk.length ? [] : keys.length ? keys.map(startOf) : [fk.map(startOf).sort().at(-1)])}' data-moves='${moves}' data-keys='${JSON.stringify(keys)}' data-series='${esc(JSON.stringify(P.map((p) => [p.t, r2(p.v), p.tcg == null ? null : Math.round(p.tcg), p.est ? 1 : 0, ...keys.map((k) => r2(p.parts?.[k]))])))}'></div>` : `<p class="hint">L'historique se construit à chaque actualisation des cours. La courbe apparaît dès la première récupération d'historique.</p>`}
    <div class="flatsel wide f-period" role="group" aria-label="Période"><span class="fknob" aria-hidden="true"></span>${PERIODS.map((p) => `<button data-period="${p}" aria-pressed="${S.period === p}">${p}</button>`).join('')}</div></section>`;
}
// Variation d'une poche sur la période de la courbe, argent ajouté à part : le même chiffre sur sa tuile et dans la légende.
function pocketChange(P, k, from, fees) {
  if (k === 'tcg') return tcgSpan(from)?.r ?? null;
  const a = P.find((p) => p.parts?.[k]); const b = P.at(-1)?.parts?.[k]; if (P.length < 2 || !a || b == null) return null;
  const paid = FIN.includes(k) ? paidIn([k], a.t) : 0; const base = a.parts[k] + paid + (fees ? fees(a.t) : 0);
  return base > 0 ? (b - a.parts[k] - paid) / base : null;
}
// Ce que la courbe montre vraiment, selon les poches affichées et la période.
function chartTruth() {
  const fk = FIN.filter((k) => sel(k) && finPart(k).n); const from = periodStart(); const est = fk.filter((k) => startOf(k) > from); const day = dShort(trueStart());
  const ok = trueStart() > from ? fk.filter((k) => knownStart(k)).map((k) => ({ bourse: 'la Bourse', or: "l'or", crypto: 'la crypto' })[k]) : [];
  const bought = ok.filter((x) => x !== 'la crypto');
  const how = (bought.length ? ` Pour ${bought.join(' et ')}, ce sont tes achats reconstitués : quantités et quelques dates estimées d'après ton prix de revient et les cours de l'époque.` : '')
    + (ok.includes('la crypto') ? ' Ta crypto suit tes transactions ; ce qui est sur des plateformes ou introuvable est compté depuis une date approximative.' : '');
  if (!est.length) return how.trim() || 'La courbe montre ce que tu avais vraiment.';
  if (est.length === fk.length) return `En pointillés, avant le ${day} : courbe reconstruite avec tes quantités de ce jour-là. Ensuite, c'est ce que tu avais vraiment.`;
  const who = est.map((k) => ({ crypto: 'ta crypto', or: 'ton or' })[k]).join(' et ');
  return `En pointillés, avant le ${day} : ${who} ${est.length > 1 ? 'sont comptés' : est[0] === 'or' ? 'est compté' : 'est comptée'} avec les quantités de ce jour-là. Ensuite, c'est ce que tu avais vraiment.${how}`;
}
function chartNote() {
  const { missing } = seriesWealth(undefined, NET());
  return `<p class="hint foot">${FIN.some((k) => sel(k) && finPart(k).n) ? `${chartTruth()}${pastFlows().some((x) => x.a > 0) ? ' Les points sont tes versements.' : ''}` : ''}${NET() && FIN.some((k) => sel(k) && finPart(k).n) ? ' En net, chaque jour est compté après l\'impôt qui aurait été dû ce jour-là, estimé avec ton prix de revient.' : ''}${sel('immo') && C.immo ? ' Immobilier : ' + (C.data.immo.priceIndex ? "prix estimé entre ton achat et aujourd'hui, d'après l'indice officiel des Notaires et de l'Insee pour ton département, moins le prêt restant dû." : 'estimation constante, seul le remboursement du prêt fait bouger sa part.') + (NET() ? ' En net, les frais de revente sont retirés.' : '') + ' Son gain depuis l\'achat compare la valeur affichée à l\'argent mis : apport, frais d\'achat et capital remboursé, sans les intérêts.' : ''}${sel('tcg') && C.tcg ? ` TCG : relevés de ton TCG dashboard${C.tcg.byPaid ? ', au montant investi' : ''} (avant le premier relevé de valeur, estimée d'après tes achats au même rapport valeur/payé). Tes achats ne comptent pas comme un gain.` : ''}${missing.length ? ` Sans historique : ${missing.map(esc).join(', ')}.` : ''}</p>`;
}

// ============ Bilan du mois ============
// Deux lectures d'un mois, au choix, jamais mélangées ; le total est la somme des lignes.
// Plus-value : cours et dividendes, l'argent ajouté est dit à part. Valeur : ce que le patrimoine vaut en plus, argent ajouté compris.
const monthKey = (d) => d.slice(0, 7);
function bilanMonths() {
  const s = trueStart(); const now = E.ymd(C.asOf); if (!s || !S.history?.dates?.length || s >= now) return [];
  const out = []; for (let d = E.parseDay(`${monthKey(s)}-01`); E.ymd(d) <= now; d = E.addMonths(d, 1)) out.push(monthKey(E.ymd(d)));
  return out;
}
function bilan(m) {
  const today = E.ymd(C.asOf); const s = trueStart(); const prev = E.ymd(new Date(E.parseDay(`${m}-01`) - 864e5)); const a = s > prev ? s : prev;
  const last = E.ymd(new Date(E.addMonths(E.parseDay(`${m}-01`), 1) - 864e5)); const z = last >= today ? today : last;
  const H = S.history; const idx = (d) => { let i = H.dates.length - 1; while (i > 0 && H.dates[i] > d) i--; return i; };
  // Comme la courbe et les tuiles : en net, chaque jour est compté après l'impôt latent de ce jour-là.
  const at = (k, d) => (d >= today ? finPart(k)[NET() ? 'net' : 'value'] : pastLines().filter((l) => l.k === k).reduce((t, l) => t + (NET() ? pastNet().get(l) : l.v)[idx(d)], 0));
  const had = new Set(pastLines().map((l) => l.k)); const e0 = Math.round;
  const markets = FIN.filter((k) => had.has(k)).map((k) => [k, e0(at(k, z) - at(k, a) - paidIn([k], a, z))]);
  // Base du pourcentage, comme la courbe : valeur au début du mois, plus l'argent apporté depuis.
  let base = FIN.filter((k) => had.has(k)).reduce((t, k) => t + at(k, a) + paidIn([k], a, z), 0);
  const t0 = tcgRef(a); const t1 = C.tcg && (z >= today ? { v: C.tcg.counted, paid: C.tcg.paid } : tcgRef(z)); let bought = 0;
  if (t0 && t1) { bought = e0(t1.paid - t0.paid); if (!C.tcg.byPaid && !t0.est && !t1.est) { markets.push(['tcg', e0(t1.v - t0.v - (t1.paid - t0.paid))]); base += t0.v + (t1.paid - t0.paid); } }
  const fl = flowsIn(FIN, a, z); const put = e0(fl.reduce((t, f) => t + f.a, 0));
  const loan = C.immo ? C.immo.loan.rows.filter((x) => { const d = E.ymd(x.date); return d > a && d <= z; }) : []; const capital = e0(loan.reduce((t, x) => t + x.capital, 0));
  const div = e0(C.flows.dividends.reduce((t, d) => (d.credited && (d.pay || d.ex) > a && (d.pay || d.ex) <= z ? t + d.credited : t), 0));
  const mk = markets.reduce((t, x) => t + x[1], 0);
  const home = (d) => (d >= today ? C.immo.today[NET() ? 'netWithAgency' : 'beforeFees'] : immoAt(d, NET()));
  const parts = [...FIN.filter((k) => had.has(k)).map((k) => [k, at(k, a), at(k, z)]), ...(C.immo ? [['immo', home(a), home(z)]] : []), ...(t0 && t1 ? [['tcg', t0.v, t1.v]] : [])];
  const values = parts.map(([k, x, y]) => [k, e0(y - x)]); const end = e0(parts.reduce((t, p) => t + p[2], 0)); const from = parts.reduce((t, p) => t + p[1], 0); const grew = values.reduce((t, x) => t + x[1], 0);
  return { a, z, open: z >= today && last > today, partial: a === s && s > prev, markets, put, bought, capital, div, total: mk, r: base > 0 ? mk / base : null, value: { rows: values, total: grew, start: end - grew, end, r: from > 0 ? grew / from : null } };
}
function cardBilan() {
  const ms = bilanMonths(); if (!ms.length) return '';
  // Par défaut le dernier mois terminé ; tant qu'il n'y en a pas, le mois en cours.
  let i = ms.indexOf(S.bilan); if (i < 0) i = Math.max(0, ms.length - 2);
  const m = ms[i]; const b = bilan(m); const name = MONTHS_L[+m.slice(5) - 1]; const y = m.slice(0, 4) === E.ymd(C.asOf).slice(0, 4) ? '' : ` ${m.slice(0, 4)}`;
  const nav = (j, l, dir) => `<button class="chev nav ${dir}" ${ms[j] ? `data-bilan="${ms[j]}"` : 'disabled'} aria-label="${l}">${ICON.chev}</button>`;
  const sub = [b.partial ? `depuis le ${dShort(b.a, false)}` : '', b.open ? 'mois en cours' : '', NET() ? 'net estimé' : 'avant déductions'].filter(Boolean).join(', ');
  const val = S.bilanMode === 'val'; const t = val ? b.value : { rows: b.markets, total: b.total, r: b.r };
  const rows = t.rows.filter((x) => x[1]).map(([k, v]) => `<div class="row"><div class="l">${CHIP[k]}</div><div class="r num ${cls(v)}">${seur(v, 0)}</div></div>`).join('');
  const amount = (v) => `<span class="num">${eur(v, 0)}</span>`;
  const added = [b.put ? `${amount(Math.abs(b.put))} ${b.put > 0 ? 'de versements' : 'retirés'}` : '', b.bought ? `${amount(b.bought)} d'achats TCG` : '', b.capital ? `${amount(b.capital)} de prêt remboursé` : ''].filter(Boolean).join(', ');
  const under = val ? `De ${amount(b.value.start)} à ${amount(b.value.end)}` : b.div ? `Dont ${amount(b.div)} de dividendes reçus` : '';
  return `<section class="card" id="cBilan" aria-label="Bilan du mois"><div class="row bil-h"><div class="l"><div class="h2">${val ? 'Valeur' : 'Plus-value'} ${/^[ao]/.test(name) ? "d'" : 'de '}${name}${y}</div><div class="tiny muted">${sub[0].toUpperCase()}${sub.slice(1)}</div></div>${ms.length > 1 ? `<div class="bil-nav">${nav(i - 1, 'Mois précédent', 'prev')}${nav(i + 1, 'Mois suivant', 'next')}</div>` : ''}</div>
    <div style="margin-top:8px"><span class="mid num">${seur(t.total, 0)}</span>${t.r != null ? ` <span class="small num ${cls(t.total)}">${spct(t.r)}</span>` : ''}</div>
    ${under ? `<div class="tiny muted">${under}</div>` : ''}
    ${rows ? `<div class="rows" style="margin-top:8px">${rows}</div>` : ''}
    ${added ? `<p class="hint">${val ? 'Compris dans ce total' : 'Hors de ce total'} : ${added}.</p>` : ''}
    <div class="row small" style="margin-top:4px"><span></span><button class="small bil-sw" data-act="bilan-mode">Voir en ${val ? 'plus-value' : 'valeur'} ›</button></div></section>`;
}

function manualPending() {
  const out = [];
  for (const v of C.data.versements.filter((x) => x.mode === 'manual' && x.active !== false)) {
    const pend = C.flows.pendingManual.filter((p) => p.versement.id === v.id);
    const due = pend[0]?.due ?? E.ymd(E.nextDue(v, C.asOf));
    out.push({ v, due, late: pend.length > 0, pos: C.fin.lines.find((l) => l.id === v.position) });
  }
  return out;
}
const famOfId = (id) => famOf(C.data.positions.find((p) => p.id === id) || {});
function cardManual(keys) {
  return manualPending().filter(({ v }) => keys.includes(famOfId(v.position))).map(({ v, due, late, pos }) => {
    const price = pos?.price ?? 0; const n = price ? Math.floor(v.amount / price) : 0;
    const id = `man-${v.id}`;
    const rest = E.r2(v.amount - n * price);
    return `<section class="card man" id="${id}"><div class="tap row" data-fold="${id}" role="button" aria-expanded="false" style="align-items:center">
      <div class="l"><div class="h2">${esc(v.label || pos?.name)}</div><div class="tiny muted">Ordre manuel · ${late ? `<span class="neg">à passer depuis le ${dShort(due)}</span>` : dShort(due)} · ${eur(v.amount, 0)}</div></div><span class="chev">${ICON.chev}</span></div>
      <div class="fold"><div><div class="rows small" style="margin-top:10px">
          <div class="row"><span class="muted">À acheter</span><b class="num">${n} part${n > 1 ? 's' : ''}</b></div>
          <div class="row"><span class="muted">Cours actuel</span><span class="num">${eur(price, 3)}</span></div>
          <div class="row"><span class="muted">Montant</span><span class="num">${eur(n * price)}</span></div>
          <div class="row"><span class="muted">Reliquat en espèces PEA</span><span class="num">${eur(rest)}</span></div></div>
        <div class="man-fields">
          <div class="field"><label for="q-${v.id}">Parts achetées</label><input id="q-${v.id}" inputmode="decimal" value="${n}"></div>
          <div class="field"><label for="p-${v.id}">Cours exécuté (€)</label><input id="p-${v.id}" inputmode="decimal" value="${String(price).replace('.', ',')}"></div></div>
        <p class="hint">Ajuste la quantité et le cours exécutés, puis valide.</p>
        <div class="actions"><button class="btn" data-act="manual-done" data-v="${v.id}" data-due="${due}">Marquer effectué</button></div></div></div></section>`;
  }).join('');
}

function cardUpcoming(keys) {
  const posName = Object.fromEntries(C.data.positions.map((p) => [p.id, p.name]));
  const divs = E.splitDividends(C.flows.dividends, C.asOf).upcoming.filter((d) => keys.includes(famOfId(d.position))).slice(0, 3);
  const vers = C.data.versements.filter((v) => v.active !== false && v.mode !== 'manual' && keys.includes(famOfId(v.position))).map((v) => ({ v, d: E.nextDue(v, new Date(C.asOf.getTime() - 1)) })).sort((a, b) => a.d - b.d);
  if (!divs.length && !vers.length) return '';
  const tot = vers.reduce((s, x) => s + x.v.amount, 0);
  return `<section class="card" id="cNext"><div class="h2">À venir</div>
    <div class="next2">${divs.length ? `<div><div class="row small" style="margin-top:12px"><span class="label">Dividendes bruts</span><button class="small" data-tab="analyse" data-sec="dividendes" style="font-weight:600">Tout voir ›</button></div>
    <div class="rows">${divs.map((d) => `<div class="row${wi()}">${icoOf(d.position)}<div class="l">${esc(posName[d.position])}<div class="tiny muted">Détachement le ${dShort(d.ex, false)} · ${d.status}</div></div><div class="r num">${eur(d.gross)}</div></div>`).join('')}</div></div>` : ''}
    ${vers.length ? `<div><div class="row small" style="margin-top:14px"><span class="label">Versements automatiques</span>${vers.length > 1 ? `<span class="num muted">${eur(tot)}/mois</span>` : ''}</div>
    <div class="rows">${vers.map(({ v, d }) => `<div class="row${wi()}">${icoOf(v.position)}<div class="l">${esc(posName[v.position])}<div class="tiny muted">Le ${dShort(d)}</div></div><div class="r num">${eur(v.amount)}</div></div>`).join('')}</div></div>` : ''}</div>
  </section>`;
}

// ============ Logos ============
// Icône d'une ligne (carré arrondi, choix de Dylan 22/12/2026) : logo de la valeur, sinon pictogramme de la ligne ou de
// sa poche, sinon initiale. Tout vient de data/logos.json, chiffré : le code public ne nomme aucune valeur.
// Fichier absent ou illisible : rien, et la ligne garde son point de couleur.
function ico(p) {
  const G = S.logos; if (!G || !p) return '';
  const L = G.logos?.[p.id];
  if (L) return `<span class="ic lg${L.full ? ' full' : ''}${L.wide ? ' wd' : ''}" style="--ib:${esc(L.bg || '#fff')}" aria-hidden="true"><img data-img="logo:${esc(p.id)}" alt=""></span>`;
  const m = G.pics?.[p.id] || G.pics?.[p.pocket];
  return `<span class="ic" style="--ib:var(--${p.isCash || p.pocket === 'especes' ? 'grey2' : famOf(p)})" aria-hidden="true">${m ? `<i style="--im:url('${esc(m)}')"></i>` : `<b>${esc([...(p.name || '?').trim()][0].toUpperCase())}</b>`}</span>`;
}
const icoOf = (id) => ico(C.data.positions.find((p) => p.id === id));
const wi = () => (S.logos ? ' wi' : '');

// ============ Lignes d'une poche ============
const OF = { bourse: 'de la Bourse', crypto: 'de la crypto', or: "de l'or" };
const finKeys = () => FIN.filter((k) => finPart(k).n);
const allFin = () => S.filters.size === finKeys().length && finKeys().every((k) => S.filters.has(k));
const lineCount = (ks) => [...C.fin.lines, ...C.fin.cashLines].filter((l) => ks.includes(famOf(l))).length;
// Les lignes des poches choisies, un bloc par compte ; le nom et le total du bloc restent en haut pendant le défilement.
function groups(fk) {
  const { fin } = C; const net = NET(); const val = (l) => (net ? l.net : l.value);
  const T = fk.reduce((t, k) => t + pocketPart(k).v, 0); const W = (x) => (T > 0 ? x / T : 0); const one = fk.length === 1;
  const line = (l) => {
    const v = val(l);
    const pvTxt = l.isCash ? '<span class="muted">hors plus-value</span>' : l.pv == null ? '<span class="muted">PRU inconnu</span>' : `<span class="${cls(l.pv)}">${seur(l.pv)} (${spct(l.pvPct)})</span>`;
    const stale = !l.isCash && l.priceDate && (Date.now() - toD(l.priceDate.slice(0, 10)).getTime()) > 4 * 864e5;
    const q = l.isCash ? `${l.dividends ? `Dont ${eur(l.dividends)} de dividendes depuis le ${dShort(l.date)}` : `Au ${dShort(l.date)}`}${l.unconfirmed ? ' · à confirmer' : ''}` : `${qty(l.qty)}${l.unit ? NBSP + esc(l.unit) : ''}${l.pru != null ? ` × ${eur(l.pru, l.pru < 1 ? 4 : l.pru >= 1000 ? 0 : 2)}` : l.unit ? '' : ` unité${l.qty >= 2 ? 's' : ''}`}`; // « PRU inconnu » est déjà écrit à droite
    return `<div class="pline${wi()}" ${l.isCash ? `data-cash="${l.id}"` : `data-edit="${l.id}"`} aria-label="${esc(l.name)}, ${eur(v)}">
      ${ico(l)}<div class="n">${S.logos ? '' : `<i class="dot d-${l.isCash ? 'cash' : famOf(l)}"></i>`}<span class="nm">${esc(l.name)}${l.unconfirmed ? ' <span class="flag">non confirmé</span>' : ''}</span></div><div class="v num">${eur(v)}</div>
      <div class="q num">${q}</div><div class="p num">${pvTxt}</div>
      <div class="q tiny w">${pct(W(v))} ${one ? OF[fk[0]] : 'du financier affiché'}${l.face && l.qty * l.price < l.face ? ' <span class="nw">· valeur faciale</span>' : ''}${stale ? ` <span class="nw">· cours du ${dShort(l.priceDate.slice(0, 10), false)}</span>` : ''}</div>
      <div class="gauge" aria-hidden="true"><i style="width:${Math.min(100, W(v) * 100 * (one ? 2 : 3)).toFixed(1)}%"></i></div></div>`;
  };
  // Date du cours le plus récent ; un cours resté en arrière est nommé, pour ne pas faire douter de toute la poche.
  const stamp = (lines) => {
    const ls = lines.filter((l) => !l.isCash && l.priceDate); if (!ls.length) return ''; const day = (l) => l.priceDate.slice(0, 10); const last = ls.map(day).sort().at(-1);
    const old = ls.filter((l) => toD(last) - toD(day(l)) > 4 * 864e5);
    return `<div class="tiny muted" style="padding:8px 0 0">${net ? 'Gains par ligne avant impôt · cours' : 'Cours'} au ${dShort(last, false)}${old.length ? `, sauf ${old.length > 2 ? `${old.length} lignes plus anciennes` : old.map((l) => `${esc(l.name)} (${dShort(day(l), false)})`).join(' et ')}` : ''}</div>`;
  };
  // Un seul bloc pour la poche : son total est celui de l'en-tête, il n'apparaît qu'une fois collé en haut.
  const solo = one && fin.envelopes.filter((e) => [...e.lines, ...(e.cash || [])].some((l) => famOf(l) === fk[0])).length === 1;
  const group = (title, dotk, all) => {
    const items = all.filter((l) => fk.includes(famOf(l))); if (!items.length) return '';
    const v = E.r2(items.reduce((a, l) => a + val(l), 0));
    return `<section class="card"><div class="group-h${solo ? ' solo' : ''}"><span class="t"><i class="dot d-${dotk}"></i>${title}</span><span><span class="v num">${eur(v)}</span>${one ? '' : ` <span class="small muted num">${pct(W(v))}</span>`}</span></div>
    ${stamp(items)}${items.map(line).join('')}</section>`;
  };
  const sortV = (a, b) => val(b) - val(a); const metal = fin.envelopes.some((e) => e.regime === 'METAL' && e.lines.length); const isOr = (e) => e.lines.length > 0 && e.lines.every((l) => famOf(l) === 'or');
  const pea = fin.envelopes.find((e) => e.regime === 'PEA5'); const cr = fin.envelopes.find((e) => e.family === 'crypto');
  return {
    pea: pea ? group('Bourse · PEA', 'bourse', [...pea.lines].sort(sortV).concat(pea.cash)) : '',
    rest: fin.envelopes.filter((e) => e.regime === 'PFU' || e.regime === 'METAL').map((e) => group(e.regime === 'METAL' ? esc(e.alias) : isOr(e) ? (metal ? 'Or · compte-titres' : 'Or') : `Bourse · ${esc(e.alias)}`, isOr(e) ? 'or' : 'bourse', [...e.lines].sort(sortV).concat(e.cash))).join('') + (cr ? group('Crypto', 'crypto', [...cr.lines].sort(sortV)) : ''),
  };
}
function cardCalc(fk) {
  if (!fk.length) return '';
  const { fin } = C; const net = NET(); const f = fk.map(finPart); const add = (x) => E.r2(f.reduce((s, p) => s + p[x], 0)); const unknown = add('unknown');
  const metal = fk.includes('or') && fin.envelopes.some((e) => e.regime === 'METAL' && e.lines.length);
  const calc = fin.envelopes.map((e) => ({ e, fams: [...e.lines, ...e.cash].map(famOf) })).filter(({ fams }) => fams.some((k) => fk.includes(k))).map(({ e, fams }) => `<div class="row small"><div class="l">${esc(e.alias)} · ${e.regime === 'PEA5' ? `prélèvements sociaux ${pct(e.rate)}` : e.regime === 'METAL' ? 'vente ou valeur faciale' : `prélèvement forfaitaire unique ${pct(e.rate)}`}<div class="tiny muted">Plus-value ${seur(e.pv)}${e.dividends ? ` + dividendes ${eur(e.dividends)}` : ''}${e.regime === 'METAL' ? ` · vente taxée ${pct(e.rate)} du prix` : e.pv + e.dividends <= 0 ? ', en perte : aucun impôt' : ` × ${pct(e.rate)}`}${e.unknownValue ? ` · ${eur(e.unknownValue)} sans PRU exclus` : ''}${fams.some((k) => !fk.includes(k)) ? ` · tout le compte, ${fk.includes('or') ? 'Bourse' : 'or'} compris` : ''}</div></div><div class="r num">${eur(e.tax)}</div></div>`).join('');
  return `<section class="card" id="cCalc"><div class="tap row" data-fold="cCalc" role="button" aria-expanded="false" style="align-items:center"><div class="l"><div class="h2">Impôt et calculs</div><div class="tiny muted">Impôt latent estimé ${eur(add('tax'))}, ${net ? 'déduit' : 'non déduit'}</div></div><span class="chev">${ICON.chev}</span></div>
    <div class="fold"><div><div class="rows" style="margin-top:10px"><div class="row small"><span class="muted">Prix de revient connu</span><span class="num">${eur(add('cost'))}</span></div><div class="row small"><span class="muted">Plus-value latente, avant impôt</span><span class="num ${cls(add('pv'))}">${seur(add('pv'))}</span></div>${calc}</div>
      ${unknown > 0 ? `<p class="hint">${eur(unknown)} de crypto sans prix de revient : comptés dans la valeur et les poids, exclus de la plus-value et de l'impôt. Le net crypto est donc surestimé de l'impôt inconnu sur ces lignes.</p>` : ''}
      <p class="hint">Hypothèse de liquidation totale. PEA de plus de 5 ans : prélèvements sociaux sur les gains (en réel, au prorata de chaque retrait). ${metal ? `Pièces d'or : la vente est taxée ${pct(E.METAL_TAX)} du prix total, même sans gain ; les échanger à la Banque de France rend leur valeur faciale. Le net retient le mieux des deux, pièce par pièce. ` : ''}Or coté et crypto : prélèvement forfaitaire unique ${pct(C.data.tax.pfu)} ; crypto selon la formule globale, pas ligne par ligne. Une enveloppe en perte ne génère aucun impôt. Pourcentage de plus-value calculé sur la somme des prix de revient connus, jamais en moyenne de pourcentages. Taux vérifiés le ${dShort(C.data.tax.checked)}.</p></div></div></section>`;
}

// ============ Une seule poche affichée : ses chiffres à elle ============
const infoTiles = (l) => { const t = l.filter(Boolean); return t.length ? `<div class="tiles info">${t.map(([h, v, s], i) => `<div class="tile ${t.length % 2 && i === t.length - 1 ? 'w6' : 'w3'}"><span class="tile-h">${h}</span><span class="tile-v num">${v}</span><span class="tile-s muted">${s}</span></div>`).join('')}</div>` : ''; };
const daysAgo = (n) => E.ymd(new Date(Date.now() - n * 864e5));
const tone = (x, t) => `<span class="${cls(x)}">${t}</span>`;
// Variation d'une poche cotée depuis n jours, et écart à son plus haut (celui-ci à quantités actuelles).
function marketTiles(k) {
  const { pts } = seriesWealth([k], NET()); if (pts.length < 3) return '';
  const end = pts.at(-1).v; const now = finPart(k).value; // « Au meilleur moment » reste avant déductions
  // Sur 7 et 30 jours : ce que les cours ont fait gagner, versements mis à part.
  const tile = (n) => { const d = daysAgo(n); const p = pts.find((x) => x.t >= d); if (!(p?.v > 0)) return null; const paid = paidIn([k], p.t); const dv = end - p.v - paid; return [`Sur ${n} jours`, tone(dv, spct(dv / (p.v + paid))), seur(dv, 0)]; };
  const same = sameQtySeries(k); const top = same.reduce((a, b) => (b.v > a.v ? b : a)); const p = finPart(k); const known = p.value - p.unknown;
  return infoTiles([tile(7), tile(30),
    [now >= top.v ? 'Au plus haut' : 'Au meilleur moment', eur(Math.max(now, top.v), 0), now >= top.v ? `les cours n'ont jamais été aussi bons depuis le ${dShort(same[0].t)}` : `valeur de ${k === 'or' ? 'ton or' : 'ta crypto'} d'aujourd'hui aux cours du ${dShort(top.t)}. Depuis : −${pct(1 - now / top.v)}`],
    // Montant de la poche pour lequel on récupère exactement ce qu'on a payé. À ce prix il n'y a plus de gain, donc plus d'impôt : vrai en Net comme avant déductions.
    p.cost > 0 && known > 0 ? [p.pv < 0 ? 'En gain dès' : 'En perte sous', eur(p.value - p.pv, 0), `soit ${p.pv < 0 ? 'une hausse' : 'une baisse'} des cours de ${pct(Math.abs(p.cost / known - 1))}${k === 'or' ? ', avant taxe' : ''}`] : null]);
}
// Deux listes courtes, chacune sous son titre : ce qui a gagné, ce qui a perdu.
const duo = (a, la, b, lb) => [[a, la], [b, lb]].filter(([x]) => x.length).map(([x, l]) => `<div class="label duo">${l}</div><div class="rows">${x.join('')}</div>`).join('');
const PERIOD_TXT = { '1M': 'Depuis un mois', '6M': 'Depuis six mois', YTD: 'Depuis le 1er janvier', '1A': 'Depuis un an', '3A': 'Depuis trois ans', Tout: 'Depuis le début' };
// Quelles cryptos ont fait bouger la poche sur la période de la courbe.
function cardMovers() {
  const H = S.history; if (!H?.dates?.length) return ''; const from = periodStart();
  const past = Object.fromEntries(pastLines().map((l) => [l.id, l])); const i = H.dates.findIndex((d) => d >= from); if (i < 0) return '';
  const list = C.fin.lines.filter((l) => famOf(l) === 'crypto' && !past[l.id].blind).map((l) => {
    const v0 = past[l.id].v[i]; const paid = past[l.id].h.steps.reduce((t, x) => (x[0] > H.dates[i] ? t + x[2] : t), 0); const base = v0 + paid;
    return base > 0 ? { l, dv: E.r2(l.value - base), r: l.value / base - 1 } : null;
  }).filter((x) => x && Math.abs(x.dv) >= 0.01).sort((a, b) => b.dv - a.dv);
  if (list.length < 2) return '';
  const up = list.filter((x) => x.dv > 0).slice(0, 3); const down = list.filter((x) => x.dv < 0).slice(-3).reverse();
  const row = ({ l, dv, r }) => `<div class="row small${wi()}">${ico(l)}<span class="l">${esc(l.name)}</span><span class="num ${cls(dv)}">${seur(dv)} (${spct(r)})</span></div>`;
  return `<section class="card" id="cMov"><div class="h2">Ce qui a fait bouger ta crypto</div><div class="small muted">${PERIOD_TXT[S.period]}, la période choisie sous la courbe</div>${duo(up.map(row), 'Ont fait monter la poche', down.map(row), 'Ont fait baisser la poche')}<p class="hint">En euros : ce que chaque crypto t'a fait gagner ou perdre, tes versements mis à part. Entre parenthèses : la même chose en pourcentage.</p></section>`;
}
// Immobilier : ce que l'onglet Immo ne dit pas. D'où vient la valeur, ce que chaque mensualité y ajoute.
function immoExtra() {
  const I = C.immo; const im = C.data.immo; const lo = C.data.loan; const L = I.loan; const t = I.today; const net = NET();
  const cap = (l) => l.reduce((s, x) => s + x.capital, 0);
  const crdIn = (y) => Math.max(0, t.crd - cap(L.rows.slice(L.nPaid, L.nPaid + y * 12)));
  const val = (crd) => E.r2(im.estimate - crd - (net ? E.resaleFees(im, C.data.resale, im.estimate, crd, lo.rate / 12).total : 0)); const v0 = val(t.crd);
  // Prix de vente qui rembourse tout juste le prêt et les frais (l'agence suit le prix, le reste est fixe).
  const floor = (t.crd + t.fees.withoutAgency) / (1 - C.data.resale.agency);
  // Prix de vente auquel « depuis l'achat » vaut zéro : prêt remboursé et argent mis (apport, frais d'achat, capital) récupéré ; en Net, frais de revente en plus.
  const whole = net ? (t.crd + t.engaged + t.fees.withoutAgency) / (1 - C.data.resale.agency) : t.crd + t.engaged;
  const tiles = infoTiles([im.surface > 0 ? ['Prix au m²', eur(im.estimate / im.surface, 0), `payé ${eur(im.price / im.surface, 0)} à l'achat`] : null,
    ['Estimation', eur(im.estimate, 0), `au ${dShort(im.estimateDate)}, ${im.market ? 'ventes + annonces' : 'ventes DVF'}`],
    ['Prix minimum', eur(floor, 0), `à la vente, pour rembourser le prêt (${eur(t.crd, 0)}) et les frais sans rien sortir de ta poche`],
    ['Pour tout récupérer', eur(whole, 0), `prix de vente qui te rend tout l'argent mis${net ? ', frais de revente compris' : ', avant frais de revente'}. ${whole > im.estimate ? `Il manque ${eur(whole - im.estimate, 0)}` : `Dépassé de ${eur(im.estimate - whole, 0)}`}`]]);
  const own = im.price - lo.principal; const src = [['Apport sur le prix', own, 'var(--immo)'], ['Capital remboursé', L.capitalPaid, 'color-mix(in srgb, var(--immo) 55%, var(--solid))'], ['Évolution du prix estimé', im.estimate - im.price, 'var(--acc)']];
  // En Net, les frais de revente prennent le bout de la barre.
  const pos = src.filter((x) => x[1] > 0); const sum = pos.reduce((s, x) => s + x[1], 0); const fee = net ? Math.min(sum, t.fees.total) : 0; let left = sum - fee;
  const seg = pos.map(([, v, c]) => { const w = Math.min(v, left); left -= w; return [w, c]; }).concat([[fee, 'var(--grey2)']]).filter((x) => x[0] > 0);
  const origin = `<section class="card" id="cSrc"><div class="h2">${net ? (t.netWithAgency < 0 ? "Pourquoi il manquerait de l'argent" : "D'où vient ce qu'il te resterait") : "D'où vient cette valeur"}</div>${sum > 0 ? `<div class="bar" aria-hidden="true">${seg.map(([v, c]) => `<i style="background:${c};width:${(v / sum * 100).toFixed(2)}%"></i>`).join('')}</div>` : ''}
    <div class="rows" style="margin-top:6px">${src.concat(net ? [['Frais de revente', -t.fees.total, 'var(--grey2)']] : []).map(([l, v, c]) => `<div class="row"><span><i class="dot" style="background:${c}"></i> ${l}</span><span class="num">${seur(v, 0)}</span></div>`).join('')}</div></section>`;
  const nx = L.next; const m = nx ? [['Capital, il te revient', nx.capital, 'var(--immo)'], ['Intérêts', nx.interest, 'var(--grey2)'], ['Assurance', lo.insuranceNow, 'var(--grey)']] : []; const mt = m.reduce((s, x) => s + x[1], 0);
  const share = nx ? `<section class="card" id="cMens"><div class="h2">Ce que devient ta mensualité</div><div style="margin-top:8px"><span class="mid num">${pct(nx.capital / mt, 0)}</span> <span class="muted">devient du patrimoine</span></div><div class="bar" aria-hidden="true">${m.map(([, v, c]) => `<i style="background:${c};width:${(v / mt * 100).toFixed(2)}%"></i>`).join('')}</div><div class="legend">${m.map(([l, v, c]) => `<span><i class="dot" style="background:${c}"></i>${l} ${eur(v, 0)}</span>`).join('')}</div></section>` : '';
  const row = (l, v) => `<div class="row"><span>${l}</span><span class="num">${eur(v, 0)}${v === v0 ? '' : ` <span class="small ${cls(v - v0)}">${seur(v - v0, 0)}</span>`}</span></div>`;
  const later = [1, 3, 5].filter((y) => L.nPaid + y * 12 <= L.rows.length).map((y) => row(`Dans ${y} an${y > 1 ? 's' : ''}`, val(crdIn(y)))).join('');
  const calm = later ? `<section class="card" id="cCalm"><div class="h2">Si tu revends plus tard, au même prix</div><div class="small muted">${net ? "Ce qu'il te resterait en poche" : 'Prix de vente moins le prêt restant'}, et l'écart avec aujourd'hui</div><div class="rows" style="margin-top:6px">${later}</div><p class="hint">Vente au prix estimé aujourd'hui. ${net ? 'Prêt remboursé et frais de revente payés.' : 'Les frais de revente (agence, diagnostics, banque) ne sont pas encore retirés : passe en Net pour les compter.'} Le montant monte parce que le prêt diminue chaque mois.</p></section>` : '';
  return { tiles, a: origin + share, b: `${calm}<button class="btn ghost addpos" data-tab="immo">Prévisions, prêt et revente dans Immo</button>` };
}
// TCG : évolution hors achats, objets, achats. Les objets viennent du TCG dashboard, chiffrés comme le reste.
function tcgExtra() {
  const t = C.tcg; const h = t.hist || []; const at = (d) => h.filter((x) => x[0] <= d).at(-1);
  const real = h.filter((x) => !x[3]); const top = real.length ? real.reduce((a, b) => (b[1] > a[1] ? b : a)) : null; const p12 = at(daysAgo(365)); const full = !!p12 || !!h[0]?.[3]; const spent = full ? E.r2(t.paid - (p12?.[2] ?? 0)) : null; // achats connus sur toute l'année
  // Achats mois par mois : différence du total payé d'une fin de mois à l'autre.
  const mois = []; const now = new Date(); for (let i = 11; i >= 0; i--) { const a = new Date(Date.UTC(now.getFullYear(), now.getMonth() - i, 0)); const b = new Date(Date.UTC(now.getFullYear(), now.getMonth() - i + 1, 0)); mois.push([MONTHS[b.getUTCMonth()], Math.max(0, (i ? at(E.ymd(b))?.[2] ?? 0 : t.paid) - (at(E.ymd(a))?.[2] ?? 0)), MONTHS_L[b.getUTCMonth()]]); }
  while (mois.length > 1 && !(mois[0][1] > 0)) mois.shift(); // le graphique commence au premier mois d'achat
  const tiles = infoTiles([spent == null ? null : [mois.length < 12 ? `Achats depuis ${mois[0][2]}` : 'Achats sur 12 mois', eur(spent, 0), `${eur(spent / mois.length, 0)} par mois en moyenne${t.paid - spent > 1 ? `, ${eur(t.paid, 0)} en tout` : ''}`], top ? (t.value >= top[1] ? ['Ton record', 'Aujourd\'hui', `jamais aussi haut depuis le ${dShort(real[0][0])}`] : ['Ton record', eur(top[1], 0), `le ${dShort(top[0])}, ${pct(1 - t.value / top[1])} de moins aujourd'hui`]) : null]);
  const it = t.items; const ph = tcgPh; const R = tcgRow(); 
  const card = (id, ti, rows, hint = '') => (rows ? `<section class="card" id="${id}"><div class="h2">${ti}</div><div class="rows" style="margin-top:6px">${rows}</div>${hint}</section>` : '');
  const mv = (x) => `<div class="${R} small">${ph(x)}<span class="l">${esc(x.n)}</span><span class="num ${cls(x.v - x.p)}">${seur(x.v - x.p, 0)} (${spct((x.v - x.p) / x.p)})</span></div>`;
  const mx = Math.max(...mois.map((x) => x[1])); const best = mois.findIndex((x) => x[1] === mx);
  const bars = full && mx > 0 ? `<section class="card" id="cBuy"><div class="h2">Achats par mois</div><div class="mbars" style="--n:${mois.length}" role="img" aria-label="${mois.map(([l, v]) => `${l} ${eur(v, 0)}`).join(', ')}">${mois.map(([l, v], i) => `<span><em class="num">${i === best || i === mois.length - 1 || mois.length < 8 ? eur(v, 0) : ''}</em><i style="height:${Math.max(2, v / mx * 72).toFixed(0)}px"></i><b>${l.replace('.', '').slice(0, /^(jui|ao)/.test(l) ? 4 : 3)}</b></span>`).join('')}</div></section>` : '';
  const two = it ? duo((it.up || []).slice(0, 2).map(mv), 'Ont le plus gagné', (it.down || []).slice(0, 2).map(mv), 'Ont le plus perdu') : ''; const gains = two ? `<section class="card" id="cGain"><div class="h2">Gains et pertes</div>${two}</section>` : '';
  return { tiles, a: card('cTop', 'Tes trois objets les plus chers', it?.top?.slice(0, 3).map((x) => tcgObj(x)).join('')) + bars + card('cLast', 'Derniers achats', it?.last?.slice(0, 3).map((x) => `<div class="${R} small">${ph(x)}<div class="l">${esc(x.n)}<div class="tiny muted">${x.d ? dShort(x.d) : 'date inconnue'}${x.q > 1 ? ` · × ${x.q}` : ''}</div></div><span class="num">${eur(x.p, 0)}</span></div>`).join('')),
    b: gains };
}
// Corps d'Aperçu quand un filtre est actif, dans l'ordre de lecture de l'iPhone.
function pocketBlocks(fk, showI, showT) {
  const G = groups(fk); const one = S.filters.size === 1 ? [...S.filters][0] : null; const side = mqLarge.matches ? 'a' : 'b'; const split = WIDE() && fk.length > 1;
  const im = showI && one === 'immo' ? immoExtra() : null; const tc = showT && one === 'tcg' ? tcgExtra() : null; const cr = one === 'crypto';
  // iPad vertical, sans lignes à dérouler : deux colonnes.
  const two = im || tc ? 'a' : side;
  return [['top', im ? im.tiles : tc ? tc.tiles : cr || one === 'or' ? marketTiles(one) : ''],
    [split ? 'a' : 'b', G.pea], ['b', G.rest], ['b', showI && !im ? cardImmo() : ''], [im ? two : 'b', im ? im.a : ''], ['b', im ? im.b : ''],
    ['b', showT ? cardTcg() : ''], [tc ? two : 'b', tc ? tc.a : ''], ['b', tc ? tc.b : ''],
    [side, cr ? cardMovers() : ''],
    ['b', fk.length ? '<button class="btn ghost addpos" data-act="add">Ajouter une position</button>' : ''],
    [side, cardManual(fk)], ['b', cardCalc(fk)], [side, cardUpcoming(fk)]];
}

// ============ Analyse ============
function vAnalyse() {
  const secs = [['stats', 'Stats'], ['dividendes', 'Dividendes'], ['projections', 'Projections']];
  const body = { stats: aStats, dividendes: aDividendes, projections: aProjections }[S.analyse]();
  return `${header('Analyse')}${layout([['top', `${heroAnalyse()}<div class="sticky"><div class="tabs3 glass" role="tablist">${secs.map(([k, l]) => `<button role="tab" data-sec="${k}" aria-selected="${S.analyse === k}"><span>${l}</span></button>`).join('')}<i class="ul"></i></div></div>`],
    ...(WIDE() ? body : [['a', `<div>${body.map((x) => x[1]).join('')}</div>`]])])}`;
}
const pocketColor = (pk) => (pk.family === 'crypto' ? 'var(--crypto)' : pk.family === 'or' ? 'var(--or)' : pk.id === 'especes' ? 'var(--grey2)' : 'var(--bourse)');
const pocketShade = (pk, i) => (pk.family === 'bourse' && pk.id !== 'especes' ? `color-mix(in srgb, var(--bourse) ${100 - i * 9}%, var(--solid))` : pocketColor(pk));
function heroAnalyse() {
  if (S.analyse === 'dividendes') {
    const up = E.splitDividends(C.flows.dividends, C.asOf).upcoming; const sum = (l) => l.reduce((s, d) => s + d.gross, 0); const ok = sum(up.filter((d) => d.status === 'confirmé')); const tot = sum(up);
    return hero('Dividendes à venir, bruts', bigEur(tot), '<span class="muted">sur 12 mois</span>', '', pbar([[ok, 'var(--acc)'], [tot - ok || (tot ? 0 : 1), 'color-mix(in srgb, var(--acc) 35%, transparent)']], `${pct(tot ? ok / tot : 0, 0)} confirmés`));
  }
  if (S.analyse === 'projections') {
    const start = NET() ? C.fin.total.net : C.fin.total.value; const monthly = C.data.versements.filter((v) => v.active !== false).reduce((s, v) => s + v.amount, 0);
    const rs = C.data.assumptions.projections; const rate = rs[Math.floor(rs.length / 2)]; const e = E.project(start, monthly, rate, 25)[25];
    return hero('Financier projeté dans 25 ans', eur(e.v, 0), `<span class="muted">à ${pct(rate, 0)}/an, avec ${eur(monthly, 0)}/mois versés</span>`, '', pbar([[e.paid, 'var(--acc)'], [Math.max(0, e.v - e.paid), 'color-mix(in srgb, var(--acc) 35%, transparent)']], `${pct(e.paid / e.v, 0)} versés, le reste en gains`));
  }
  const tot = C.alloc.pockets.length; const ok = tot - C.alloc.out.length;
  return hero("Verdict d'allocation", `${ok} sur ${tot}`, `<span class="muted">poche${tot > 1 ? 's' : ''} dans leur fourchette cible</span>`, '', pbar(C.alloc.pockets.map((_, i) => [1, i < ok ? 'var(--acc)' : 'var(--track)']), `${ok} poches sur ${tot} dans leur cible`));
}
function aStats() {
  const { alloc, fin } = C;
  const maxScale = Math.max(30, ...alloc.pockets.map((p) => Math.max(p.w * 100, p.max))) * 1.05;
  const at = (v) => `${v / maxScale * 100}%`;
  // Points d'écart à la fourchette, calculés sur le poids affiché (arrondi au dixième).
  const off = (p) => { const d = Math.abs(Math.round(p.w * 1000) / 10 - (p.status === 'sous' ? p.min : p.max)); const side = p.status === 'sous' ? 'Sous' : 'Au-dessus de'; return d < 0.05 ? `Juste ${side.toLowerCase()} la cible` : `${side} la cible de ${NF[1].format(d)}${NBSP}point${d >= 2 ? 's' : ''}`; };
  // Au-delà de la cible, la barre est hachurée dans la couleur de la poche ; la zone cible, plus haute que la barre, reste visible derrière.
  const paint = (p, i) => { const c = pocketShade(p, i); return p.status === 'sur' ? `linear-gradient(90deg, ${c} ${p.max / p.w}%, transparent 0), repeating-linear-gradient(115deg, ${c} 0 3px, color-mix(in srgb, ${c} 30%, transparent) 3px 6px)` : c; };
  const bars = alloc.pockets.map((p, i) => `<div class="alloc"><div class="row"><span><b>${esc(p.label)}</b> <span class="num">${pct(p.w)}</span> <span class="muted small" style="white-space:nowrap">cible ${p.min}–${p.max}${NBSP}%</span></span><span class="num small ${p.status === 'ok' ? 'muted' : ''}"><b>${seur(p.gap, 0)}</b></span></div>${p.note ? `<div class="tiny muted">${esc(p.note)}</div>` : ''}
    <div class="track"><i class="band" style="left:${at(p.min)};width:${at(p.max - p.min)}"></i><i class="fill" style="width:${at(p.w * 100)};background:${paint(p, i)}"></i></div>
    ${p.status !== 'ok' ? `<div class="tiny muted" style="margin-top:4px"><b class="off">${off(p)}</b> · ${p.monthsBack ? `retour estimé en ${p.monthsBack} mois avec les versements actuels, cours constants` : p.flow ? 'retour hors horizon avec les versements actuels' : 'aucun versement programmé sur cette poche'}</div>` : ''}</div>`).join('');
  const ranked = fin.lines.filter((l) => l.pv != null).sort((a, b) => b.pv - a.pv);
  const topflop = (ls) => ls.map((l) => `<div class="row small${wi()}">${ico(l)}<span class="l">${esc(l.name)}</span><span class="num ${cls(l.pv)}">${seur(l.pv)} (${spct(l.pvPct)})</span></div>`);
  return [['b', cardAdvice()],
    ['a', `<section class="card"><div class="h2">Allocation par poche</div><p class="hint" style="margin-top:4px">Poids sur l'encours financier avant déductions. Zone encadrée : fourchette cible ; hachures : ce qui la dépasse. Montant : écart au centre de la cible.</p>${bars}</section>`],
    ['b', `<section class="card"><div class="h2">Meilleures et pires lignes</div>${duo(topflop(ranked.filter((l) => l.pv > 0).slice(0, 3)), 'Ont le plus gagné', topflop(ranked.filter((l) => l.pv < 0).slice(-3).reverse()), 'Ont le plus perdu')}<p class="hint">Plus-value latente en euros, avant impôt et hors dividendes.</p></section>`]];
}
function cardAdvice() {
  const adv = [...(C.data.targets?.advice || []), ...(C.data.advice || [])];
  // Recommandation calculée : où orienter le prochain versement pour se rapprocher de la cible.
  const under = C.alloc.pockets.filter((p) => p.status === 'sous').sort((a, b) => a.gap - b.gap);
  const over = C.alloc.pockets.filter((p) => p.status === 'sur');
  const auto = [];
  if (under.length) auto.push(`Priorité des versements : ${under.map((p) => p.label).join(', ')}.`);
  if (over.length) auto.push(`Ne pas renforcer : ${over.map((p) => p.label).join(', ')}, au-dessus de la fourchette.`);
  return `<section class="card"><div class="h2">Recommandation du mois</div>
    ${adv.map((a) => `<div class="rows" style="margin-top:10px"><div class="row" style="align-items:flex-start"><div class="l"><b>${esc(maskTxt(a.title))}</b>${a.detail ? `<div class="small muted">${esc(maskTxt(a.detail))}</div>` : ''}</div><span class="tag ${a.status === 'Retenue' ? 'strong' : ''}">${esc(a.status)}</span></div></div>
    ${a.reminder ? `<button class="detail-btn" data-act="ics" data-adv="${a.id}">Ajouter le rappel mensuel au calendrier ›</button>` : ''}`).join('<div class="sep" style="margin:6px 0"></div>')}
    ${auto.length ? `<div class="sep"></div><div class="label">Lecture automatique de l'allocation</div>${auto.map((t) => `<p class="small" style="margin:6px 0 0">${esc(t)}</p>`).join('')}` : ''}
    <p class="hint">Conseil à challenger : il sera revu chaque trimestre avec des sources, la décision reste la tienne.</p></section>`;
}
function aDividendes() {
  const posName = Object.fromEntries([...C.data.gone, ...C.data.positions].map((p) => [p.id, p.name]));
  const { upcoming: up, received } = E.splitDividends(C.flows.dividends, C.asOf); // mêmes 12 mois que le total en tête
  const byMonth = {};
  for (const d of up) { const k = d.ex.slice(0, 7); (byMonth[k] ||= []).push(d); }
  const h = knownStart('bourse') ? null : C.data.dividendsHistory; // résumé calculé aux quantités d'aujourd'hui : inutile quand les ordres donnent les vraies
  const cap = (t) => t[0].toUpperCase() + t.slice(1);
  const day = (iso, k) => dShort(iso, iso.slice(0, 4) !== k.slice(0, 4));
  // Une carte par mois : son nom et son total en tête, puis ses lignes.
  const months = Object.entries(byMonth).map(([k, ds]) => `<section class="card month"><div class="month-h"><span>${cap(dMonth(E.parseDay(k + '-01')))}</span><span class="num">${eur(E.r2(ds.reduce((t, d) => t + d.gross, 0)))}</span></div>
    ${ds.map((d) => `<div class="mline${wi()}">${icoOf(d.position)}<div class="row"><b class="l">${esc(posName[d.position] || d.position)}</b>${ds.length > 1 ? `<span class="r num">${eur(d.gross)}</span>` : ''}</div><div class="row tiny muted"><span class="l">Détaché le ${day(d.ex, k)}${d.pay ? `, payé le ${day(d.pay, k)}` : ''}</span><span class="tag${d.status === 'confirmé' ? ' ok' : ''}">${esc(d.status)}</span></div></div>`).join('')}</section>`).join('');
  return [['a', `${months || '<section class="card"><p class="hint" style="margin:0">Aucun dividende à venir enregistré.</p></section>'}
    <p class="hint foot">${plural(up.filter((d) => d.status === 'confirmé').length, 'confirmé')}, ${plural(up.filter((d) => d.status !== 'confirmé').length, 'estimé')}, aux quantités actuelles. ${S.prices?.dividends ? "Le robot suit les annonces : tant qu'un dividende n'est pas détaché, son montant est celui de la dernière fois." : 'Estimés depuis l\'historique des détachements.'} Encaissés dans le PEA, sans impôt tant qu'ils y restent.</p>`],
    ['b', cardReceived(received, h, posName)]];
}
// Dividendes encaissés : le résumé d'avant le coffre, puis ceux payés depuis, déjà dans les espèces du compte.
function cardReceived(received, h, posName) {
  const l = [...received].sort((a, b) => (b.pay || b.ex).localeCompare(a.pay || a.ex)); const max = 4; const show = S.divAll || l.length <= max + 1 ? l : l.slice(0, max); const sum = E.r2(l.reduce((t, d) => t + d.gross, 0));
  const old = h ? `<div class="row small"><div class="l">${plural(h.count, 'détachement')} avant l'appli<div class="tiny muted">${MONTHS_L[+h.from.slice(5) - 1]} ${h.from.slice(0, 4)} – ${MONTHS_L[+h.to.slice(5) - 1]} ${h.to.slice(0, 4)}</div></div><span class="num">${eur(h.gross)}</span></div>` : '';
  const cash = C.flows.cash.filter((c) => c.dividends);
  const first = l.length ? (l.at(-1).pay || l.at(-1).ex) : '';
  return `<section class="card" id="cDiv"><div class="row"><div class="l"><div class="h2">Reçus</div>${l.length ? `<div class="small muted">depuis ${MONTHS_L[+first.slice(5, 7) - 1]} ${first.slice(0, 4)}, bruts</div>` : ''}</div>${l.length ? `<b class="mid num pos">${seur(sum)}</b>` : ''}</div>
    ${l.length || old ? `<div class="rows" style="margin-top:6px">${show.map((d) => `<div class="row small${wi()}">${icoOf(d.position)}<div class="l">${esc(posName[d.position] || d.position)}<div class="tiny muted">${d.pay ? 'Payé' : 'Détaché'} le ${dShort(d.pay || d.ex)}${d.status === 'confirmé' ? '' : ' · montant estimé'}</div></div><span class="num">${eur(d.gross)}</span></div>`).join('')}
    ${show.length < l.length ? `<button class="detail-btn" data-act="div-all">Voir les ${l.length - show.length} autres <span class="pm">+</span></button>` : old}
    ${cash.map((c) => `<div class="row total"><div class="l">${esc(c.name)}<div class="tiny muted" style="font-weight:400">dividendes compris, dans ton total</div></div><div class="r num">${eur(c.amount)}</div></div>`).join('')}</div>` : ''}
    ${h ? `<p class="hint">${esc(h.note)}${l.length ? '' : " Les prochains dividendes encaissés s'ajouteront ici et aux espèces du compte."}</p>` : l.length ? '' : "<p class=\"hint\">Aucun dividende reçu pour l'instant. Une fois payés, ils s'ajouteront ici et aux espèces du compte.</p>"}</section>`;
}
function aProjections() {
  const start = NET() ? C.fin.total.net : C.fin.total.value;
  const monthly = C.data.versements.filter((v) => v.active !== false).reduce((s, v) => s + v.amount, 0);
  const rates = C.data.assumptions.projections;
  const years = 25;
  const P = rates.map((r) => E.project(start, monthly, r, years));
  const hs = [5, 10, 15, 20, 25];
  const series = JSON.stringify(P.map((p) => p.map((x) => [x.y, Math.round(x.v)])));
  const paid = JSON.stringify(P[0].map((x) => [x.y, Math.round(x.paid)]));
  return [['a', `<section class="card"><div class="label">Selon le rendement de tes placements</div>
    <div class="chart" id="pchart" data-series='${series}' data-paid='${paid}'></div>
    <div class="legend">${rates.map((r, i) => `<span><i class="dot" style="background:var(--acc);opacity:${[0.35, 0.65, 1][i]}"></i>${pct(r, 0)}/an</span>`).join('')}<span><i class="dot d-cash"></i>Argent versé</span></div></section>`],
    ['b', `<section class="card"><div class="h2">Capital projeté</div><div class="rows" style="margin-top:8px">
    <div class="ptab tiny muted"><span>Horizon</span>${rates.map((r) => `<span>${pct(r, 0)}/an</span>`).join('')}</div>
    ${hs.map((y) => `<div class="ptab small"><b>${y} ans</b>${P.map((p) => `<span class="num">${eur(p[y].v, 0)}</span>`).join('')}<span class="vers tiny muted">dont ${eur(P[0][y].paid, 0)} versés</span></div>`).join('')}</div>
    <p class="hint">Départ : financier ${NET() ? 'net estimé' : 'avant déductions'} de ${eur(start)}. Intérêts composés mensuels, versements programmés constants, avant impôt et inflation. Une projection n'est pas une prévision.</p></section>`]];
}

// ============ Immo ============
function vImmo() {
  const I = C.immo; const im = C.data.immo; const t = I.today; const net = NET();
  const req = S.scenario === 'requis';
  const sc = C.data.assumptions.scenarios;
  const paidPct = I.paidOnPriceShare;
  const cross = I.crossing;
  const crossDate = cross ? E.addMonths(E.parseDay(im.purchaseDate), cross.k) : null;
  const ahead = t.ownerVsRenter >= 0;
  return `${header('Immo', `${esc(im.type)} · ${esc(im.commune)} · ${NF[0].format(Math.round(im.surface))}${NBSP}m² · au ${dShort(im.estimateDate, false)}`)}
  ${layout([['top', hero(esc(im.alias), pct(paidPct), `<span class="muted">du prix d'achat déjà payé, apport compris<br>${eur(I.paidOnPrice, 0)} sur ${eur(im.price, 0)}</span>`, '', pbar([[paidPct, 'var(--immo)'], [Math.max(0, 1 - paidPct), 'var(--track)']], `${pct(paidPct)} du prix d'achat payé`))],
    ['top', `<section class="edge" id="cOwn" aria-label="Propriétaire ou locataire"><div class="chart" id="ichart"></div></section>
  <div class="scen" id="scen"><div class="three glass" role="group" aria-label="Prévisions de prix"><span class="sknob" aria-hidden="true"></span>${Object.entries(sc).map(([k, s]) => `<button data-scen="${k}" aria-pressed="${S.scenario === k}">${s.label}</button>`).join('')}</div></div>`],
    ['a', `<section class="card" id="cAhead"><div class="row"><div class="h2">${ahead ? 'Avance sur un locataire' : 'Retard sur un locataire'}</div><b class="mid num ${cls(t.ownerVsRenter)}">${seur(t.ownerVsRenter, 0)}</b></div>
    <div class="legend"><span><i class="ln" style="background:var(--immo)"></i>Propriétaire</span><span><i class="ln" style="background:var(--grey)"></i>Locataire</span></div>
    <p class="small" style="margin:10px 0 0">Aujourd'hui, à budget égal depuis l'achat. ${cross && !req ? (ahead ? '' : `En ${sc[S.scenario].label}, la propriété passe devant en ${dMonth(crossDate)}, après ${Math.floor(cross.k / 12)} ans et ${cross.k % 12} mois de possession.`) : req ? '' : `En ${sc[S.scenario].label}, la propriété ne passe pas devant avant la fin du prêt.`}</p>
    <div class="hyp">${req ? `Pour que le bilan complet tombe à zéro en ${dMonth(I.endDate)}, à la fin du prêt, il faudrait vendre ${eur(I.required, 0)}, soit une hausse de ${pct(I.requiredRate, 1)} par an depuis l'estimation actuelle.` : `${sc[S.scenario].label} : ${esc(sc[S.scenario].text)}`}</div>
    <button class="req" data-scen="requis" aria-pressed="${req}"><span>Prix requis à 25 ans<span class="nb">pas une prévision</span></span><span class="num">${eur(I.required, 0)}</span></button>
    <div id="cOwnD"><button class="detail-btn" data-fold="cOwnD">Comment c'est comparé <span class="pm">+</span></button><div class="fold"><div><p class="hint" style="margin-top:0">Le locataire place l'apport (${eur(im.apport, 0)}) puis chaque mois la différence entre le coût complet du propriétaire et un loyer de ${eur(im.rent, 0)} hors charges, à ${pct(C.data.assumptions.renterReturn, 0)} par an. Patrimoine du propriétaire : produit net de revente avec agence. Loyer, charges et taxe foncière indexés à ${pct(C.data.assumptions.indexation, 0)} par an.</p></div></div></div></section>
  ${cardRental()}
  <p class="hint foot">Payé : apport sur le prix ${eur(im.apportOnPrice, 0)} + capital remboursé ${eur(I.loan.capitalPaid, 0)}. Hors frais d'achat (${eur(im.acquisitionFees, 0)}) et hors intérêts.</p>`],
    ['b', cardPlan()],
    ['b', cardResaleToday()],
    ['a', cardHorizons(req)],
    ['b', cardLoan()],
    ['b', cardProofs()]])}`;
}
// Plan 3D du bien (data/plan3d.json, chiffré) : sans lui, pas de carte.
const m2 = (x) => `${NF[2].format(x)}${NBSP}m²`;
const planSub = (id) => { const P = S.plan; const r = id && P.rooms.find((x) => x.id === id); return r ? `<b>${esc(r.name)}</b> · ${m2(r.area)}` : `${m2(P.total)} habitables${P.extra ? ` + loggia ${m2(P.extra)}` : ''}`; };
function showScene(name) {
  const card = document.getElementById('cPlan'); if (!card) return;
  card.dataset.scene = name;
  card.querySelectorAll('[data-scene]').forEach((b) => { if (b.tagName === 'BUTTON') b.setAttribute('aria-pressed', b.dataset.scene === name); });
  card.querySelector('.hint').textContent = HINTS[name];
  loadInside(); if (name === 'immeuble') loadTown();
}
// Le quartier calculé autour de l'immeuble (data/quartier.json, chiffré) : demandé avec la carte, une seule fois.
let townAsked = false;
async function loadTown() {
  if (townAsked || P3.hasTown() || globalThis.__VAULT__ || !S.base?.pricesKey) return;
  townAsked = true;
  try { P3.setTown(await V.openData(S.base, await fetchJson('data/quartier.json'))); } catch { townAsked = false; } // sans réseau : le dessin en direct reste
}
// L'intérieur calculé (data/interieur.json, chiffré) pèse lourd : demandé dès qu'on ouvre Immo, une seule fois.
let insideAsked = false;
async function loadInside() {
  if (insideAsked || P3.hasInside() || globalThis.__VAULT__ || !S.base?.pricesKey) return;
  insideAsked = true; P3.expectInside(true);
  try { P3.setInside(await V.openData(S.base, await fetchJson('data/interieur.json'))); } catch { insideAsked = false; P3.expectInside(false); } // sans réseau : la maquette reste
}
const HINTS = {
  visite: "Touche le sol pour avancer jusque-là, glisse pour regarder autour de toi, pince pour zoomer. Les boutons des pièces t'y emmènent à pied.",
  appart: "Glisse pour tourner ou incliner, pince pour grossir et déplacer, touche une pièce pour t'en approcher. D'après le plan, un scan et des photos : les murs extérieurs devant toi sont translucides, formes simplifiées.",
  immeuble: "Glisse pour tourner, pince pour t'éloigner ou t'approcher. Ton logement est entouré. Bâtiments et terrain d'après l'IGN, façades d'après tes photos ; ombres calculées ; le reste est supposé.",
};
// Plein écran : la carte couvre la page (l'iPhone n'a pas de plein écran pour autre chose qu'une vidéo).
const FULL_ICON = (on) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${on ? 'M6 6l12 12M18 6L6 18' : 'M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5'}"/></svg>`;
function planFull(on) {
  S.planFull = on;
  const card = document.getElementById('cPlan');
  document.documentElement.classList.toggle('p3d-full', on && !!card);
  if (!card) return;
  card.classList.toggle('full', on);
  const b = card.querySelector('.p3d-full-btn');
  b.innerHTML = FULL_ICON(on); b.setAttribute('aria-label', on ? 'Quitter le plein écran' : 'Plein écran');
}
addEventListener('keydown', (e) => { if (e.key === 'Escape' && S.planFull) planFull(false); });
function cardPlan() {
  const P = S.plan; if (!P?.rooms) return '';
  const sel = P3.selected();
  const views = [['appart', 'Plan 3D'], ['visite', 'Visite'], ['immeuble', 'Immeuble']];
  return `<section class="card${S.planFull ? ' full' : ''}" id="cPlan" data-scene="${P3.scene()}"><div class="row"><div><div class="h2">L'appartement en 3D</div><div class="small muted" id="p3d-sub">${planSub(sel)}</div></div>
      <div class="p3d-acts"><button class="p3d-top" data-act="plantop" aria-pressed="${P3.isTop()}">Vue de dessus</button>
      <button class="p3d-top" data-act="planglass" aria-pressed="${P3.isGlass()}">Murs transparents</button></div></div>
    ${P.outside ? `<div class="p3d-rooms p3d-scenes">${views.map(([k, n]) => `<button data-scene="${k}" aria-pressed="${P3.scene() === k}">${n}</button>`).join('')}</div>` : ''}
    <div class="p3d-box"><div class="p3d" id="p3d"></div><button class="p3d-full-btn" data-act="planfull" aria-label="${S.planFull ? 'Quitter le plein écran' : 'Plein écran'}">${FULL_ICON(S.planFull)}</button></div>
    <div class="p3d-rooms">${P.rooms.map((r) => `<button data-room="${esc(r.id)}" aria-pressed="${sel === r.id}">${esc(r.short || r.name)}</button>`).join('')}</div>
    <p class="hint">${HINTS[P3.scene()]}</p></section>`;
}
function mountPlan() {
  const host = $('#p3d'); document.documentElement.classList.toggle('p3d-full', !!(S.planFull && host));
  if (!host) return;
  P3.mount(host, S.plan, (id) => {
    document.querySelectorAll('[data-room]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.room === id));
    const sub = $('#p3d-sub'); if (sub) sub.innerHTML = planSub(id);
  });
  setTimeout(loadInside, 500); setTimeout(loadTown, 900); // en avance, pour qu'ils soient là avant qu'on les ouvre
}
function cardResaleToday() {
  const t = C.immo.today; const f = t.fees;
  return `<section class="card" id="cRes"><div class="h2">Revente aujourd'hui</div>
    <div class="rows" style="margin-top:8px">
      <div class="row"><span>Prix estimé<div class="tiny muted">entre ${eur(C.data.immo.estimateLow, 0)} et ${eur(C.data.immo.estimateHigh, 0)}, ${C.data.immo.market ? 'ventes + annonces' : 'ventes DVF'}</div></span><span class="num">${eur(t.estimate, 0)}</span></div>
      <div class="row"><span>Reste à rembourser<div class="tiny muted">au ${dShort(C.immo.loan.crdDate || C.data.immo.estimateDate)}</div></span><span class="num">${moins(t.crd)}</span></div>
      <div class="row"><span>Frais d'agence, ${pct(C.data.resale.agency, 1)}</span><span class="num">${moins(f.agency)}</span></div>
      <div class="row"><span>Diagnostics</span><span class="num">${moins(f.diagnostics)}</span></div>
      <div class="row"><span>Documents du syndic</span><span class="num">${moins(f.syndic)}</span></div>
      <div class="row"><span>Indemnités de remboursement anticipé<div class="tiny muted">au maximum : la loi les limite à ${C.data.resale.iraMonths} mois d'intérêts</div></span><span class="num">${moins(f.ira)}</span></div>
      <div class="row"><span>Mainlevée</span><span class="num">${moins(f.mainlevee)}</span></div>
      <div class="row total"><span>Produit net avec agence</span><span class="num ${cls(t.netWithAgency)}">${eur(t.netWithAgency, 0)}</span></div>
      <div class="row total"><span>Produit net sans agence</span><span class="num ${cls(t.netWithoutAgency)}">${eur(t.netWithoutAgency, 0)}</span></div>
    </div>
    <div id="cResD"><button class="detail-btn" data-fold="cResD">Capital engagé et bilan complet <span class="pm">+</span></button><div class="fold"><div><div class="rows">
      <div class="row"><span>Capital engagé <div class="tiny muted">apport ${eur(C.data.immo.apport, 0)} + capital remboursé ${eur(C.immo.loan.capitalPaid, 0)}</div></span><span class="num">${eur(t.engaged, 0)}</span></div>
      <div class="row"><span>Depuis l'achat, avec agence</span><span class="num ${cls(t.gapWithAgency)}">${seur(t.gapWithAgency, 0)}</span></div>
      <div class="row"><span>Coûts irrécupérables <div class="tiny muted">intérêts ${eur(C.immo.loan.interestPaid, 0)}, assurance ${eur(C.immo.loan.insurancePaid, 0)}, charges non récupérables, taxe foncière hors ordures ménagères, entretien</div></span><span class="num">${eur(t.irrec, 0)}</span></div>
      <div class="row total"><span>Bilan complet avec agence</span><span class="num ${cls(t.bilanWithAgency)}">${seur(t.bilanWithAgency, 0)}</span></div>
      <div class="row total"><span>Bilan complet sans agence</span><span class="num ${cls(t.bilanWithoutAgency)}">${seur(t.bilanWithoutAgency, 0)}</span></div></div>
      <p class="hint">Un produit net positif inférieur à l'argent mis n'est pas un gain. Le bilan complet compare tout ce qui revient à tout ce qui est sorti ; se loger coûte de toute façon de l'argent, le repère qui compte est la comparaison à la location. Résidence principale : plus-value exonérée.</p></div></div></div></section>`;
}
function cardHorizons(req) {
  const I = C.immo; const label = req ? 'prix requis' : C.data.assumptions.scenarios[S.scenario].label.toLowerCase();
  const reqAt = (h) => (req ? E.r2(C.data.immo.estimate * Math.pow(1 + I.requiredRate, (h.k - I.kNow) / 12)) : null);
  return `<section class="card"><div class="h2">Revente selon la période</div><p class="hint" style="margin-top:4px">Années de possession depuis l'achat, scénario ${label}.</p>
    ${I.horizons.filter((h) => h.years).map((h, i) => {
      const id = `hz${i}`; const price = req && h.years ? reqAt(h) : h.price;
      const netSale = req && h.years ? E.r2(price - h.crd - E.resaleFees(C.data.immo, C.data.resale, price, h.crd, C.data.loan.rate / 12).total) : h.netSale;
      const gapMoney = E.r2(netSale - h.engaged);
      return `<div id="${id}" style="border-top:1px solid var(--line);padding-top:10px;margin-top:10px">
      <div class="row"><b>${h.years ? `À ${h.years} ans · ${h.date.getUTCFullYear()}` : "Aujourd'hui"}</b><button class="detail-btn" style="padding:0;min-height:var(--c)" data-fold="${id}">Détail <span class="pm">+</span></button></div>
      <div class="row small"><span class="muted">${req && h.years ? 'Prix de vente requis' : 'Prix de vente estimé'}</span><span class="num">${eur(price, 0)}</span></div>
      <div class="row small"><span class="muted">Produit net de la revente</span><span class="num ${cls(netSale)}">${eur(netSale, 0)}</span></div>
      <div class="row small"><span class="muted">Écart à l'argent mis</span><span class="num ${cls(gapMoney)}">${seur(gapMoney, 0)}</span></div>
      <div class="fold"><div><div class="rows small" style="margin-top:6px">
        <div class="row"><span>Reste à rembourser</span><span class="num">${moins(h.crd)}</span></div>
        <div class="row"><span>Frais de revente</span><span class="num">${moins(h.fees.total)}</span></div>
        <div class="row"><span>Capital engagé</span><span class="num">${eur(h.engaged, 0)}</span></div>
        ${!req ? `<div class="row"><span>Écart au locataire</span><span class="num ${cls(h.gapRenter)}">${seur(h.gapRenter, 0)}</span></div><div class="row"><span>Bilan complet</span><span class="num ${cls(h.bilan)}">${seur(h.bilan, 0)}</span></div>` : ''}
      </div>${gapMoney < 0 && netSale > 0 ? '<p class="hint">Produit net positif mais inférieur à l\'argent mis : ce n\'est pas un gain.</p>' : ''}</div></div></div>`;
    }).join('')}</section>`;
}
function cardLoan() {
  const L = C.immo.loan; const lo = C.data.loan;
  const nx = L.next;
  return `<section class="card"><div class="h2">Remboursement du prêt</div>
    <div style="margin-top:8px"><span class="mid num">${eur(L.capitalPaid, 0)}</span> <span class="muted">remboursés sur un prêt de ${eur(lo.principal, 0)}</span></div>
    <div class="bar"><i class="d-immo" style="width:${(L.paidShare * 100).toFixed(2)}%"></i></div>
    <div class="legend"><span>${L.nPaid} échéances payées</span><span>${L.monthsLeft} restantes</span><span>fin ${dMonth(L.end)}</span></div>
    ${nx ? `<div class="rows" style="margin-top:12px">
      <div class="row"><span><b>Mensualité totale</b><div class="tiny muted">assurance comprise · prochaine le ${dShort(nx.date)}</div></span><b class="num">${eur(lo.payment + lo.insuranceNow)}</b></div>
      <div class="row small"><span>Part prêt</span><span class="num">${eur(lo.payment)}</span></div>
      <div class="row small"><span class="muted">dont capital remboursé le mois prochain</span><span class="num">${eur(nx.capital)}</span></div>
      <div class="row small"><span class="muted">dont intérêts</span><span class="num">${eur(nx.interest)}</span></div>
      <div class="row small"><span>Part assurance</span><span class="num">${eur(lo.insuranceNow)}</span></div></div>` : ''}
    <div class="label" style="margin-top:14px">Jalons</div><div class="rows">${L.milestones.map((m) => `<div class="row small"><span>${pct(m.q, 0)} du prêt remboursé</span><span class="num ${m.reached ? 'muted' : ''}">${m.reached ? 'atteint' : dMonth(m.date)}</span></div>`).join('')}</div>
    <p class="hint">Taux ${pct(lo.rate, 2)} fixe, ${lo.months} mois.${lo.unconfirmed ? ` <span class="flag">à vérifier</span> ${esc(lo.unconfirmed)}` : ''}</p></section>`;
}
function cardRental() {
  const R = C.immo.rental; const im = C.data.immo; const lo = C.data.loan; const net = NET(); const cf = net ? R.cashflowAfterTax : R.cashflow;
  const rent = R.rentCollected / 12; const loan = lo.payment + lo.insuranceNow; const costs = E.r2(rent - loan - R.cashflow); // charges, taxe foncière et entretien qui restent à ta charge
  const t = (h, v, s) => `<div class="tile w3"><span class="tile-h">${h}</span><span class="tile-v num">${v}</span><span class="tile-s muted">${s}</span></div>`;
  return `<section class="card" id="cRent"><div class="row"><div><div class="h2">Scénario locatif</div><div class="small muted">Si tu le louais, par mois ${net ? 'après' : 'avant'} impôts</div></div><b class="mid num ${cls(cf)}">${seur(cf, 0)}</b></div>
    <div class="tiles info in">
      ${t('Loyer encaissé', eur(rent, 0), `${pct(im.vacancy, 0)} de mois vides déduits`)}
      ${t('Prêt et assurance', `${moins(loan)}`, 'ta mensualité actuelle')}
      ${t('Charges et taxes', seur(-costs, 0), 'non payées par le locataire')}
      ${net ? t('Impôt', R.taxYear > 0 ? `${moins(R.taxYear / 12)}` : eur(0, 0), `régime ${R.taxRegime}`) : t('Rendement net', pct(R.netYield), 'du prix estimé, charges payées')}
    </div>
    <div id="cRentD"><button class="detail-btn" data-fold="cRentD">Rendement, impôts et hypothèses <span class="pm">+</span></button><div class="fold"><div><div class="rows small">
      <div class="row"><span>Rendement brut</span><span class="num">${pct(R.grossYield)}</span></div>
      ${net ? `<div class="row"><span>Rendement net de charges</span><span class="num">${pct(R.netYield)}</span></div>
      <div class="row"><span>Résultat avant impôts</span><span class="num">${seur(R.cashflow, 0)}/mois</span></div>` : `<div class="row"><span>Résultat après impôts</span><span class="num">${seur(R.cashflowAfterTax, 0)}/mois</span></div>`}
      <div class="row"><span>Impôt estimé, micro-foncier</span><span class="num">${eur(R.micro, 0)}/an</span></div>
      <div class="row"><span>Impôt estimé, régime réel</span><span class="num">${eur(R.reel, 0)}/an</span></div></div>
      <p class="hint">Simulation, aucune décision prise. Le régime d'impôt le moins cher est retenu. Loyer ${eur(im.rent, 0)} hors charges + ${eur(im.chargesRecoverable, 0)} de charges refacturées, vacance ${pct(im.vacancy, 0)}. Micro-foncier : abattement de 30 %. Réel : charges, taxe foncière, entretien, intérêts et assurance déduits. Tranche marginale supposée ${pct(C.data.tax.tmi, 0)} + prélèvements sociaux ${pct(C.data.tax.psFoncier, 1)} (revenus fonciers hors hausse de CSG 2026). Assurance propriétaire non occupant non comptée.</p></div></div></div></section>`;
}
function cardProofs() {
  const im = C.data.immo;
  return `<section class="card" id="cProof"><div class="tap row" data-fold="cProof" role="button" aria-expanded="false" style="align-items:center"><div class="h2">Preuves et contexte</div><span class="chev">${ICON.chev}</span></div>
    <div class="fold"><div><div class="rows small" style="margin-top:8px">
      <div class="row"><span>Source de l'estimation</span></div><p class="small" style="margin:0 0 8px">${esc(im.estimateSource)}</p>
      <div class="row"><span>Bien</span><span class="muted" style="text-align:right">${esc(im.features)}</span></div>
      <div class="row"><span>DPE</span><span class="muted">${esc(im.dpe)}</span></div>
      <div class="row"><span>Construction</span><span class="muted">${im.built}</span></div></div>
      ${marketBlock(im)}
      ${(im.unconfirmed || []).map((u) => `<p class="hint"><span class="flag">à vérifier</span> ${esc(u)}</p>`).join('')}</div></div></section>`;
}

// ============ Graphiques ============
function lineChart(el, sets, opt = {}) {
  const W = el.clientWidth || 340; const H = opt.h || 180; const pl = opt.edge ? 0 : opt.pl ?? 6; const pr = opt.edge ? 0 : 6; const pt = 10; const pb = opt.pb ?? 22;
  const xs = sets.flatMap((s) => s.pts.map((p) => p[0])); const ys = sets.flatMap((s) => s.pts.map((p) => p[1]));
  const x0 = Math.min(...xs); const x1 = Math.max(...xs); let y0 = Math.min(...ys, opt.zero ? 0 : Infinity); let y1 = Math.max(...ys);
  const pad = (y1 - y0) * 0.08 || 1; y0 -= pad; y1 += pad;
  const X = (x) => pl + (x - x0) / (x1 - x0 || 1) * (W - pl - pr); const Y = (y) => pt + (1 - (y - y0) / (y1 - y0)) * (H - pt - pb);
  const path = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('');
  let svg = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="${esc(opt.aria || 'Graphique')}">`;
  if (opt.zero && y0 < 0) svg += `<line x1="${pl}" x2="${W - pr}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--line2)"/>`;
  for (const v of opt.vlines || []) svg += `<line x1="${X(v.x)}" x2="${X(v.x)}" y1="${pt}" y2="${H - pb}" stroke="var(--grey2)" stroke-dasharray="3 4"/><text class="axis" x="${X(v.x) + 4}" y="${pt + 10}">${esc(v.label)}</text>`;
  if (opt.area) { const p0 = sets[0].pts; const gid = `g-${el.id}`; svg += `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sets[0].color}" stop-opacity=".2"/><stop offset="1" stop-color="${sets[0].color}" stop-opacity="0"/></linearGradient></defs><path d="${path(p0)}L${X(p0.at(-1)[0]).toFixed(1)},${H - pb}L${X(p0[0][0]).toFixed(1)},${H - pb}Z" fill="url(#${gid})"/>`; }
  // Avant opt.from (un début par courbe), courbe reconstruite : en pointillés. Après, trait plein.
  sets.forEach((s, i) => { const cut = opt.from?.[i] ? s.pts.findIndex((p) => p[0] >= opt.from[i]) : 0; for (const [pts, dash] of cut > 0 ? [[s.pts.slice(0, cut + 1), '1 5'], [s.pts.slice(cut), s.dash]] : [[s.pts, s.dash]]) svg += `<path d="${path(pts)}" fill="none" stroke="${s.color}" stroke-width="${s.w || 2}" ${dash ? `stroke-dasharray="${dash}"` : ''} stroke-linejoin="round" stroke-linecap="round" opacity="${s.op ?? 1}"/>`; });
  // Versements : un point par date. Ceux qui se touchent (moins de 24 px) sont réunis sur le dernier et additionnés ; le montant est écrit quand il a la place.
  const dots = [];
  for (const m of [...(opt.moves || [])].sort((a, b) => b.t - a.t)) {
    const g = dots.findLast((d) => d.s === m.s);
    if (g && X(g.t) - X(m.t) < 24) { g.a += m.a; g.t0 = m.t; } else dots.push({ s: m.s, t: m.t, t0: m.t, a: m.a });
  }
  if (dots.length) {
    const roomy = sets.length === 1 && dots.every((d, i) => !i || X(dots[i - 1].t) - X(d.t) >= 46);
    for (const d of dots) {
      const all = sets[d.s].pts; let i = all.findIndex((q) => q[0] >= d.t); if (i < 0) i = all.length - 1;
      d.i = i; d.x = Math.min(Math.max(X(all[i][0]), 5), W - 5); d.y = Y(all[i][1]); d.r = roomy ? 4 : 2.8;
      svg += `<circle class="mv" cx="${d.x.toFixed(1)}" cy="${d.y.toFixed(1)}" r="${d.r}" fill="${sets[d.s].color}" stroke="var(--solid)" stroke-width="${roomy ? 2 : 1.4}"/>`;
      if (roomy && !S.hide) svg += `<text class="axis mv" x="${Math.min(Math.max(d.x, 26), W - 26).toFixed(1)}" y="${(d.y < 24 ? d.y + 19 : d.y - 10).toFixed(1)}" text-anchor="middle">+${esc(eur(d.a, 0))}</text>`;
    }
  }
  for (const c of opt.circles || []) svg += `<circle cx="${X(c.x)}" cy="${Y(c.y)}" r="9" fill="none" stroke="var(--ink)" stroke-width="1.5"/><circle cx="${X(c.x)}" cy="${Y(c.y)}" r="3.5" fill="var(--ink)"/>${c.label ? `<text class="axis" x="${X(c.x)}" y="${Y(c.y) + 24}" text-anchor="middle">${esc(c.label)}</text>` : ''}`;
  (opt.xticks || []).forEach((t) => { const x = X(t.x); const a = opt.edge && x < 30 ? 'start' : x > W - 30 ? 'end' : 'middle'; svg += `<text class="axis" x="${a === 'start' ? Math.max(20, x) : a === 'end' ? Math.min(W - (opt.edge ? 20 : 2), x) : x}" y="${H - 5}" text-anchor="${a}">${esc(t.label)}</text>`; });
  svg += `<line class="cur" x1="0" x2="0" y1="${pt}" y2="${H - pb}" stroke="var(--grey)" stroke-width="1" opacity="0"/>${sets.map((s, i) => `<circle class="cp" data-i="${i}" r="4.5" fill="${s.color}" stroke="var(--solid)" stroke-width="2" opacity="0"/>`).join('')}</svg><div class="bubble"></div>`;
  el.innerHTML = svg;
  // Curseur au doigt : bulle à côté du point, jamais dessus.
  const main = sets[0].pts; const svgEl = el.querySelector('svg'); const cur = el.querySelector('.cur'); const bub = el.querySelector('.bubble'); const cps = el.querySelectorAll('.cp');
  const marks = el.querySelectorAll('circle.mv'); let lit = [];
  const when = (d) => { const a = new Date(d.t0); const z = new Date(d.t); const mo = (x) => `${MONTHS[x.getUTCMonth()]} ${x.getUTCFullYear()}`; return d.t0 === d.t ? `le ${dShort(z)}` : mo(a) === mo(z) ? `en ${mo(z)}` : `de ${mo(a)} à ${mo(z)}`; };
  const light = (l) => { for (const k of lit) marks[k].setAttribute('r', dots[k].r); lit = l; for (const k of lit) marks[k].setAttribute('r', 6); };
  const xsMain = main.map((p) => X(p[0])); let box = null; let shown = -1; let want = 0; let tick = 0; let bw = 0;
  const nearest = (x) => { let lo = 0; let hi = xsMain.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (xsMain[m] <= x) lo = m; else hi = m; } return x - xsMain[lo] <= xsMain[hi] - x ? lo : hi; };
  // Une mise à jour par image au plus, et rien si le point n'a pas changé : le curseur suit le doigt sans retard.
  const draw = () => {
    tick = 0; if (!box) return;
    // À moins de 10 px d'un point de versement, le curseur s'y pose ; ailleurs, il suit jour par jour.
    const fx = (want - box.left) / box.width * W; let best = null;
    for (const d of dots) if (Math.abs(d.x - fx) <= 10 && (!best || Math.abs(d.x - fx) < Math.abs(best.x - fx))) best = d;
    const i = best ? best.i : nearest(fx); const hit = best ? dots.map((d, k) => k).filter((k) => Math.abs(dots[k].x - best.x) < 4) : [];
    const key = best ? -2 - hit[0] : i; if (key === shown) return;
    light(hit);
    const px = xsMain[i]; cur.setAttribute('x1', px); cur.setAttribute('x2', px); if (shown === -1) cur.setAttribute('opacity', 1);
    sets.forEach((s, k) => { const p = s.pts[Math.min(i, s.pts.length - 1)]; cps[k].setAttribute('cx', X(p[0])); cps[k].setAttribute('cy', Y(p[1])); if (shown === -1) cps[k].setAttribute('opacity', 1); });
    bub.innerHTML = opt.bubble(i, !!best) + hit.map((k) => `<br><span class="muted"><i class="dot" style="background:${sets[dots[k].s].color}"></i> Versé ${when(dots[k])}</span> <span class="num">+${eur(dots[k].a, 0)}</span>`).join('');
    bw = bub.offsetWidth; if (shown === -1) bub.classList.add('on'); shown = key;
    const m = opt.edge ? 16 : 0; const left = px / W * box.width; const side = left + 16 + bw > box.width ? left - 16 - bw : left + 16;
    bub.style.transform = `translate3d(${Math.min(Math.max(m, side), Math.max(0, box.width - bw - m))}px, 0, 0)`;
  };
  const move = (x) => { want = x; if (!box) { box = svgEl.getBoundingClientRect(); } if (!tick) tick = requestAnimationFrame(draw); };
  const end = () => { if (tick) cancelAnimationFrame(tick); tick = 0; box = null; shown = -1; light([]); cur.setAttribute('opacity', 0); cps.forEach((c) => c.setAttribute('opacity', 0)); bub.classList.remove('on'); };
  // Propriétés et non addEventListener : redessiner la courbe remplace les écouteurs au lieu de les empiler.
  el.onpointerdown = (e) => { box = null; move(e.clientX); el.setPointerCapture?.(e.pointerId); };
  el.onpointermove = (e) => { if (e.pointerType === 'mouse' || e.buttons) move(e.clientX); };
  el.onpointerup = el.onpointerleave = el.onpointercancel = end;
}
function timeTicks(pts, n = 4) {
  const t0 = pts[0][0]; const t1 = pts.at(-1)[0]; const long = t1 - t0 > 75 * 864e5;
  n = Math.max(2, Math.min(n, Math.round((t1 - t0) / 864e5) + 1)); // période de quelques jours : jamais deux fois la même date
  return Array.from({ length: n }, (_, i) => { const x = t0 + (t1 - t0) * i / (n - 1); const d = new Date(x); return { x, label: long ? `${MONTHS[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}` : `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}` }; });
}
function drawCharts() {
  const w = $('#wchart');
  if (w) {
    const raw = JSON.parse(w.dataset.series); const pts = raw.map(([t, v]) => [toD(t).getTime(), v]); const tcgOf = (i) => raw[i][2];
    // Graduations régulières dans le temps (les relevés ne sont pas espacés régulièrement).
    const ticks = timeTicks(pts);
    const keys = JSON.parse(w.dataset.keys || '[]'); const moves = JSON.parse(w.dataset.moves || '[]').map(([t, a, s]) => ({ t: toD(t).getTime(), a, s }));
    const from = JSON.parse(w.dataset.from || '[]').map((t) => (t ? toD(t).getTime() : 0));
    // Bulle : le versement se lit sur le premier point à partir de sa date.
    const paid = pts.map(() => 0); for (const m of moves) { const i = pts.findIndex((p) => p[0] >= m.t); paid[i < 0 ? pts.length - 1 : i] += m.a; }
    const more = (i) => (paid[i] ? `<br><span class="muted">Versé</span> <span class="num">+${eur(paid[i], 0)}</span>` : '');
    if (keys.length) {
      const sets = keys.map((k, j) => ({ pts: raw.map((r, i) => [pts[i][0], r[4 + j] ?? 0]), color: `var(--${k})`, w: 2.2 }));
      lineChart(w, sets, { h: WIDE() ? 260 : 140, edge: true, xticks: ticks, moves, from, aria: 'Évolution par poche', bubble: (i, snap) => `<b>${dShort(new Date(pts[i][0]))}</b>${keys.map((k, j) => `<br><i class="dot d-${k}"></i> <span class="num">${eur(raw[i][4 + j] ?? 0, 0)}</span>`).join('')}<br><span class="muted">Total</span> <span class="num">${eur(pts[i][1], 0)}</span>${snap ? '' : more(i)}${raw[i][3] ? '<br><span class="muted">TCG estimé d\'après tes achats</span>' : ''}` });
    } else lineChart(w, [{ pts, color: S.filters.size === 1 ? `var(--${[...S.filters][0]})` : 'var(--acc)' }], { h: WIDE() ? 260 : 140, edge: true, area: true, xticks: ticks, moves, from, aria: 'Évolution du patrimoine', bubble: (i, snap) => `<b>${dShort(new Date(pts[i][0]))}</b><br><span class="num">${eur(pts[i][1])}</span>${snap ? '' : more(i)}${raw[i][3] && tcgOf(i) === pts[i][1] ? '<br><span class="muted">TCG estimé d\'après tes achats</span>' : ''}` });
  }
  const p = $('#pchart');
  if (p) {
    const S3 = JSON.parse(p.dataset.series); const paid = JSON.parse(p.dataset.paid);
    const sets = [...S3.map((s, i) => ({ pts: s, color: 'var(--acc)', op: [0.35, 0.65, 1][i] })).reverse(), { pts: paid, color: 'var(--grey2)', dash: '4 4' }];
    const rates = C.data.assumptions.projections;
    lineChart(p, sets, { h: WIDE() ? 300 : 200, xticks: (innerWidth < 360 ? [0, 5, 10, 15, 25] : [0, 5, 10, 15, 20, 25]).map((y) => ({ x: y, label: y ? `${y} ans` : 'auj.' })), aria: 'Projection du financier', bubble: (i) => `<b>${S3[0][i][0]} an${S3[0][i][0] > 1 ? 's' : ''}</b><br>${rates.map((r, k) => `${pct(r, 0)} : <span class="num">${eur(S3[k][i][1], 0)}</span>`).reverse().join('<br>')}<br><span class="muted">Versé : ${eur(paid[i][1], 0)}</span>` });
  }
  const ic = $('#ichart');
  if (ic) {
    const I = C.immo; const req = S.scenario === 'requis';
    const base = E.parseDay(C.data.immo.purchaseDate);
    const step = 3; const idx = I.pts.filter((q) => q.k % step === 0 || q.k === I.kNow);
    let ownerPts;
    if (req) {
      ownerPts = idx.map((q) => { if (q.k <= I.kNow) return q.owner; const price = C.data.immo.estimate * Math.pow(1 + I.requiredRate, (q.k - I.kNow) / 12); return price - q.crd - E.resaleFees(C.data.immo, C.data.resale, price, q.crd, C.data.loan.rate / 12).total; });
    } else ownerPts = idx.map((q) => q.owner);
    const own = idx.map((q, j) => [q.k, ownerPts[j]]); const ren = idx.map((q) => [q.k, q.renter]);
    const cross = req ? null : I.crossing;
    const years = [0, 5, 10, 15, 20, 25].map((y) => ({ x: y * 12, label: String(base.getUTCFullYear() + y) }));
    lineChart(ic, [{ pts: own, color: 'var(--immo)', w: 2.4 }, { pts: ren, color: 'var(--grey)' }], {
      h: WIDE() ? 280 : 200, edge: true, zero: true, vlines: [{ x: I.kNow, label: "Aujourd'hui" }], circles: cross ? [{ x: cross.k, y: cross.owner, label: 'Point de bascule' }] : [], xticks: years, aria: 'Patrimoine propriétaire contre locataire',
      bubble: (i) => { const q = idx[i]; const d = E.addMonths(base, q.k); const o = ownerPts[i]; const price = req && q.k > I.kNow ? C.data.immo.estimate * Math.pow(1 + I.requiredRate, (q.k - I.kNow) / 12) : q.price; const bilan = o - q.engaged - q.irrec; return `<b>${MONTHS_L[d.getUTCMonth()]} ${d.getUTCFullYear()}</b><br>Propriétaire <span class="num">${eur(o, 0)}</span><br>Locataire <span class="num">${eur(q.renter, 0)}</span><br>Écart <span class="num ${cls(o - q.renter)}">${seur(o - q.renter, 0)}</span><br>Bilan complet <span class="num">${seur(bilan, 0)}</span><br><span class="muted">${req && q.k > I.kNow ? 'Prix de vente requis' : 'Prix de vente estimé'} ${eur(price, 0)}</span>`; },
    });
  }
}

// ============ Interactions ============
function bind() {
  const root = app();
  root.onclick = (e) => {
    const b = e.target.closest('[data-tab],[data-mode],[data-chip],[data-fold],[data-period],[data-sec],[data-scen],[data-act],[data-edit],[data-tile],[data-tcat],[data-bilan],[data-cash],[data-room],button[data-scene]');
    if (!b) return;
    if (b.dataset.tab) { return goTab(b.dataset.tab, b.dataset.sec); }
    if (b.dataset.mode) return setMode(b.dataset.mode);
    if (b.dataset.chip) { const k = b.dataset.chip; const x = chipX(); S.filters.has(k) ? S.filters.delete(k) : S.filters.add(k); rerenderKeep(); shiftChips(x); return motion('filter'); }
    if (b.dataset.fold) { const c = document.getElementById(b.dataset.fold); const open = !c.classList.contains('open'); c.classList.toggle('open', open); b.setAttribute('aria-expanded', open); const f = c.querySelector(':scope > .fold'); f?.classList.toggle('open', open); return; }
    if (b.dataset.period) { if (S.period === b.dataset.period) return; S.period = b.dataset.period; rerenderKeep(); return motion('chart'); }
    if (b.dataset.sec) { if (S.analyse === b.dataset.sec) return; const dir = Math.sign(SECS.indexOf(b.dataset.sec) - SECS.indexOf(S.analyse)); S.scroll.analyse[S.analyse] = getY(); S.analyse = b.dataset.sec; render(); const st = $('.sticky'); const cs = getComputedStyle(st);
      if (cs.position === 'sticky') { const top = st.offsetTop - (parseFloat(cs.top) || 0); setY(Math.max(Math.min(getY(), top), S.scroll.analyse[S.analyse])); } // grand écran : le sélecteur défile, on garde la position
      return motion('section', dir); }
    if (b.dataset.scen) { S.scenario = b.dataset.scen; localStorage.setItem(LS.scen, S.scenario); rerenderKeep(); return motion('chart'); }
    if (b.dataset.bilan) { S.bilan = b.dataset.bilan; rerenderKeep(); return softFade('#cBilan .h2, #cBilan .tiny, #cBilan .num'); }
    if (b.dataset.cash) return sheetCash(b.dataset.cash);
    if (b.dataset.room) { P3.select(b.dataset.room); return showScene(P3.scene()); }
    if (b.dataset.scene) return showScene(P3.setScene(b.dataset.scene));
    if (b.dataset.act === 'planfull') return planFull(!S.planFull);
    if (b.dataset.act === 'plantop') return b.setAttribute('aria-pressed', P3.setTop(!P3.isTop()));
    if (b.dataset.act === 'planglass') return b.setAttribute('aria-pressed', P3.setGlass(!P3.isGlass()));
    if (b.dataset.edit) return sheetPosition(b.dataset.edit);
    if (b.dataset.tile) { const x = chipX(); S.filters = new Set([b.dataset.tile]); render(); setY(0); shiftChips(x); return motion('filter'); } // la page repart du haut, sur cette poche
    if (b.dataset.tcat) { S.tcgCat = S.tcgCat === b.dataset.tcat ? null : b.dataset.tcat; S.tcgAll = false; rerenderKeep(); softFade('#cTcgL');
      const top = document.getElementById('cTcgL')?.getBoundingClientRect().top; if (top > innerHeight * 0.5) setY(getY() + top - innerHeight * 0.4, !reduced()); return; } // la liste ouverte vient sous les yeux
    const a = b.dataset.act;
    if (a === 'settings') return sheetSettings();
    if (a === 'refresh') return refreshData();
    if (a === 'bilan-mode') { S.bilanMode = S.bilanMode === 'val' ? 'pv' : 'val'; localStorage.setItem('pb.bilanMode', S.bilanMode); rerenderKeep(); return softFade('#cBilan .h2, #cBilan .tiny, #cBilan .num'); }
    if (a === 'hide') { S.hide = !S.hide; localStorage.setItem('pb.hide', S.hide ? '1' : ''); rerenderKeep(); return motion('mode'); }
    if (a === 'all-lines') { const x = chipX(); S.filters = new Set(finKeys()); render(); setY(0); shiftChips(x); return motion('filter'); }
    if (a === 'div-all') { S.divAll = true; return rerenderKeep(); }
    if (a === 'tcg-all') { S.tcgAll = true; return rerenderKeep(); }
    if (a === 'add') return sheetPosition(null);
    if (a === 'manual-done') return manualDone(b.dataset.v, b.dataset.due);
    if (a === 'ics') return downloadIcs(b.dataset.adv);
  };
  drawCharts();
}
function goTab(t, sec) {
  if (t === 'apercu' && S.tab === 'apercu') { const x = chipX(); const had = S.filters.size; S.filters.clear(); if (had) { render(); shiftChips(x); motion('filter'); } toTop(); return; }
  if (t === S.tab && !sec) { toTop(); return; } // onglet déjà ouvert : même remontée animée partout
  const same = S.tab === t; const dir = Math.sign(TABS.indexOf(t) - TABS.indexOf(S.tab));
  S.scroll[S.tab === 'analyse' ? 'analyseTop' : S.tab] = getY();
  if (t === 'apercu') S.filters.clear(); // retour à l'accueil, état initial ; mode et thème conservés
  S.tab = t; if (sec) S.analyse = sec;
  S.planFull = false;
  render(); setY(0); if (!same) motion('page', mqLarge.matches ? 0 : dir);
}
function setMode(m) {
  if (m === S.mode) return;
  // Verrouille la position de lecture sur l'élément visible en haut de l'écran.
  const anchor = [...document.querySelectorAll('section, .group-h')].find((el) => el.getBoundingClientRect().bottom > 80);
  const before = anchor?.getBoundingClientRect().top;
  const idx = anchor ? [...document.querySelectorAll('section, .group-h')].indexOf(anchor) : -1;
  const opened = [...document.querySelectorAll('.open[id]')].map((x) => x.id);
  S.mode = m; localStorage.setItem(LS.mode, m);
  render();
  reopen(opened);
  if (idx >= 0) { const el = document.querySelectorAll('section, .group-h')[idx]; if (el) byY(el.getBoundingClientRect().top - before); }
  motion('mode');
}

// ============ Feuilles ============
function sheet(html, onMount) {
  const bg = document.createElement('div'); bg.className = 'sheet-bg';
  const sh = document.createElement('div'); sh.className = 'sheet'; sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true');
  sh.innerHTML = `<div class="sheet-top"><div class="grab"></div><button class="sheet-x" aria-label="Fermer"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div><div class="sheet-body">${html}</div>`;
  // D'abord tout préparer hors de l'écran (mise en page, dessin, flous figés), ensuite seulement glisser :
  // sinon les premières images du mouvement servent à construire le volet et il saccade.
  const rt = document.documentElement; rt.classList.add('noscroll', 'sheeting');
  document.body.append(bg, sh); void sh.offsetHeight;
  requestAnimationFrame(() => requestAnimationFrame(() => { if (!closed) { bg.classList.add('on'); sh.classList.add('on'); } }));
  let closed = false;
  const close = () => {
    if (closed) return; closed = true; document.removeEventListener('keydown', esc);
    sh.style.transform = ''; bg.style.opacity = ''; bg.classList.remove('on'); sh.classList.remove('on');
    sh.style.pointerEvents = bg.style.pointerEvents = 'none';
    // Retiré une fois vraiment sorti de l'écran, jamais en plein mouvement.
    let gone = false; const done = () => { if (gone) return; gone = true; bg.remove(); sh.remove(); if (!document.querySelector('.sheet')) rt.classList.remove('noscroll', 'sheeting'); };
    sh.addEventListener('transitionend', (e) => { if (e.target === sh && e.propertyName === 'transform') done(); });
    setTimeout(done, reduced() ? 0 : 480);
  };
  const esc = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', esc);
  bg.onclick = close; sh.querySelector('.sheet-x').addEventListener('click', close);
  // Glisser vers le bas pour fermer : depuis la poignée, ou depuis le contenu quand il est en haut.
  const body = sh.querySelector('.sheet-body');
  let y0 = null, dy = 0, t0 = 0, drag = false, fromTop = false;
  sh.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;
    fromTop = !!e.target.closest('.sheet-top');
    if (!fromTop && body.scrollTop > 0) { y0 = null; return; }
    if (e.target.closest('input, select, textarea')) { y0 = null; return; }
    y0 = e.touches[0].clientY; dy = 0; t0 = Date.now(); drag = false;
  }, { passive: true });
  sh.addEventListener('touchmove', (e) => {
    if (y0 == null) return;
    dy = e.touches[0].clientY - y0;
    if (!drag && dy > 6 && (fromTop || body.scrollTop <= 0)) { drag = true; sh.style.transition = 'none'; }
    if (!drag) { if (dy < 0) y0 = null; return; }
    e.preventDefault();
    sh.style.transform = `translateY(${Math.max(0, dy)}px)`; bg.style.opacity = String(Math.max(0, 1 - dy / 400));
  }, { passive: false });
  sh.addEventListener('touchend', () => {
    if (y0 == null) return; y0 = null; if (!drag) return; drag = false;
    sh.style.transition = ''; const fast = dy > 40 && dy / Math.max(1, Date.now() - t0) > 0.5;
    if (dy > 110 || fast) close(); else { sh.style.transform = ''; bg.style.opacity = ''; }
  });
  onMount?.(sh, close); return close;
}
// Ventes de ta résidence parmi les ventes comparables : les plus proches de ton bien.
const monthsSince = (d) => Math.max(0, Math.round((Date.now() - toD(d).getTime()) / 2629800000));
const homeSales = () => E.residenceSales(S.dvf?.comps, S.plan?.residence).filter((x) => monthsSince(x.d) <= 36); // au-delà, hors estimation
// Mini-fiche d'une vente DVF comparée : tout ce que la base publique en dit.
function saleSheet(x, im, home) {
  const m = im.market; const per = Math.round(x.p / x.s); const gap = per / m.dvf.ppsm - 1; const paid = im.price / im.surface; const vs = x.p / x.s / paid - 1;
  const months = monthsSince(x.d);
  const rows = [
    ['Date de la vente', dShort(x.d) + (months ? ` (il y a ${months}${NBSP}mois)` : '')],
    ['Adresse', x.a ? esc(x.a) : 'non communiquée'],
    ...(home ? [['Résidence', 'la tienne']] : []),
    ['Type', `Appartement${x.r ? `, ${x.r}${NBSP}pièces` : ''}`],
    ['Surface', `${NF[0].format(Math.round(x.s))}${NBSP}m²`],
    ['Prix de vente', eur(x.p, 0)],
    ['Prix au m²', `${eur(per, 0)}${NBSP}/${NBSP}m²`],
    ...(paid > 0 ? [['Par rapport à ton achat', `${vs >= 0 ? '+' : '−'}${pct(Math.abs(vs), 0)} (payé ${eur(Math.round(paid), 0)}${NBSP}/${NBSP}m²)`]] : []),
    ['Par rapport à la médiane du quartier', `${gap >= 0 ? '+' : '−'}${pct(Math.abs(gap), 0)} (médiane ${eur(m.dvf.ppsm, 0)}${NBSP}/${NBSP}m²)`],
    ['Distance de ton bien', x.m == null ? 'inconnue' : x.m < 100 ? 'moins de 100 m' : `environ ${NF[0].format(x.m)}${NBSP}m`],
    ['Taille par rapport au tien', `${x.s >= im.surface ? '+' : '−'}${NF[0].format(Math.abs(Math.round(x.s - im.surface)))}${NBSP}m²`],
  ];
  sheet(`<div class="h2" style="font-size:var(--t7)">Vente comparée</div>
    <section class="card"><div class="rows">${rows.map(([a, b]) => `<div class="row"><span>${a}</span><span class="muted" style="text-align:right;max-width:60%">${b}</span></div>`).join('')}</div>
    <p class="hint">Source : base des Demandes de valeurs foncières (DVF), actes de vente publiés par l'État. Le prix est celui de l'acte, hors frais de notaire. Cette vente pèse dans l'estimation selon sa taille, son ancienneté et sa distance.</p></section>`);
}
document.addEventListener('click', (e) => {
  const r = e.target.closest('[data-sale], [data-home]'); if (!r) return;
  const im = C?.data?.immo; const home = r.dataset.home != null;
  const x = home ? homeSales()[+r.dataset.home] : im?.market?.dvf?.top?.[+r.dataset.sale];
  if (x && im?.market) saleSheet(x, im, home || homeSales().some((h) => h.a === x.a && h.d === x.d && h.p === x.p));
});
function marketBlock(im) {
  const m = im.market;
  if (!m) return `<p class="hint">Estimation du coffre, sans données de marché pour l'instant : les ventes comparables et les annonces s'ajoutent dès que le robot les a récupérées.</p>`;
  const ref = im.estimateRef; const lst = (S.ann?.items || []).filter((x) => x.p > 0 && x.s > 0);
  const per = (x) => `${eur(Math.round(x.p / x.s), 0)}${NBSP}/${NBSP}m²`;
  const rows = [
    ['Ventes réelles (DVF)', `${eur(m.dvf.ppsm, 0)}${NBSP}/${NBSP}m² · ${m.dvf.n} ventes comparables${m.dvf.newest ? `, la plus récente le ${dShort(m.dvf.newest)}` : ''}`],
    ['Annonces en ligne', m.listings.ppsm ? `${eur(m.listings.ppsm, 0)}${NBSP}/${NBSP}m² demandés, ${eur(m.listings.adj, 0)}${NBSP}/${NBSP}m² après décote de ${pct(m.discount, 0)} · ${m.listings.n} annonces` : `pas assez d'annonces comparables (${m.listings.n})`],
    ['Poids des annonces', `${pct(m.wl, 0)} (les ventes réelles gardent le reste)`],
    ['Calage sur ton bien', `× ${NF[2].format(m.q)} par rapport à la médiane du quartier, d'après l'estimation du ${ref ? dShort(ref.date) : '—'} (${ref ? eur(ref.estimate, 0) : '—'})`],
  ];
  // Les ventes de la résidence sont montrées à part, en tête : elles ne sont pas répétées dans la liste suivante.
  const home = homeSales(); const isHome = (x) => home.some((h) => h.a === x.a && h.d === x.d && h.p === x.p);
  const sale = (x, at) => `<div class="row tap" ${at} role="button"><span>${dShort(x.d)} · ${x.r ? x.r + ' p. · ' : ''}${NF[0].format(Math.round(x.s))}${NBSP}m² · ${eur(x.p, 0)}</span><span class="muted" style="white-space:nowrap">${per(x)} ›</span></div>`;
  const others = (m.dvf.top || []).map((x, i) => [x, i]).filter(([x]) => !isHome(x)).sort(([a], [b]) => (a.d < b.d ? 1 : -1)); // les plus récentes d'abord
  // Annonces : celles de la résidence à part (seulement si l'annonce le dit), les plus récentes d'abord.
  const newest = (a, b) => (b.maj || '').localeCompare(a.maj || ''); // sans date affichée : à la fin, ordre du relevé
  const ad = (x) => `<div class="row"><span>${x.maj ? dShort(x.maj) + ' · ' : ''}${x.r ? x.r + ' p. · ' : ''}${NF[0].format(Math.round(x.s))}${NBSP}m² · ${eur(x.p, 0)}${x.res === 'probable' ? '<span class="flag">probable</span>' : ''}</span><span class="muted">${per(x)}${x.u && /^https:\/\//.test(x.u) ? ` · <a href="${esc(x.u)}" target="_blank" rel="noopener noreferrer" style="color:var(--ink2)">${esc(x.src || 'voir')} ›</a>` : x.src ? ` · ${esc(x.src)}` : ''}</span></div>`;
  const homeAds = lst.filter((x) => x.res).sort(newest); const otherAds = lst.filter((x) => !x.res).slice(0, 8).sort(newest);
  // Un groupe : son titre, la médiane au m² des lignes affichées, et son écart avec le prix payé au m² (hors frais d'achat, comme les prix des ventes).
  const group = (title, list, html, asked) => {
    if (!list.length) return '';
    const v = list.map((x) => x.p / x.s).sort((a, b) => a - b); const mid = v.length >> 1;
    const med = v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
    const m2 = (n) => `${eur(Math.round(n), 0)}${NBSP}/${NBSP}m²`;
    const paid = im.price / im.surface; const g = Math.round((med / paid - 1) * 100);
    const line = paid > 0 ? `<br>${g ? `${g > 0 ? '+' : '−'}${Math.abs(g)}${NBSP}% par rapport à ton achat` : 'Au même niveau que ton achat'}, payé ${m2(paid)}` : '';
    return `<div class="label" style="margin-top:14px">${title}</div>
      <div class="small muted">Médiane${asked ? ' demandée' : ''} : ${m2(med)}${line}</div>
      <div class="rows small">${html}</div>`;
  };
  const sales = group('Dans ta résidence', home, home.map((x, i) => sale(x, `data-home="${i}"`)).join(''))
    + group(home.length ? 'Hors résidence' : 'Ventes comparées', others.map(([x]) => x), others.map(([x, i]) => sale(x, `data-sale="${i}"`)).join(''));
  const ads = group(homeAds.some((x) => x.res === true) ? 'Annonces dans ta résidence' : 'Annonces peut-être dans ta résidence', homeAds, homeAds.map(ad).join(''), true)
    + group(homeAds.length ? 'Annonces hors résidence' : 'Annonces comparées', otherAds, otherAds.map(ad).join(''), true);
  return `<div class="rows small" style="margin-top:8px">${rows.map(([a, b]) => `<div class="row"><span>${a}</span><span class="muted" style="text-align:right;max-width:62%">${b}</span></div>`).join('')}</div>
    ${m.flag ? `<p class="hint"><span class="flag">à vérifier</span> ${esc(m.flag)}</p>` : ''}
    ${sales}
    ${ads}
    <p class="hint">Les annonces sont des prix demandés : on les diminue de la marge de négociation moyenne avant de les mélanger, et elles ne pèsent jamais plus de la moitié. Mise à jour du ${dShort(m.date)}.</p>`;
}

function sheetSettings() {
  const t = localStorage.getItem(LS.theme) || 'auto'; const hasPk = !!localStorage.getItem(LS.passkey);
  const unc = [];
  for (const p of C.data.positions) if (p.unconfirmed) unc.push(`${p.name} : ${p.unconfirmed}`);
  for (const c of C.data.cash) if (c.unconfirmed) unc.push(`${c.name} ${eur(c.amount)} : ${c.unconfirmed}`);
  if (C.data.loan?.unconfirmed) unc.push(C.data.loan.unconfirmed);
  for (const u of C.data.immo?.unconfirmed || []) unc.push(u);
  // De simples informations : rien à faire, donc pas dans « À confirmer ».
  const noQuote = S.prices?.quotes ? C.fin.lines.filter((l) => !S.prices.quotes[l.id]) : [];
  const unknown = C.fin.lines.filter((l) => l.pv == null);
  sheet(`<div class="h2" style="font-size:var(--t7)">Paramètres</div>
    <section class="card"><div class="label">Apparence</div><div class="flatsel" role="group"><span class="fknob" aria-hidden="true"></span>${[['auto', 'Auto'], ['light', 'Clair'], ['dark', 'Sombre']].map(([k, l]) => `<button data-theme="${k}" aria-pressed="${t === k}">${l}</button>`).join('')}</div></section>
    <section class="card"><div class="label">Collection TCG</div>${C.tcg ? `<p class="small" style="margin:8px 0 0">Comptée dans le patrimoine à :</p><div class="flatsel" role="group"><span class="fknob" aria-hidden="true"></span>${[['value', 'Valeur estimée'], ['paid', 'Montant investi']].map(([k, l]) => `<button data-tcg="${k}" aria-pressed="${S.tcgMode === k}">${l}</button>`).join('')}</div><p class="hint">Dernier relevé le ${dTime(C.tcg.updated)}.</p>` : '<p class="small" style="margin:8px 0 0">Pas encore relié. Crée le lien agent dans Réglages du TCG dashboard, puis ajoute les secrets TCG_LIEN et TCG_MDP au dépôt pb : le relevé arrive au passage suivant du robot des cours.</p>'}</section>
    <section class="card"><div class="label">Sécurité</div>
      <p class="small" style="margin:8px 0">Données chiffrées sur l'appareil (AES-256). ${S.demo ? 'Mode démonstration : données fictives.' : hasPk ? 'Face ID activé sur cet appareil.' : 'Face ID non activé sur cet appareil.'}</p>
      ${S.demo ? '' : `<div class="actions">${hasPk ? '<button class="btn ghost" data-s="pk-off">Désactiver Face ID ici</button>' : '<button class="btn" data-s="pk-on">Activer Face ID</button>'}
      <button class="btn ghost" data-s="lock">Verrouiller</button></div>
      <p class="small" style="margin:16px 0 0">Ouverture directe sur ${DEVICE}, sans Face ID :</p>
      <div class="flatsel" role="group"><span class="fknob" aria-hidden="true"></span>${[['off', 'Non'], ['30m', '30 min'], ['7j', '7 jours']].map(([k, l]) => `<button data-trust="${k}" aria-pressed="${(localStorage.getItem(LS.trust) || '7j') === k}">${l}</button>`).join('')}</div>
      <p class="hint">Compté à partir du dernier Face ID. La clé reste enfermée dans ${DEVICE}, protégée par son code. « Verrouiller » l'efface.</p>
      <div class="actions" style="margin-top:12px">
      <button class="btn ghost" data-s="rotate">Changer la phrase de secours</button></div>
      <p class="hint">La phrase de secours reste dans les mots de passe Apple. Elle seule ouvre le coffre si Face ID n'est plus disponible.</p>`}</section>
    ${S.demo ? '' : `<section class="card"><div class="label">Widget iPhone</div>
      <p class="small" style="margin:8px 0">Le widget lit 3 fois par jour un résumé calculé par le robot du dépôt privé. Ce robot a besoin de la clé du coffre.</p>
      <div class="actions"><button class="btn ghost" data-s="widget-key">Copier la clé pour GitHub</button></div>
      <p class="hint">À coller une seule fois dans le dépôt privé portefeuille, secret PB_DEK. Ne la colle nulle part ailleurs : elle ouvre le coffre sans phrase ni Face ID.</p></section>`}
    <section class="card"><div class="label">Données</div>
      <p class="small" style="margin:8px 0">Cours ${S.prices?.updated ? `actualisés le ${dTime(S.prices.updated)}` : 'du jeu de données initial'}. ${C.flows.applied.length ? `${C.flows.applied.length} versement(s) appliqué(s) automatiquement.` : 'Aucun versement programmé échu pour l\'instant.'}</p>
      ${noQuote.length ? `<p class="hint">Sans cours automatique : ${esc(noQuote.map((l) => `${l.name} (cours du ${dShort(l.priceDate.slice(0, 10))})`).join(', '))}.</p>` : ''}
      ${unknown.length ? `<p class="hint">Sans prix d'achat connu : ${esc(unknown.map((l) => l.symbol || l.name).join(', '))}. Comptées dans le total, pas dans la plus-value.</p>` : ''}
      ${S.demo ? '' : `<div class="actions"><button class="btn ghost" data-s="export">Exporter le coffre chiffré</button></div><p class="hint">Les ordres marqués effectués et les lignes modifiées sont gardés chiffrés sur cet appareil. L'export produit un nouveau coffre chiffré à déposer dans le dépôt pour les rendre permanents.</p>`}</section>
    <section class="card"><div class="label">Impôt estimé</div><p class="small" style="margin:8px 0">Prélèvements sociaux ${pct(C.data.tax.ps)} (PEA de plus de 5 ans), prélèvement forfaitaire unique ${pct(C.data.tax.pfu)} (or coté, crypto). Vérifiés le ${dShort(C.data.tax.checked)}.</p>${(C.data.tax.sources || []).map((s) => `<a class="small" style="display:block;margin-top:6px;color:var(--ink2)" href="${esc(s)}" target="_blank" rel="noopener">Source : ${esc(new URL(s).hostname.replace(/^www\./, ''))} ›</a>`).join('')}</section>
    ${unc.length ? `<section class="card"><div class="label">À confirmer</div>${unc.map((u) => `<p class="small" style="margin:8px 0 0">• ${esc(u)}</p>`).join('')}</section>` : ''}
    <p class="tiny muted" style="text-align:center;margin:14px 0 0">Version ${APP_V}${window.__fit ? ` · écran ${['inner', 'lvh', 'screen', 'top', 'bottom', 'appH'].map((k) => window.__fit[k]).join('/')}` : ''}</p>`,
  (sh, close) => {
    placeKnobs();
    sh.onclick = async (e) => {
      const th = e.target.closest('button[data-theme]'); if (th) { localStorage.setItem(LS.theme, th.dataset.theme); applyTheme(); pick(th); return; }
      const tr = e.target.closest('button[data-trust]');
      if (tr) { const k = tr.dataset.trust; localStorage.setItem(LS.trust, k); pick(tr); if (k === 'off') await V.forgetTrust(); else await V.trustDevice(S.dekRaw, TRUST[k]); toast(k === 'off' ? 'Face ID demandé à chaque ouverture' : `Ouverture directe pendant ${tr.textContent}`); return; }
      const tg = e.target.closest('button[data-tcg]'); if (tg) { S.tcgMode = tg.dataset.tcg; localStorage.setItem('pb.tcgMode', S.tcgMode); pick(tg); rerenderKeep(); return; }
      const s = e.target.closest('[data-s]')?.dataset.s; if (!s) return;
      if (s === 'pk-on') { try { const env = await V.enrollPasskey(S.dekRaw); localStorage.setItem(LS.passkey, JSON.stringify(env)); close(); toast('Face ID activé'); } catch (err) { toast(`Face ID indisponible : ${err.message}`); } }
      if (s === 'pk-off') { localStorage.removeItem(LS.passkey); close(); toast('Face ID désactivé sur cet appareil'); }
      if (s === 'lock') { await V.forgetTrust(); location.reload(); }
      if (s === 'widget-key') { try { let t = ''; for (const x of new Uint8Array(S.dekRaw)) t += String.fromCharCode(x); await navigator.clipboard.writeText(btoa(t)); toast('Clé copiée. Colle-la dans le secret PB_DEK'); } catch (err) { toast(`Copie impossible : ${err.message}`); } }
      if (s === 'export') exportVault();
      if (s === 'rotate') { close(); setTimeout(sheetRotate, 300); }
    };
  });
}
// ETF qui réinvestit ses dividendes : d'où vient sa hausse sur un an. Rendements dans data/rendements.json (chiffré).
function etfYear(p) {
  const y = S.yields?.yields?.[p.id];
  const r = y && E.yearReturn(S.history?.dates, S.history?.series?.[p.id], y.y);
  if (!r) return '';
  const part = (label, v) => `<div class="row small"><span class="l">${label}</span><span class="num ${cls(v * 100)}">≈ ${spct(v)}</span></div>`;
  return `<div class="etf-year"><div class="row"><b class="l">Sur 1 an</b><b class="num ${cls(r.total * 100)}">${spct(r.total)}</b></div>
    <div class="rows">${part('Dont dividendes réinvestis', r.div)}${part('Dont cours des actions', r.price)}</div>
    <p class="hint">Estimation d'après le rendement de l'indice au ${dShort(y.asOf)}. Déjà compris dans la valeur : rien à ajouter.</p></div>`;
}
function sheetPosition(id) {
  const p = id ? C.data.positions.find((x) => x.id === id) : null;
  // La fiche montre la ligne telle qu'elle est affichée, versements compris (et non la quantité de départ du coffre).
  const now = id ? C.flows.positions.find((x) => x.id === id) || p : null; const txt = (x) => (x == null ? '' : String(x).replace('.', ','));
  const was = { q: txt(now?.qty), pru: txt(now?.pru == null ? null : +now.pru.toFixed(4)), px: txt(p?.price) };
  const pockets = C.data.pockets.filter((x) => x.id !== 'especes');
  sheet(`<div class="h2" style="font-size:var(--t7)">${p ? 'Modifier la position' : 'Nouvelle position'}</div>${p ? etfYear(p) : ''}
    <div class="field"><label for="f-name">Nom</label><input id="f-name" value="${esc(p?.name || '')}"></div>
    <div class="field"><label for="f-acc">Compte</label><select id="f-acc">${C.data.accounts.filter((a) => a.regime !== 'RP').map((a) => `<option value="${a.id}" ${p?.account === a.id ? 'selected' : ''}>${esc(a.alias)}</option>`).join('')}</select></div>
    <div class="field"><label for="f-pk">Poche</label><select id="f-pk">${pockets.map((k) => `<option value="${k.id}" ${p?.pocket === k.id ? 'selected' : ''}>${esc(k.label)}</option>`).join('')}</select></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><div class="field"><label for="f-q">Quantité</label><input id="f-q" inputmode="decimal" value="${was.q}"></div>
    <div class="field"><label for="f-pru">PRU (€), vide si inconnu</label><input id="f-pru" inputmode="decimal" value="${was.pru}"></div></div>
    <div class="field"><label for="f-px">Cours (€)</label><input id="f-px" inputmode="decimal" value="${was.px}"></div>
    <div class="field"><label for="f-src">Source du cours : ticker Yahoo (ex. AIR.PA) ou identifiant CoinGecko</label><input id="f-src" value="${esc(p?.src?.yahoo || p?.src?.coingecko || '')}"></div>
    <p class="hint">Les versements programmés mettent à jour quantité et PRU tout seuls : n'utilise ceci que pour une opération hors programme.</p>
    <div class="err" id="f-err"></div>
    <button class="btn" data-s="save" style="width:100%;justify-content:center;margin-top:6px">Enregistrer</button>
    ${p ? '<button class="btn ghost danger" data-s="del" style="width:100%;margin-top:6px">Retirer la ligne</button>' : ''}`,
  (sh, close) => {
    sh.onclick = (e) => {
      const s = e.target.closest('[data-s]')?.dataset.s; if (!s) return;
      const num = (v) => (v.trim() === '' ? null : Number(v.replace(/\s/g, '').replace(',', '.')));
      if (s === 'del') { if (p) { if (!S.local.added.some((x) => x.id === p.id)) S.local.removed.push(p.id); S.local.gone[p.id] = E.ymd(C.asOf); } saveLocal(); close(); render(); return; }
      const name = $('#f-name', sh).value.trim(); const q = num($('#f-q', sh).value); const pru = num($('#f-pru', sh).value); const px = num($('#f-px', sh).value); const src = $('#f-src', sh).value.trim();
      if (!name || !(q > 0) || !(px > 0) || (pru != null && !(pru > 0))) { $('#f-err', sh).textContent = 'Nom, quantité et cours positifs obligatoires. PRU vide si inconnu, jamais 0.'; return; }
      const acc = $('#f-acc', sh).value; const pocket = $('#f-pk', sh).value;
      const srcObj = src ? (/\.[A-Z]{1,3}$|^[A-Z0-9]{1,6}$/.test(src) ? { yahoo: src } : { coingecko: src }) : undefined;
      const same = (k, sel) => p && $(sel, sh).value.trim() === was[k];
      // Quantité corrigée : elle vaut à cet instant, les versements déjà comptés ne s'y ajoutent pas une deuxième fois.
      const fields = { name, account: acc, pocket, ...(same('q', '#f-q') && same('pru', '#f-pru') ? {} : { qty: q, pru, qtyAsOf: E.ymd(C.asOf), qtyAt: new Date().toISOString(), unconfirmed: false }),
        ...(same('px', '#f-px') ? {} : { price: px, priceDate: E.ymd(new Date()) }), ...(srcObj ? { src: srcObj } : {}) };
      if (p && !S.local.added.some((x) => x.id === p.id)) S.local.overrides[p.id] = { ...(S.local.overrides[p.id] || {}), ...fields };
      else if (p) Object.assign(S.local.added.find((x) => x.id === p.id), fields);
      else S.local.added.push({ id: `POS-L${Date.now().toString(36)}`, type: pocket === 'crypto' ? 'Crypto' : 'Titre', ...fields, since: fields.qtyAsOf, q0: q });
      saveLocal(); close(); render();
    };
  });
}
// Espèces d'un compte : les dividendes s'y ajoutent seuls ; ici on recale le montant après un achat ou un retrait.
function sheetCash(id) {
  const c = C.flows.cash.find((x) => x.id === id); if (!c) return; const was = c.amount.toFixed(2).replace('.', ',');
  sheet(`<div class="h2" style="font-size:var(--t7)">${esc(c.name)}</div>
    <div class="field"><label for="c-amt">Montant aujourd'hui (€)</label><input id="c-amt" inputmode="decimal" value="${was}"></div>
    <p class="hint">Les dividendes s'ajoutent tout seuls. Corrige ce montant si tu as acheté, versé ou retiré de l'argent : l'écart ne sera compté ni comme un gain ni comme une perte.</p>
    <div class="err" id="c-err"></div><button class="btn" data-s="save" style="width:100%;justify-content:center;margin-top:6px">Enregistrer</button>`,
  (sh, close) => {
    sh.onclick = (e) => {
      if (!e.target.closest('[data-s]')) return; const t = $('#c-amt', sh).value.trim(); const v = t === '' ? NaN : Number(t.replace(/\s/g, '').replace(',', '.'));
      if (!(v >= 0)) { $('#c-err', sh).textContent = 'Écris un montant, 0 si le compte est vide.'; return; }
      if (t !== was) { S.local.cash[id] = { amount: E.r2(v), date: E.ymd(C.asOf), at: new Date().toISOString(), unconfirmed: false }; saveLocal(); }
      close(); render();
    };
  });
}
function manualDone(vid, due) {
  const q = Number(($(`#q-${vid}`).value || '').replace(',', '.')); const px = Number(($(`#p-${vid}`).value || '').replace(',', '.'));
  const v = C.data.versements.find((x) => x.id === vid);
  if (!(q > 0) || !(px > 0)) return toast('Quantité et cours exécutés obligatoires');
  if (q * px > v.amount + 0.005) return toast(`Montant supérieur au versement de ${eur(v.amount, 0)}`);
  S.local.events.push({ type: 'manual-done', versement: vid, position: v.position, due, qty: q, price: px, amount: v.amount, at: new Date().toISOString() });
  saveLocal(); render(); toast('Ordre enregistré');
}
function downloadIcs(advId) {
  const v = C.data.versements.find((x) => x.mode === 'manual'); if (!v) return;
  const d = E.nextDue(v, new Date(C.asOf.getTime() - 1)); const ds = E.ymd(d).replace(/-/g, '');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Portefeuille Boursier//FR', 'BEGIN:VEVENT', `UID:${advId}-${v.id}@portefeuille`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`, `DTSTART;TZID=Europe/Paris:${ds}T090000`, 'DURATION:PT15M', `RRULE:FREQ=MONTHLY;BYMONTHDAY=${v.day}`, `SUMMARY:Ordre ${v.label || ''} ${v.amount} € à passer`, 'BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', 'DESCRIPTION:Ordre manuel du mois', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); a.download = 'rappel-ordre-mensuel.ics'; a.click();
}
// Textes libres (conseils…) : en mode masqué, les montants en euros sont cachés aussi.
const maskTxt = (t) => (S.hide && t ? String(t).replace(/\d[\d\u00a0\u202f .,]*\s?€/g, '••••\u00a0€') : t);
const plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;
function toast(msg) { document.querySelectorAll('.toast').forEach((x) => x.remove()); const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg; document.body.append(t); setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 260); }, 2800); }

// ============ Persistance locale chiffrée ============
async function saveLocal() { if (S.demo) return; localStorage.setItem(LS.local, JSON.stringify(await V.sealJson(S.dek, S.local))); }
async function loadLocal() { const raw = localStorage.getItem(LS.local); if (!raw) return; try { S.local = { ...noEdits(), ...(await V.openJson(S.dek, JSON.parse(raw))) }; } catch { /* clé différente : on ignore */ } }
async function shareFile(obj, name) {
  const file = new File([JSON.stringify(obj)], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click();
}
async function exportVault() {
  await shareFile(await V.resealVault(S.vault, S.dek, merged()), 'vault.json');
}
// Nouvelle phrase = nouvelle clé de données et nouvelles clés des fichiers publiés : l'ancienne phrase n'ouvre plus rien de
// ce qui sera publié ensuite.
function sheetRotate() {
  sheet(`<div class="h2" style="font-size:var(--t7)">Changer la phrase de secours</div>
    <p class="small muted">Laisse Mots de passe Apple proposer une phrase forte et l'enregistrer. Les clés des fichiers publiés changent aussi. Le nouveau coffre est utilisé tout de suite sur cet appareil ; envoie le fichier produit dans ton projet Claude pour qu'il remplace l'ancien en ligne.</p>
    <form id="r-form"><input type="text" name="username" autocomplete="username" value="Portefeuille Boursier" hidden>
    <div class="field"><label for="r-p1">Nouvelle phrase</label><input id="r-p1" type="password" autocomplete="new-password" autocapitalize="off" spellcheck="false" minlength="16"></div>
    <div class="field"><label for="r-p2">Confirmer</label><input id="r-p2" type="password" autocomplete="new-password" autocapitalize="off" spellcheck="false"></div>
    <div class="err" id="r-err"></div><button class="btn" type="submit" style="width:100%;justify-content:center">Créer le nouveau coffre</button></form>`,
  (sh, close) => {
    $('#r-form', sh).onsubmit = async (e) => {
      e.preventDefault();
      const p1 = $('#r-p1', sh).value; const p2 = $('#r-p2', sh).value;
      if (p1.length < 16) { $('#r-err', sh).textContent = '16 caractères minimum.'; return; }
      if (p1 !== p2) { $('#r-err', sh).textContent = 'Les deux saisies diffèrent.'; return; }
      $('#r-err', sh).textContent = 'Chiffrement…';
      const { data, sealPublic } = await V.renewSealKeys(merged());
      const v = { ...await V.createVault(data, p1), sealPublic };
      const res = await V.unlockWithPassphrase(v, p1);
      S.vault = v; S.dek = res.dek; S.dekRaw = res.dekRaw; S.base = res.data; S.local = noEdits();
      localStorage.setItem(LS.pending, JSON.stringify(v)); localStorage.setItem(LS.cache, JSON.stringify(v));
      localStorage.removeItem(LS.local); localStorage.removeItem(LS.passkey); await keepTrust(res.dekRaw);
      close(); render();
      await shareFile(v, 'vault.json');
      toast('Coffre créé. Réactive Face ID et copie la nouvelle clé du widget.');
    };
  });
}

// ============ Démarrage ============
async function fetchJson(url) { const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) throw new Error(`${url} ${r.status}`); return r.json(); }
let rawPrices = null; let rawHistory = null; let rawTcg = null; let rawTcgHist = null; let rawDvf = null; let rawAnn = null; let rawLogos = null; let rawExtra = null; let rawTargets = null; let rawPast = null; let rawPlan = null; let rawYields = null; let photosTag = null;
const PUBLIC = ['prices', 'history', 'tcg', 'tcg-history', 'immo-dvf', 'annonces', 'logos', 'ajouts', 'objectifs', 'passe', 'plan3d', 'rendements'].map((f) => `data/${f}.json`);
const raws = () => [rawPrices, rawHistory, rawTcg, rawTcgHist, rawDvf, rawAnn, rawLogos, rawExtra, rawTargets, rawPast, rawPlan, rawYields];
// Un fichier injoignable ne remplace jamais celui qu'on a déjà.
const setRaws = (l) => { [rawPrices, rawHistory, rawTcg, rawTcgHist, rawDvf, rawAnn, rawLogos, rawExtra, rawTargets, rawPast, rawPlan, rawYields] = raws().map((old, i) => l[i] ?? old); };
// Empreinte de ce qui est affiché : chaque fichier scellé change de vecteur (iv) dès que son contenu change.
const rawsTag = () => raws().map((x) => x?.iv || (x ? JSON.stringify(x) : '')).join('|');
let shownTag = '';
async function loadPublic() {
  if (globalThis.__VAULT__) { rawPrices = globalThis.__PRICES__ || null; rawHistory = globalThis.__HISTORY__ || null; return; }
  // En parallèle : le déverrouillage n'attend plus quatre allers-retours réseau à la suite.
  setRaws(await Promise.all(PUBLIC.map((u) => fetchJson(u).catch(() => null))));
}
// Copie locale (chiffrée) gardée par le service worker : permet d'afficher sans attendre le réseau.
async function loadCopies() {
  if (!globalThis.caches) return false;
  const l = await Promise.all(PUBLIC.map((u) => caches.match(u, { ignoreVary: true }).then((r) => r?.json()).catch(() => null)));
  if (!l[0] || !l[1]) return false; // sans cours ni historique, mieux vaut attendre les vrais
  if (!rawPrices) setRaws(l); // le réseau a pu répondre entre-temps : il gagne
  return true;
}
// Bouton « Actualiser » : recharge les derniers cours publiés (le robot les met à jour plusieurs fois par jour).
async function refreshData() {
  if (S.refreshing) return; S.refreshing = true; rerenderKeep();
  const before = S.prices?.updated;
  try { await loadPublic(); await openPublic(); } catch { /* réseau absent : on garde l'affichage */ }
  S.refreshing = false; rerenderKeep();
  const now = S.prices?.updated;
  toast(!navigator.onLine ? 'Pas de réseau : cours inchangés' : now && now !== before ? `Cours mis à jour (${dTime(now)})` : `Déjà à jour : derniers cours publiés le ${now ? dTime(now) : '—'}`);
}
// Cours et historique sont chiffrés pour le coffre : on les ouvre après le déverrouillage.
async function openPublic() {
  shownTag = rawsTag();
  const open = async (x) => { if (!x) return null; if (x.format !== 'pb-sealed-1') return x; try { return await V.openData(S.base, x); } catch { return null; } };
  [S.prices, S.history, S.dvf, S.ann, S.logos, S.extra, S.targets, S.past, S.plan, S.yields] = await Promise.all([open(rawPrices), open(rawHistory), open(rawDvf), open(rawAnn), open(rawLogos), open(rawExtra), open(rawTargets), open(rawPast), open(rawPlan), open(rawYields)]);
  S.history = E.linkRefs(S.history, E.withExtras(S.base, S.extra).positions);
  // Collection TCG : un relevé chiffré par jour ; on garde la série et le dernier relevé.
  S.tcg = null;
  if (rawTcg?.format === 'pb-tcg-1' && S.base.pricesKey) {
    const snap = (x) => V.openData(S.base, x.s).then((v) => ({ d: x.d, ...v }), () => null); // relevé illisible : ignoré
    const hist = rawTcgHist ? await V.openData(S.base, rawTcgHist).catch(() => null) : null;
    // Courbe : historique du TCG dashboard s'il est fourni, sinon nos relevés quotidiens. Avec lui, seul le dernier relevé
    // sert : ouvrir les autres (un de plus chaque jour) ralentissait l'ouverture pour rien.
    const h = Array.isArray(hist) ? hist : hist?.h; const all = rawTcg.snaps || []; let series = [];
    if (h?.length) for (let i = all.length - 1; i >= 0 && !series.length; i--) series = [await snap(all[i])].filter(Boolean);
    else series = (await Promise.all(all.map(snap))).filter(Boolean);
    if (series.length) S.tcg = { ...series.at(-1) };
    if (S.tcg) S.tcg.items = hist?.items || null;
    if (S.tcg) S.tcg.hist = backfillTcg(h?.length ? h : series.map((x) => [x.d, x.value, x.paid]), hist?.spent);
    if (S.tcg?.items) (S.filters.has('tcg') ? loadPhotos() : setTimeout(loadPhotos, 1200)); // après l'animation d'ouverture
  }
}

// Photos des objets TCG : plus lourdes, chargées après l'affichage pour ne pas retarder l'ouverture.
async function loadPhotos() {
  const x = await fetchJson('data/tcg-photos.json').catch(() => null); if (x?.format !== 'pb-sealed-1' || !S.base?.pricesKey || (x.tag === photosTag && S.tcgPhotos)) return;
  const p = await V.openData(S.base, x).catch(() => null); if (!p) return;
  S.tcgPhotos = p; photosTag = x.tag; if (S.tab === 'apercu' && S.filters.has('tcg') && C) rerenderKeep();
}

// iPhone de confiance : ouverture directe tant que la durée choisie n'est pas écoulée.
const trustMs = () => TRUST[localStorage.getItem(LS.trust) || '7j'] || 0;
async function keepTrust(dekRaw) { if (trustMs() && typeof V.trustDevice === 'function') await V.trustDevice(dekRaw, trustMs()).catch(() => {}); }
const enter = async (res) => { S.dek = res.dek; S.dekRaw = res.dekRaw; S.base = res.data; await openPublic(); await loadLocal(); };
async function openTrusted() {
  if (!trustMs() || typeof V.dekFromTrust !== 'function') return false;
  const first = S.vault;
  try {
    const dekRaw = await V.dekFromTrust(); if (!dekRaw) return false;
    // Tout de suite avec la copie de l'appareil ; le réseau complète ensuite, sans écran vide.
    if (await loadCopies()) {
      await enter(await V.unlockWithRaw(first, dekRaw)); render(); motion('page');
      S.ready.then(() => catchUp(first, dekRaw)).catch(() => {});
      return true;
    }
    await S.ready; await enter(await V.unlockWithRaw(S.vault, dekRaw)); render(); motion('page');
    return true;
  } catch { await V.forgetTrust?.(); return false; }
}
// Le réseau a répondu après l'affichage : on ne redessine que si quelque chose a changé, sans bouger la page.
async function catchUp(first, dekRaw, back) {
  const newVault = S.vault?.data?.iv !== first?.data?.iv;
  if (!newVault && rawsTag() === shownTag) { if (back && C && E.ymd(C.asOf) !== E.ymd(new Date())) rerenderKeep(); return; } // un autre jour a pu commencer
  if (newVault) {
    // Coffre remplacé avec une nouvelle phrase depuis un autre appareil : l'ancienne clé ne l'ouvre plus.
    try { S.base = (await V.unlockWithRaw(S.vault, dekRaw)).data; } catch { await V.forgetTrust?.(); return location.reload(); }
  }
  await openPublic();
  if (document.activeElement?.closest?.('main')?.querySelector('input:focus')) return; // saisie en cours : au prochain rendu
  rerenderKeep(); motion('mode');
}
function lockScreen(err = '') {
  const hasPk = !!localStorage.getItem(LS.passkey);
  const showForm = !hasPk || !!err;
  app().innerHTML = `<div class="lock"><div class="lock-icon">${ICON.lock}</div><h1>Portefeuille</h1><p class="muted" style="margin:0 0 22px">Données chiffrées, lisibles uniquement sur tes appareils.</p>
    ${hasPk ? '<button class="btn" id="u-pk">Déverrouiller avec Face ID</button>' : ''}
    <form id="u-form" autocomplete="on" ${showForm ? '' : 'hidden'}><input type="text" name="username" autocomplete="username" value="Portefeuille Boursier" hidden>
      <div class="field"><label for="u-pass">Phrase de secours</label><input id="u-pass" name="password" type="password" autocomplete="current-password" autocapitalize="off" spellcheck="false"></div>
      <button class="btn ${hasPk ? 'ghost' : ''}" type="submit">Déverrouiller</button></form>
    ${hasPk && !showForm ? '<button class="linkbtn" id="u-alt">Utiliser la phrase de secours</button>' : ''}
    <div class="err" id="u-err">${esc(err)}</div></div>`;
  const ok = async (res, viaTrust) => { await S.ready; if (!viaTrust) await keepTrust(res.dekRaw); S.dek = res.dek; S.dekRaw = res.dekRaw; S.base = res.data; await openPublic(); await loadLocal(); render(); motion('page'); if (!localStorage.getItem(LS.passkey) && V.passkeySupported()) setTimeout(() => toast('Active Face ID dans Paramètres pour ne plus saisir la phrase'), 600); };
  $('#u-form').onsubmit = async (e) => { e.preventDefault(); $('#u-err').textContent = 'Déchiffrement…'; try { await S.ready; await ok(await V.unlockWithPassphrase(S.vault, $('#u-pass').value)); } catch { $('#u-err').textContent = 'Phrase incorrecte.'; } };
  const alt = $('#u-alt'); if (alt) alt.onclick = () => { $('#u-form').hidden = false; alt.remove(); $('#u-pass').focus(); };
  let busy = false;
  const tryPk = async (auto) => {
    if (busy) return; busy = true;
    // Face ID se lance tout de suite ; le coffre à jour et les cours se chargent pendant ce temps.
    try {
      const env = JSON.parse(localStorage.getItem(LS.passkey));
      if (typeof V.dekFromPasskey === 'function') { const dekRaw = await V.dekFromPasskey(env); await S.ready; await ok(await V.unlockWithRaw(S.vault, dekRaw)); }
      else { await S.ready; await ok(await V.unlockWithPasskey(S.vault, env)); } // ancienne version encore en cache
    }
    catch (e2) {
      // Ouverture automatique refusée (Safari exige parfois un toucher) ou annulée : on reste sur le bouton, sans message.
      if (!auto && e2?.name !== 'NotAllowedError') $('#u-err').textContent = `Face ID : ${e2.message}. Utilise la phrase de secours.`;
    } finally { busy = false; }
  };
  const pk = $('#u-pk'); if (pk) pk.onclick = () => tryPk(false);
  if (hasPk && !err && document.visibilityState === 'visible') setTimeout(() => tryPk(true), 30);
}

async function loadVault() {
  if (globalThis.__VAULT__) { S.vault = globalThis.__VAULT__; return; }
  try { S.vault = await fetchJson('data/vault.json'); localStorage.setItem(LS.cache, JSON.stringify(S.vault)); }
  catch { const c = localStorage.getItem(LS.cache); if (c) S.vault = JSON.parse(c); }
  // Coffre re-créé sur cet appareil (nouvelle phrase) : prioritaire tant que le site sert l'ancien.
  const pend = localStorage.getItem(LS.pending);
  if (pend) { const pv = JSON.parse(pend); if (S.vault?.created === pv.created) localStorage.removeItem(LS.pending); else S.vault = pv; }
}
export async function start() {
  const qs = new URLSearchParams(location.search);
  if (globalThis.__DEMO__ || qs.has('demo')) {
    S.demo = true; S.base = globalThis.__DEMO__ || await fetchJson('demo/demo.json');
    S.prices = globalThis.__DEMO_PRICES__ || null; S.history = globalThis.__DEMO_HISTORY__ || null; S.logos = globalThis.__DEMO_LOGOS__ || null; S.tcg = globalThis.__DEMO_TCG__ || null; S.yields = globalThis.__DEMO_YIELDS__ || null; S.plan = S.base.plan3d || null;
    return render();
  }
  // Coffre et cours se chargent en arrière-plan ; l'écran de verrouillage (et Face ID) n'attend pas le réseau
  // quand une copie du coffre est déjà sur l'appareil.
  S.ready = Promise.all([loadPublic(), loadVault()]);
  const cached = !globalThis.__VAULT__ && (localStorage.getItem(LS.pending) || localStorage.getItem(LS.cache));
  if (cached) { if (!S.vault) S.vault = JSON.parse(cached); if (await openTrusted()) return; return lockScreen(); }
  await S.ready;
  if (!S.vault) { app().innerHTML = '<div class="lock"><h1>Coffre introuvable</h1><p class="muted">Le fichier chiffré n\'a pas pu être chargé et aucune copie n\'existe sur cet appareil.</p></div>'; return; }
  lockScreen();
}
// Le clavier de l'iPhone change la hauteur, pas la largeur : rien à redessiner dans ce cas.
let lastW = innerWidth; let sizeTick = 0;
window.addEventListener('resize', () => { if (innerWidth === lastW || sizeTick) return; sizeTick = requestAnimationFrame(() => { sizeTick = 0; lastW = innerWidth; if (S.base && $('main.app')) { stickies = null; placeKnobs(); drawCharts(); markStuck(); } }); });

// Retour après 15 s : une nouvelle version en ligne recharge l'appli (sauf si une feuille est ouverte).
// Retour après 5 min en arrière-plan. Appareil de confiance : les cours se mettent à jour sur place, sans écran vide ni
// retour en haut. Sinon, ou si une nouvelle version est en ligne, l'appli se recharge (et redemande Face ID au besoin).
async function outdated() {
  const page = await fetch('index.html', { cache: 'no-cache' }).then((r) => (r.ok ? r.text() : '')).catch(() => '');
  return !!page && !page.includes(`main.js?v=${APP_V}"`);
}
async function resume() {
  const dekRaw = trustMs() ? await V.dekFromTrust?.().catch(() => null) : null;
  if (!dekRaw) return location.reload();
  if (await outdated()) return location.reload();
  const first = S.vault; await Promise.all([loadPublic(), loadVault()]);
  await catchUp(first, dekRaw, true);
}
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
  const away = hiddenAt ? Date.now() - hiddenAt : 0;
  if (S.demo || away < 15 * 1000) return;
  if (S.dek && away > 5 * 60 * 1000) { hiddenAt = 0; resume().catch(() => location.reload()); return; }
  outdated().then((old) => { if (old && !document.querySelector('.sheet')) location.reload(); });
});

// Balayage horizontal, seulement là où il y a des hypothèses à faire défiler :
// sections d'Analyse (Stats, Dividendes, Projections) et scénarios de l'Immo.
let sw = null;
document.addEventListener('touchstart', (e) => {
  sw = null;
  if (!S.base || e.touches.length !== 1 || document.querySelector('.sheet')) return;
  if (S.tab !== 'analyse' && S.tab !== 'immo') return;
  const t = e.touches[0];
  if (t.clientX < 24 || t.clientX > innerWidth - 24) return; // bords : geste « retour » du système
  if (e.target.closest('.chart, .p3d, .card.full, .chips, .tabbar, .seg, input, select, textarea')) return;
  sw = { x: t.clientX, y: t.clientY, t: Date.now() };
}, { passive: true });
document.addEventListener('touchend', (e) => {
  if (!sw) return; const t = e.changedTouches[0]; const dx = t.clientX - sw.x, dy = t.clientY - sw.y; const dt = Date.now() - sw.t; sw = null;
  if (Math.abs(dx) < 60 || Math.abs(dx) < 1.8 * Math.abs(dy) || dt > 700) return;
  const sel = S.tab === 'analyse' ? '.tabs3 [data-sec]' : '[data-scen]';
  const btns = [...document.querySelectorAll(sel)];
  const i = btns.findIndex((b) => b.getAttribute('aria-selected') === 'true' || b.getAttribute('aria-pressed') === 'true') + (dx < 0 ? 1 : -1);
  if (i < 0 || i >= btns.length) return;
  btns[i].click();
}, { passive: true });

// Dès qu'un sélecteur ou un titre de groupe est collé en haut, un seul bandeau flouté couvre l'espace
// de la barre d'état jusqu'à lui : le texte qui défile ne se lit plus au travers.
let stickies = null; // éléments collants de la page affichée et leur position, mesurés une fois par rendu
function markStuck() {
  const main = $('main.app'); if (!main) return;
  const y = getY(); const wide = WIDE(); let h = 0;
  if (stickies?.main !== main) stickies = { main, l: [...main.querySelectorAll('.chips, .sticky, .scen, .group-h')].map((el) => ({ el, cs: getComputedStyle(el), gh: el.classList.contains('group-h') })).filter((x) => x.cs.position === 'sticky').map((x) => ({ ...x, top: parseFloat(x.cs.top) || 0 })) };
  const on = stickies.l.map(({ el, top }) => { const r = el.getBoundingClientRect(); return y > 0 && r.top <= top + 0.5 && r.bottom > top ? r.bottom : 0; });
  stickies.l.forEach(({ el, gh }, i) => {
    if (gh) el.classList.toggle('stuck', !!on[i]); // iPad et ordinateur : fond plein, limité à sa colonne
    if (on[i] && !(wide && gh)) h = Math.max(h, on[i] + 4);
  });
  // Classes posées sur les deux bandeaux eux-mêmes : les poser sur la page entière la faisait recalculer en plein défilement.
  const bar = document.getElementById('chrome'); const band = document.getElementById('band');
  bar.classList.toggle('scrolled', y > 8 && !h); bar.classList.toggle('banded', h > 0); band.classList.toggle('on', h > 0);
  const px = Math.round(h) + 'px'; if (h && band.style.getPropertyValue('--band-h') !== px) band.style.setProperty('--band-h', px);
}
let stuckTick = 0;
document.addEventListener('scroll', () => { if (!stuckTick) stuckTick = requestAnimationFrame(() => { stuckTick = 0; markStuck(); }); }, { passive: true, capture: true });
