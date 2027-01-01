// Moteur de calcul du Portefeuille Boursier.
// Pur : aucune dépendance au DOM, importable par l'appli et par les tests Node.
// Convention : chaque ligne est arrondie au centime, les totaux somment les lignes arrondies,
// ainsi tout total affiché est exactement la somme des lignes affichées.

export const r2 = (x) => Math.round((x + Number.EPSILON * Math.sign(x)) * 100) / 100;
const sum = (a) => r2(a.reduce((s, x) => s + x, 0));

// ---------- Dates ----------
export const ymd = (d) => d.toISOString().slice(0, 10);
export function parseDay(s) { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d || 1)); }
export function addMonths(date, n) { const d = new Date(date); const day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n); const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); d.setUTCDate(Math.min(day, last)); return d; }
export function monthIndex(date) { return date.getUTCFullYear() * 12 + date.getUTCMonth(); }

// ---------- Prix ----------
// prices : { [positionId]: { price, date, prev } } issu de l'actualisation automatique.
export function applyPrices(positions, prices) {
  return positions.map((p) => {
    const q = prices && (prices[p.id] || prices[p.priceRef]);
    if (!q || !(q.price > 0)) return { ...p, prev: null };
    return { ...p, price: q.price, priceDate: q.date || p.priceDate, prev: q.prev ?? null };
  });
}

// ---------- Versements programmés ----------
// Dates d'échéance d'un versement entre first et asOf inclus.
export function dueDates(v, asOf) {
  const out = []; const first = parseDay(v.first); // toujours depuis la première date : un versement du 31 revient au 31 après février
  for (let n = 0, d = first; d <= asOf; d = addMonths(first, ++n)) out.push(d);
  return out;
}

// Applique les versements automatiques échus et les ordres manuels marqués effectués.
// priceAt(positionId, dateStr) -> prix connu le plus proche avant ou à cette date (historique), sinon null.
export function applyFlows(data, asOf, priceAt) {
  const positions = data.positions.map((p) => ({ ...p }));
  const cash = data.cash.map((c) => ({ ...c }));
  const byId = Object.fromEntries(positions.map((p) => [p.id, p]));
  const applied = [];
  const pendingManual = [];
  const done = new Set((data.events || []).filter((e) => e.type === 'manual-done').map((e) => `${e.versement}@${e.due}`));
  for (const v of data.versements || []) {
    if (v.active === false) continue;
    const pos = byId[v.position];
    if (!pos) continue;
    for (const d of dueDates(v, asOf)) {
      const due = ymd(d);
      if (v.mode === 'auto') {
        if (pos.qtyAsOf && due <= pos.qtyAsOf) continue; // quantité corrigée à la main depuis : ce versement y est déjà
        const px = priceAt ? priceAt(pos.id, due) : null;
        const price = px?.price ?? pos.price;
        const qty = v.amount / price;
        const cost = (pos.pru ?? 0) * pos.qty + v.amount;
        pos.qty = round6(pos.qty + qty);
        pos.pru = pos.pru == null ? null : cost / pos.qty;
        applied.push({ versement: v.id, due, amount: v.amount, qty, price, estimated: !px });
      } else if (!done.has(`${v.id}@${due}`)) {
        pendingManual.push({ versement: v, due });
      }
    }
  }
  for (const e of data.events || []) {
    if (e.type !== 'manual-done') continue;
    const pos = byId[e.position];
    if (!pos) continue;
    if (!(pos.qtyAt && e.at && e.at <= pos.qtyAt)) {
      const cost = (pos.pru ?? 0) * pos.qty + e.qty * e.price + (e.fees || 0);
      pos.qty = round6(pos.qty + e.qty);
      pos.pru = pos.pru == null ? null : cost / pos.qty;
    }
    // Le versement arrive sur le compte, l'achat en sort : le reliquat reste en espèces.
    const c = cash.find((x) => x.account === pos.account);
    const left = r2(e.amount - e.qty * e.price - (e.fees || 0));
    if (c && !(c.at && e.at && e.at <= c.at)) c.amount = r2(c.amount + left);
    applied.push({ versement: e.versement, due: e.due, amount: e.amount, qty: e.qty, price: e.price, manual: true });
  }
  return { positions, cash, applied, pendingManual };
}
// Tout ce qui fait bouger le portefeuille à une date : versements, ordres, corrections, dividendes. L'appli et le widget partent d'ici.
// auto : dividendes lus par le robot, { dividends: { id: [[détachement, montant par part]] }, next: { id: { ex, pay } } }.
export function runFlows(data, asOf, priceAt, auto = null) {
  const f = applyFlows(data, asOf, priceAt); const hold = holdings(data, asOf, priceAt);
  const dividends = dividendList(data, auto, hold, asOf); const today = ymd(asOf);
  const account = Object.fromEntries([...data.positions, ...(data.gone || [])].map((p) => [p.id, p.account])); const regime = Object.fromEntries(data.accounts.map((a) => [a.id, a.regime]));
  // Un dividende payé depuis le relevé des espèces s'y ajoute : entier dans le PEA, impôt déjà prélevé sur un compte-titres.
  for (const d of dividends) {
    const pay = d.pay || d.ex; const c = f.cash.find((x) => x.account === account[d.position]);
    if (!c || pay > today || pay <= cashDay(data, c)) continue;
    d.credited = r2(d.gross * (regime[c.account] === 'PFU' ? 1 - data.tax.pfu : 1));
    c.amount = r2(c.amount + d.credited); c.dividends = r2((c.dividends || 0) + d.credited);
  }
  // Espèces d'avant le relevé, pour un compte dont on connaît les ordres : le solde du relevé, plus les dividendes en attente.
  // Un achat puise d'abord dans ces dividendes ; seul le reste est de l'argent apporté. Une vente laisse son montant sur le compte.
  for (const c of data.cash) {
    // La crypto s'achète et s'échange hors de ces comptes : ses mouvements ne touchent pas aux espèces.
    const own = [...data.positions, ...(data.gone || [])].filter((p) => p.account === c.account && p.pocket !== 'crypto' && hold[p.id].orders?.length); if (!own.length || f.cash.find((x) => x.account === c.account).id !== c.id) continue;
    const h = hold[c.id]; const floor = h.start; const from = c.wasDate || cashDay(data, c); let spare = 0;
    const ev = own.flatMap((p) => hold[p.id].orders.map(([day, , paid]) => [day, -paid, true])); const first = ev.map((x) => x[0]).sort()[0];
    for (const d of dividends) { const pay = d.pay || d.ex; if (account[d.position] === c.account && pay > first && pay <= from) ev.push([pay, d.gross, false]); }
    h.start = 0; h.steps.push([first, floor, floor]);
    for (const [day, v, order] of ev.sort((a, b) => a[0].localeCompare(b[0]) || a[2] - b[2])) {
      const x = v > 0 ? v : -Math.min(spare, -v); if (!x) continue;
      spare += x; h.steps.push([day, x, order ? x : 0]);
    }
    if (spare > 0.005) { const day = [from, h.steps.at(-1)[0]].sort()[1]; h.steps.push([day, -spare, -spare]); } // le relevé fait foi
  }
  // Un dividende payé avant une correction des espèces y est déjà : il ne compte que dans le passé de la courbe.
  for (const c of data.cash) {
    const steps = hold[c.id].steps; const from = c.wasDate || cashDay(data, c);
    for (const d of dividends) {
      const pay = d.pay || d.ex; if (account[d.position] !== c.account || pay > today || pay <= from) continue;
      if (f.cash.find((x) => x.account === c.account).id !== c.id) continue;
      steps.push([pay, d.credited ?? r2(d.gross * (regime[c.account] === 'PFU' ? 1 - data.tax.pfu : 1)), 0]);
    }
    if (c.at && c.was != null) { const day = cashDay(data, c); const gap = c.amount - hold[c.id].start - steps.filter((x) => (x[3] ? x[3] <= c.at : x[0] <= day)).reduce((t, x) => t + x[1], 0); steps.push([day, gap, gap]); }
    steps.sort((a, b) => a[0].localeCompare(b[0]));
  }
  return { ...f, hold, dividends };
}
const cashDay = (data, c) => c.date || data.meta?.positionsAsOf?.slice(0, 10) || '';

