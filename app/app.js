import * as E from './engine.js?v=31';
import * as V from './vault.js?v=31';

// ============ Formats ============
// Espace insécable pleine largeur : l'espace fine d'Intl (U+202F) rend « 17 000 » presque collé sur iPhone.
const NBSP = '\u00a0';
const wide = (t) => t.replace(/[\u202f\u00a0]/g, NBSP);
const nf = (d) => { const f = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }); return { format: (x) => wide(f.format(x)) }; };
const NFc = {}; const NF = new Proxy({}, { get: (_, d) => (NFc[d] ||= nf(Number(d))) });
const eur = (x, d = 2) => (x == null || isNaN(x) ? '—' : S.hide ? `••••${NBSP}€` : `${NF[d].format(d === 0 ? Math.round(x) : x).replace('-', '−')}${NBSP}€`);
const seur = (x, d = 2) => (x == null ? '—' : (x > 0 ? '+' : x < 0 ? '' : '') + eur(x, d));
const pct = (x, d = 1) => (x == null || !isFinite(x) ? '—' : `${NF[d].format(x * 100).replace('-', '−')}${NBSP}%`);
const spct = (x, d = 1) => (x == null || !isFinite(x) ? '—' : (x > 0 ? '+' : '') + pct(x, d));
const cls = (x) => (x == null ? '' : x > 0.004 ? 'pos' : x < -0.004 ? 'neg' : '');
const qty = (x) => wide(new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 6 }).format(x));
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
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
  home: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M11.3 3.3a1 1 0 0 1 1.4 0l8 7.4c.6.6.2 1.6-.7 1.6H19v7.2c0 .8-.6 1.5-1.4 1.5H15v-5.5h-6V21H6.4C5.6 21 5 20.3 5 19.5v-7.2H4c-.9 0-1.3-1-.7-1.6z"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="4.5" cy="6" r="1.7"/><circle cx="4.5" cy="12" r="1.7"/><circle cx="4.5" cy="18" r="1.7"/><rect x="8.5" y="4.8" width="13" height="2.4" rx="1.2"/><rect x="8.5" y="10.8" width="13" height="2.4" rx="1.2"/><rect x="8.5" y="16.8" width="13" height="2.4" rx="1.2"/></svg>',
  chart: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="3.5" y="12" width="4" height="9" rx="1.5"/><rect x="10" y="4" width="4" height="17" rx="1.5"/><rect x="16.5" y="9" width="4" height="12" rx="1.5"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/></svg>',
  build: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 2.5h12A1.5 1.5 0 0 1 19.5 4v17.5H14V18h-4v3.5H4.5V4A1.5 1.5 0 0 1 6 2.5zM8 6v2h2.5V6zm5.5 0v2H16V6zM8 10v2h2.5v-2zm5.5 0v2H16v-2zM8 14v2h2.5v-2zm5.5 0v2H16v-2z"/></svg>',
};

// ============ État ============
// Choix de Dylan (16/12/2026) : ouverture directe 7 jours par défaut.
const APP_V = new URL(import.meta.url).searchParams.get('v') || '?';
const TRUST = { off: 0, '30m': 30 * 60e3, '7j': 7 * 864e5 };
const LS = { trust: 'pb.trust', theme: 'pb.theme', mode: 'pb.mode', passkey: 'pb.passkey', cache: 'pb.vault', pending: 'pb.vault.pending', local: 'pb.local', scen: 'pb.scenario' };
const S = {
  vault: null, dek: null, dekRaw: null, base: null, local: { events: [], overrides: {}, added: [], removed: [] }, prices: null, history: null,
  hide: localStorage.getItem('pb.hide') === '1', tcgMode: localStorage.getItem('pb.tcgMode') || 'value', tcg: null, tab: 'apercu', mode: localStorage.getItem(LS.mode) || null, filters: new Set(), period: '1A', analyse: 'stats', scenario: localStorage.getItem(LS.scen) || 'reference',
  scroll: { apercu: 0, positions: 0, analyse: { stats: 0, dividendes: 0, projections: 0 }, immo: 0 }, demo: false,
};
const $ = (sel, el = document) => el.querySelector(sel);
const app = () => $('#app');

