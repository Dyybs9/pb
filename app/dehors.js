// Le dehors de la vue 3D : quartier, immeuble et ce qu'on voit des fenêtres.
// Aucune adresse ni cote ici : tout vient de plan.outside (data/plan3d.json, chiffré).
// Repère « immeuble » en mètres : u le long de la façade du plan, v vers l'intérieur ; l'origine est un de ses angles.

// S.tri(a, b, c, normale, couleur, opacité) ; T : { ox, oz (décalage du repère), of (couleur), accent }.
function kit(S, T) {
  const P = (u, v, y) => [u + T.ox, y, v + T.oz];
  const tri = (a, b, c, col, al = 1) => {
    const p = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const q = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]; const l = Math.hypot(...n) || 1;
    const s = n[1] < 0 && Math.abs(n[1]) > 0.7 * l ? -l : l; // les surfaces à plat regardent vers le haut
    S.tri(a, b, c, [n[0] / s, n[1] / s, n[2] / s], col, al);
  };
  const quad = (a, b, c, d, col, al) => { tri(a, b, c, col, al); tri(a, c, d, col, al); };
  const wall = (a, b, y0, y1, col, al) => quad(P(a[0], a[1], y0), P(b[0], b[1], y0), P(b[0], b[1], y1), P(a[0], a[1], y1), col, al);
  const flat = (r, y, col, al) => quad(P(r[0], r[1], y), P(r[2], r[1], y), P(r[2], r[3], y), P(r[0], r[3], y), col, al);
  const box = (r, y0, y1, col, al) => {
    const c = [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]];
    c.forEach((p, i) => wall(p, c[(i + 1) % 4], y0, y1, col, al)); flat(r, y1, col, al);
  };
  return { P, tri, quad, wall, flat, box, of: T.of };
}
const pairs = (a) => Array.from({ length: a.length / 2 }, (_, i) => [a[2 * i], a[2 * i + 1]]);
const area = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
// Découpe un contour quelconque en triangles (oreilles successives).
export function ears(pts) {
  const p = area(pts) > 0 ? [...pts] : [...pts].reverse(); const out = [];
  const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  let guard = p.length * p.length;
  for (let i = 0; p.length > 3 && guard-- > 0; i++) {
    const n = p.length; const a = p[(i + n - 1) % n]; const b = p[i % n]; const c = p[(i + 1) % n];
    if (side(a, b, c) <= 0) continue;
    if (p.some((q) => q !== a && q !== b && q !== c && side(a, b, q) >= 0 && side(b, c, q) >= 0 && side(c, a, q) >= 0)) continue;
    out.push([a, b, c]); p.splice(i % n, 1);
  }
  if (p.length === 3) out.push(p);
  return out;
}
const centre = (p) => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];

// Des fenêtres régulières sur une façade (a → b), pour les bâtiments dont on ne connaît que le contour.
function panes(K, a, b, out, y0, floors, col) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const n = Math.floor((L - 0.6) / 3); if (n < 1) return;
  const d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; const at = (t) => [a[0] + d[0] * t + out[0] * 0.06, a[1] + d[1] * t + out[1] * 0.06];
  for (let i = 0; i < n; i++) {
    const t = (L - n * 3) / 2 + i * 3 + 0.9;
    for (let f = 0; f < floors; f++) K.wall(at(t), at(t + 1.2), y0 + f * 2.9 + 0.8, y0 + f * 2.9 + 2.2, col);
  }
}
const outward = (pts, i) => {
  const a = pts[i]; const b = pts[(i + 1) % pts.length]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const s = area(pts) > 0 ? 1 : -1; return [(s * (b[1] - a[1])) / L, (-s * (b[0] - a[0])) / L];
};

// Toit de tuiles à pentes, pour un immeuble allongé le long de u.
function hipRoof(K, poly, top, rise) {
  const c = centre(poly); const inner = poly.map((p) => [c[0] + (p[0] - c[0]) * 0.5, c[1] + (p[1] - c[1]) * 0.28]);
  const roof = K.of('#b5745a'); const y1 = top + rise;
  poly.forEach((a, i) => { const j = (i + 1) % poly.length; K.quad(K.P(a[0], a[1], top), K.P(poly[j][0], poly[j][1], top), K.P(inner[j][0], inner[j][1], y1), K.P(inner[i][0], inner[i][1], y1), roof); });
  for (const t of ears(inner)) K.tri(...t.map((q) => K.P(q[0], q[1], y1)), K.of('#a86a52'));
}