// Quantités passées : pour chaque ligne (et chaque compte d'espèces), la quantité de départ puis ses étapes
// [jour, quantité en plus, argent apporté]. L'argent apporté n'est jamais un gain. Une ligne retirée reste dans le passé (data.gone).
export function holdings(data, asOf, priceAt) {
  const out = {}; const today = ymd(asOf); const all = [...data.positions, ...(data.gone || [])]; const events = (data.events || []).filter((e) => e.type === 'manual-done');
  const evDay = (e) => (e.at ? parisDay(e.at) : e.due);
  for (const c of data.cash) out[c.id] = { cash: true, account: c.account, start: c.was ?? c.amount, steps: [] };
  for (const p of all) {
    const px = (day) => priceAt?.(p.id, day)?.price ?? p.price; const end = p.gone || today; const steps = [];
    const fixed = p.qtyAsOf && p.was != null; // quantité corrigée à la main : avant ce jour, celle d'avant
    const h = out[p.id] = { start: p.since ? 0 : fixed ? p.was : p.qty, steps };
    // Ordres d'avant le relevé connus : la ligne part de zéro et suit ses vrais achats ; un écart avec le relevé est rattrapé ce jour-là.
    if (p.orders && !p.since) {
      // Prix absent : le cours de ce jour-là. restDay : jour des quantités dont on n'a pas le détail (sinon, celui du relevé).
      const base = h.start; h.start = 0; h.orders = p.orders.map(([day, q, price]) => [day, q, q * (price ?? px(day))]); steps.push(...h.orders);
      const gap = base - p.orders.reduce((t, x) => t + x[1], 0); const day = p.restDay || [data.meta?.positionsAsOf?.slice(0, 10) || '', p.orders.at(-1)?.[0] || ''].sort()[1];
      if (Math.abs(gap) > 1e-6) steps.push([day, gap, gap * px(day)]);
    }
    if (p.since) { const q = p.q0 ?? p.qty; steps.push([p.since, q, q * px(p.since)]); }
    const late = []; const put = (after, st) => (after ? late : steps).push(st);
    for (const v of data.versements || []) if (v.position === p.id && v.active !== false && v.mode === 'auto') for (const d of dueDates(v, parseDay(end))) {
      const due = ymd(d); const after = !p.qtyAsOf || due > p.qtyAsOf; if (!after && !fixed) continue;
      put(after, [due, v.amount / px(due), v.amount]);
    }
    for (const e of events) if (e.position === p.id && evDay(e) <= end) {
      const after = !(p.qtyAt && e.at && e.at <= p.qtyAt); if (!after && !fixed) continue;
      put(after, [evDay(e), e.qty, e.qty * e.price + (e.fees || 0)]);
      const c = data.cash.find((x) => x.account === p.account); const left = r2(e.amount - e.qty * e.price - (e.fees || 0));
      if (c && left && !(c.at && c.was == null && e.at && e.at <= c.at)) out[c.id].steps.push([evDay(e), left, left, e.at]);
    }
    if (fixed) { const gap = p.qty - h.start - steps.reduce((t, x) => t + x[1], 0); if (Math.abs(gap) > 1e-9) steps.push([p.qtyAsOf, gap, gap * px(p.qtyAsOf)]); }
    steps.push(...late); steps.sort((a, b) => a[0].localeCompare(b[0]));
    if (p.gone) { const q = h.start + steps.reduce((t, x) => t + x[1], 0); steps.push([p.gone, -q, -q * px(p.gone)]); }
  }
  return out;
}
export const qtyOn = (h, day) => h.steps.reduce((q, s) => (s[0] <= day ? q + s[1] : q), h.start);
// Valeur d'une ligne à chaque date, à la quantité détenue ce jour-là. Jour sans cours : le dernier connu avant ;
// avant le premier cours connu, ce premier cours. series absente : cours actuel.
export function valueSeries(h, dates, series, p) {
  if (h.cash) { let q = h.start; let k = 0; return dates.map((d) => { while (k < h.steps.length && h.steps[k][0] <= d) q += h.steps[k++][1]; return q; }); }
  let q = h.start; let k = 0; let px = series?.find((x) => x != null) ?? p.price;
  return dates.map((d, i) => { while (k < h.steps.length && h.steps[k][0] <= d) q += h.steps[k++][1]; if (series?.[i] != null) px = series[i]; return Math.abs(q) < 1e-9 ? 0 : worth({ qty: q, face: p.face }, px); });
}

const round6 = (x) => Math.round(x * 1e6) / 1e6;

export function nextDue(v, after) {
  const first = parseDay(v.first); let n = 0;
  while (addMonths(first, n) <= after) n++;
  return addMonths(first, n);
}