// ============ Thème ============
function applyTheme() {
  const t = localStorage.getItem(LS.theme) || 'auto';
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('meta[name="theme-color"]')?.setAttribute('content', dark ? '#171513' : '#f2f1f8');
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
applyTheme();

// ============ Données ============
function merged() {
  const b = S.base; const L = S.local;
  const positions = b.positions.filter((p) => !L.removed.includes(p.id)).map((p) => ({ ...p, ...(L.overrides[p.id] || {}) })).concat(L.added);
  return { ...b, positions, events: [...(b.events || []), ...L.events] };
}

function priceAtFactory(history) {
  if (!history?.dates) return null;
  return (id, day) => {
    const s = history.series?.[id]; if (!s) return null;
    let i = history.dates.length - 1; while (i >= 0 && history.dates[i] > day) i--;
    while (i >= 0 && s[i] == null) i--;
    return i >= 0 ? { price: s[i], date: history.dates[i] } : null;
  };
}

let C = null; // résultats calculés
function compute() {
  const data = merged();
  const now = new Date();
  const asOf = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const priced = { ...data, positions: E.applyPrices(data.positions, S.prices?.quotes) };
  const flows = E.applyFlows(priced, asOf, priceAtFactory(S.history));
  const fin = E.computeFinancial(priced, flows.positions, flows.cash);
  const alloc = E.computeAllocation(priced, fin, E.pocketFlows(priced));
  const immoAsOf = asOf;
  // Estimation du bien : ventes réelles + annonces comparables, calée sur l'estimation du coffre (sans données de marché : inchangée).
  const market = data.immo && S.dvf ? E.marketEstimate(data.immo, S.dvf, S.ann, E.ymd(now)) : null;
  if (market?.ok) priced.immo = E.applyMarket(data.immo, market);
  const immo = data.immo ? E.computeImmo(priced, immoAsOf, S.scenario === 'requis' ? 'reference' : S.scenario) : null;
  const wealth = immo ? E.computeWealth(fin, immo) : { before: fin.total.value, net: fin.total.net };
  const tcg = S.tcg ? (() => { const t = S.tcg; const byPaid = S.tcgMode === 'paid'; return { ...t, byPaid, counted: byPaid ? t.paid : t.value, pv: E.r2(t.value - t.paid), pvPct: t.paid ? (t.value - t.paid) / t.paid : null }; })() : null;
  C = { data: priced, flows, fin, alloc, immo, wealth, asOf, tcg };
  if (!S.mode) S.mode = data.settings?.defaultMode === 'avant' ? 'avant' : 'net';
  return C;
}
const NET = () => S.mode === 'net';

// ============ Rendu général ============
// Appli de l'écran d'accueil : la page ne défile pas, seul #scroller défile (comme le TCG dashboard).
// Sinon iOS 26 peut laisser la barre d'onglets en plein milieu de l'écran après un défilement.
const PWA = () => document.documentElement.classList.contains('pwa');
const SC = () => (PWA() ? document.getElementById('scroller') : null);
const getY = () => (SC() ? SC().scrollTop : window.scrollY);
const setY = (y, smooth) => { const sc = SC(); const o = { top: y, behavior: smooth ? 'smooth' : 'instant' }; if (sc) sc.scrollTo(o); else window.scrollTo(o); };
const byY = (d) => setY(getY() + d);
function render() {
  compute();
  const y = getY();
  const view = { apercu: vApercu, positions: vPositions, analyse: vAnalyse, immo: vImmo }[S.tab]();
  const before = knobRects();
  if (PWA()) {
    if (!SC()) app().innerHTML = '<div id="scroller"></div><div id="chrome"></div>';
    SC().innerHTML = `<main class="app">${view}</main>`;
    document.getElementById('chrome').innerHTML = `${segmented()}${tabbar()}`;
  } else app().innerHTML = `<main class="app">${view}</main>${segmented()}${tabbar()}`;
  bind();
  setY(y);
  placeKnobs();
  glide(before);
}
// Re-rendu sans bouger : la carte au milieu de l'écran (graphique…) reste exactement à la même place,
// même si des cartes apparaissent ou disparaissent au-dessus. Les volets ouverts le restent.
function rerenderKeep() {
  const mid = innerHeight * 0.45;
  const seen = [...app().querySelectorAll('section.card[id]')].map((el) => { const r = el.getBoundingClientRect(); return { id: el.id, top: r.top, vis: r.bottom > 0 && r.top < innerHeight, d: r.top <= mid && r.bottom >= mid ? 0 : Math.min(Math.abs(r.top - mid), Math.abs(r.bottom - mid)) }; })
    .filter((x) => x.vis).sort((a, b) => a.d - b.d);
  const opened = [...app().querySelectorAll('.open[id]')].map((x) => x.id);
  render();
  for (const id of opened) { const c = document.getElementById(id); if (c) { c.classList.add('open'); c.querySelector(':scope > .fold')?.classList.add('open'); c.querySelector(':scope > [data-fold]')?.setAttribute('aria-expanded', 'true'); } }
  const a = seen.find((x) => document.getElementById(x.id));
  if (a) byY(document.getElementById(a.id).getBoundingClientRect().top - a.top);
}

function freshness() {
  const m = C.data.meta || {};
  const pd = S.prices?.updated || m.pricesAsOf;
  // Seule la date des cours compte ici (les quantités suivent les versements automatiquement) ; un toucher actualise.
  return `<button class="fresh${S.refreshing ? ' busy' : ''}" data-act="refresh" aria-label="Actualiser les cours">${pd ? `Cours du ${dTime(pd)}` : 'Cours'}<span class="fresh-i" aria-hidden="true">${ICON.refresh}</span></button>`;
}
const modeNote = () => `<div class="mode-note" id="modeNote">${NET() ? 'Montants nets estimés' : 'Montants avant déductions'}</div>`;
function header(title, sub = freshness()) {
  return `<div class="head"><div><h1>${title}</h1><div class="sub">${sub}</div></div><div class="head-btns"><button class="roundbtn" data-act="hide" aria-label="${S.hide ? 'Afficher les montants' : 'Masquer les montants'}" aria-pressed="${!!S.hide}">${S.hide ? ICON.eyeOff : ICON.eye}</button><button class="roundbtn" data-act="settings" aria-label="Paramètres">${ICON.gear}</button></div></div>${modeNote()}`;
}
function segmented() {
  return `<div class="seg" id="seg" role="group" aria-label="Mode d'affichage"><span class="knob"></span>
    <button data-mode="net" aria-pressed="${NET()}">Net estimé</button><button data-mode="avant" aria-pressed="${!NET()}">Avant déductions</button></div>`;
}
function tabbar() {
  const t = [['apercu', 'Aperçu', ICON.home], ['positions', 'Positions', ICON.list], ['analyse', 'Analyse', ICON.chart], ['immo', 'Immo', ICON.build]];
  return `<div class="tabbar"><nav aria-label="Navigation"><span class="tab-lens" aria-hidden="true"></span>${t.map(([k, l, i]) => `<button data-tab="${k}" ${S.tab === k ? 'aria-current="page"' : ''}>${i}<span>${l}</span></button>`).join('')}</nav></div>`;
}
function placeKnobs() {
  const nav = $('.tabbar nav'); if (nav) { const on = nav.querySelector('[aria-current]'); const l = nav.querySelector('.tab-lens'); if (on && l) { l.style.left = on.offsetLeft + 'px'; l.style.top = on.offsetTop + 'px'; l.style.width = on.offsetWidth + 'px'; l.style.height = on.offsetHeight + 'px'; } }
  const seg = $('#seg'); if (seg) { const on = seg.querySelector('[aria-pressed="true"]'); const k = seg.querySelector('.knob'); k.style.left = on.offsetLeft + 'px'; k.style.width = on.offsetWidth + 'px'; }
  const th = $('.scen .three'); if (th) { const on = th.querySelector('[aria-pressed="true"]'); const k = th.querySelector('.sknob'); if (k) { k.style.display = on ? 'block' : 'none'; if (on) { k.style.left = on.offsetLeft + 'px'; k.style.width = on.offsetWidth + 'px'; } } }
  const t3 = $('.tabs3'); if (t3) { const on = t3.querySelector('[aria-selected="true"]'); const ul = t3.querySelector('.ul'); const w = on.querySelector('span').offsetWidth; ul.style.left = on.offsetLeft + (on.offsetWidth - w) / 2 + 'px'; ul.style.width = w + 'px'; }
}

// Indicateurs qui glissent d'un choix à l'autre (barre du bas, Net/Avant, sections d'Analyse, scénarios Immo).
const KNOBS = { lens: '.tabbar .tab-lens', knob: '#seg .knob', ul: '.tabs3 .ul', scen: '.scen .three .sknob' };
function knobRects() {
  const r = {}; for (const [k, q] of Object.entries(KNOBS)) { const el = document.querySelector(q); if (el && el.offsetWidth) r[k] = { x: el.offsetLeft, w: el.offsetWidth }; }
  return r;
}
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function glide(prev) {
  if (reduced()) return;
  for (const [k, q] of Object.entries(KNOBS)) {
    const el = document.querySelector(q); const a = prev[k]; if (!el || !a || !el.animate) continue;
    const b = { x: el.offsetLeft, w: el.offsetWidth }; if (Math.abs(a.x - b.x) < 1 && Math.abs(a.w - b.w) < 1) continue;
    if (k === 'lens') {
      // Pastille « goutte » : le bord avant part en premier, l'arrière suit, léger rebond à l'arrivée.
      const right = b.x > a.x, mix = (u, v, t) => u + (v - u) * t;
      const L0 = a.x, R0 = a.x + a.w, L1 = b.x, R1 = b.x + b.w, lead = 0.82, lag = 0.28;
      const l = right ? mix(L0, L1, lag) : mix(L0, L1, lead), rr = right ? mix(R0, R1, lead) : mix(R0, R1, lag);
      const f = (x, w, sy, o) => ({ left: x + 'px', width: w + 'px', transform: `scaleY(${sy})`, offset: o });
      el.classList.add('moving');
      const an = el.animate([f(L0, a.w, 1, 0), f(l, rr - l, 0.86, 0.42), f(L1 - (right ? -3 : 3), b.w, 1.04, 0.78), f(L1, b.w, 1, 1)], { duration: 520, easing: 'cubic-bezier(.33,0,.2,1)' });
      an.onfinish = an.oncancel = () => el.classList.remove('moving');
    } else {
      el.animate([{ left: a.x + 'px', width: a.w + 'px' }, { left: b.x + 'px', width: b.w + 'px' }], { duration: 260, easing: 'cubic-bezier(.25,.1,.25,1)' }); // glissement simple, sans halo
    }
  }
}

// ============ Aperçu ============
const sel = (k) => S.filters.size === 0 || S.filters.has(k);
const LABELS = { bourse: 'Bourse', crypto: 'Crypto', immo: 'Immobilier', tcg: 'TCG' };
const CHIP = { bourse: 'Bourse', crypto: 'Crypto', immo: 'Immo', tcg: 'TCG' };
const POCKETS = ['bourse', 'crypto', 'immo', 'tcg'];
function vApercu() {
  const { fin, immo } = C;
  const showB = sel('bourse'); const showC = sel('crypto'); const showI = sel('immo') && immo; const tcg = C.tcg; const showT = sel('tcg') && tcg;
  const finPart = (showB ? (NET() ? fin.bourse.net : fin.bourse.value) : 0) + (showC ? (NET() ? fin.crypto.net : fin.crypto.value) : 0);
  const immoPart = showI ? (NET() ? immo.today.netWithAgency : immo.today.beforeFees) : 0;
  const tcgPart = showT ? tcg.counted : 0;
  const total = E.r2(finPart + immoPart + tcgPart);
  const td = showT ? tcgDelta(1) : null;
  const finDay = (showB || showC) && S.prices?.quotes && Object.values(S.prices.quotes).some((q) => q.prev);
  const dayBase = (finDay ? (showB ? fin.bourse.day : 0) + (showC ? fin.crypto.day : 0) : 0) + (td ? td.dv : 0);
  const hasDay = finDay || !!td;
  const scope = S.filters.size === 0 ? 'Patrimoine' : [...S.filters].map((k) => LABELS[k]).join(' + ');
  const heroLabel = `${scope} ${NET() ? 'net estimé' : 'avant déductions'}`;
  const dayPrevTotal = total - dayBase;
  const chips = ['bourse', 'crypto', 'immo', ...(tcg ? ['tcg'] : [])].map((k) => `<button class="chip ${S.filters.has(k) ? 'on' : ''}" data-chip="${k}" data-k="${k}" aria-pressed="${S.filters.has(k)}"><span><i class="dot d-${k}"></i>${CHIP[k]}<i class="x" aria-hidden="true">×</i></span></button>`).join('');
  return `${header('Aperçu')}
  <div class="chips" role="group" aria-label="Filtres">${chips}</div>
  <section class="card" id="cHero" aria-label="${heroLabel}">
    <div class="label">${heroLabel}</div>
    <div class="big num" style="margin-top:6px">${bigEur(total)}</div>
    <div class="small" style="margin-top:8px">${hasDay ? `<span class="${cls(dayBase)} num">${seur(dayBase)} · ${spct(dayPrevTotal ? dayBase / dayPrevTotal : 0, 2)}</span> <span class="muted">aujourd'hui</span>${td?.dp ? `<br><span class="tiny muted">dont ${eur(td.dp, 0)} d'achats TCG</span>` : ''}` : '<span class="muted">Variation du jour disponible après la première actualisation automatique des cours.</span>'}</div>
  </section>
  ${showB || showC ? cardFinancier(showB, showC) : ''}
  ${showI ? cardImmo() : ''}
  ${showT ? cardTcg() : ''}
  ${cardChart()}
  ${showB ? cardManual() : ''}
  ${cardUpcoming(showB, showC)}`;
}

function cardFinancier(showB, showC) {
  const { fin } = C; const net = NET();
  const parts = [showB && ['bourse', 'Bourse', fin.bourse], showC && ['crypto', 'Crypto', fin.crypto]].filter(Boolean);
  const tot = parts.reduce((s, [, , f]) => s + (net ? f.net : f.value), 0);
  const pv = parts.reduce((s, [, , f]) => s + f.pv, 0); const cost = parts.reduce((s, [, , f]) => s + f.cost, 0); const tax = parts.reduce((s, [, , f]) => s + f.tax, 0);
  const unknown = parts.reduce((s, [, , f]) => s + f.unknownValue, 0);
  const pvShown = net ? pv - tax : pv;
  const bar = parts.map(([k, , f]) => `<i class="d-${k}" style="width:${((net ? f.net : f.value) / tot * 100).toFixed(2)}%"></i>`).join('');
  const legend = parts.map(([k, l, f]) => `<span><i class="dot d-${k}"></i>${l} ${pct((net ? f.net : f.value) / tot)}</span>`).join('');
  const detailRows = parts.map(([k, l, f]) => `
    <div class="row"><div class="l"><i class="dot d-${k}"></i> <b>${l}</b><div class="tiny muted">Plus-value ${f.pv != null ? `<span class="${cls(f.pv)}">${seur(f.pv)} (${spct(f.pvPct)})</span>` : '—'} · base ${eur(f.cost)}</div></div>
      <div class="r"><div class="num"><b>${eur(net ? f.net : f.value)}</b></div><div class="tiny muted">${pct((net ? f.net : f.value) / tot)}</div></div></div>`).join('');
  const taxLine = `<div class="row"><div class="l muted small">Impôt latent estimé${net ? ', déduit' : ', non déduit'}</div><div class="r num small ${net ? '' : 'muted'}">${net ? '−' : ''}${eur(tax)}</div></div>`;
  const calc = fin.envelopes.filter((e) => parts.some(([k]) => k === e.family)).map((e) => `<div class="row small"><div class="l">${esc(e.alias)} · ${e.regime === 'PEA5' ? `prélèvements sociaux ${pct(e.rate)}` : `prélèvement forfaitaire unique ${pct(e.rate)}`}<div class="tiny muted">Plus-value ${seur(e.pv)}${e.pv <= 0 ? ', en perte : aucun impôt' : ` × ${pct(e.rate)}`}${e.unknownValue ? ` · ${eur(e.unknownValue)} sans PRU exclus` : ''}</div></div><div class="r num">${eur(e.tax)}</div></div>`).join('');
  return `<section class="card" id="cFin">
    <div class="tap" data-fold="cFin" role="button" aria-expanded="false" aria-controls="cFinD">
      <div class="row" style="align-items:center"><div><div class="h2 ttl">${parts.map(([k]) => `<i class="dot d-${k}"></i>`).join('')}Financier</div><div class="tiny muted">${net ? 'Net estimé' : 'Avant déductions'}</div></div>
      <div style="display:flex;align-items:center;gap:12px"><div class="mid num">${bigEur(tot)}</div><span class="chev">${ICON.chev}</span></div></div>
      <div class="row small" style="margin-top:10px"><span class="muted">${net ? 'Plus-value nette estimée' : 'Plus-value latente'}</span><span class="num ${cls(pvShown)}"><b>${seur(pvShown)} (${spct(cost ? pvShown / cost : null)})</b></span></div>
      ${unknown > 0 ? `<div class="tiny muted" style="margin-top:2px">Base ${eur(cost)} de prix de revient connus · ${eur(unknown)} de crypto sans PRU hors calcul</div>` : ''}
      ${parts.length > 1 ? `<div class="bar" aria-hidden="true">${bar}</div><div class="legend">${legend}</div>` : ''}
    </div>
    <div class="fold" id="cFinD"><div><div class="sep"></div><div class="rows">${detailRows}${taxLine}</div>
      <div class="sub-fold" id="cCalc"><button class="detail-btn" data-fold="cCalc">Détail des calculs <span class="pm">+</span></button>
      <div class="fold"><div><div class="rows">${calc}</div><p class="hint">Hypothèse de liquidation totale. PEA de plus de 5 ans : prélèvements sociaux sur les gains (en réel, au prorata de chaque retrait). Or et crypto : prélèvement forfaitaire unique ${pct(C.data.tax.pfu)} ; crypto selon la formule globale, pas ligne par ligne. Une enveloppe en perte ne génère aucun impôt. Pourcentage de plus-value calculé sur la somme des prix de revient connus, jamais en moyenne de pourcentages. Taux vérifiés le ${dShort(C.data.tax.checked)}.</p></div></div></div>
    </div></div>
  </section>`;
}

const TCG_TYPES = [['scelle', 'Scellé', 'var(--tcg)'], ['gradees', 'Gradées', 'color-mix(in srgb, var(--tcg) 62%, var(--card))'], ['cartes', 'Cartes', 'color-mix(in srgb, var(--tcg) 36%, var(--card))'], ['onepiece', 'One Piece', 'var(--grey2)']];
function cardTcg() {
  const t = C.tcg; const w = tcgDelta(7) || (t.value7 != null ? { dv: E.r2(t.value - t.value7), dp: 0, base: t.value7 } : null);
  const cat = (k, l, sub) => { const c = t.cats?.[k]; if (!c) return ''; const pv = c.value - c.paid;
    return `<div class="row"><div class="l"><b>${l}</b><div class="tiny muted">${sub} · investi ${eur(c.paid, 0)}</div></div><div class="r"><div class="num"><b>${eur(t.byPaid ? c.paid : c.value, 0)}</b></div><div class="tiny num ${cls(pv)}">${seur(pv, 0)} (${spct(c.paid ? pv / c.paid : null)})</div></div></div>`; };
  const ty = TCG_TYPES.map(([k, l, col]) => [k, l, col, t.types?.[k] || 0]).filter((x) => x[3] > 0); const tyTot = ty.reduce((a, x) => a + x[3], 0);
  return `<section class="card" id="cTcg">
    <div class="tap" data-fold="cTcg" role="button" aria-expanded="false" aria-controls="cTcgD">
      <div class="row" style="align-items:center"><div><div class="h2 ttl"><i class="dot d-tcg"></i>TCG</div><div class="tiny muted">${t.byPaid ? 'Montant investi' : 'Valeur estimée'}</div></div>
      <div style="display:flex;align-items:center;gap:12px"><div class="mid num">${eur(t.counted, 0)}</div><span class="chev">${ICON.chev}</span></div></div>
      <div class="row small" style="margin-top:10px"><span class="muted">Plus-value latente</span><span class="num ${cls(t.pv)}"><b>${seur(t.pv, 0)} (${spct(t.pvPct)})</b></span></div>
      ${w ? `<div class="row small" style="margin-top:2px"><span class="muted">Sur 7 jours${w.dp ? `<span class="tiny"> · dont ${eur(w.dp, 0)} d'achats</span>` : ''}</span><span class="num ${cls(w.dv)}">${seur(w.dv, 0)} (${spct(w.base ? w.dv / w.base : null)})</span></div>` : ''}
    </div>
    <div class="fold" id="cTcgD"><div><div class="sep"></div>
      <div class="rows"><div class="row"><div class="l">Valeur estimée</div><div class="r num ${t.byPaid ? 'muted' : ''}">${eur(t.value, 0)}</div></div><div class="row"><div class="l">Investi</div><div class="r num ${t.byPaid ? '' : 'muted'}">${eur(t.paid, 0)}</div></div>
      ${t.cats ? `${cat('investissement', 'Investissement', 'scellé')}${cat('collection', 'Collection', 'cartes')}` : ''}</div>
      ${tyTot ? `<div class="bar" aria-hidden="true">${ty.map(([, , col, v]) => `<i style="background:${col};width:${(v / tyTot * 100).toFixed(2)}%"></i>`).join('')}</div><div class="legend" style="flex-wrap:wrap;gap:6px 14px">${ty.map(([, l, col, v]) => `<span><i class="dot" style="background:${col}"></i>${l} ${pct(v / tyTot, 0)}</span>`).join('')}</div>` : ''}
      <p class="hint">Cotes PokéItem et Cardmarket${t.portfolioUpdatedAt ? ` du ${dShort(t.portfolioUpdatedAt.slice(0, 10))}` : ''}, via ton TCG dashboard. Compté ${t.byPaid ? 'au montant investi' : 'en valeur estimée'} (Paramètres). Aucun impôt déduit : la revente d'un objet à 5 000 € ou moins est exonérée.</p>
    </div></div>
  </section>`;
}
function cardImmo() {
  const t = C.immo.today; const net = NET();
  const main = net ? t.netWithAgency : t.beforeFees;
  return `<section class="card" id="cImmoA" aria-label="Immobilier">
    <div class="label"><i class="dot d-immo"></i> Immobilier · ${net ? 'produit net de revente' : 'valeur nette avant frais de revente'}</div>
    <div class="mid num" style="margin-top:6px">${eur(main, 0)}</div>
    <div class="rows" style="margin-top:10px">
      <div class="row"><div class="l">Estimation <div class="tiny muted">au ${dShort(C.data.immo.estimateDate)}, ${C.data.immo.market ? 'ventes + annonces' : 'ventes DVF'}</div></div><div class="r num">${eur(t.estimate, 0)}</div></div>
      <div class="row"><div class="l">Dette restante</div><div class="r num">−${eur(t.crd, 0)}</div></div>
      <div class="row"><div class="l">Frais de revente ${net ? '' : '<span class="tiny muted">non déduits</span>'}</div><div class="r num ${net ? '' : 'muted'}">−${eur(t.fees.total, 0)}</div></div>
      <div class="row total"><div class="l">= ${net ? 'Produit net de revente' : 'Valeur nette avant frais'}</div><div class="r num">${eur(main, 0)}</div></div>
    </div>
  </section>`;
}

// Historique reconstitué à quantités actuelles, poche par poche (null = poche non affichée).
function seriesWealth() {
  const H = S.history; const showB = sel('bourse'); const showC = sel('crypto'); const showI = sel('immo') && !!C.immo; const showT = sel('tcg') && !!C.tcg;
  const linesOf = (crypto) => C.fin.lines.filter((l) => (l.pocket === 'crypto') === crypto);
  const cashOf = (fam) => C.fin.envelopes.filter((e) => e.family === fam).flatMap((e) => e.cash || []).reduce((s, c) => s + c.value, 0);
  const out = []; const missing = new Set();
  const sum = (parts) => Object.values(parts).reduce((s, x) => s + (x ?? 0), 0);
  const onlyT = showT && !showB && !showC && !showI;
  if (onlyT) for (const x of C.tcg.hist || []) { const tv = tcgAt(x[0]); out.push({ t: x[0], v: tv, tcg: tv, est: !!x[3], parts: { tcg: tv } }); }
  else if (H?.dates?.length) {
    H.dates.forEach((d, i) => {
      // Jour sans cours : dernier cours connu avant ; avant le tout premier cours connu, ce premier cours
      // (et non le cours actuel, qui aplatissait la courbe et donnait 0 % sur les longues périodes).
      const val = (lines) => lines.reduce((v, l) => { const s = H.series[l.id]; let p = s?.[i]; if (p == null) { let j = i; while (j >= 0 && (s?.[j] == null)) j--; if (j < 0) { j = i; while (s && j < s.length && s[j] == null) j++; } p = s && j >= 0 && j < s.length ? s[j] : l.price; if (!s) missing.add(l.name); } return v + l.qty * p; }, 0);
      const parts = { bourse: showB ? cashOf('bourse') + val(linesOf(false)) : null, crypto: showC ? cashOf('crypto') + val(linesOf(true)) : null, immo: showI ? immoAt(d) : null, tcg: showT ? tcgAt(d) : null };
      out.push({ t: d, v: sum(parts), tcg: parts.tcg, parts });
    });
  }
  // dernier point = maintenant, valeurs affichées
  const parts = { bourse: showB ? C.fin.bourse.value : null, crypto: showC ? C.fin.crypto.value : null, immo: showI ? C.immo.today.beforeFees : null, tcg: showT ? C.tcg.counted : null };
  if (out.at(-1)?.t === E.ymd(new Date())) out.pop();
  out.push({ t: E.ymd(new Date()), v: sum(parts), tcg: parts.tcg, parts });
  return { pts: out, missing: [...missing] };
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
function immoAt(day) { const k = E.monthIndex(E.parseDay(day)) - E.monthIndex(E.parseDay(C.data.immo.purchaseDate)); const p = C.immo.pts[Math.max(0, Math.min(k, C.immo.pts.length - 1))]; return C.data.immo.estimate - p.crd; }

function cardChart() {
  const { pts, missing } = seriesWealth();
  const periods = ['1M', '6M', 'YTD', '1A', '3A'];
  const now = new Date(); const from = new Date(now);
  ({ '1M': () => from.setMonth(from.getMonth() - 1), '6M': () => from.setMonth(from.getMonth() - 6), YTD: () => from.setMonth(0, 1), '1A': () => from.setFullYear(from.getFullYear() - 1), '3A': () => from.setFullYear(from.getFullYear() - 3) })[S.period]();
  const f = E.ymd(from);
  const P = pts.filter((p) => p.t >= f);
  const enough = P.length >= 3;
  const ch = enough && P[0].v ? (P.at(-1).v - P[0].v) / P[0].v : null;
  // Plusieurs filtres : une courbe par poche ; aucun ou un seul : une courbe (le total sans filtre).
  const keys = S.filters.size >= 2 ? POCKETS.filter((k) => S.filters.has(k) && P.some((p) => p.parts?.[k] != null)) : [];
  const chg = (k) => {
    if (k === 'tcg' && C.tcg?.hist?.length && !C.tcg.byPaid) { // TCG : variation hors achats de la période
      let r = null; for (const x of C.tcg.hist) { if (x[0] <= f || !r) r = x; else break; }
      return r?.[1] && r[2] != null ? (C.tcg.value - r[1] - (C.tcg.paid - r[2])) / r[1] : null;
    }
    const a = P.find((p) => p.parts?.[k]); const b = P.at(-1).parts?.[k]; return a && b != null ? (b - a.parts[k]) / a.parts[k] : null; };
  const head = keys.length ? `<div class="legend chart-legend">${keys.map((k) => `<span><i class="dot d-${k}"></i>${CHIP[k]} <b class="num ${cls(chg(k))}">${chg(k) == null ? '—' : spct(chg(k))}</b></span>`).join('')}<span class="muted">sur ${S.period}${keys.includes('tcg') && !C.tcg.byPaid ? ', TCG hors achats' : ''}</span></div>`
    : `<div class="row" style="justify-content:flex-start;gap:10px;margin-top:4px"><span class="mid num ${cls(ch)}">${spct(ch)}</span><span class="muted small">sur ${S.period}</span></div>`;
  const r2 = (x) => (x == null ? null : Math.round(x * 100) / 100);
  return `<section class="card" id="cChart"><div class="label">Évolution · ${keys.length ? 'par poche' : S.filters.size ? 'sélection' : 'patrimoine'} avant déductions</div>
    ${enough ? `${head}
    <div class="chart" id="wchart" data-keys='${JSON.stringify(keys)}' data-series='${esc(JSON.stringify(P.map((p) => [p.t, r2(p.v), p.tcg == null ? null : Math.round(p.tcg), p.est ? 1 : 0, ...keys.map((k) => r2(p.parts?.[k]))])))}'></div>` : `<p class="hint">L'historique se construit à chaque actualisation des cours (3 fois par jour de bourse). La courbe apparaît dès la première récupération d'historique.</p>`}
    <div class="flatsel" role="group" aria-label="Période">${periods.map((p) => `<button data-period="${p}" aria-pressed="${S.period === p}">${p}</button>`).join('')}</div>
    <p class="hint">Reconstruction à quantités actuelles, pas la valeur réelle passée.${sel('immo') && C.immo ? ' Immobilier à estimation constante : seul le remboursement du prêt fait bouger sa part.' : ''}${sel('tcg') && C.tcg ? ` TCG : relevés de ton TCG dashboard${C.tcg.byPaid ? ', au montant investi' : ''} (avant le premier relevé de valeur, estimée d'après tes achats au même rapport valeur/payé).` : ''}${missing.length ? ` Sans historique : ${missing.map(esc).join(', ')}.` : ''}</p></section>`;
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
function cardManual() {
  return manualPending().map(({ v, due, late, pos }) => {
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

function cardUpcoming(showB, showC) {
  const today = E.ymd(C.asOf);
  const posName = Object.fromEntries(C.data.positions.map((p) => [p.id, p.name]));
  const divs = showB ? C.data.dividends.filter((d) => d.ex >= today).sort((a, b) => a.ex.localeCompare(b.ex)).slice(0, 3) : [];
  const vers = C.data.versements.filter((v) => v.active !== false && (showB || (showC && C.fin.lines.find((l) => l.id === v.position)?.pocket === 'crypto'))).map((v) => ({ v, d: E.nextDue(v, new Date(C.asOf.getTime() - 1)) })).sort((a, b) => a.d - b.d);
  if (!divs.length && !vers.length) return '';
  const tot = vers.reduce((s, x) => s + x.v.amount, 0);
  return `<section class="card" id="cNext"><div class="h2">À venir</div>
    ${divs.length ? `<div class="row small" style="margin-top:12px"><span class="label">Dividendes bruts</span><button class="small" data-tab="analyse" data-sec="dividendes" style="font-weight:600">Tout voir ›</button></div>
    <div class="rows">${divs.map((d) => `<div class="row"><div class="l">${esc(posName[d.position])}<div class="tiny muted">Détachement le ${dShort(d.ex)} · ${d.status}</div></div><div class="r num">${eur(d.gross)}</div></div>`).join('')}</div>` : ''}
    ${vers.length ? `<div class="row small" style="margin-top:14px"><span class="label">Versements programmés</span><span class="num muted">${eur(tot)}/mois</span></div>
    <div class="rows">${vers.map(({ v, d }) => `<div class="row"><div class="l">${esc(posName[v.position])}<div class="tiny muted">Le ${dShort(d)} · ${v.mode === 'auto' ? 'automatique' : 'ordre manuel'}</div></div><div class="r num">${eur(v.amount)}</div></div>`).join('')}</div>` : ''}
  </section>`;
}

// ============ Positions ============
function vPositions() {
  const { fin } = C; const net = NET();
  const T = net ? fin.total.net : fin.total.value;
  const W = (x) => (T > 0 ? x / T : 0);
  const pocketDot = (l) => (l.pocket === 'crypto' ? 'crypto' : l.pocket === 'or' ? 'or' : l.isCash ? 'cash' : 'bourse');
  const line = (l) => {
    const v = net ? l.net : l.value;
    const pvTxt = l.isCash ? '<span class="muted">hors plus-value</span>' : l.pv == null ? '<span class="muted">PRU inconnu</span>' : `<span class="${cls(l.pv)}">${seur(l.pv)} (${spct(l.pvPct)})</span>`;
    const stale = !l.isCash && l.priceDate && (Date.now() - toD(l.priceDate.slice(0, 10)).getTime()) > 4 * 864e5;
    const q = l.isCash ? `Au ${dShort(l.date)}${l.unconfirmed ? ' · à confirmer' : ''}` : `${qty(l.qty)} × ${l.pru != null ? eur(l.pru, l.pru < 1 ? 4 : 2) : 'PRU inconnu'}${stale ? ` · cours du ${dShort(l.priceDate.slice(0, 10), false)}` : ''}`;
    return `<div class="pline" ${l.isCash ? '' : `data-edit="${l.id}"`} aria-label="${esc(l.name)}, ${eur(v)}">
      <div class="n"><i class="dot d-${pocketDot(l)}"></i><span class="nm">${esc(l.name)}</span>${l.unconfirmed ? '<span class="flag">non confirmé</span>' : ''}</div><div class="v num">${eur(v)}</div>
      <div class="q num">${q}</div><div class="p num">${pvTxt}</div>
      <div class="q num tiny" style="grid-column:1/-1">${pct(W(v))} du financier ${net ? 'net estimé' : 'avant déductions'}</div>
      <div class="gauge" aria-hidden="true"><i style="width:${Math.min(100, W(v) * 100 * 3).toFixed(1)}%"></i></div></div>`;
  };
  const group = (title, dotk, items, value, pv, extra = '') => `
    <div class="group-h"><span class="t"><i class="dot d-${dotk}"></i>${title}</span><span><span class="v num">${eur(value)}</span> <span class="small muted num">${pct(W(value))}</span></span></div>
    ${extra}${items.map(line).join('')}`;
  const pea = fin.envelopes.find((e) => e.regime === 'PEA5'); const cto = fin.envelopes.filter((e) => e.regime === 'PFU'); const cr = fin.envelopes.find((e) => e.family === 'crypto');
  const sortV = (a, b) => (net ? b.net - a.net : b.value - a.value);
  const stamp = (lines) => { const ds = lines.filter((l) => l.priceDate).map((l) => l.priceDate).sort(); return ds.length ? `<div class="tiny muted" style="padding:8px 0 0">Cours au ${dShort(ds[0], false)}${ds[0] !== ds.at(-1) ? ` – ${dShort(ds.at(-1), false)}` : ''}</div>` : ''; };
  return `${header('Positions')}
  <section class="card"><div class="row" style="align-items:center"><div class="label">Financier ${net ? 'net estimé' : 'avant déductions'}</div><button class="btn" data-act="add">+ Position</button></div>
    <div class="big num">${bigEur(T)}</div>
    <div class="small" style="margin-top:6px">${net ? 'Plus-value nette' : 'Plus-value latente'} <b class="num ${cls(net ? fin.total.pvNet : fin.total.pv)}">${seur(net ? fin.total.pvNet : fin.total.pv)} (${spct(net ? fin.total.pvNetPct : fin.total.pvPct)})</b></div>
    <p class="hint">${plural(fin.lines.length, 'ligne')} et ${plural(fin.cashLines.length, "ligne")} d'espèces. ${net ? `Impôt latent de ${eur(fin.total.tax)} déduit par enveloppe, chaque ligne à sa part nette.` : `Impôt latent de ${eur(fin.total.tax)} non déduit.`}</p></section>
  <section class="card">
    ${pea ? group('Bourse · PEA', 'bourse', [...pea.lines].sort(sortV).concat(pea.cash), net ? pea.net : pea.value, pea.pv, stamp(pea.lines)) : ''}
    ${cto.map((e) => group(`Bourse · ${esc(e.alias)}`, 'or', e.lines.concat(e.cash), net ? e.net : e.value, e.pv, stamp(e.lines))).join('')}
    <div class="sumrow"><span><i class="dot d-bourse"></i> Total Bourse</span><span class="num">${eur(net ? fin.bourse.net : fin.bourse.value)}</span></div>
    ${cr ? group('Crypto', 'crypto', [...cr.lines].sort(sortV), net ? cr.net : cr.value, cr.pv, stamp(cr.lines)) : ''}
    ${cr ? `<div class="sumrow"><span><i class="dot d-crypto"></i> Total Crypto</span><span class="num">${eur(net ? fin.crypto.net : fin.crypto.value)}</span></div>` : ''}
    <div class="sumrow" style="background:var(--card2)"><span>Total Financier</span><span class="num">${eur(T)}</span></div>
    ${fin.total.unknownValue ? `<p class="hint">${plural(C.fin.lines.filter((l) => l.pv == null).length, 'ligne')} crypto sans prix de revient (${eur(fin.total.unknownValue)}) : comptées dans la valeur et les poids, exclues de la plus-value et de l'impôt. Le net crypto est donc surestimé de l'impôt inconnu sur ces lignes.</p>` : ''}
  </section>`;
}

// ============ Analyse ============
function vAnalyse() {
  const secs = [['stats', 'Stats'], ['dividendes', 'Dividendes'], ['projections', 'Projections']];
  const body = { stats: aStats, dividendes: aDividendes, projections: aProjections }[S.analyse]();
  return `${header('Analyse')}<div class="sticky" style="margin-top:6px"><div class="tabs3" role="tablist">${secs.map(([k, l]) => `<button role="tab" data-sec="${k}" aria-selected="${S.analyse === k}"><span>${l}</span></button>`).join('')}<i class="ul"></i></div></div><div class="fade">${body}</div>`;
}
const pocketColor = (pk) => (pk.family === 'crypto' ? 'var(--crypto)' : pk.family === 'or' ? 'var(--or)' : pk.id === 'especes' ? 'var(--grey2)' : 'var(--bourse)');
const pocketShade = (pk, i) => (pk.family === 'bourse' && pk.id !== 'especes' ? `color-mix(in srgb, var(--bourse) ${100 - i * 9}%, var(--card))` : pocketColor(pk));
function aStats() {
  const { alloc, fin } = C;
  const n = alloc.out.length; const tot = alloc.pockets.length; const w = alloc.worst;
  const verdict = n === 0 ? 'Toutes les poches dans leur fourchette' : `${n} poche${n > 1 ? 's' : ''} hors fourchette cible sur ${tot}`;
  const maxScale = Math.max(30, ...alloc.pockets.map((p) => Math.max(p.w * 100, p.max))) * 1.05;
  const bars = alloc.pockets.map((p, i) => `<div class="alloc"><div class="row"><span><b>${esc(p.label)}</b> <span class="num">${pct(p.w)}</span> <span class="muted small">cible ${p.min}–${p.max}${NBSP}%</span></span><span class="num small ${p.status === 'ok' ? 'muted' : ''}"><b>${seur(p.gap, 0)}</b></span></div>
    <div class="track"><i class="band" style="left:${p.min / maxScale * 100}%;width:${(p.max - p.min) / maxScale * 100}%"></i><i class="fill" style="width:${p.w * 100 / maxScale * 100}%;background:${pocketShade(p, i)}"></i></div>
    ${p.status !== 'ok' ? `<div class="tiny muted" style="margin-top:4px">${p.status === 'sous' ? 'Sous' : 'Au-dessus de'} la fourchette · ${p.monthsBack ? `retour estimé en ${p.monthsBack} mois avec les versements actuels, cours constants` : p.flow ? 'retour hors horizon avec les versements actuels' : 'aucun versement programmé sur cette poche'}</div>` : ''}</div>`).join('');
  const env = fin.envelopes.map((e) => `<div class="row"><div class="l">${esc(e.alias)}<div class="tiny muted">${e.regime === 'PEA5' ? 'PEA de plus de 5 ans' : e.regime === 'CRYPTO' ? 'Actifs numériques' : 'Compte-titres'}</div></div><div class="r num">${eur(NET() ? e.net : e.value)}<div class="tiny ${cls(e.pv)}">${seur(e.pv)}</div></div></div>`).join('');
  const ranked = fin.lines.filter((l) => l.pv != null).sort((a, b) => b.pv - a.pv);
  const topflop = (ls) => ls.map((l) => `<div class="row small"><span>${esc(l.name)}</span><span class="num ${cls(l.pv)}">${seur(l.pv)} (${spct(l.pvPct)})</span></div>`).join('');
  return `<section class="card"><div class="label">Verdict d'allocation</div><div class="h2" style="font-size:26px;margin-top:6px">${verdict}</div>
    ${w ? `<p class="hint" style="font-size:15px">Plus grand écart : ${esc(w.label)} à ${pct(w.w)} pour une cible de ${w.min}–${w.max}${NBSP}% (${seur(w.gap, 0)} par rapport au centre de la cible).</p>` : ''}</section>
    ${cardAdvice()}
    <section class="card"><div class="h2">Allocation par poche</div><p class="hint" style="margin-top:4px">Poids sur l'encours financier avant déductions. Bande claire : fourchette cible. Montant : écart au centre de la cible.</p>${bars}</section>
    <section class="card"><div class="h2">Par enveloppe</div><div class="rows" style="margin-top:8px">${env}</div></section>
    <section class="card"><div class="h2">Meilleures et pires lignes</div><div class="lines" style="margin-top:8px">${topflop(ranked.slice(0, 3))}<div class="sep"></div>${topflop(ranked.slice(-3).reverse())}</div><p class="hint">Plus-value latente en euros, hors dividendes.</p></section>`;
}
function cardAdvice() {
  const adv = C.data.advice || [];
  const vs = C.data.versements.filter((v) => v.active !== false);
  const posName = Object.fromEntries(C.data.positions.map((p) => [p.id, p.name]));
  // Recommandation calculée : où orienter le prochain versement pour se rapprocher de la cible.
  const under = C.alloc.pockets.filter((p) => p.status === 'sous').sort((a, b) => a.gap - b.gap);
  const over = C.alloc.pockets.filter((p) => p.status === 'sur');
  const auto = [];
  if (under.length) auto.push(`Priorité des versements : ${under.map((p) => `${p.label} (${seur(p.gap, 0)})`).join(', ')}.`);
  if (over.length) auto.push(`Ne pas renforcer : ${over.map((p) => p.label).join(', ')}, au-dessus de la fourchette.`);
  return `<section class="card"><div class="h2">Recommandation du mois</div>
    ${adv.map((a) => `<div class="rows" style="margin-top:10px"><div class="row" style="align-items:flex-start"><div class="l"><b>${esc(maskTxt(a.title))}</b>${a.detail ? `<div class="small muted">${esc(maskTxt(a.detail))}</div>` : ''}</div><span class="tag ${a.status === 'Retenue' ? 'strong' : ''}">${esc(a.status)}</span></div></div>
    ${a.reminder ? `<button class="detail-btn" data-act="ics" data-adv="${a.id}">Ajouter le rappel mensuel au calendrier ›</button>` : ''}`).join('<div class="sep" style="margin:6px 0"></div>')}
    ${auto.length ? `<div class="sep"></div><div class="label">Lecture automatique de l'allocation</div>${auto.map((t) => `<p class="small" style="margin:6px 0 0">${esc(t)}</p>`).join('')}` : ''}
    <p class="hint">Versements programmés : ${vs.map((v) => `${eur(v.amount, 0)} ${esc(posName[v.position])}`).join(', ')}. Conseil à challenger : il sera revu chaque trimestre avec des sources, la décision reste la tienne.</p></section>`;
}
function aDividendes() {
  const today = E.ymd(C.asOf);
  const posName = Object.fromEntries(C.data.positions.map((p) => [p.id, p.name]));
  const up = C.data.dividends.filter((d) => d.ex >= today).sort((a, b) => a.ex.localeCompare(b.ex));
  const in12 = E.ymd(E.addMonths(C.asOf, 12));
  const sum12 = up.filter((d) => d.ex <= in12).reduce((s, d) => s + d.gross, 0);
  const net12 = sum12 * (1 - C.data.tax.ps * 0); // dans le PEA : pas d'impôt tant que l'argent reste dans l'enveloppe
  const byMonth = {};
  for (const d of up) { const k = d.ex.slice(0, 7); (byMonth[k] ||= []).push(d); }
  const h = C.data.dividendsHistory;
  return `<section class="card"><div class="label">À venir sur 12 mois, bruts</div><div class="big num" style="margin-top:6px">${bigEur(sum12)}</div>
    <p class="hint">${plural(up.filter((d) => d.status === 'confirmé').length, 'confirmé')}, ${plural(up.filter((d) => d.status !== 'confirmé').length, 'estimé')} depuis l'historique des détachements, aux quantités actuelles. Encaissés dans le PEA, sans impôt tant qu'ils y restent.</p></section>
    <section class="card"><div class="h2">À venir</div>${Object.entries(byMonth).map(([k, ds]) => `<div class="label" style="margin-top:14px">${dMonth(E.parseDay(k + '-01'))}</div><div class="rows">${ds.map((d) => `<div class="row"><div class="l">${esc(posName[d.position] || d.position)}<div class="tiny muted">Détachement le ${dShort(d.ex)}${d.pay ? ` · paiement le ${dShort(d.pay)}` : ''} · ${d.status}</div></div><div class="r num">${eur(d.gross)}</div></div>`).join('')}</div>`).join('')}</section>
    <section class="card"><div class="h2">Reçus</div>${h ? `<div class="row" style="margin-top:10px"><span>${plural(h.count, 'détachement')}, ${MONTHS_L[+h.from.slice(5) - 1]} ${h.from.slice(0, 4)} – ${MONTHS_L[+h.to.slice(5) - 1]} ${h.to.slice(0, 4)}</span><b class="num">${eur(h.gross)}</b></div><p class="hint">${esc(h.note)} Les prochains dividendes encaissés s'ajouteront ici ligne par ligne.</p>` : '<p class="hint">Aucun dividende reçu enregistré.</p>'}</section>`;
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
  return `<section class="card"><div class="label">Projection à ${years} ans, versements de ${eur(monthly, 0)}/mois</div>
    <div class="chart" id="pchart" data-series='${series}' data-paid='${paid}'></div>
    <div class="legend">${rates.map((r, i) => `<span><i class="dot" style="background:var(--ink);opacity:${[0.35, 0.65, 1][i]}"></i>${pct(r, 0)}/an</span>`).join('')}<span><i class="dot d-cash"></i>Argent versé</span></div></section>
    <section class="card"><div class="h2">Capital projeté</div><div class="rows" style="margin-top:8px">
    <div class="ptab tiny muted"><span>Horizon</span>${rates.map((r) => `<span>${pct(r, 0)}/an</span>`).join('')}</div>
    ${hs.map((y) => `<div class="ptab small"><b>${y} ans</b>${P.map((p) => `<span class="num">${eur(p[y].v, 0)}</span>`).join('')}<span class="vers tiny muted">dont ${eur(P[0][y].paid, 0)} versés</span></div>`).join('')}</div>
    <p class="hint">Départ : financier ${NET() ? 'net estimé' : 'avant déductions'} de ${eur(start)}. Intérêts composés mensuels, versements programmés constants, avant impôt et inflation. Une projection n'est pas une prévision.</p></section>`;
}

// ============ Immo ============
function vImmo() {
  const I = C.immo; const im = C.data.immo; const t = I.today; const net = NET();
  const req = S.scenario === 'requis';
  const sc = C.data.assumptions.scenarios;
  const paidPct = I.paidOnPriceShare;
  const yearsReq = I.endDate.getUTCFullYear();
  const cross = I.crossing;
  const crossDate = cross ? E.addMonths(E.parseDay(im.purchaseDate), cross.k) : null;
  const ahead = t.ownerVsRenter >= 0;
  return `${header('Immo', `${esc(im.type)} · ${esc(im.commune)} · ${NF[0].format(Math.round(im.surface))}${NBSP}m² · données au ${dShort(im.estimateDate)}`)}
  <section class="card"><div class="label"><i class="dot d-immo"></i> ${esc(im.alias)}</div>
    <div style="margin-top:6px"><span class="big num">${pct(paidPct)}</span> <span class="h2" style="font-weight:600">du prix d'achat déjà payé</span></div>
    <p class="hint" style="font-size:14px">Apport sur le prix ${eur(im.apportOnPrice, 0)} + capital remboursé ${eur(I.loan.capitalPaid, 0)} = <b class="num">${eur(I.paidOnPrice, 0)}</b> sur ${eur(im.price, 0)}. Hors frais d'achat (${eur(im.acquisitionFees, 0)}) et hors intérêts.</p>
    <div class="bar" style="height:10px"><i class="d-immo" style="width:${(paidPct * 100).toFixed(2)}%"></i></div>
    <div class="legend"><span><i class="dot d-immo"></i>Financé ${eur(I.paidOnPrice, 0)}</span><span>Dette restante ${eur(t.crd, 0)}</span></div>
    <div class="sep"></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
      <div><div class="label">Valeur estimée</div><div class="mid num" style="font-size:22px;margin-top:4px">${eur(im.estimate, 0)}</div><div class="tiny muted">Fourchette ${eur(im.estimateLow, 0)} – ${eur(im.estimateHigh, 0)} · ${im.market ? 'ventes + annonces' : 'ventes DVF'}</div></div>
      <div><div class="label">${net ? 'Produit net si revente aujourd\'hui' : 'Valeur nette avant frais'}</div><div class="mid num ${cls(net ? t.netWithAgency : t.beforeFees)}" style="font-size:22px;margin-top:4px">${eur(net ? t.netWithAgency : t.beforeFees, 0)}</div><div class="tiny muted">${net ? 'Après dette et frais de revente, avec agence' : 'Estimation moins dette, frais non déduits'}</div></div>
    </div></section>

  <div class="scen" id="scen"><div class="label">Prévisions de prix</div>
    <div class="three" role="group"><span class="sknob" aria-hidden="true"></span>${Object.entries(sc).map(([k, s]) => `<button data-scen="${k}" aria-pressed="${S.scenario === k}">${s.label}</button>`).join('')}</div>
    <button class="req" data-scen="requis" aria-pressed="${req}"><span>Prix requis à 25 ans<span class="nb">pas une prévision</span></span><span class="num">${eur(I.required, 0)}</span></button>
    <div class="hyp">${req ? `Pour que le bilan complet tombe à zéro en ${dMonth(I.endDate)}, à la fin du prêt, il faudrait vendre ${eur(I.required, 0)}, soit une hausse de ${pct(I.requiredRate, 1)} par an depuis l'estimation actuelle.` : `${sc[S.scenario].label} : ${esc(sc[S.scenario].text)}`}</div></div>

  <section class="card"><div class="h2">Propriétaire ou locataire</div>
    <div class="label" style="margin-top:10px">Aujourd'hui, à budget égal depuis l'achat</div>
    <div class="mid num ${cls(t.ownerVsRenter)}" style="margin-top:4px">${seur(t.ownerVsRenter, 0)}</div>
    <p class="small" style="margin:6px 0 0">${ahead ? 'La propriété est devant la location.' : `La location est devant de ${eur(-t.ownerVsRenter, 0)}.`} ${cross && !req ? (ahead ? '' : `En ${sc[S.scenario].label}, la propriété passe devant en ${dMonth(crossDate)}, après ${Math.floor(cross.k / 12)} ans et ${cross.k % 12} mois de possession.`) : req ? '' : `En ${sc[S.scenario].label}, la propriété ne passe pas devant avant la fin du prêt.`}</p>
    <div class="chart" id="ichart"></div>
    <p class="hint">Le locataire place l'apport (${eur(im.apport, 0)}) puis chaque mois la différence entre le coût complet du propriétaire et un loyer de ${eur(im.rent, 0)} hors charges, à ${pct(C.data.assumptions.renterReturn, 0)} par an. Patrimoine du propriétaire : produit net de revente avec agence. Loyer, charges et taxe foncière indexés à ${pct(C.data.assumptions.indexation, 0)} par an.</p></section>

  ${cardResaleToday()}
  ${cardHorizons(req)}
  ${cardLoan()}
  ${cardRental()}
  ${cardProofs()}`;
}
function cardResaleToday() {
  const t = C.immo.today; const f = t.fees;
  return `<section class="card" id="cRes"><div class="h2">Revente aujourd'hui</div>
    <div class="rows" style="margin-top:8px">
      <div class="row"><span>Prix estimé</span><span class="num">${eur(t.estimate, 0)}</span></div>
      <div class="row"><span>Dette restante</span><span class="num">−${eur(t.crd, 0)}</span></div>
      <div class="row"><span>Frais d'agence, ${pct(C.data.resale.agency, 1)}</span><span class="num">−${eur(f.agency, 0)}</span></div>
      <div class="row"><span>Diagnostics</span><span class="num">−${eur(f.diagnostics, 0)}</span></div>
      <div class="row"><span>Documents du syndic</span><span class="num">−${eur(f.syndic, 0)}</span></div>
      <div class="row"><span>Indemnités de remboursement anticipé <span class="flag">estimées</span></span><span class="num">−${eur(f.ira, 0)}</span></div>
      <div class="row"><span>Mainlevée</span><span class="num">−${eur(f.mainlevee, 0)}</span></div>
      <div class="row total"><span>Produit net avec agence</span><span class="num ${cls(t.netWithAgency)}">${eur(t.netWithAgency, 0)}</span></div>
      <div class="row total"><span>Produit net sans agence</span><span class="num ${cls(t.netWithoutAgency)}">${eur(t.netWithoutAgency, 0)}</span></div>
    </div>
    <div id="cResD"><button class="detail-btn" data-fold="cResD">Capital engagé et bilan complet <span class="pm">+</span></button><div class="fold"><div><div class="rows">
      <div class="row"><span>Capital engagé <div class="tiny muted">apport ${eur(C.data.immo.apport, 0)} + capital remboursé ${eur(C.immo.loan.capitalPaid, 0)}</div></span><span class="num">${eur(t.engaged, 0)}</span></div>
      <div class="row"><span>Écart à l'argent mis, avec agence</span><span class="num ${cls(t.gapWithAgency)}">${seur(t.gapWithAgency, 0)}</span></div>
      <div class="row"><span>Coûts irrécupérables <div class="tiny muted">intérêts ${eur(C.immo.loan.interestPaid, 0)}, assurance ${eur(C.immo.loan.insurancePaid, 0)}, charges non récupérables, taxe foncière hors ordures ménagères, entretien</div></span><span class="num">${eur(t.irrec, 0)}</span></div>
      <div class="row total"><span>Bilan complet avec agence</span><span class="num ${cls(t.bilanWithAgency)}">${seur(t.bilanWithAgency, 0)}</span></div>
      <div class="row total"><span>Bilan complet sans agence</span><span class="num ${cls(t.bilanWithoutAgency)}">${seur(t.bilanWithoutAgency, 0)}</span></div></div>
      <p class="hint">Un produit net positif inférieur à l'argent mis n'est pas un gain. Le bilan complet compare tout ce qui revient à tout ce qui est sorti ; se loger coûte de toute façon de l'argent, le repère qui compte est la comparaison à la location. Résidence principale : plus-value exonérée.</p></div></div></div></section>`;
}
function cardHorizons(req) {
  const I = C.immo; const label = req ? 'prix requis' : C.data.assumptions.scenarios[S.scenario].label.toLowerCase();
  const reqAt = (h) => (req ? E.r2(C.data.immo.estimate * Math.pow(1 + I.requiredRate, (h.k - I.kNow) / 12)) : null);
  return `<section class="card"><div class="h2">Revente selon la période</div><p class="hint" style="margin-top:4px">Années de possession depuis l'achat, scénario ${label}.</p>
    ${I.horizons.map((h, i) => {
      const id = `hz${i}`; const price = req && h.years ? reqAt(h) : h.price;
      const netSale = req && h.years ? E.r2(price - h.crd - E.resaleFees(C.data.immo, C.data.resale, price, h.crd, C.data.loan.rate / 12).total) : h.netSale;
      const gapMoney = E.r2(netSale - h.engaged);
      return `<div id="${id}" style="border-top:1px solid var(--line);padding-top:10px;margin-top:10px">
      <div class="row"><b>${h.years ? `À ${h.years} ans · ${h.date.getUTCFullYear()}` : "Aujourd'hui"}</b><button class="detail-btn" style="padding:0;min-height:32px" data-fold="${id}">Détail <span class="pm">+</span></button></div>
      <div class="row small"><span class="muted">${req && h.years ? 'Prix de vente requis' : 'Prix de vente estimé'}</span><span class="num">${eur(price, 0)}</span></div>
      <div class="row small"><span class="muted">Produit net de la revente</span><span class="num ${cls(netSale)}">${eur(netSale, 0)}</span></div>
      <div class="row small"><span class="muted">Écart à l'argent mis</span><span class="num ${cls(gapMoney)}">${seur(gapMoney, 0)}</span></div>
      <div class="fold"><div><div class="rows small" style="margin-top:6px">
        <div class="row"><span>Dette restante</span><span class="num">−${eur(h.crd, 0)}</span></div>
        <div class="row"><span>Frais de revente</span><span class="num">−${eur(h.fees.total, 0)}</span></div>
        <div class="row"><span>Capital engagé</span><span class="num">${eur(h.engaged, 0)}</span></div>
        ${!req ? `<div class="row"><span>Écart au locataire</span><span class="num ${cls(h.gapRenter)}">${seur(h.gapRenter, 0)}</span></div><div class="row"><span>Bilan complet</span><span class="num ${cls(h.bilan)}">${seur(h.bilan, 0)}</span></div>` : ''}
      </div>${gapMoney < 0 && netSale > 0 ? '<p class="hint">Produit net positif mais inférieur à l\'argent mis : ce n\'est pas un gain.</p>' : ''}</div></div></div>`;
    }).join('')}</section>`;
}
function cardLoan() {
  const L = C.immo.loan; const lo = C.data.loan;
  const nx = L.next;
  return `<section class="card"><div class="h2">Remboursement du prêt</div>
    <div style="margin-top:8px"><span class="mid num">${pct(L.paidShare)}</span> <span class="muted">du capital emprunté remboursé</span></div>
    <div class="bar"><i class="d-immo" style="width:${(L.paidShare * 100).toFixed(2)}%"></i></div>
    <div class="legend"><span>${L.nPaid} échéances payées</span><span>${L.monthsLeft} restantes</span><span>fin ${dMonth(L.end)}</span></div>
    ${nx ? `<div class="rows" style="margin-top:12px">
      <div class="row"><span><b>Mensualité totale</b><div class="tiny muted">assurance comprise · prochaine le ${dShort(nx.date)}</div></span><b class="num">${eur(lo.payment + lo.insuranceNow)}</b></div>
      <div class="row small"><span>Part prêt</span><span class="num">${eur(lo.payment)}</span></div>
      <div class="row small"><span class="muted">dont capital remboursé le mois prochain</span><span class="num">${eur(nx.capital)}</span></div>
      <div class="row small"><span class="muted">dont intérêts</span><span class="num">${eur(nx.interest)}</span></div>
      <div class="row small"><span>Part assurance</span><span class="num">${eur(lo.insuranceNow)}</span></div></div>` : ''}
    <div class="label" style="margin-top:14px">Jalons</div><div class="rows">${L.milestones.map((m) => `<div class="row small"><span>${pct(m.q, 0)} du capital remboursé</span><span class="num ${m.reached ? 'muted' : ''}">${m.reached ? 'atteint' : dMonth(m.date)}</span></div>`).join('')}</div>
    <p class="hint">Taux ${pct(lo.rate, 2)} fixe, ${lo.months} mois. Capital restant dû au ${dShort(lo.bank?.crdDate || C.data.immo.estimateDate)} : ${eur(L.crd)}. <span class="flag">à vérifier</span> ${esc(lo.unconfirmed || '')}</p></section>`;
}
function cardRental() {
  const R = C.immo.rental; const im = C.data.immo;
  return `<section class="card" id="cRent"><div class="tap row" data-fold="cRent" role="button" style="align-items:center"><div><div class="h2">Scénario locatif</div><div class="small muted">Si le bien était loué, aucune décision prise</div></div><span class="chev">${ICON.chev}</span></div>
    <div class="row" style="margin-top:10px"><span>${NET() ? 'Cash-flow mensuel après impôts' : 'Cash-flow mensuel avant impôts'}</span><b class="num ${cls(NET() ? R.cashflowAfterTax : R.cashflow)}">${seur(NET() ? R.cashflowAfterTax : R.cashflow, 0)}</b></div>
    <div class="fold"><div><div class="rows small" style="margin-top:6px">
      <div class="row"><span>Cash-flow avant impôts</span><span class="num">${seur(R.cashflow, 0)}/mois</span></div>
      <div class="row"><span>Impôt retenu (${R.taxRegime}, le moins élevé)</span><span class="num">${eur(R.taxYear, 0)}/an</span></div>
      <div class="row"><span>Cash-flow après impôts</span><span class="num">${seur(R.cashflowAfterTax, 0)}/mois</span></div>
      <div class="row"><span>Rendement brut</span><span class="num">${pct(R.grossYield)}</span></div>
      <div class="row"><span>Rendement net de charges</span><span class="num">${pct(R.netYield)}</span></div>
      <div class="row"><span>Impôt estimé, micro-foncier</span><span class="num">${eur(R.micro, 0)}/an</span></div>
      <div class="row"><span>Impôt estimé, régime réel</span><span class="num">${eur(R.reel, 0)}/an</span></div></div>
      <p class="hint">Loyer ${eur(im.rent, 0)} hors charges + ${eur(im.chargesRecoverable, 0)} de charges refacturées, vacance ${pct(im.vacancy, 0)}. Micro-foncier : abattement de 30 %. Réel : charges, taxe foncière, entretien, intérêts et assurance déduits. Tranche marginale supposée ${pct(C.data.tax.tmi, 0)} + prélèvements sociaux ${pct(C.data.tax.psFoncier, 1)} (revenus fonciers hors hausse de CSG 2026). Assurance propriétaire non occupant non comptée.</p></div></div></section>`;
}
function cardProofs() {
  const im = C.data.immo;
  return `<section class="card" id="cProof"><div class="tap row" data-fold="cProof" role="button" style="align-items:center"><div class="h2">Preuves et contexte</div><span class="chev">${ICON.chev}</span></div>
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
  const W = el.clientWidth || 340; const H = opt.h || 180; const pl = opt.pl ?? 6; const pr = 6; const pt = 10; const pb = opt.pb ?? 22;
  const xs = sets.flatMap((s) => s.pts.map((p) => p[0])); const ys = sets.flatMap((s) => s.pts.map((p) => p[1]));
  const x0 = Math.min(...xs); const x1 = Math.max(...xs); let y0 = Math.min(...ys, opt.zero ? 0 : Infinity); let y1 = Math.max(...ys);
  const pad = (y1 - y0) * 0.08 || 1; y0 -= pad; y1 += pad;
  const X = (x) => pl + (x - x0) / (x1 - x0 || 1) * (W - pl - pr); const Y = (y) => pt + (1 - (y - y0) / (y1 - y0)) * (H - pt - pb);
  const path = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('');
  let svg = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="${esc(opt.aria || 'Graphique')}">`;
  if (opt.zero && y0 < 0) svg += `<line x1="${pl}" x2="${W - pr}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--line2)"/>`;
  for (const v of opt.vlines || []) svg += `<line x1="${X(v.x)}" x2="${X(v.x)}" y1="${pt}" y2="${H - pb}" stroke="var(--grey2)" stroke-dasharray="3 4"/><text class="axis" x="${X(v.x) + 4}" y="${pt + 10}">${esc(v.label)}</text>`;
  sets.forEach((s) => { svg += `<path d="${path(s.pts)}" fill="none" stroke="${s.color}" stroke-width="${s.w || 2}" ${s.dash ? `stroke-dasharray="${s.dash}"` : ''} stroke-linejoin="round" stroke-linecap="round" opacity="${s.op ?? 1}"/>`; });
  for (const c of opt.circles || []) svg += `<circle cx="${X(c.x)}" cy="${Y(c.y)}" r="9" fill="none" stroke="var(--ink)" stroke-width="1.5"/><circle cx="${X(c.x)}" cy="${Y(c.y)}" r="3.5" fill="var(--ink)"/>${c.label ? `<text class="axis" x="${X(c.x)}" y="${Y(c.y) + 24}" text-anchor="middle">${esc(c.label)}</text>` : ''}`;
  (opt.xticks || []).forEach((t) => { svg += `<text class="axis" x="${X(t.x)}" y="${H - 5}" text-anchor="middle">${esc(t.label)}</text>`; });
  svg += `<line class="cur" x1="0" x2="0" y1="${pt}" y2="${H - pb}" stroke="var(--grey)" stroke-width="1" opacity="0"/>${sets.map((s, i) => `<circle class="cp" data-i="${i}" r="4.5" fill="${s.color}" stroke="var(--card)" stroke-width="2" opacity="0"/>`).join('')}</svg><div class="bubble"></div>`;
  el.innerHTML = svg;
  // Curseur au doigt : bulle à côté du point, jamais dessus.
  const main = sets[0].pts; const svgEl = el.querySelector('svg'); const cur = el.querySelector('.cur'); const bub = el.querySelector('.bubble'); const cps = el.querySelectorAll('.cp');
  const move = (clientX) => {
    const r = svgEl.getBoundingClientRect(); const x = (clientX - r.left) / r.width * W;
    let i = 0; let best = Infinity; main.forEach((p, j) => { const d = Math.abs(X(p[0]) - x); if (d < best) { best = d; i = j; } });
    const px = X(main[i][0]); cur.setAttribute('x1', px); cur.setAttribute('x2', px); cur.setAttribute('opacity', 1);
    sets.forEach((s, k) => { const p = s.pts[Math.min(i, s.pts.length - 1)]; cps[k].setAttribute('cx', X(p[0])); cps[k].setAttribute('cy', Y(p[1])); cps[k].setAttribute('opacity', 1); });
    bub.innerHTML = opt.bubble(i); bub.classList.add('on');
    const bw = bub.offsetWidth; const left = px / W * r.width; const side = left + 16 + bw > r.width ? left - 16 - bw : left + 16;
    bub.style.left = Math.max(0, side) + 'px'; bub.style.top = '0px';
  };
  const end = () => { cur.setAttribute('opacity', 0); cps.forEach((c) => c.setAttribute('opacity', 0)); bub.classList.remove('on'); };
  el.addEventListener('pointerdown', (e) => { move(e.clientX); el.setPointerCapture?.(e.pointerId); });
  el.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons) move(e.clientX); });
  el.addEventListener('pointerup', end); el.addEventListener('pointerleave', end); el.addEventListener('pointercancel', end);
}
function drawCharts() {
  const css = getComputedStyle(document.documentElement);
  const w = $('#wchart');
  if (w) {
    const raw = JSON.parse(w.dataset.series); const pts = raw.map(([t, v]) => [toD(t).getTime(), v]); const tcgOf = (i) => raw[i][2];
    // Graduations régulières dans le temps (les relevés ne sont pas espacés régulièrement).
    const t0 = pts[0][0]; const t1 = pts.at(-1)[0]; const long = t1 - t0 > 75 * 864e5; const n = 4;
    const ticks = Array.from({ length: n }, (_, i) => { const x = t0 + (t1 - t0) * i / (n - 1); const d = new Date(x); return { x, label: long ? `${MONTHS[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}` : `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}` }; });
    const keys = JSON.parse(w.dataset.keys || '[]');
    if (keys.length) {
      const sets = keys.map((k, j) => ({ pts: raw.map((r, i) => [pts[i][0], r[4 + j] ?? 0]), color: `var(--${k})`, w: 2.2 }));
      lineChart(w, sets, { xticks: ticks, aria: 'Évolution par poche', bubble: (i) => `<b>${dShort(new Date(pts[i][0]))}</b>${keys.map((k, j) => `<br><i class="dot d-${k}"></i> <span class="num">${eur(raw[i][4 + j] ?? 0, 0)}</span>`).join('')}<br><span class="muted">Total</span> <span class="num">${eur(pts[i][1], 0)}</span>${raw[i][3] ? '<br><span class="muted">TCG estimé d\'après tes achats</span>' : ''}` });
    } else lineChart(w, [{ pts, color: 'var(--ink)' }], { xticks: ticks, aria: 'Évolution du patrimoine', bubble: (i) => `<b>${dShort(new Date(pts[i][0]))}</b><br><span class="num">${eur(pts[i][1])}</span>${tcgOf(i) != null && tcgOf(i) !== pts[i][1] ? `<br><span class="muted">dont TCG</span> <span class="num">${eur(tcgOf(i), 0)}</span>` : ''}${raw[i][3] ? '<br><span class="muted">TCG estimé d\'après tes achats</span>' : ''}` });
  }
  const p = $('#pchart');
  if (p) {
    const S3 = JSON.parse(p.dataset.series); const paid = JSON.parse(p.dataset.paid);
    const sets = [...S3.map((s, i) => ({ pts: s, color: 'var(--ink)', op: [0.35, 0.65, 1][i] })).reverse(), { pts: paid, color: 'var(--grey2)', dash: '4 4' }];
    const rates = C.data.assumptions.projections;
    lineChart(p, sets, { h: 200, xticks: [0, 5, 10, 15, 20, 25].map((y) => ({ x: y, label: y ? `${y} ans` : 'auj.' })), aria: 'Projection du financier', bubble: (i) => `<b>${S3[0][i][0]} an${S3[0][i][0] > 1 ? 's' : ''}</b><br>${rates.map((r, k) => `${pct(r, 0)} : <span class="num">${eur(S3[k][i][1], 0)}</span>`).reverse().join('<br>')}<br><span class="muted">Versé : ${eur(paid[i][1], 0)}</span>` });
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
    lineChart(ic, [{ pts: own, color: 'var(--immo)', w: 2.4 }, { pts: ren, color: 'var(--grey)', dash: '5 5' }], {
      h: 210, zero: true, vlines: [{ x: I.kNow, label: "Aujourd'hui" }], circles: cross ? [{ x: cross.k, y: cross.owner, label: 'Point de bascule' }] : [], xticks: years, aria: 'Patrimoine propriétaire contre locataire',
      bubble: (i) => { const q = idx[i]; const d = E.addMonths(base, q.k); const o = ownerPts[i]; const price = req && q.k > I.kNow ? C.data.immo.estimate * Math.pow(1 + I.requiredRate, (q.k - I.kNow) / 12) : q.price; const bilan = o - q.engaged - q.irrec; return `<b>${MONTHS_L[d.getUTCMonth()]} ${d.getUTCFullYear()}</b><br>Propriétaire <span class="num">${eur(o, 0)}</span><br>Locataire <span class="num">${eur(q.renter, 0)}</span><br>Écart <span class="num ${cls(o - q.renter)}">${seur(o - q.renter, 0)}</span><br>Bilan complet <span class="num">${seur(bilan, 0)}</span><br><span class="muted">${req && q.k > I.kNow ? 'Prix de vente requis' : 'Prix de vente estimé'} ${eur(price, 0)}</span>`; },
    });
  }
}