function building(K, [h, kind, raw], i, g) {
  const p = pairs(raw); if (p.length < 3) return;
  const col = K.of(['#8d7b67', '#e3dac7', '#d9cfbc', '#cfcfc9', '#d6d3cc'][kind] || BEIGE); const top = g + h;
  const c = centre(p);
  if (kind === 5) { // les autres immeubles de la résidence : mêmes matériaux et même toit que le nôtre
    p.forEach((a, j) => {
      const b = p[(j + 1) % p.length];
      K.wall(a, b, g, g + 3, K.of(WOOD)); K.wall(a, b, g + 3, top, col);
      panes(K, a, b, outward(p, j), g + 0.1, Math.floor((h - 0.5) / 2.9), K.of('#66758a'));
    });
    return hipRoof(K, p, top, 2.6);
  }
  p.forEach((a, j) => K.wall(a, p[(j + 1) % p.length], g, top, col));
  if (kind === 1) { // maison : toit à pentes
    const roof = K.of(i % 3 ? '#a9715c' : '#70747d'); const peak = K.P(c[0], c[1], top + 2.2);
    p.forEach((a, j) => { const b = p[(j + 1) % p.length]; K.tri(K.P(a[0], a[1], top), K.P(b[0], b[1], top), peak, roof); });
  } else for (const t of ears(p)) K.tri(...t.map((q) => K.P(q[0], q[1], top)), K.of(kind ? '#a7a6a1' : '#6e6a64'));
  if (kind === 2 && Math.hypot(c[0], c[1]) < 140) p.forEach((a, j) => panes(K, a, p[(j + 1) % p.length], outward(p, j), g, Math.floor((h - 0.5) / 2.9), K.of('#66758a')));
}

// Arbres : en hiver, un tronc et des branches qui laissent voir au travers ; pins et sapins restent pleins.
function tree(K, [u, v, r, h, kind], i, g) {
  const trunk = K.of('#776a5c'); const t = 0.14;
  K.wall([u - t, v], [u + t, v], g, g + h * 0.55, trunk); K.wall([u, v - t], [u, v + t], g, g + h * 0.55, trunk);
  const sides = kind === 2 ? 9 : 6;
  const ring = (k, y) => Array.from({ length: sides }, (_, j) => { const a = (j / sides) * 2 * Math.PI + i; const q = r * k * (j % 2 ? 0.82 : 1); return K.P(u + q * Math.cos(a), v + q * Math.sin(a), g + y); });
  const crown = (layers, col, al) => {
    for (let l = 0; l + 1 < layers.length; l++) {
      const a = ring(...layers[l]); const b = ring(...layers[l + 1]);
      for (let j = 0; j < sides; j++) K.quad(a[j], a[(j + 1) % sides], b[(j + 1) % sides], b[j], col, al);
    }
  };
  if (kind === 2) return crown([[0.12, h * 0.3], [0.85, h * 0.5], [1, h * 0.68], [0.65, h * 0.87], [0.05, h]], K.of('#48684a'));
  if (kind === 1) return crown([[0.8, h * 0.2], [0.02, h]], K.of('#5b7257'));
  const col = K.of(['#8f8377', '#7f7468', '#9a8e80', '#877b6e'][i % 4]);
  const twig = (a, b, w) => K.quad(K.P(a[0] - w, a[1], a[2]), K.P(a[0] + w, a[1], a[2]), K.P(b[0] + w / 4, b[1], b[2]), K.P(b[0] - w / 4, b[1], b[2]), col);
  const far = Math.hypot(u, v) > 110;
  for (let j = 0; j < (far ? 5 : 11); j++) {
    const a = j * 2.4 + i; const k = j / (far ? 5 : 11); const y = g + h * (0.3 + 0.45 * k); const q = r * (1 - 0.5 * k);
    const from = [u, v, y]; const to = [u + q * Math.cos(a), v + q * Math.sin(a), y + h * 0.28];
    twig(from, to, 0.09);
    if (!far) for (const s of [-0.7, 0.6]) {
      const mid = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2];
      twig(mid, [mid[0] + q * 0.55 * Math.cos(a + s), mid[1] + q * 0.55 * Math.sin(a + s), mid[2] + h * 0.17], 0.04);
    }
  }
  twig([u, v, g + h * 0.5], [u, v, g + h], 0.1);
  if (far) crown([[0.2, h * 0.35], [0.9, h * 0.6], [0.7, h * 0.82], [0.1, h]], col, 0.45);
}