// Lignes ajoutées après la création du coffre (data/ajouts.json, chiffré). Une ligne déjà dans le coffre l'emporte.
export function withExtras(data, extra) {
  if (!extra) return data;
  const add = (a, b) => [...a, ...(b || []).filter((x) => !a.some((y) => y.id === x.id))];
  return { ...data, accounts: add(data.accounts, extra.accounts), positions: add(data.positions, extra.positions) };
}
// Ordres passés avant le coffre (data/passe.json, chiffré) : { asOf, lines: { id: { orders: [[jour, quantité, prix frais compris]], qty, pru, restDay } }, coins: [{ match, day }], immoIndex }.
// qty et pru : relevé du courtier à la date asOf, qui corrige le coffre tant que celui-ci n'est pas plus récent.
export function withPast(data, o) {
  if (!o?.lines) return data; const immo = data.immo && o.immoIndex?.length ? { ...data.immo, priceIndex: o.immoIndex } : data.immo; const fresh = o.asOf >= (data.meta?.positionsAsOf || '').slice(0, 10);
  return { ...data, immo, positions: data.positions.map((p) => {
    // Pièces (valeur faciale), sans identifiant connu ici : reconnues à leur nom, achetées à la date donnée.
    const coin = p.face ? o.coins?.find((c) => new RegExp(c.match, 'i').test(p.name)) : null;
    if (coin) return { ...p, orders: [[coin.day, p.qty, p.pru ?? p.face / p.qty]] };
    const l = o.lines[p.id]; if (!l) return p;
    return { ...p, ...(l.orders?.length || l.restDay ? { orders: l.orders || [], restDay: l.restDay } : {}), ...(fresh && l.qty > 0 ? { qty: l.qty, pru: l.pru ?? p.pru } : {}) };
  }) };
}
// Mentions « à vérifier » réglées par Dylan (clé confirmed de data/passe.json) : { day, positions: [id], cash, loan, immo: ['mot du texte'] }.
// Un coffre plus récent que la réponse garde ses mentions ; un texte sans mot connu reste affiché.
export function withConfirmed(data, c) {
  if (!c || c.day < (data.meta?.positionsAsOf || '').slice(0, 10)) return data;
  const ok = ({ unconfirmed, ...x }) => x; const words = (c.immo || []).map((w) => new RegExp(w, 'i'));
  return { ...data,
    positions: data.positions.map((p) => (c.positions?.includes(p.id) ? ok(p) : p)),
    cash: c.cash ? data.cash.map(ok) : data.cash,
    loan: c.loan && data.loan ? ok(data.loan) : data.loan,
    immo: data.immo?.unconfirmed && words.length ? { ...data.immo, unconfirmed: data.immo.unconfirmed.filter((u) => !words.some((w) => w.test(u))) } : data.immo };
}
// Lignes suivies par une référence de cours commune (or au gramme) : elles en reprennent l'historique.
export function linkRefs(history, positions) {
  if (!history?.series) return history;
  const series = { ...history.series };
  for (const p of positions) if (p.priceRef && !series[p.id] && series[p.priceRef]) series[p.id] = series[p.priceRef];
  return { ...history, series };
}

// Un an d'un ETF capitalisant : sa hausse, dont les dividendes qu'il réinvestit (yieldRate : rendement de l'indice, donc
// une estimation), dont le reste. null sans un cours vieux d'un an. Les trois valeurs s'additionnent au dixième de %.
export function yearReturn(dates, series, yieldRate) {
  if (!dates || !series || !(yieldRate >= 0)) return null;
  let i = dates.length - 1; while (i >= 0 && series[i] == null) i--;
  if (i < 0) return null;
  const target = `${+dates[i].slice(0, 4) - 1}${dates[i].slice(4)}`;
  let j = i; while (j >= 0 && (dates[j] > target || series[j] == null)) j--;
  if (j < 0 || !(series[j] > 0) || parseDay(target) - parseDay(dates[j]) > 14 * 864e5) return null;
  const r3 = (x) => Math.round(x * 1000) / 1000;
  const total = r3(series[i] / series[j] - 1); const div = r3(yieldRate);
  return { total, div, price: r3(total - div), from: dates[j], to: dates[i] };
}

// ---------- Lignes et enveloppes ----------
// Pièce à cours légal : elle vaut son métal, mais jamais moins que sa valeur faciale (face).
export const worth = (p, price) => Math.max(p.qty * price, p.face || 0);
export function lineOf(p) {
  const value = r2(worth(p, p.price));
  const known = p.pru != null;
  const cost = known ? r2(p.qty * p.pru) : null;
  const pv = known ? r2(value - cost) : null;
  const pvPct = known && cost > 0 ? pv / cost : null;
  const day = p.prev ? r2(worth(p, p.price) - worth(p, p.prev)) : null;
  const dayBase = p.prev ? r2(worth(p, p.prev)) : null;
  return { ...p, value, cost, pv, pvPct, day, dayBase };
}

// Variation du jour : seules comptent les lignes cotées à la date la plus récente. Le week-end, la crypto bouge mais la
// Bourse est fermée : son dernier mouvement n'est pas celui d'« aujourd'hui ». Rend aussi cette date.
const parisDay = (s) => (s.length <= 10 ? s : new Date(s).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }));
export function dayMove(lines) {
  const l = lines.filter((x) => x.day != null && x.priceDate).map((x) => ({ d: parisDay(x.priceDate), v: x.day }));
  if (!l.length) return { day: 0, date: null };
  const date = l.reduce((m, x) => (x.d > m ? x.d : m), '');
  return { day: sum(l.filter((x) => x.d === date).map((x) => x.v)), date };
}

const FAMILY = { PEA5: 'bourse', PFU: 'bourse', METAL: 'bourse', CRYPTO: 'crypto' };
// Or physique vendu : taxe forfaitaire sur tout le prix de vente, gain ou non (11 % + 0,5 % de CRDS).
// Une pièce à cours légal peut plutôt être rendue à sa valeur faciale : on retient le mieux des deux.
export const METAL_TAX = 0.115;
const metalNet = (l) => Math.max(r2(l.value * (1 - METAL_TAX)), l.face || 0);