// ============ Interactions ============
function bind() {
  const root = app();
  root.onclick = (e) => {
    const b = e.target.closest('[data-tab],[data-mode],[data-chip],[data-fold],[data-period],[data-sec],[data-scen],[data-act],[data-edit]');
    if (!b) return;
    if (b.dataset.tab) return goTab(b.dataset.tab, b.dataset.sec);
    if (b.dataset.mode) return setMode(b.dataset.mode);
    if (b.dataset.chip) { const k = b.dataset.chip; S.filters.has(k) ? S.filters.delete(k) : S.filters.add(k); return rerenderKeep(); }
    if (b.dataset.fold) { const c = document.getElementById(b.dataset.fold); const open = !c.classList.contains('open'); c.classList.toggle('open', open); b.setAttribute('aria-expanded', open); const f = c.querySelector(':scope > .fold'); f?.classList.toggle('open', open); return; }
    if (b.dataset.period) { S.period = b.dataset.period; return rerenderKeep(); }
    if (b.dataset.sec) { S.scroll.analyse[S.analyse] = getY(); S.analyse = b.dataset.sec; render(); const st = $('.sticky'); const top = st.offsetTop - (parseFloat(getComputedStyle(st).top) || 0); const want = S.scroll.analyse[S.analyse]; setY(Math.max(Math.min(getY(), top), want)); return; }
    if (b.dataset.scen) { S.scenario = b.dataset.scen; localStorage.setItem(LS.scen, S.scenario); return rerenderKeep(); }
    if (b.dataset.edit) return sheetPosition(b.dataset.edit);
    const a = b.dataset.act;
    if (a === 'settings') return sheetSettings();
    if (a === 'refresh') return refreshData();
    if (a === 'hide') { S.hide = !S.hide; localStorage.setItem('pb.hide', S.hide ? '1' : ''); return rerenderKeep(); }
    if (a === 'add') return sheetPosition(null);
    if (a === 'manual-done') return manualDone(b.dataset.v, b.dataset.due);
    if (a === 'ics') return downloadIcs(b.dataset.adv);
  };
  drawCharts();
}
function goTab(t, sec) {
  if (t === 'apercu' && S.tab === 'apercu') { S.filters.clear(); render(); setY(0, true); return; }
  S.scroll[S.tab === 'analyse' ? 'analyseTop' : S.tab] = getY();
  if (t === 'apercu') S.filters.clear(); // retour à l'accueil, état initial ; mode et thème conservés
  S.tab = t; if (sec) S.analyse = sec;
  render(); setY(0);
}
function setMode(m) {
  if (m === S.mode) return;
  // Verrouille la position de lecture sur l'élément visible en haut de l'écran.
  const anchor = [...document.querySelectorAll('section.card, .group-h')].find((el) => el.getBoundingClientRect().bottom > 80);
  const before = anchor?.getBoundingClientRect().top;
  const idx = anchor ? [...document.querySelectorAll('section.card, .group-h')].indexOf(anchor) : -1;
  const opened = [...document.querySelectorAll('.open[id]')].map((x) => x.id);
  S.mode = m; localStorage.setItem(LS.mode, m);
  render();
  for (const id of opened) { const c = document.getElementById(id); if (c) { c.classList.add('open'); c.querySelector(':scope > .fold')?.classList.add('open'); } }
  if (idx >= 0) { const el = document.querySelectorAll('section.card, .group-h')[idx]; if (el) byY(el.getBoundingClientRect().top - before); }
}