function pylon(K, [u, v, h], g) {
  const col = K.of('#6d7279'); const e = 0.22;
  const half = (y) => 3.6 - (3.0 * y) / h;
  const bar = (a, b) => { // poutre entre deux points [du, dv, y]
    const p = (q, d) => K.P(u + q[0], v + q[1], g + q[2] + d);
    K.quad(p(a, -e), p(b, -e), p(b, e), p(a, e), col);
  };
  const corners = (y) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => [x * half(y), z * half(y), y]);
  for (let y = 0; y < h - 1; y += 7) {
    const a = corners(y); const b = corners(Math.min(h, y + 7));
    for (let j = 0; j < 4; j++) { bar(a[j], b[j]); bar(a[j], b[(j + 1) % 4]); bar(b[j], b[(j + 1) % 4]); }
  }
  for (const y of [h - 1, h - 7, h - 13]) bar([-6, 0, y], [6, 0, y]);
}

// Le quartier, sans notre immeuble.
export function around(S, o, T) {
  const K = kit(S, T); const g = o.ground;
  const R = 2600; K.flat([-R, -R, R, R], g - 0.08, K.of('#b2b598'));
  for (const [type, raw] of o.zones || []) {
    const water = type === 'water';
    for (const t of ears(pairs(raw))) K.tri(...t.map((q) => K.P(q[0], q[1], g + (water ? 0.02 : -0.02))), K.of(water ? '#7f99ae' : '#8d8d72'));
  }
  const style = { road: ['#8f9197', 0.05], path: ['#c9bfaa', 0.09], rail: ['#82705f', 0.07] };
  for (const [type, w, raw] of o.lines || []) {
    const p = pairs(raw);
    for (let i = 0; i + 1 < p.length; i++) {
      const [a, b] = [p[i], p[i + 1]]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!L) continue;
      if (type === 'wall') { K.wall(a, b, g, g + w, K.of('#a9abae')); continue; }
      const d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; const e = w * 0.2; const n = [(-d[1] * w) / 2, (d[0] * w) / 2];
      const s = [a[0] - d[0] * e, a[1] - d[1] * e]; const t = [b[0] + d[0] * e, b[1] + d[1] * e]; const [col, y] = style[type] || style.road;
      K.quad(K.P(s[0] + n[0], s[1] + n[1], g + y), K.P(t[0] + n[0], t[1] + n[1], g + y), K.P(t[0] - n[0], t[1] - n[1], g + y), K.P(s[0] - n[0], s[1] - n[1], g + y), K.of(col));
    }
  }
  (o.buildings || []).forEach((b, i) => building(K, b, i, g));
  (o.trees || []).forEach((t, i) => tree(K, t, i, g));
  for (const p of o.pylons || []) pylon(K, p, g);
  for (const [a, b, c, d] of o.cables || []) {
    const L = Math.hypot(c - a, d - b) || 1; const n = [-(d - b) / L, (c - a) / L];
    for (const k of [-5, 0, 5]) K.wall([a + n[0] * k, b + n[1] * k], [c + n[0] * k, d + n[1] * k], g + 38, g + 38.12, K.of('#7d828a'));
  }
}

const BEIGE = '#e8ddc6'; const WOOD = '#8b6a49'; const BRONZE = '#8a6c48';
// Garde-corps en tôle perforée : panneau un peu transparent, lisses et montants pleins.
function rail(K, a, b, y) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  const at = (t) => [a[0] + d[0] * t, a[1] + d[1] * t]; const n = Math.max(1, Math.round(L / 0.75));
  K.wall(a, b, y - 0.12, y + 1.04, K.of(BRONZE), 0.55);
  for (const h of [-0.14, 1.04]) K.wall(a, b, y + h, y + h + 0.06, K.of('#77603f'));
  for (let i = 0; i <= n; i++) K.wall(at((i / n) * (L - 0.05)), at((i / n) * (L - 0.05) + 0.05), y - 0.14, y + 1.08, K.of('#77603f'));
}