export function computeFinancial(data, positions, cash) {
  const tax = data.tax;
  const accounts = Object.fromEntries(data.accounts.map((a) => [a.id, a]));
  const lines = positions.map(lineOf);
  const cashLines = cash.map((c) => ({ ...c, value: r2(c.amount), cost: null, pv: null, isCash: true }));
  const envelopes = data.accounts.filter((a) => FAMILY[a.regime]).map((a) => {
    const ls = lines.filter((l) => l.account === a.id);
    const cs = cashLines.filter((c) => c.account === a.id);
    const titles = sum(ls.map((l) => l.value));
    const cashV = sum(cs.map((c) => c.value));
    const value = r2(titles + cashV);
    const knownLines = ls.filter((l) => l.pv != null);
    const pv = sum(knownLines.map((l) => l.pv));
    const cost = sum(knownLines.map((l) => l.cost));
    const unknownValue = sum(ls.filter((l) => l.pv == null).map((l) => l.value));
    const rate = a.regime === 'PEA5' ? tax.ps : a.regime === 'METAL' ? METAL_TAX : tax.pfu;
    // Aucune plus-value taxable si l'enveloppe est en perte. Crypto : formule globale, lignes sans PRU exclues.
    const dividends = a.regime === 'PEA5' ? sum(cs.map((c) => c.dividends || 0)) : 0; // encaissés dans le PEA : taxés eux aussi à la sortie
    const taxDue = a.regime === 'METAL' ? sum(ls.map((l) => l.value - metalNet(l))) : r2(Math.max(0, pv + dividends) * rate);
    const day = sum(ls.filter((l) => l.day != null).map((l) => l.day));
    return { id: a.id, alias: a.alias, regime: a.regime, family: FAMILY[a.regime], lines: ls, cash: cs, titles, cashV, value, pv, cost, dividends, unknownValue, rate, tax: taxDue, net: r2(value - taxDue), day };
  });
  const fam = (f) => {
    const es = envelopes.filter((e) => e.family === f);
    return {
      value: sum(es.map((e) => e.value)), pv: sum(es.map((e) => e.pv)), cost: sum(es.map((e) => e.cost)),
      tax: sum(es.map((e) => e.tax)), net: sum(es.map((e) => e.net)), unknownValue: sum(es.map((e) => e.unknownValue)),
      day: sum(es.map((e) => e.day)), envelopes: es,
    };
  };
  const bourse = fam('bourse');
  const crypto = fam('crypto');
  const total = {
    value: r2(bourse.value + crypto.value), pv: r2(bourse.pv + crypto.pv), cost: r2(bourse.cost + crypto.cost),
    tax: r2(bourse.tax + crypto.tax), net: r2(bourse.net + crypto.net), unknownValue: r2(bourse.unknownValue + crypto.unknownValue),
    day: r2(bourse.day + crypto.day),
  };
  total.pvPct = total.cost > 0 ? total.pv / total.cost : null; // jamais une moyenne de pourcentages
  total.pvNet = r2(total.pv - total.tax);
  total.pvNetPct = total.cost > 0 ? total.pvNet / total.cost : null;
  bourse.pvPct = bourse.cost > 0 ? bourse.pv / bourse.cost : null;
  crypto.pvPct = crypto.cost > 0 ? crypto.pv / crypto.cost : null;
  // Part nette d'une ligne : l'impôt d'une enveloppe se répartit au prorata de la valeur,
  // comme un retrait PEA ou la formule globale crypto. Lignes sans PRU : part nette = valeur.
  for (const e of envelopes) {
    if (e.regime === 'METAL') { for (const l of e.lines) l.net = metalNet(l); for (const l of e.cash) l.net = l.value; continue; }
    const base = r2(e.value - (e.family === 'crypto' ? e.unknownValue : 0));
    const k = base > 0 ? e.tax / base : 0;
    for (const l of [...e.lines, ...e.cash]) l.net = (e.family === 'crypto' && l.pv == null) ? l.value : r2(l.value * (1 - k));
    // corrige l'écart d'arrondi sur la plus grosse ligne pour que les parts nettes somment exactement
    const all = [...e.lines, ...e.cash];
    const diff = r2(e.net - sum(all.map((l) => l.net)));
    if (diff !== 0 && all.length) { const big = all.reduce((a, b) => (b.value > a.value ? b : a)); big.net = r2(big.net + diff); }
  }
  const allLines = [...lines, ...cashLines];
  for (const l of allLines) { l.weight = total.value > 0 ? l.value / total.value : 0; l.weightNet = total.net > 0 ? l.net / total.net : 0; }
  return { envelopes, bourse, crypto, total, lines, cashLines };
}

// ---------- Courbe nette ----------
// Prix de revient d'une ligne à chaque date : moyenne des achats faits jusque-là, calée pour finir sur celui d'aujourd'hui.
function costSeries(h, pru, dates) {
  let q = h.start; let c = q * pru; const at = [['', q, c]];
  for (const [day, dq, paid] of h.steps) { if (dq > 0) c += Math.max(0, paid); else if (q > 0) c *= Math.max(0, q + dq) / q; q += dq; at.push([day, q, c]); }
  const k = q > 1e-9 && c > 0 ? (q * pru) / c : null; let j = 0;
  return dates.map((d) => { while (j + 1 < at.length && at[j + 1][0] <= d) j++; const [, n, cost] = at[j]; return n > 1e-9 ? (k == null ? n * pru : cost * k) : 0; });
}
// Valeurs passées nettes : à chaque date, l'impôt qui serait dû en sortant ce jour-là, calculé et réparti comme aujourd'hui.
// lines : lignes et espèces [{ account, pru, face, h, v }] (h : holdings, v : valeur à chaque date). Rend les valeurs nettes, même ordre.
export function netSeries(data, lines, dates, dividends = []) {
  const out = lines.map((l) => [...l.v]);
  const cost = lines.map((l) => (l.h.cash || l.pru == null ? null : costSeries(l.h, l.pru, dates)));
  for (const a of data.accounts) {
    const family = FAMILY[a.regime]; const own = lines.map((l, i) => i).filter((i) => lines[i].account === a.id);
    if (!family || !own.length) continue;
    if (a.regime === 'METAL') {
      for (const i of own) if (!lines[i].h.cash) out[i] = lines[i].v.map((v) => (v > 0 ? metalNet({ value: v, face: lines[i].face }) : v));
      continue;
    }
    const ids = new Set(own.map((i) => lines[i].id));
    const div = a.regime === 'PEA5' ? dividends.filter((d) => d.credited && ids.has(d.position)) : [];
    const rate = a.regime === 'PEA5' ? data.tax.ps : data.tax.pfu;
    dates.forEach((day, t) => {
      let value = 0; let pv = 0; let unknown = 0;
      for (const i of own) { const v = lines[i].v[t]; value += v; if (cost[i]) pv += v - cost[i][t]; else if (!lines[i].h.cash) unknown += v; }
      const paid = div.reduce((s, d) => ((d.pay || d.ex) <= day ? s + d.credited : s), 0);
      const base = value - (family === 'crypto' ? unknown : 0); const k = base > 0 ? (Math.max(0, pv + paid) * rate) / base : 0;
      for (const i of own) if (!(family === 'crypto' && !cost[i] && !lines[i].h.cash)) out[i][t] = lines[i].v[t] * (1 - k);
    });
  }
  return out;
}

// ---------- Allocation ----------
// Objectifs publiés à part (data/objectifs.json, chiffré) : ils remplacent les fourchettes du coffre et peuvent réunir
// plusieurs poches (from). Une poche du coffre que l'on aurait oubliée garde sa fourchette : aucune ligne ne disparaît.
export function allocPockets(data) {
  const t = data.targets?.pockets;
  if (!t?.length) return data.pockets.map((pk) => ({ ...pk, from: [pk.id] }));
  const seen = new Set(t.flatMap((pk) => pk.from));
  return [...t, ...data.pockets.filter((pk) => !seen.has(pk.id)).map((pk) => ({ ...pk, from: [pk.id] }))];
}
export function computeAllocation(data, fin, monthlyFlows) {
  const total = fin.total.value;
  const all = [...fin.lines, ...fin.cashLines];
  const pockets = allocPockets(data).map((pk) => {
    const value = sum(all.filter((l) => pk.from.includes(l.pocket)).map((l) => l.value));
    const w = total > 0 ? value / total : 0;
    const center = (pk.min + pk.max) / 200;
    const gap = r2(value - center * total);
    const status = w * 100 < pk.min - 1e-9 ? 'sous' : w * 100 > pk.max + 1e-9 ? 'sur' : 'ok';
    const flow = sum(pk.from.map((id) => monthlyFlows?.[id] || 0));
    return { ...pk, value, w, center, gap, status, flow };
  });
  const totalFlow = Object.values(monthlyFlows || {}).reduce((s, x) => s + x, 0);
  for (const p of pockets) p.monthsBack = monthsBackInRange(p, total, totalFlow);
  const out = pockets.filter((p) => p.status !== 'ok');
  const worst = out.reduce((a, b) => (!a || Math.abs(b.w * 100 - (b.status === 'sous' ? b.min : b.max)) > Math.abs(a.w * 100 - (a.status === 'sous' ? a.min : a.max)) ? b : a), null);
  return { pockets, out, worst, totalFlow };
}
// Mois de versements nécessaires pour revenir dans la fourchette, cours constants.
function monthsBackInRange(p, total, totalFlow) {
  if (p.status === 'ok') return 0;
  for (let n = 1; n <= 600; n++) {
    const w = (p.value + p.flow * n) / (total + totalFlow * n) * 100;
    if (p.status === 'sous' ? w >= p.min : w <= p.max) return n;
  }
  return null;
}