// ============ Feuilles ============
function sheet(html, onMount) {
  const bg = document.createElement('div'); bg.className = 'sheet-bg';
  const sh = document.createElement('div'); sh.className = 'sheet'; sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true');
  sh.innerHTML = `<div class="sheet-top"><div class="grab"></div><button class="sheet-x" aria-label="Fermer"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div><div class="sheet-body">${html}</div>`;
  document.body.append(bg, sh); document.documentElement.classList.add('noscroll');
  requestAnimationFrame(() => { bg.classList.add('on'); sh.classList.add('on'); });
  let closed = false;
  const close = () => {
    if (closed) return; closed = true; document.removeEventListener('keydown', esc);
    sh.style.transform = ''; bg.style.opacity = ''; bg.classList.remove('on'); sh.classList.remove('on');
    setTimeout(() => { bg.remove(); sh.remove(); if (!document.querySelector('.sheet')) document.documentElement.classList.remove('noscroll'); }, 280);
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
// Mini-fiche d'une vente DVF comparée : tout ce que la base publique en dit.
function saleSheet(x, im) {
  const m = im.market; const per = Math.round(x.p / x.s); const gap = per / m.dvf.ppsm - 1;
  const months = Math.max(0, Math.round((Date.now() - toD(x.d).getTime()) / 2629800000));
  const rows = [
    ['Date de la vente', dShort(x.d) + (months ? ` (il y a ${months}${NBSP}mois)` : '')],
    ['Adresse', x.a ? esc(x.a) : 'non communiquée'],
    ['Type', `Appartement${x.r ? `, ${x.r}${NBSP}pièces` : ''}`],
    ['Surface', `${NF[0].format(Math.round(x.s))}${NBSP}m²`],
    ['Prix de vente', eur(x.p, 0)],
    ['Prix au m²', `${eur(per, 0)}${NBSP}/${NBSP}m²`],
    ['Par rapport à la médiane du quartier', `${gap >= 0 ? '+' : '−'}${pct(Math.abs(gap), 0)} (médiane ${eur(m.dvf.ppsm, 0)}${NBSP}/${NBSP}m²)`],
    ['Distance de ton bien', x.m == null ? 'inconnue' : x.m < 100 ? 'moins de 100 m' : `environ ${NF[0].format(x.m)}${NBSP}m`],
    ['Taille par rapport au tien', `${x.s >= im.surface ? '+' : '−'}${NF[0].format(Math.abs(Math.round(x.s - im.surface)))}${NBSP}m²`],
  ];
  sheet(`<div class="h2" style="font-size:24px">Vente comparée</div>
    <section class="card"><div class="rows">${rows.map(([a, b]) => `<div class="row"><span>${a}</span><span class="muted" style="text-align:right;max-width:60%">${b}</span></div>`).join('')}</div>
    <p class="hint">Source : base des Demandes de valeurs foncières (DVF), actes de vente publiés par l'État. Le prix est celui de l'acte, hors frais de notaire. Cette vente pèse dans l'estimation selon sa taille, son ancienneté et sa distance.</p></section>`);
}
document.addEventListener('click', (e) => {
  const r = e.target.closest('[data-sale]'); if (!r) return;
  const im = C?.data?.immo; const x = im?.market?.dvf?.top?.[+r.dataset.sale]; if (x) saleSheet(x, im);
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
  return `<div class="rows small" style="margin-top:8px">${rows.map(([a, b]) => `<div class="row"><span>${a}</span><span class="muted" style="text-align:right;max-width:62%">${b}</span></div>`).join('')}</div>
    ${m.flag ? `<p class="hint"><span class="flag">à vérifier</span> ${esc(m.flag)}</p>` : ''}
    ${m.dvf.top?.length ? `<div class="label" style="margin-top:12px">Ventes comparées</div><div class="rows small">${m.dvf.top.map((x, i) => `<div class="row tap" data-sale="${i}" role="button"><span>${dShort(x.d)} · ${x.r ? x.r + ' p. · ' : ''}${NF[0].format(Math.round(x.s))}${NBSP}m² · ${eur(x.p, 0)}</span><span class="muted">${per(x)} ›</span></div>`).join('')}</div>` : ''}
    ${lst.length ? `<div class="label" style="margin-top:12px">Annonces comparées</div><div class="rows small">${lst.slice(0, 8).map((x) => `<div class="row"><span>${x.r ? x.r + ' p. · ' : ''}${NF[0].format(Math.round(x.s))}${NBSP}m² · ${eur(x.p, 0)}</span><span class="muted">${per(x)}${x.u && /^https:\/\//.test(x.u) ? ` · <a href="${esc(x.u)}" target="_blank" rel="noopener noreferrer" style="color:var(--ink2)">${esc(x.src || 'voir')} ›</a>` : x.src ? ` · ${esc(x.src)}` : ''}</span></div>`).join('')}</div>` : ''}
    <p class="hint">Les annonces sont des prix demandés : on les diminue de la marge de négociation moyenne avant de les mélanger, et elles ne pèsent jamais plus de la moitié. Mise à jour du ${dShort(m.date)}.</p>`;
}

function sheetSettings() {
  const t = localStorage.getItem(LS.theme) || 'auto'; const hasPk = !!localStorage.getItem(LS.passkey);
  const unc = [];
  for (const p of C.data.positions) if (p.unconfirmed) unc.push(`${p.name} : ${p.unconfirmed}`);
  for (const c of C.data.cash) if (c.unconfirmed) unc.push(`${c.name} ${eur(c.amount)} : ${c.unconfirmed}`);
  if (C.data.loan?.unconfirmed) unc.push(C.data.loan.unconfirmed);
  for (const u of C.data.immo?.unconfirmed || []) unc.push(u);
  const noQuote = S.prices?.quotes ? C.fin.lines.filter((l) => !S.prices.quotes[l.id]) : [];
  if (noQuote.length) unc.push(`Cours non actualisé automatiquement : ${noQuote.map((l) => `${l.name} (cours du ${dShort(l.priceDate.slice(0, 10))})`).join(', ')}.`);
  const unknown = C.fin.lines.filter((l) => l.pv == null);
  if (unknown.length) unc.push(`PRU inconnu pour ${plural(unknown.length, 'ligne')} crypto (${unknown.map((l) => l.symbol || l.name).join(', ')}).`);
  sheet(`<div class="h2" style="font-size:24px">Paramètres</div>
    <section class="card"><div class="label">Apparence</div><div class="flatsel" role="group">${[['auto', 'Auto'], ['light', 'Clair'], ['dark', 'Sombre']].map(([k, l]) => `<button data-theme="${k}" aria-pressed="${t === k}">${l}</button>`).join('')}</div></section>
    <section class="card"><div class="label">Collection TCG</div>${C.tcg ? `<p class="small" style="margin:8px 0 0">Comptée dans le patrimoine à :</p><div class="flatsel" role="group">${[['value', 'Valeur estimée'], ['paid', 'Montant investi']].map(([k, l]) => `<button data-tcg="${k}" aria-pressed="${S.tcgMode === k}">${l}</button>`).join('')}</div><p class="hint">Dernier relevé ${dTime(C.tcg.updated)}.</p>` : '<p class="small" style="margin:8px 0 0">Pas encore relié. Crée le lien agent dans Réglages du TCG dashboard, puis ajoute les secrets TCG_LIEN et TCG_MDP au dépôt pb : le relevé arrive au passage suivant du robot des cours.</p>'}</section>
    <section class="card"><div class="label">Sécurité</div>
      <p class="small" style="margin:8px 0">Données chiffrées sur l'appareil (AES-256). ${S.demo ? 'Mode démonstration : données fictives.' : hasPk ? 'Face ID activé sur cet appareil.' : 'Face ID non activé sur cet appareil.'}</p>
      ${S.demo ? '' : `<div class="actions">${hasPk ? '<button class="btn ghost" data-s="pk-off">Désactiver Face ID ici</button>' : '<button class="btn" data-s="pk-on">Activer Face ID</button>'}
      <button class="btn ghost" data-s="lock">Verrouiller</button></div>
      <p class="small" style="margin:16px 0 0">Ouverture directe sur cet iPhone, sans Face ID :</p>
      <div class="flatsel" role="group">${[['off', 'Non'], ['30m', '30 min'], ['7j', '7 jours']].map(([k, l]) => `<button data-trust="${k}" aria-pressed="${(localStorage.getItem(LS.trust) || '7j') === k}">${l}</button>`).join('')}</div>
      <p class="hint">Compté à partir du dernier Face ID. La clé reste enfermée dans cet iPhone, protégée par son code. « Verrouiller » l'efface.</p>
      <div class="actions" style="margin-top:12px">
      <button class="btn ghost" data-s="rotate">Changer la phrase de secours</button></div>
      <p class="hint">La phrase de secours reste dans les mots de passe Apple. Elle seule ouvre le coffre si Face ID n'est plus disponible.</p>`}</section>
    ${S.demo ? '' : `<section class="card"><div class="label">Widget iPhone</div>
      <p class="small" style="margin:8px 0">Le widget lit 3 fois par jour un résumé calculé par le robot du dépôt privé. Ce robot a besoin de la clé du coffre.</p>
      <div class="actions"><button class="btn ghost" data-s="widget-key">Copier la clé pour GitHub</button></div>
      <p class="hint">À coller une seule fois dans le dépôt privé portefeuille, secret PB_DEK. Ne la colle nulle part ailleurs : elle ouvre le coffre sans phrase ni Face ID.</p></section>`}
    <section class="card"><div class="label">Données</div>
      <p class="small" style="margin:8px 0">Cours ${S.prices?.updated ? `actualisés ${dTime(S.prices.updated)}` : 'du jeu de données initial'}. ${C.flows.applied.length ? `${C.flows.applied.length} versement(s) appliqué(s) automatiquement.` : 'Aucun versement programmé échu pour l\'instant.'}</p>
      ${S.demo ? '' : `<div class="actions"><button class="btn ghost" data-s="export">Exporter le coffre chiffré</button></div><p class="hint">Les ordres marqués effectués et les lignes modifiées sont gardés chiffrés sur cet appareil. L'export produit un nouveau coffre chiffré à déposer dans le dépôt pour les rendre permanents.</p>`}</section>
    <p class="tiny muted" style="text-align:center;margin:4px 0 0">Version ${APP_V}${window.__fit ? ` · écran ${['inner', 'lvh', 'screen', 'top', 'bottom', 'appH'].map((k) => window.__fit[k]).join('/')}` : ''}</p>
    <section class="card"><div class="label">Impôt estimé</div><p class="small" style="margin:8px 0">Prélèvements sociaux ${pct(C.data.tax.ps)} (PEA de plus de 5 ans), prélèvement forfaitaire unique ${pct(C.data.tax.pfu)} (or, crypto). Vérifiés le ${dShort(C.data.tax.checked)}.</p>${(C.data.tax.sources || []).map((s) => `<a class="small" style="display:block;margin-top:6px;color:var(--ink2)" href="${esc(s)}" target="_blank" rel="noopener">Source : ${esc(new URL(s).hostname.replace(/^www\./, ''))} ›</a>`).join('')}</section>
    ${unc.length ? `<section class="card"><div class="label">À confirmer</div>${unc.map((u) => `<p class="small" style="margin:8px 0 0">• ${esc(u)}</p>`).join('')}</section>` : ''}`,
  (sh, close) => {
    sh.onclick = async (e) => {
      const th = e.target.closest('button[data-theme]'); if (th) { localStorage.setItem(LS.theme, th.dataset.theme); applyTheme(); sh.querySelectorAll('button[data-theme]').forEach((x) => x.setAttribute('aria-pressed', x === th)); return; }
      const tr = e.target.closest('button[data-trust]');
      if (tr) { const k = tr.dataset.trust; localStorage.setItem(LS.trust, k); sh.querySelectorAll('button[data-trust]').forEach((x) => x.setAttribute('aria-pressed', x === tr)); if (k === 'off') await V.forgetTrust(); else await V.trustDevice(S.dekRaw, TRUST[k]); toast(k === 'off' ? 'Face ID demandé à chaque ouverture' : `Ouverture directe pendant ${tr.textContent}`); return; }
      const tg = e.target.closest('button[data-tcg]'); if (tg) { S.tcgMode = tg.dataset.tcg; localStorage.setItem('pb.tcgMode', S.tcgMode); sh.querySelectorAll('button[data-tcg]').forEach((x) => x.setAttribute('aria-pressed', x === tg)); render(); return; }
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
function sheetPosition(id) {
  const p = id ? C.data.positions.find((x) => x.id === id) : null;
  const pockets = C.data.pockets.filter((x) => x.id !== 'especes');
  sheet(`<div class="h2" style="font-size:24px">${p ? 'Modifier la position' : 'Nouvelle position'}</div>
    <div class="field"><label for="f-name">Nom</label><input id="f-name" value="${esc(p?.name || '')}"></div>
    <div class="field"><label for="f-acc">Compte</label><select id="f-acc">${C.data.accounts.filter((a) => a.regime !== 'RP').map((a) => `<option value="${a.id}" ${p?.account === a.id ? 'selected' : ''}>${esc(a.alias)}</option>`).join('')}</select></div>
    <div class="field"><label for="f-pk">Poche</label><select id="f-pk">${pockets.map((k) => `<option value="${k.id}" ${p?.pocket === k.id ? 'selected' : ''}>${esc(k.label)}</option>`).join('')}</select></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><div class="field"><label for="f-q">Quantité</label><input id="f-q" inputmode="decimal" value="${p ? String(p.qty).replace('.', ',') : ''}"></div>
    <div class="field"><label for="f-pru">PRU (€), vide si inconnu</label><input id="f-pru" inputmode="decimal" value="${p?.pru != null ? String(p.pru).replace('.', ',') : ''}"></div></div>
    <div class="field"><label for="f-px">Cours (€)</label><input id="f-px" inputmode="decimal" value="${p ? String(p.price).replace('.', ',') : ''}"></div>
    <div class="field"><label for="f-src">Source du cours : ticker Yahoo (ex. AIR.PA) ou identifiant CoinGecko</label><input id="f-src" value="${esc(p?.src?.yahoo || p?.src?.coingecko || '')}"></div>
    <p class="hint">Les versements programmés mettent à jour quantité et PRU tout seuls : n'utilise ceci que pour une opération hors programme.</p>
    <div class="err" id="f-err"></div>
    <button class="btn" data-s="save" style="width:100%;justify-content:center;margin-top:6px">Enregistrer</button>
    ${p ? '<button class="btn ghost danger" data-s="del" style="width:100%;margin-top:6px">Retirer la ligne</button>' : ''}`,
  (sh, close) => {
    sh.onclick = (e) => {
      const s = e.target.closest('[data-s]')?.dataset.s; if (!s) return;
      const num = (v) => (v.trim() === '' ? null : Number(v.replace(/\s/g, '').replace(',', '.')));
      if (s === 'del') { if (p) { if (S.local.added.some((x) => x.id === p.id)) S.local.added = S.local.added.filter((x) => x.id !== p.id); else S.local.removed.push(p.id); } saveLocal(); close(); render(); return; }
      const name = $('#f-name', sh).value.trim(); const q = num($('#f-q', sh).value); const pru = num($('#f-pru', sh).value); const px = num($('#f-px', sh).value); const src = $('#f-src', sh).value.trim();
      if (!name || !(q > 0) || !(px > 0) || (pru != null && !(pru > 0))) { $('#f-err', sh).textContent = 'Nom, quantité et cours positifs obligatoires. PRU vide si inconnu, jamais 0.'; return; }
      const acc = $('#f-acc', sh).value; const pocket = $('#f-pk', sh).value;
      const srcObj = src ? (/\.[A-Z]{1,3}$|^[A-Z0-9]{1,6}$/.test(src) ? { yahoo: src } : { coingecko: src }) : undefined;
      const fields = { name, account: acc, pocket, qty: q, pru, price: px, priceDate: E.ymd(new Date()), ...(srcObj ? { src: srcObj } : {}) };
      if (p && !S.local.added.some((x) => x.id === p.id)) S.local.overrides[p.id] = { ...(S.local.overrides[p.id] || {}), ...fields };
      else if (p) Object.assign(S.local.added.find((x) => x.id === p.id), fields);
      else S.local.added.push({ id: `POS-L${Date.now().toString(36)}`, type: pocket === 'crypto' ? 'Crypto' : 'Titre', ...fields });
      saveLocal(); close(); render();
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
function toast(msg) { document.querySelectorAll('.toast').forEach((x) => x.remove()); const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg; document.body.append(t); setTimeout(() => t.remove(), 2800); }

// ============ Persistance locale chiffrée ============
async function saveLocal() { if (S.demo) return; localStorage.setItem(LS.local, JSON.stringify(await V.sealJson(S.dek, S.local))); }
async function loadLocal() { const raw = localStorage.getItem(LS.local); if (!raw) return; try { S.local = { events: [], overrides: {}, added: [], removed: [], ...(await V.openJson(S.dek, JSON.parse(raw))) }; } catch { /* clé différente : on ignore */ } }
async function shareFile(obj, name) {
  const file = new File([JSON.stringify(obj)], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click();
}
async function exportVault() {
  await shareFile(await V.resealVault(S.vault, S.dek, merged()), 'vault.json');
}
// Nouvelle phrase = nouvelle clé de données : l'ancienne phrase n'ouvre plus rien de ce qui sera publié ensuite.
function sheetRotate() {
  sheet(`<div class="h2" style="font-size:24px">Changer la phrase de secours</div>
    <p class="small muted">Laisse Mots de passe Apple proposer une phrase forte et l'enregistrer. Le nouveau coffre est utilisé tout de suite sur cet appareil ; envoie le fichier produit pour qu'il remplace l'ancien en ligne.</p>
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
      const data = merged();
      const v = await V.createVault({ ...data, events: data.events }, p1);
      const res = await V.unlockWithPassphrase(v, p1);
      S.vault = v; S.dek = res.dek; S.dekRaw = res.dekRaw; S.base = res.data; S.local = { events: [], overrides: {}, added: [], removed: [] };
      localStorage.setItem(LS.pending, JSON.stringify(v)); localStorage.setItem(LS.cache, JSON.stringify(v));
      localStorage.removeItem(LS.local); localStorage.removeItem(LS.passkey);
      close(); render();
      await shareFile(v, 'vault.json');
      toast('Nouveau coffre créé. Réactive Face ID dans Paramètres.');
    };
  });
}

// ============ Démarrage ============
async function fetchJson(url) { const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) throw new Error(`${url} ${r.status}`); return r.json(); }
let rawPrices = null; let rawHistory = null; let rawTcg = null; let rawTcgHist = null; let rawDvf = null; let rawAnn = null;
async function loadPublic() {
  if (globalThis.__VAULT__) { rawPrices = globalThis.__PRICES__ || null; rawHistory = globalThis.__HISTORY__ || null; return; }
  // En parallèle : le déverrouillage n'attend plus quatre allers-retours réseau à la suite.
  const get = (u) => fetchJson(u).catch(() => null);
  [rawPrices, rawHistory, rawTcg, rawTcgHist, rawDvf, rawAnn] = await Promise.all(['data/prices.json', 'data/history.json', 'data/tcg.json', 'data/tcg-history.json', 'data/immo-dvf.json', 'data/annonces.json'].map(get));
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
  const open = async (x) => { if (!x) return null; if (x.format !== 'pb-sealed-1') return x; try { return await V.openSealed(S.base.pricesKey, x); } catch { return null; } };
  [S.prices, S.history, S.dvf, S.ann] = await Promise.all([open(rawPrices), open(rawHistory), open(rawDvf), open(rawAnn)]);
  // Collection TCG : un relevé chiffré par jour ; on garde la série et le dernier relevé.
  S.tcg = null;
  if (rawTcg?.format === 'pb-tcg-1' && S.base.pricesKey) {
    const snap = (x) => V.openSealed(S.base.pricesKey, x.s).then((v) => ({ d: x.d, ...v }), () => null); // relevé illisible : ignoré
    const [snaps, hist] = await Promise.all([Promise.all((rawTcg.snaps || []).map(snap)), rawTcgHist ? V.openSealed(S.base.pricesKey, rawTcgHist).catch(() => null) : null]);
    const series = snaps.filter(Boolean);
    if (series.length) S.tcg = { ...series[series.length - 1], series };
    // Courbe : historique du TCG dashboard s'il est fourni, sinon nos relevés quotidiens.
    const h = Array.isArray(hist) ? hist : hist?.h;
    if (S.tcg) S.tcg.hist = backfillTcg(h?.length ? h : series.map((x) => [x.d, x.value, x.paid]), hist?.spent);
  }
}

