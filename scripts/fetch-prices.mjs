// Actualise les cours publics (aucune donnée personnelle : ni quantité, ni montant).
// Sources gratuites sans clé : Yahoo Finance (actions, ETF, ETC, fonds si coté) et CoinGecko (crypto).
// Écrit data/prices.json (dernier cours + clôture précédente) et data/history.json (clôtures quotidiennes).
import fs from 'node:fs';

import { sealFor } from '../app/vault.js';

// La liste des supports vient d'un secret du dépôt (INSTRUMENTS) : elle n'apparaît nulle part en clair.
const rawCfg = process.env.INSTRUMENTS || (fs.existsSync('config/instruments.json') ? fs.readFileSync('config/instruments.json', 'utf8') : '');
if (!rawCfg) { console.log('Secret INSTRUMENTS absent : rien à actualiser.'); process.exit(0); }
const cfg = JSON.parse(rawCfg).instruments;
const pubKey = fs.existsSync('config/prices-key.json') ? JSON.parse(fs.readFileSync('config/prices-key.json', 'utf8')).publicJwk : null;
// L'historique est reconstruit à chaque passage (depuis 2020 pour Yahoo, 1 an pour CoinGecko) : rien à relire.
const DEPUIS = '2020-01-01';
const LONG = `period1=${Date.parse(DEPUIS) / 1000}&period2=${Math.ceil(Date.now() / 1000)}`;
const history = { dates: [], series: {} };
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; portefeuille-prices/1.0)', Accept: 'application/json' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const day = (ts) => new Date(ts * 1000).toISOString().slice(0, 10);
let ok = 0; let fail = 0; const failed = [];

const T0 = Date.now(); const BUDGET = 6 * 60 * 1000; // ne jamais dépasser 6 minutes
async function getJson(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    if (Date.now() - T0 > BUDGET) throw new Error('budget');
    try { const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20000) }); if (r.status === 429) { if (i < tries - 1) await sleep(8000); continue; } if (!r.ok) throw new Error(String(r.status)); return await r.json(); }
    catch (e) { if (i === tries - 1) throw e; await sleep(2000 * (i + 1)); }
  }
  throw new Error('429');
}

// Historique : une colonne par date, une série par position.
function putHistory(id, d, v) {
  let i = history.dates.indexOf(d);
  if (i < 0) {
    history.dates.push(d); history.dates.sort();
    i = history.dates.indexOf(d);
    for (const k of Object.keys(history.series)) history.series[k].splice(i, 0, null);
  }
  const s = (history.series[id] ||= new Array(history.dates.length).fill(null));
  while (s.length < history.dates.length) s.push(null);
  s[i] = Math.round(v * 1e8) / 1e8;
}

async function yahooSymbolFromIsin(isin) {
  const j = await getJson(`https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(isin)}&quotesCount=6&newsCount=0`);
  const qs = (j.quotes || []).filter((q) => q.symbol);
  if (process.env.DEBUG) console.log(`recherche ${isin} : ${qs.map((q) => q.symbol).join(', ')}`);
  const pref = qs.find((q) => /\.PA$/.test(q.symbol)) || qs.find((q) => /\.(DE|F|AS|MI)$/.test(q.symbol)) || qs[0];
  return pref?.symbol || null;
}

const fxCache = {};
async function fxSeries(cur) {
  if (fxCache[cur]) return fxCache[cur];
  const j = await getJson(`https://query1.finance.yahoo.com/v8/finance/chart/${cur}EUR=X?${LONG}&interval=1d`);
  const r = j.chart?.result?.[0]; const ts = r?.timestamp || []; const cl = r?.indicators?.quote?.[0]?.close || [];
  const pts = ts.map((t, i) => [day(t), cl[i]]).filter((x) => x[1] != null);
  if (!pts.length) throw new Error(`taux ${cur} indisponible`);
  const last = r.meta?.regularMarketPrice ?? pts.at(-1)[1];
  fxCache[cur] = { at: (d) => { let v = pts[0][1]; for (const [k, x] of pts) { if (k > d) break; v = x; } return d >= pts.at(-1)[0] ? last : v; } };
  return fxCache[cur];
}