export function pocketFlows(data) {
  const pos = Object.fromEntries(data.positions.map((p) => [p.id, p]));
  const f = {};
  for (const v of data.versements || []) { if (v.active === false) continue; const pk = pos[v.position]?.pocket; if (pk) f[pk] = (f[pk] || 0) + v.amount; }
  return f;
}

// ---------- Projections à intérêts composés ----------
export function project(start, monthly, rate, years) {
  const m = Math.pow(1 + rate, 1 / 12) - 1;
  let v = start; let paid = start;
  const pts = [{ y: 0, v, paid }];
  for (let i = 1; i <= years * 12; i++) { v = v * (1 + m) + monthly; paid += monthly; if (i % 12 === 0) pts.push({ y: i / 12, v: r2(v), paid: r2(paid) }); }
  return pts;
}

// ---------- Prêt ----------
// Avec un relevé de la banque (capital restant dû après n échéances), le tableau s'y cale et continue à partir de lui :
// l'échéance suivante ne fait plus sauter le reste à rembourser du relevé au tableau théorique.
export function amortization(loan, bank = null) {
  const r = loan.rate / 12; const rows = []; let crd = loan.principal;
  const first = parseDay(loan.firstDue);
  for (let n = 1; n <= loan.months && crd > 0.005; n++) {
    const interest = r2(crd * r);
    let capital = r2(loan.payment - interest);
    if (n === loan.months || capital > crd) capital = r2(crd);
    crd = r2(crd - capital);
    rows.push({ n, date: addMonths(first, n - 1), interest, capital, payment: r2(interest + capital), crd });
    if (n === bank?.paid && bank.crd > 0) { const gap = bank.crd - crd; for (const x of rows) x.crd = r2(x.crd + gap); crd = bank.crd; }
  }
  return rows;
}

// Assurance dégressive : prime actuelle connue jusqu'à la fin de l'année de prêt en cours,
// puis primes proportionnelles au capital restant en début d'année, calées sur le total contractuel.
export function insuranceSchedule(loan, rows, nPaid) {
  const yearOf = (n) => Math.floor((n - 1) / 12);
  const startCrd = (y) => (y === 0 ? loan.principal : rows[y * 12 - 1]?.crd ?? 0);
  const cy = yearOf(Math.max(1, nPaid + 1));
  const prem = rows.map((row) => (row.n <= nPaid ? (loan.insurancePaid ?? 0) / Math.max(1, nPaid) : yearOf(row.n) === cy ? loan.insuranceNow : null));
  const known = prem.reduce((s, x) => s + (x ?? 0), 0);
  const rest = Math.max(0, (loan.insuranceTotal ?? 0) - known);
  const shape = rows.map((row, i) => (prem[i] == null ? startCrd(yearOf(row.n)) : 0));
  const tot = shape.reduce((s, x) => s + x, 0) || 1;
  return rows.map((row, i) => ({ n: row.n, prem: prem[i] ?? (loan.insuranceTotal ? rest * shape[i] / tot : loan.insuranceNow * shape[i] / (startCrd(cy) || 1)) }));
}

// Nombre d'échéances passées à une date.
const asOfPaid = (loan, asOf) => { let n = 0; const first = parseDay(loan.firstDue); while (n < loan.months && addMonths(first, n) <= asOf) n++; return n; };

// ---------- Dividendes ----------
const addDays = (day, n) => ymd(new Date(parseDay(day).getTime() + n * 864e5));
const gapDays = (a, b) => Math.abs(parseDay(a) - parseDay(b)) / 864e5;
// En Europe le paiement suit le détachement de deux jours de Bourse.
export function payDay(ex) { let d = ex; for (let n = 0; n < 2;) { d = addDays(d, 1); const w = parseDay(d).getUTCDay(); if (w && w < 6 && !/-(01-01|12-25|12-26|05-01)$/.test(d)) n++; } return d; }
// Dividendes du coffre, complétés par le robot : montant réel dès le détachement (à la quantité détenue la veille),
// date annoncée quand elle est connue, sinon même dividende que l'an passé, « estimé ».
export function dividendList(data, auto, hold, asOf) {
  const today = ymd(asOf); const end = ymd(addMonths(asOf, 12)); const out = (data.dividends || []).map((d) => ({ ...d }));
  if (!auto?.dividends) return out;
  const known = new Set();
  for (const p of [...data.positions, ...(data.gone || [])]) {
    const past = auto.dividends[p.id]; if (!past) continue; known.add(p.id);
    const near = (ex, n) => out.filter((d) => d.position === p.id && gapDays(d.ex, ex) <= n).sort((a, b) => gapDays(a.ex, ex) - gapDays(b.ex, ex))[0];
    const c = data.cash.find((x) => x.account === p.account); const from = c ? c.wasDate || cashDay(data, c) : data.meta?.positionsAsOf?.slice(0, 10) || '';
    const qtyNow = qtyOn(hold[p.id], today);
    for (const [ex, per] of past) {
      if (ex > today) continue; const old = near(ex, 25); const pay = old?.pay && gapDays(old.ex, ex) <= 3 && old.pay >= ex ? old.pay : payDay(ex);
      if (!old && pay <= from && !p.orders) continue; // reçu avant le relevé des espèces : déjà dans l'historique du coffre, sauf si les ordres donnent la vraie quantité
      const gross = r2(per * qtyOn(hold[p.id], addDays(ex, -1))); const real = { ex, pay, gross, status: 'confirmé', real: true };
      if (old) Object.assign(old, real); else if (gross > 0) out.push({ position: p.id, ...real });
    }
    if (p.gone) continue; // ligne vendue : ses dividendes reçus restent, plus rien à venir
    // Trois versements par an ou plus : le dernier montant est le bon repère. Sinon, celui de la même saison l'an passé.
    const often = past.filter((x) => x[0] > addDays(today, -380)).length >= 3 ? past.at(-1)?.[1] : null;
    const like = (ex) => often ?? [...past].sort((a, b) => gapDays(addDays(a[0], 364), ex) - gapDays(addDays(b[0], 364), ex))[0]?.[1];
    const nx = auto.next?.[p.id];
    if (nx && nx.ex > today && nx.ex <= end && past.length) {
      const old = near(nx.ex, 45); const d = { ex: nx.ex, pay: nx.pay || payDay(nx.ex) };
      if (old && !old.real) { if (old.status !== 'confirmé') Object.assign(old, d, { status: 'date annoncée' }); }
      else if (!old) out.push({ position: p.id, ...d, gross: r2(like(nx.ex) * qtyNow), status: 'date annoncée' });
    }
    for (const [ex] of past) { const e = addDays(ex, 364); if (e > today && e <= end && ex <= today && !near(e, 45) && qtyNow > 0) out.push({ position: p.id, ex: e, pay: payDay(e), gross: r2(like(e) * qtyNow), status: 'estimé' }); }
  }
  // Estimation dont la date est passée sans détachement constaté par le robot : elle n'a pas été reçue.
  const gone = new Set((data.gone || []).map((p) => p.id));
  return out.filter((d) => !d.real || d.gross > 0).filter((d) => !(gone.has(d.position) && !d.real && d.ex > today)).filter((d) => d.real || d.status === 'confirmé' || !known.has(d.position) || (d.pay || d.ex) > today);
}
// Encaissé une fois la date de paiement passée (à défaut, celle du détachement) ; à venir jusque-là.
export function splitDividends(list, asOf, months = 12) {
  const today = ymd(asOf); const end = ymd(addMonths(asOf, months)); const paid = (d) => (d.pay || d.ex) <= today;
  const by = (a, b) => a.ex.localeCompare(b.ex);
  return { received: list.filter(paid).sort(by), upcoming: list.filter((d) => !paid(d) && d.ex <= end).sort(by) };
}