// Façade a → b percée de trous [de, à, y0, y1] (mètres le long de la façade).
function pierced(K, a, b, y0, y1, holes, col) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const at = (t) => [a[0] + ((b[0] - a[0]) * t) / L, a[1] + ((b[1] - a[1]) * t) / L];
  const cuts = [...new Set([0, L, ...holes.flatMap((h) => [h[0], h[1]])])].filter((t) => t >= 0 && t <= L).sort((p, q) => p - q);
  for (let i = 0; i + 1 < cuts.length; i++) {
    const [s, e] = [cuts[i], cuts[i + 1]]; let y = y0;
    for (const h of holes.filter((q) => q[0] <= s + 1e-6 && q[1] >= e - 1e-6).sort((p, q) => p[2] - q[2])) {
      if (h[2] > y) K.wall(at(s), at(e), y, h[2], col);
      y = Math.max(y, h[3]);
    }
    if (y < y1) K.wall(at(s), at(e), y, y1, col);
  }
}

// Ouvertures de nos deux façades, lues sur le plan : f = 'n' (façade du plan) ou 'w' (pignon de la loggia).
function openings(plan) {
  const o = plan.outside; const u = plan.unit; const [x0, z0] = o.origin;
  return (plan.windows || []).map((w) => {
    const flat = w.o[2] - w.o[0] > w.o[3] - w.o[1];
    if (flat && w.o[1] - z0 < u) return { f: 'n', a: (w.o[0] - x0) / u, b: (w.o[2] - x0) / u, door: (w.b || 0) < 0.1 };
    if (!flat && w.o[0] - x0 < u) return { f: 'w', a: (w.o[1] - z0) / u, b: (w.o[3] - z0) / u, door: false };
    return null;
  }).filter(Boolean);
}