async function yahoo(inst, backfill) {
  let sym = inst.yahoo;
  if (!sym && inst.isin) sym = await yahooSymbolFromIsin(inst.isin);
  if (!sym) throw new Error('symbole introuvable');
  try { return await yahooChart(inst, sym, backfill); }
  catch (e) {
    // Symbole connu en panne : on retente avec le symbole trouvé par l'ISIN.
    const alt = inst.isin ? await yahooSymbolFromIsin(inst.isin) : null;
    if (alt && alt !== sym) return yahooChart(inst, alt, backfill);
    throw e;
  }
}

async function yahooChart(inst, sym, backfill) {
  const range = backfill ? LONG : 'range=10d';
  const j = await getJson(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?${range}&interval=1d&events=div`);
  const res = j.chart?.result?.[0]; if (!res) throw new Error('réponse vide');
  const m = res.meta;
  if (!m.regularMarketTime || Date.now() / 1000 - m.regularMarketTime > 10 * 86400) throw new Error('cotation périmée');
  const ts = res.timestamp || []; let cl = res.indicators?.quote?.[0]?.close || [];
  // Cotation hors euro : conversion au taux de change du jour de chaque clôture.
  let fxNow = 1;
  if (m.currency && m.currency !== 'EUR') {
    const fx = await fxSeries(m.currency);
    cl = cl.map((c, i) => (c == null ? null : c * fx.at(day(ts[i]))));
    fxNow = fx.at(day(m.regularMarketTime));
    m.regularMarketPrice *= fxNow; if (m.chartPreviousClose) m.chartPreviousClose *= fxNow;
  }
  ts.forEach((t, i) => { if (cl[i] != null) putHistory(inst.id, day(t), cl[i]); });
  // Dividendes détachés sur la période, par part : date de détachement et montant, convertis s'ils ne sont pas en euros.
  const fxd = m.currency && m.currency !== 'EUR' ? await fxSeries(m.currency) : null;
  dividends[inst.id] = Object.values(res.events?.dividends || {}).filter((x) => x.amount > 0).sort((a, b) => a.date - b.date)
    .map((x) => [day(x.date), Number((x.amount * (fxd ? fxd.at(day(x.date)) : 1)).toPrecision(6))]);
  symbols[inst.id] = sym;
  const price = m.regularMarketPrice; const closes = cl.filter((x) => x != null);
  const today = day(m.regularMarketTime);
  const lastClosedIdx = ts.findLastIndex((t, i) => cl[i] != null && day(t) < today);
  const prev = lastClosedIdx >= 0 ? cl[lastClosedIdx] : m.chartPreviousClose ?? closes.at(-2) ?? null;
  return { price, prev, date: new Date(m.regularMarketTime * 1000).toISOString(), src: `yahoo:${sym}` };
}

// Crypto : cours du jour par CoinGecko (/coins/markets, qui donne aussi le ticker), historique 1 an par CoinGecko,
// complété depuis 2020 par Yahoo (TICKER-EUR) quand le dernier cours Yahoo colle à celui de CoinGecko (±15 %),
// pour ne jamais prendre une autre crypto qui aurait le même ticker.
const hist = { cg: 0, yahoo: 0, none: 0 };
async function coingecko(list, backfillIds) {
  const ids = list.map((x) => x.coingecko).join(',');
  const j = await getJson(`https://api.coingecko.com/api/v3/coins/markets?vs_currency=eur&ids=${ids}&per_page=250&price_change_percentage=24h`);
  const by = Object.fromEntries((Array.isArray(j) ? j : []).map((x) => [x.id, x]));
  const out = {};
  for (const inst of list) {
    const q = by[inst.coingecko];
    if (!q || q.current_price == null) { fail++; failed.push(inst.id); continue; }
    const ch = q.price_change_percentage_24h_in_currency ?? q.price_change_percentage_24h;
    const prev = ch != null ? q.current_price / (1 + ch / 100) : null;
    out[inst.id] = { price: q.current_price, prev, date: q.last_updated || new Date().toISOString(), src: `coingecko:${inst.coingecko}`, prevLabel: '24 h' };
    putHistory(inst.id, new Date().toISOString().slice(0, 10), q.current_price);
    ok++;
  }
  for (const inst of list.filter((x) => backfillIds.has(x.id) && out[x.id])) {
    let n = 0;
    try {
      await sleep(6500);
      const h = await getJson(`https://api.coingecko.com/api/v3/coins/${inst.coingecko}/market_chart?vs_currency=eur&days=365`);
      for (const [t, v] of h.prices || []) { putHistory(inst.id, new Date(t).toISOString().slice(0, 10), v); n++; }
    } catch { /* on tente Yahoo */ }
    let y = 0;
    const sym = by[inst.coingecko]?.symbol;
    if (sym) {
      try {
        const r = (await getJson(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym.toUpperCase() + '-EUR')}?${LONG}&interval=1d`)).chart?.result?.[0];
        const ts = r?.timestamp || []; const cl = r?.indicators?.quote?.[0]?.close || [];
        const last = r?.meta?.regularMarketPrice; const ref = out[inst.id].price;
        if (last && ref && Math.abs(last / ref - 1) < 0.15) {
          const have = new Set(history.dates.filter((d, i) => history.series[inst.id]?.[i] != null));
          ts.forEach((t, i) => { const d = day(t); if (cl[i] != null && !have.has(d)) { putHistory(inst.id, d, cl[i]); y++; } });
        }
      } catch { /* pas d'historique Yahoo pour ce ticker */ }
      await sleep(400);
    }
    if (y) hist.yahoo++; else if (n) hist.cg++; else hist.none++;
  }
  return out;
}

// Prochain détachement annoncé (date, et paiement s'il est connu). Yahoo demande ici un jeton de visite ; s'il le refuse,
// rien n'est perdu : l'appli estime les prochains dividendes d'après ceux de l'an passé.
async function announced(ids) {
  const out = {}; if (!ids.length) return out;
  const ua = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36' };
  const c = await fetch('https://fc.yahoo.com', { headers: ua, redirect: 'manual', signal: AbortSignal.timeout(15000) });
  const cookie = (c.headers.getSetCookie?.() || []).map((x) => x.split(';')[0]).join('; ');
  const crumb = await fetch('https://query2.finance.yahoo.com/v1/test/getcrumb', { headers: { ...ua, cookie }, signal: AbortSignal.timeout(15000) }).then((r) => (r.ok ? r.text() : ''));
  if (process.env.DEBUG) console.log(`jeton Yahoo : ${crumb && crumb.length < 40 ? 'obtenu' : 'refusé'}`);
  if (!crumb || crumb.length > 40) return out;
  const today = new Date().toISOString().slice(0, 10);
  for (const id of ids) {
    if (Date.now() - T0 > BUDGET) break;
    try {
      const r = await fetch(`https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(symbols[id])}?modules=calendarEvents,summaryDetail&crumb=${encodeURIComponent(crumb)}`, { headers: { ...ua, cookie }, signal: AbortSignal.timeout(15000) });
      const x = (await r.json()).quoteSummary?.result?.[0]; const ex = x?.calendarEvents?.exDividendDate?.raw; const pay = x?.calendarEvents?.dividendDate?.raw;
      if (process.env.DEBUG) console.log(`${id} ${symbols[id]} ${r.status} ex=${ex ? day(ex) : '-'} pay=${pay ? day(pay) : '-'} taux=${x?.summaryDetail?.dividendRate?.raw ?? '-'}`);
      if (ex && day(ex) > today) out[id] = { ex: day(ex), ...(pay && pay >= ex ? { pay: day(pay) } : {}) };
    } catch { /* cette valeur gardera son estimation */ }
    await sleep(300);
  }
  return out;
}

const needsBackfill = () => true;
const quotes = {}; const dividends = {}; const symbols = {};
for (const inst of cfg.filter((x) => x.yahoo || (x.isin && !x.coingecko))) {
  try { quotes[inst.id] = await yahoo(inst, needsBackfill(inst.id)); ok++; }
  catch (e) { fail++; failed.push(inst.id); if (process.env.DEBUG) console.log(`échec ${inst.id} : ${e.message}`); }
  await sleep(400);
}
// Référence publique : or fin au gramme, en euros (contrat à terme COMEX, converti au taux du jour). Sert aux lignes en or physique.
try {
  const OZ = 31.1034768; const q = await yahoo({ id: 'REF-OR', yahoo: 'GC=F' }, true);
  quotes['REF-OR'] = { ...q, price: q.price / OZ, prev: q.prev ? q.prev / OZ : null };
  history.series['REF-OR'] = history.series['REF-OR'].map((v) => (v == null ? null : v / OZ));
} catch (e) { delete quotes['REF-OR']; fail++; failed.push('REF-OR'); if (process.env.DEBUG) console.log(e.message); }
const cg = cfg.filter((x) => x.coingecko);
if (cg.length) {
  try { Object.assign(quotes, await coingecko(cg, new Set(cg.filter((x) => needsBackfill(x.id)).map((x) => x.id)))); }
  catch { fail += cg.length; failed.push(...cg.map((x) => x.id)); }
}
const paying = Object.keys(dividends).filter((id) => dividends[id].length);
if (process.env.DEBUG) for (const id of Object.keys(dividends)) console.log(`dividendes ${id} ${symbols[id]} ${JSON.stringify(dividends[id])}`);
const next = await announced(paying).catch(() => ({}));
// Rien avant DEPUIS (CoinGecko ou Yahoo pourraient renvoyer plus).
const keep = history.dates.findIndex((d) => d >= DEPUIS);
if (keep > 0) { history.dates = history.dates.slice(keep); for (const k of Object.keys(history.series)) history.series[k] = history.series[k].slice(keep); }

if (cg.length) console.log(`Historique crypto : ${hist.yahoo} depuis 2020, ${hist.cg} sur 1 an, ${hist.none} sans historique.`);
// Allègement : un point par jour sur 400 jours, puis un par semaine (dernier jour connu) au-delà ;
// 6 chiffres significatifs suffisent largement pour une courbe.
{
  const recent = new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 10);
  const week = (d) => { const t = new Date(d + 'T00:00:00Z'); const day = (t.getUTCDay() + 6) % 7; t.setUTCDate(t.getUTCDate() - day); return t.toISOString().slice(0, 10); };
  const keepIdx = history.dates.map((d, i) => i).filter((i) => { const d = history.dates[i]; const n = history.dates[i + 1]; return d >= recent || !n || week(n) !== week(d) || n >= recent; });
  history.dates = keepIdx.map((i) => history.dates[i]);
  for (const k of Object.keys(history.series)) history.series[k] = keepIdx.map((i) => { const v = history.series[k][i]; return v == null ? null : Number(v.toPrecision(6)); });
}
fs.mkdirSync('data', { recursive: true });
const out = async (o) => JSON.stringify(pubKey ? await sealFor(pubKey, o, { zip: true }) : o);
fs.writeFileSync('data/prices.json', await out({ updated: new Date().toISOString(), quotes, dividends, next }));
fs.writeFileSync('data/history.json', await out(history));
// Journal minimal : des compteurs, jamais de nom ni de montant (les journaux d'un dépôt public sont publics).
console.log(`Cours actualisés : ${ok} ; échecs : ${fail}`);