// ---------- Immobilier ----------
export function priceFactor(steps, years) {
  // steps : [[durée en années, taux annuel], ...] appliqués successivement depuis l'estimation.
  let f = 1; let left = years;
  for (const [dur, rate] of steps) { const t = Math.min(left, dur); f *= Math.pow(1 + rate, t); left -= t; if (left <= 0) break; }
  return f;
}

// Prix du bien à une date passée : du prix d'achat à l'estimation d'aujourd'hui, en suivant l'indice officiel des prix
// (priceIndex : [[jour, indice]]) ; l'écart entre l'indice et l'estimation est réparti régulièrement sur la période. Sans indice : estimation constante.
export function pastPrice(im, day, today) {
  const ix = im.priceIndex; const from = im.purchaseDate?.length === 7 ? `${im.purchaseDate}-01` : im.purchaseDate;
  if (!ix?.length || !from || !(im.price > 0) || day >= today) return im.estimate;
  const at = (d) => { const j = ix.findIndex((x) => x[0] >= d); if (j < 0) return ix.at(-1)[1]; if (!j) return ix[0][1]; const [a, u] = ix[j - 1]; const [b, w] = ix[j]; return u + (w - u) * (parseDay(d) - parseDay(a)) / (parseDay(b) - parseDay(a)); };
  const d = day < from ? from : day; const t = (parseDay(d) - parseDay(from)) / (parseDay(today) - parseDay(from));
  const follow = (x) => im.price * at(x) / at(from);
  return follow(d) * Math.pow(im.estimate / follow(today), t);
}

export function resaleFees(im, rs, price, crd, monthlyRate) {
  const agency = r2(price * rs.agency);
  const ira = crd > 0 ? r2(Math.min(crd * monthlyRate * rs.iraMonths, crd * rs.iraCap)) : 0;
  const mainlevee = crd > 0 ? rs.mainlevee : 0;
  const fixed = rs.diagnostics + rs.syndic;
  return { agency, diagnostics: rs.diagnostics, syndic: rs.syndic, ira, mainlevee, total: r2(agency + fixed + ira + mainlevee), withoutAgency: r2(fixed + ira + mainlevee) };
}