// iPhone de confiance : ouverture directe tant que la durée choisie n'est pas écoulée.
const trustMs = () => TRUST[localStorage.getItem(LS.trust) || '7j'] || 0;
async function keepTrust(dekRaw) { if (trustMs() && typeof V.trustDevice === 'function') await V.trustDevice(dekRaw, trustMs()).catch(() => {}); }
async function openTrusted() {
  if (!trustMs() || typeof V.dekFromTrust !== 'function') return false;
  try {
    const dekRaw = await V.dekFromTrust(); if (!dekRaw) return false;
    await S.ready; const res = await V.unlockWithRaw(S.vault, dekRaw);
    S.dek = res.dek; S.dekRaw = res.dekRaw; S.base = res.data; await openPublic(); await loadLocal(); render();
    return true;
  } catch { await V.forgetTrust?.(); return false; }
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
  const ok = async (res, viaTrust) => { await S.ready; if (!viaTrust) await keepTrust(res.dekRaw); S.dek = res.dek; S.dekRaw = res.dekRaw; S.base = res.data; await openPublic(); await loadLocal(); render(); if (!localStorage.getItem(LS.passkey) && V.passkeySupported()) setTimeout(() => toast('Active Face ID dans Paramètres pour ne plus saisir la phrase'), 600); };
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

export async function start() {
  const qs = new URLSearchParams(location.search);
  if (globalThis.__DEMO__ || qs.has('demo')) {
    S.demo = true; S.base = globalThis.__DEMO__ || await fetchJson('demo/demo.json');
    S.prices = globalThis.__DEMO_PRICES__ || null; S.history = globalThis.__DEMO_HISTORY__ || null;
    return render();
  }
  // Coffre et cours se chargent en arrière-plan ; l'écran de verrouillage (et Face ID) n'attend pas le réseau
  // quand une copie du coffre est déjà sur l'appareil.
  const loadVault = async () => {
    if (globalThis.__VAULT__) { S.vault = globalThis.__VAULT__; return; }
    try { S.vault = await fetchJson('data/vault.json'); localStorage.setItem(LS.cache, JSON.stringify(S.vault)); }
    catch { const c = localStorage.getItem(LS.cache); if (c) S.vault = JSON.parse(c); }
    // Coffre re-créé sur cet appareil (nouvelle phrase) : prioritaire tant que le site sert l'ancien.
    const pend = localStorage.getItem(LS.pending);
    if (pend) { const pv = JSON.parse(pend); if (S.vault?.created === pv.created) localStorage.removeItem(LS.pending); else S.vault = pv; }
  };
  S.ready = Promise.all([loadPublic(), loadVault()]);
  const cached = !globalThis.__VAULT__ && (localStorage.getItem(LS.pending) || localStorage.getItem(LS.cache));
  if (cached) { if (!S.vault) S.vault = JSON.parse(cached); if (await openTrusted()) return; return lockScreen(); }
  await S.ready;
  if (!S.vault) { app().innerHTML = '<div class="lock"><h1>Coffre introuvable</h1><p class="muted">Le fichier chiffré n\'a pas pu être chargé et aucune copie n\'existe sur cet appareil.</p></div>'; return; }
  lockScreen();
}
window.addEventListener('resize', () => { if (S.base) { placeKnobs(); drawCharts(); } });

// Verrouillage auto : après 5 min en arrière-plan, l'appli se recharge (cours frais) et redemande Face ID.
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
  if (S.dek && hiddenAt && Date.now() - hiddenAt > 5 * 60 * 1000) location.reload();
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
  if (e.target.closest('.chart, .tabbar, .seg, input, select, textarea')) return;
  sw = { x: t.clientX, y: t.clientY, t: Date.now() };
}, { passive: true });
document.addEventListener('touchend', (e) => {
  if (!sw) return; const t = e.changedTouches[0]; const dx = t.clientX - sw.x, dy = t.clientY - sw.y; const dt = Date.now() - sw.t; sw = null;
  if (Math.abs(dx) < 60 || Math.abs(dx) < 1.8 * Math.abs(dy) || dt > 700) return;
  const sel = S.tab === 'analyse' ? '.tabs3 [data-sec]' : '.scen [data-scen]';
  const btns = [...document.querySelectorAll(sel)];
  const i = btns.findIndex((b) => b.getAttribute('aria-selected') === 'true' || b.getAttribute('aria-pressed') === 'true') + (dx < 0 ? 1 : -1);
  if (i < 0 || i >= btns.length) return;
  btns[i].click();
}, { passive: true });

// Filtres de l'Aperçu collés en haut : ombre et fond sous la barre d'état une fois collés.
document.addEventListener('scroll', () => {
  const c = document.querySelector('.chips'); if (!c) return;
  const top = parseFloat(getComputedStyle(c).top) || 0;
  c.classList.toggle('stuck', c.getBoundingClientRect().top <= top + 0.5 && getY() > 0);
}, { passive: true, capture: true });