// Notre immeuble vu de dehors : deux logements par façade, en miroir ; le nôtre est entouré.
export function building1(S, plan, T) {
  const o = plan.outside; const K = kit(S, T); const g = o.ground; const H = o.own.h; const top = g + H;
  const poly = pairs(o.own.poly); const u = plan.unit; const [x0, z0] = o.origin;
  const W = Math.max(...poly.map((p) => p[0])); const D = Math.max(...poly.filter((p) => p[0] < 1).map((p) => p[1]));
  const floors = [g + 0.1, 0, 3, 6].filter((y) => y + 2.3 < top);
  const lg = plan.rooms.find((r) => r.id === 'loggia')?.rects[0];
  const L = lg ? { a: (lg[1] - z0) / u, b: (lg[3] - z0) / u, d: (lg[2] - x0) / u } : null;
  const mine = openings(plan);
  const north = mine.filter((w) => w.f === 'n'); const west = mine.filter((w) => w.f === 'w' && (!L || w.a > L.b));
  const edges = poly.map((a, i) => [a, poly[(i + 1) % poly.length], outward(poly, i)]);
  for (const [a, b, n] of edges) {
    const face = n[1] < -0.9 ? 'n' : n[0] < -0.9 ? 'w' : '';
    const loggias = face === 'w' && L ? [3, 6].map((y) => y - 3).filter((y) => y + 2.6 < top) : [];
    const along = (p) => Math.hypot(p[0] - a[0], p[1] - a[1]);
    const holes = loggias.map((y) => { const s = along([0, L.a]); const e = along([0, L.b]); return [Math.min(s, e), Math.max(s, e), y, y + 2.6]; });
    pierced(K, a, b, g, g + 3, holes, K.of(WOOD));
    pierced(K, a, b, g + 3, top, holes, K.of(BEIGE));
    // bardage : joints verticaux
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let t = 0.3; t < len; t += 0.45) {
      const q = [a[0] + ((b[0] - a[0]) * t) / len + n[0] * 0.02, a[1] + ((b[1] - a[1]) * t) / len + n[1] * 0.02];
      const q2 = [q[0] + ((b[0] - a[0]) * 0.04) / len, q[1] + ((b[1] - a[1]) * 0.04) / len];
      K.wall(q, q2, g, g + 3, K.of('#6f5238'));
    }
    if (!face) { panes(K, a, b, n, g + 0.1, floors.length, K.of('#66758a')); continue; }
    // fenêtres : celles du plan, répétées à chaque étage et en miroir sur l'autre moitié
    const mirror = face === 'n' ? W : D;
    for (const w of face === 'n' ? north : west) {
      for (const [s, e] of [[w.a, w.b], [mirror - w.b, mirror - w.a]]) {
        for (const y of floors) {
          const at = (t, out) => (face === 'n' ? [t, a[1] - out] : [-out, t]);
          const [b0, b1] = w.door ? [0.05, 2.2] : [0.9, 2.2];
          K.wall(at(s, 0.04), at(e, 0.04), y + b0, y + b1, K.of('#f2f1ed'));
          const m = (s + e) / 2;
          for (const [p, q] of [[s + 0.07, m - 0.03], [m + 0.03, e - 0.07]]) K.wall(at(p, 0.06), at(q, 0.06), y + b0 + 0.07, y + b1 - 0.07, K.of('#6b7f99'));
          if (w.door && y > g + 1) rail(K, at(s - 0.05, 0.14), at(e + 0.05, 0.14), y);
        }
      }
    }
  }
  // Loggias en creux, garde-corps en saillie.
  if (L) for (const y of [0, 3].filter((q) => q + 2.6 < top)) {
    const back = K.of(BEIGE);
    K.wall([L.d, L.a], [L.d, L.b], y, y + 2.6, back);
    for (const v of [L.a, L.b]) K.wall([0, v], [L.d, v], y, y + 2.6, back);
    K.flat([0, L.a, L.d, L.b], y + 0.02, K.of('#8c6d4f')); K.flat([-0.12, L.a, L.d, L.b], y + 2.6, K.of('#d9d3c4'));
    K.wall([L.d - 0.03, L.a + 0.25], [L.d - 0.03, L.b - 0.3], y + 0.05, y + 2.2, K.of('#7389a5'));
    K.box([-0.16, L.a - 0.05, 0.02, L.b + 0.05], y - 0.18, y, K.of('#c9c2b2'));
    rail(K, [-0.16, L.a - 0.05], [-0.16, L.b + 0.05], y);
    rail(K, [-0.16, L.a - 0.05], [0, L.a - 0.05], y); rail(K, [-0.16, L.b + 0.05], [0, L.b + 0.05], y);
  }
  hipRoof(K, poly, top, o.own.roof);
  // Notre logement : un cadre de couleur autour de ses deux façades.
  const xs = plan.rooms.flatMap((r) => r.rects.flatMap((q) => [q[0], q[2]])); const zs = plan.rooms.flatMap((r) => r.rects.flatMap((q) => [q[1], q[3]]));
  const eu = (Math.max(...xs) - x0) / u; const ev = (Math.max(...zs) - z0) / u; const k = K.of(T.accent); const e = 0.16; const off = 0.24;
  for (const y of [-0.2, 2.7]) { K.box([-off, -off, eu, -off + e], y, y + e, k); K.box([-off, -off, -off + e, ev], y, y + e, k); }
  for (const [a, v] of [[-off, -off], [eu - e, -off], [-off, ev - e]]) K.box([a, v, a + e, v + e], -0.2, 2.86, k);
}

// Vu de l'intérieur : plafonds, et les garde-corps devant les portes-fenêtres.
export function ceiling(S, plan, T) {
  const o = plan.outside; const K = kit(S, T); const u = plan.unit; const [x0, z0] = o.origin;
  const local = (r) => [(r[0] - x0) / u, (r[1] - z0) / u, (r[2] - x0) / u, (r[3] - z0) / u];
  for (const room of plan.rooms) {
    if (room.id === 'loggia') { for (const r of room.rects) { const q = local(r); K.flat([q[0] - 0.12, q[1], q[2], q[3]], 2.6, K.of('#dcd7ca')); } continue; }
    for (const r of room.rects) { const q = local(r); K.flat([q[0] - 0.08, q[1] - 0.08, q[2] + 0.08, q[3] + 0.08], plan.height + 0.02, K.of('#f4f3f0')); }
  }
  for (const w of openings(plan)) if (w.f === 'n' && w.door) rail(K, [w.a - 0.05, -0.14], [w.b + 0.05, -0.14], 0);
}