export function computeImmo(data, asOfDate, scenarioId = 'reference') {
  const im = data.immo; const loan = data.loan; const rs = data.resale; const as = data.assumptions;
  const bank = loan.bank?.crd != null && loan.bank.paid > 0 && loan.bank.paid <= asOfPaid(loan, asOfDate) ? loan.bank : null;
  const rows = amortization(loan, bank);
  const paidRows = rows.filter((x) => x.date <= asOfDate);
  const nPaid = paidRows.length;
  // Montants payés connus à la date du relevé ; les échéances passées depuis s'y ajoutent.
  const nKnown = bank ? bank.paid : nPaid;
  const ins = insuranceSchedule(loan, rows, nKnown);
  const crd = nPaid ? paidRows[nPaid - 1].crd : loan.principal;
  const crdDate = bank && bank.paid === nPaid && bank.crdDate ? parseDay(bank.crdDate) : nPaid ? paidRows[nPaid - 1].date : null;
  const interestPaid = bank?.interestPaid != null ? r2(bank.interestPaid + sum(paidRows.slice(nKnown).map((x) => x.interest))) : sum(paidRows.map((x) => x.interest));
  const capitalPaid = r2(loan.principal - crd);
  const insurancePaid = loan.insurancePaid != null ? r2(loan.insurancePaid + sum(ins.slice(nKnown, nPaid).map((x) => x.prem))) : sum(ins.slice(0, nPaid).map((x) => x.prem));
  const next = rows[nPaid];
  const end = rows[rows.length - 1];
  const purchase = parseDay(im.purchaseDate);
  const m0 = monthIndex(purchase);
  const mNow = monthIndex(asOfDate);
  const idx = (m) => (m <= mNow ? 1 : Math.pow(1 + as.indexation, (m - mNow) / 12)); // niveaux saisis = niveaux actuels, indexés pour le futur seulement
  const ownerExtra = (m) => (im.chargesMonthly - im.chargesRecoverable + (im.taxeFonciere - im.teom) / 12 + im.maintenance / 12) * idx(m);
  const insAt = (i) => ins[i]?.prem ?? 0;
  const scenario = as.scenarios[scenarioId];
  const monthlyRate = loan.rate / 12;

  // Prix du bien au mois m : interpolation achat → estimation pour le passé, scénario pour le futur.
  const priceAt = (m, steps) => {
    if (m <= mNow) { const t = (m - m0) / Math.max(1, mNow - m0); return im.price + (im.estimate - im.price) * t; }
    return im.estimate * priceFactor(steps, (m - mNow) / 12);
  };

  const rr = Math.pow(1 + as.renterReturn, 1 / 12) - 1;
  const horizonMonths = loan.months; // 25 ans de possession
  // Mois k après l'achat : l'échéance rows[k] est payée ce mois-là (première échéance le mois de l'achat).
  const series = (steps) => {
    let renter = im.apport; let irrec = 0; const pts = [];
    for (let k = 0; k <= horizonMonths; k++) {
      const m = m0 + k;
      const row = rows[k];
      const extra = ownerExtra(m);
      const owner = (row ? row.payment + insAt(k) : 0) + extra;
      const rent = im.rent * idx(m);
      irrec += (row ? row.interest + insAt(k) : 0) + extra;
      renter = (k === 0 ? renter : renter * (1 + rr)) + (owner - rent);
      const crdK = row ? row.crd : 0;
      const price = priceAt(m, steps);
      const fees = resaleFees(im, rs, price, crdK, monthlyRate);
      const netSale = price - crdK - fees.total;
      const engaged = im.apport + (loan.principal - crdK);
      pts.push({ k, m, price, crd: crdK, netSale, renter, owner: netSale, gap: netSale - renter, engaged, irrec, bilan: netSale - engaged - irrec, fees });
    }
    return pts;
  };
  const pts = series(scenario.steps);
  const kNow = mNow - m0;
  const now = pts[Math.min(kNow, pts.length - 1)];
  const crossing = pts.find((p) => p.k > kNow && p.gap >= 0 && pts[p.k - 1].gap < 0) || (now.gap >= 0 ? now : null);

  // Revente aujourd'hui, ligne par ligne, avec l'estimation constatée.
  const feesNow = resaleFees(im, rs, im.estimate, crd, monthlyRate);
  const beforeFees = r2(im.estimate - crd);
  const netWithAgency = r2(beforeFees - feesNow.total);
  const netWithoutAgency = r2(beforeFees - feesNow.withoutAgency);
  const engaged = r2(im.apport + capitalPaid);
  const irrecNow = r2(now.irrec);
  const today = {
    estimate: im.estimate, crd, beforeFees, fees: feesNow, netWithAgency, netWithoutAgency, engaged,
    gapWithAgency: r2(netWithAgency - engaged), gapWithoutAgency: r2(netWithoutAgency - engaged),
    irrec: irrecNow, bilanWithAgency: r2(netWithAgency - engaged - irrecNow), bilanWithoutAgency: r2(netWithoutAgency - engaged - irrecNow),
    renter: r2(now.renter), ownerVsRenter: r2(netWithAgency - now.renter),
  };

  // Prix requis à 25 ans : bilan complet à zéro à la fin du prêt.
  const last = pts[horizonMonths];
  const outlay = last.engaged + last.irrec; // tout l'argent mis
  const fixedEnd = rs.diagnostics + rs.syndic; // plus de dette : ni indemnités ni mainlevée
  const required = r2((outlay + fixedEnd) / (1 - rs.agency));
  const yearsLeft = (horizonMonths - kNow) / 12;
  const requiredRate = Math.pow(required / im.estimate, 1 / yearsLeft) - 1;
  const endDate = addMonths(purchase, horizonMonths);

  const horizons = [0, 5, 10, 15, 20, 25].map((y) => {
    if (y === 0) return { years: 0, k: kNow, date: asOfDate, price: im.estimate, crd, fees: feesNow, netSale: netWithAgency, engaged, gapMoney: r2(netWithAgency - engaged), renter: r2(now.renter), gapRenter: r2(netWithAgency - now.renter), bilan: r2(netWithAgency - engaged - irrecNow) };
    const k = y === 0 ? kNow : y * 12;
    const p = pts[Math.min(k, pts.length - 1)];
    return { years: y, k, date: addMonths(purchase, k), price: r2(p.price), crd: r2(p.crd), fees: p.fees, netSale: r2(p.netSale), engaged: r2(p.engaged), gapMoney: r2(p.netSale - p.engaged), renter: r2(p.renter), gapRenter: r2(p.gap), bilan: r2(p.bilan) };
  });

  const paidOnPrice = r2(im.apportOnPrice + capitalPaid);
  const loanInfo = {
    rows, nPaid, crd, crdDate, crdBank: loan.bank?.crd ?? null, interestPaid, capitalPaid, insurancePaid,
    next: next ? { date: next.date, capital: next.capital, interest: next.interest, payment: next.payment, insurance: ins[nPaid]?.prem ?? loan.insuranceNow } : null,
    end: end.date, monthsLeft: rows.length - nPaid,
    milestones: [0.25, 0.5, 1].map((q) => { const target = loan.principal * q; const row = rows.find((x) => loan.principal - x.crd >= target - 0.005); return { q, date: row?.date ?? end.date, reached: row ? row.date <= asOfDate : false }; }),
    paidShare: capitalPaid / loan.principal,
    insuranceNow: loan.insuranceNow,
  };

  // Scénario locatif, avant impôts.
  const rentGross = im.rent * 12;
  const rentCollected = rentGross * (1 - im.vacancy);
  const ownerCosts = (im.chargesMonthly - im.chargesRecoverable) * 12 + (im.taxeFonciere - im.teom) + im.maintenance;
  const cashflow = (rentCollected + im.chargesRecoverable * 12 * (1 - im.vacancy) - (loan.payment + loan.insuranceNow) * 12 - im.chargesMonthly * 12 - im.taxeFonciere - im.maintenance + im.teom * (1 - im.vacancy)) / 12;
  const micro = rentCollected * 0.7 * (data.tax.tmi + data.tax.psFoncier);
  const reelBase = rentCollected - ownerCosts - (next ? next.interest * 12 : 0) - loan.insuranceNow * 12;
  const reel = Math.max(0, reelBase) * (data.tax.tmi + data.tax.psFoncier);
  const taxYear = Math.min(micro, reel); // le propriétaire retient le régime le moins coûteux
  const rental = { rentGross, rentCollected, cashflow: r2(cashflow), taxYear: r2(taxYear), taxRegime: reel < micro ? 'réel' : 'micro-foncier', cashflowAfterTax: r2(cashflow - taxYear / 12), grossYield: rentGross / im.estimate, netYield: (rentCollected - ownerCosts) / im.estimate, micro: r2(micro), reel: r2(reel), reelBase: r2(reelBase) };

  return { today, pts, kNow, crossing, required, requiredRate, endDate, horizons, loan: loanInfo, paidOnPrice, paidOnPriceShare: paidOnPrice / im.price, rental, scenario };
}

// ---------- Patrimoine ----------
export function computeWealth(fin, immo) {
  return {
    before: r2(fin.total.value + immo.today.beforeFees),
    net: r2(fin.total.net + immo.today.netWithAgency),
  };
}

// ---------- Estimation du bien : ventes réelles (DVF) + annonces comparables ----------
// Principe : les ventes réelles donnent la base fiable mais ancienne (publiées 2 fois par an), les annonces donnent
// la tendance du jour mais sont des prix demandés : on les décote avant de les mélanger. Le résultat est calé sur
// l'estimation de référence du coffre (qui connaît le bien : étage, parking, vente voisine), de sorte que seules
// les variations du marché la font bouger.
const wMedian = (xs, ws) => { // médiane pondérée
  const a = xs.map((x, i) => [x, ws[i]]).sort((p, q) => p[0] - q[0]); const tot = a.reduce((s, p) => s + p[1], 0); let acc = 0;
  for (const [x, w] of a) { acc += w; if (acc >= tot / 2) return x; }
  return a.length ? a[a.length - 1][0] : null;
};
const wQuantile = (xs, ws, q) => {
  const a = xs.map((x, i) => [x, ws[i]]).sort((p, r) => p[0] - r[0]); const tot = a.reduce((s, p) => s + p[1], 0); let acc = 0;
  for (const [x, w] of a) { acc += w; if (acc >= tot * q) return x; }
  return a.length ? a[a.length - 1][0] : null;
};
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
// Poids d'un bien comparé : surface et nombre de pièces proches, récent, proche du quartier.
export function comparableStats(items, target, asOfDay, { halfLifeMonths = 9, maxAgeMonths = 36, ageOf = null } = {}) {
  const asOf = parseDay(asOfDay);
  const rows = [];
  for (const c of items) {
    const ppsm = c.p / c.s; if (!(ppsm > 500 && ppsm < 20000)) continue;
    if (c.s < target.surface * 0.7 || c.s > target.surface * 1.35) continue;
    if (target.rooms && c.r && Math.abs(c.r - target.rooms) > 1) continue;
    let age = 0;
    if (c.d) { const d = parseDay(c.d); if (d > asOf) continue; age = (monthIndex(asOf) - monthIndex(d)); if (age > maxAgeMonths) continue; }
    const sim = Math.exp(-2.5 * Math.abs(Math.log(c.s / target.surface))) * (!target.rooms || !c.r || c.r === target.rooms ? 1 : 0.5);
    const near = c.m == null ? 0.7 : 1 / (1 + (c.m / 1000) ** 2);
    rows.push({ ppsm, w: sim * Math.pow(0.5, age / halfLifeMonths) * near, d: c.d || null, c });
  }
  if (rows.length < 3) return { n: rows.length, ppsm: null, neff: 0 };
  const med0 = wMedian(rows.map((r) => r.ppsm), rows.map(() => 1));
  const kept = rows.filter((r) => r.ppsm > med0 * 0.55 && r.ppsm < med0 * 1.7); // ventes partielles, viager, erreurs de saisie
  const ws = kept.map((r) => r.w); const xs = kept.map((r) => r.ppsm);
  const sw = ws.reduce((s, w) => s + w, 0); const neff = sw ** 2 / ws.reduce((s, w) => s + w * w, 0);
  const ppsm = wMedian(xs, ws);
  const top = [...kept].sort((a, b) => b.w - a.w).slice(0, 8).map((r) => r.c);
  return { n: kept.length, ppsm, neff, top, iqr: (wQuantile(xs, ws, 0.75) - wQuantile(xs, ws, 0.25)) / ppsm, newest: kept.reduce((m, r) => (r.d && r.d > m ? r.d : m), '') || null };
}

// im : fiche du bien du coffre ; dvf : { comps: [[date, prix, surface, pièces, distance]] } ; listings : { items: [{p, s, r, ...}], discount }.
export function marketEstimate(im, dvf, listings, todayDay) {
  const target = { surface: im.surface, rooms: im.rooms || +(/\bT(\d)\b/.exec(im.type || '') || [])[1] || null };
  const base = im.estimate; const refDay = im.estimateDate;
  const comps = (dvf?.comps || []).map((x) => ({ d: x[0], p: x[1], s: x[2], r: x[3], m: x[4], a: x[5] || null, la: x[6] ?? null, lo: x[7] ?? null }));
  const now = comparableStats(comps, target, todayDay);
  const ref = comparableStats(comps, target, refDay);
  if (!(now.ppsm > 0) || now.neff < 5) return { ok: false, reason: 'ventes comparables insuffisantes', dvf: now };
  const q = ref.ppsm > 0 ? clamp(base / (im.surface * ref.ppsm), 0.85, 1.2) : 1;
  const disc = clamp(listings?.discount ?? 0.05, 0, 0.12);
  const lst = listings?.items?.length ? comparableStats(listings.items.map((x) => ({ ...x, d: x.d || null, m: null })), target, todayDay, { halfLifeMonths: 3, maxAgeMonths: 6 }) : { n: 0, ppsm: null, neff: 0 };
  const lstOk = lst.ppsm > 0 && lst.neff >= 3;
  const wl = lstOk ? Math.min(0.5, 0.5 * lst.neff / (lst.neff + 4)) : 0;
  const lstAdj = lstOk ? lst.ppsm * (1 - disc) : null;
  const mix = (1 - wl) * now.ppsm + (lstOk ? wl * lstAdj : 0);
  let est = q * mix * im.surface; let flag = null;
  if (est > base * 1.15 || est < base * 0.85) { est = clamp(est, base * 0.85, base * 1.15); flag = 'écart fort avec l\'estimation de référence, à vérifier'; }
  const spread = clamp(0.4 * (now.iqr || 0.25) / Math.sqrt(Math.max(1, (now.neff + (lstOk ? lst.neff : 0)) / 4)), 0.025, 0.08);
  const round = (x, k) => Math.round(x / k) * k;
  return { ok: true, estimate: round(est, 100), low: round(est * (1 - spread), 500), high: round(est * (1 + spread), 500), date: todayDay, flag,
    ppsm: Math.round(est / im.surface), q, wl, discount: disc, dvf: { ppsm: Math.round(now.ppsm), n: now.n, neff: now.neff, newest: now.newest, top: now.top }, listings: lstOk ? { ppsm: Math.round(lst.ppsm), adj: Math.round(lstAdj), n: lst.n } : { n: lst.n } };
}
// Ventes de la même résidence que le bien, les plus récentes d'abord. res : { voie, numbers } (gardé chiffré avec le plan).
export function residenceSales(comps, res) {
  if (!res?.voie || !res.numbers?.length) return [];
  return (comps || []).map((x) => ({ d: x[0], p: x[1], s: x[2], r: x[3], m: x[4], a: x[5] || null })).filter((x) => {
    const a = /^(\d+)(?:\s+(?:BIS|TER|B|T|Q|[A-Z]))?\s+([^,]+)/.exec(x.a || '');
    return !!a && res.numbers.includes(+a[1]) && a[2].trim() === res.voie;
  }).sort((a, b) => (a.d < b.d ? 1 : -1));
}
// Remplace l'estimation du coffre par l'estimation de marché, en gardant l'ancienne en référence.
export function applyMarket(im, m) {
  if (!im || !m?.ok) return im;
  return { ...im, estimateRef: { estimate: im.estimate, low: im.estimateLow, high: im.estimateHigh, date: im.estimateDate },
    estimate: m.estimate, estimateLow: m.low, estimateHigh: m.high, estimateDate: m.date, market: m };
}
