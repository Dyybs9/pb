// Le dehors de la vue 3D : quartier, immeuble, loggia et abords des fenêtres.
// Aucune adresse ni cote ici : tout vient de plan.outside (data/plan3d.json, chiffré).
// Repère « immeuble » en mètres : u le long de la façade du plan, v vers l'intérieur ; l'origine est un de ses angles.
// Matières (voir reel.js) : 1 crépi, 2 tôle perforée, 3 caillebotis, 4 sol, 5 enrobé, 6 arbre, 7 tuiles, 8 béton, 9 bois, 10 eau, 11 bardage.

const M = { render: 1, mesh: 2, deck: 3, ground: 4, road: 5, tile: 7, concrete: 8, timber: 9, water: 10, cladding: 11, setts: 12 };

// Un lot de triangles pleins et translucides. T : { ox, oz (décalage du repère), of (couleur) }.
function kit(T) {
  const full = []; const see = [];
  const P = (u, v, y) => [u + T.ox, y, v + T.oz];
  // uv : [[u,v] × 3] ; al : un nombre ou une opacité par sommet.
  const tri = (a, b, c, col, al = 1, m = 0, uv = null) => {
    const p = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const q = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]; const l = Math.hypot(...n) || 1;
    const s = n[1] < 0 && Math.abs(n[1]) > 0.7 * l ? -l : l; // les surfaces à plat regardent vers le haut
    const list = Array.isArray(al); const out = m === M.mesh || (list ? al.some((x) => x < 1) : al < 1) ? see : full;
    [a, b, c].forEach((v, i) => out.push(v[0], v[1], v[2], n[0] / s, n[1] / s, n[2] / s, col[0], col[1], col[2], list ? al[i] : al, uv ? uv[i][0] : 0, uv ? uv[i][1] : 0, m));
  };
  const quad = (a, b, c, d, col, al = 1, m = 0, uv = null) => {
    const list = Array.isArray(al);
    tri(a, b, c, col, list ? [al[0], al[1], al[2]] : al, m, uv && [uv[0], uv[1], uv[2]]);
    tri(a, c, d, col, list ? [al[0], al[2], al[3]] : al, m, uv && [uv[0], uv[2], uv[3]]);
  };
  const wall = (a, b, y0, y1, col, al, m) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    quad(P(a[0], a[1], y0), P(b[0], b[1], y0), P(b[0], b[1], y1), P(a[0], a[1], y1), col, al, m, [[0, y0], [L, y0], [L, y1], [0, y1]]);
  };
  const flat = (r, y, col, al, m) => quad(P(r[0], r[1], y), P(r[2], r[1], y), P(r[2], r[3], y), P(r[0], r[3], y), col, al, m, [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]]);
  const box = (r, y0, y1, col, al, m) => {
    const c = [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]];
    c.forEach((p, i) => wall(p, c[(i + 1) % 4], y0, y1, col, al, m)); flat(r, y1, col, al, m);
  };
  // Ombre douce au sol : une bande qui s'éteint en s'éloignant du bord a → b, vers out.
  const shade = (a, b, out, y, w, strength) => quad(P(a[0], a[1], y), P(b[0], b[1], y), P(b[0] + out[0] * w, b[1] + out[1] * w, y), P(a[0] + out[0] * w, a[1] + out[1] * w, y), [0.06, 0.07, 0.09], [strength, strength, 0, 0]);
  const done = () => ({ full: new Float32Array(full), see: new Float32Array(see) });
  return { P, tri, quad, wall, flat, box, shade, done, of: T.of };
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
const outward = (pts, i) => {
  const a = pts[i]; const b = pts[(i + 1) % pts.length]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const s = area(pts) > 0 ? 1 : -1; return [(s * (b[1] - a[1])) / L, (-s * (b[0] - a[0])) / L];
};

const BEIGE = '#e3e1d9'; const WOOD = '#8a7765'; const BRONZE = '#654c36'; const DARK = '#47372a'; const GLASS = '#62748c'; const FRAME = '#eceae4';

// Des fenêtres régulières sur une façade (a → b), avec leur encadrement.
function panes(K, a, b, out, y0, floors, col, framed) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const n = Math.floor((L - 0.6) / 3); if (n < 1) return;
  const d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; const at = (t, k = 0.06) => [a[0] + d[0] * t + out[0] * k, a[1] + d[1] * t + out[1] * k];
  for (let i = 0; i < n; i++) {
    const t = (L - n * 3) / 2 + i * 3 + 0.9;
    for (let f = 0; f < floors; f++) {
      const y = y0 + f * 2.9;
      if (framed) { K.wall(at(t - 0.07, 0.04), at(t + 1.27, 0.04), y + 0.72, y + 2.28, K.of(FRAME)); K.wall(at(t + 0.56, 0.08), at(t + 0.64, 0.08), y + 0.8, y + 2.2, K.of(FRAME)); }
      K.wall(at(t), at(t + 1.2), y + 0.8, y + 2.2, col);
    }
  }
}

// Toit de tuiles à quatre pentes, pour un immeuble allongé le long de u, avec sa gouttière.
function hipRoof(K, poly, top, rise, kx = 0.5, ky = 0.28, tint = null) {
  const c = centre(poly); const big = poly.map((p) => [p[0] + (p[0] > c[0] ? 0.35 : -0.35), p[1] + (p[1] > c[1] ? 0.35 : -0.35)]);
  const inner = poly.map((p) => [c[0] + (p[0] - c[0]) * kx, c[1] + (p[1] - c[1]) * ky]);
  const roof = K.of(tint || '#a9664c'); const y1 = top + rise;
  big.forEach((a, i) => {
    const j = (i + 1) % big.length;
    K.quad(K.P(a[0], a[1], top), K.P(big[j][0], big[j][1], top), K.P(inner[j][0], inner[j][1], y1), K.P(inner[i][0], inner[i][1], y1), roof, 1, M.tile);
    K.wall(a, big[j], top - 0.16, top, K.of('#cfc8b8'));
    K.quad(K.P(a[0], a[1], top - 0.16), K.P(big[j][0], big[j][1], top - 0.16), K.P(poly[j][0], poly[j][1], top - 0.16), K.P(poly[i][0], poly[i][1], top - 0.16), K.of('#b9b2a4'));
  });
  for (const t of ears(inner)) K.tri(...t.map((q) => K.P(q[0], q[1], y1)), K.of(tint || '#9c5f49'), 1, M.tile);
}

// Dernier étage en retrait sous son toit, avec la terrasse et son acrotère.
function attic(K, poly, base, top, rise) {
  const c = centre(poly); const back = poly.map((p) => [p[0] - Math.sign(p[0] - c[0]) * 1.9, p[1] - Math.sign(p[1] - c[1]) * 1.9]);
  for (const t of ears(poly)) K.tri(...t.map((q) => K.P(q[0], q[1], base)), K.of('#bdb8ac'), 1, M.concrete);
  poly.forEach((a, j) => { const b = poly[(j + 1) % poly.length]; K.wall(a, b, base, base + 0.45, K.of('#ece6d6'), 1, M.render); });
  back.forEach((a, j) => {
    const b = back[(j + 1) % back.length];
    K.wall(a, b, base, top, K.of(BEIGE), 1, M.render);
    panes(K, a, b, outward(back, j), base - 0.7, 1, K.of(GLASS), true);
  });
  hipRoof(K, back, top, rise);
}

// Maison à deux pans, pignon vers le logement.
function gable(K, p, g, h, wall, roof) {
  const xs = p.map((q) => q[0]); const ys = p.map((q) => q[1]);
  const [u0, u1, v0, v1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]; const m = (u0 + u1) / 2; const top = g + h; const peak = top + (u1 - u0) * 0.42;
  [[u0, v0, u1, v0], [u1, v0, u1, v1], [u1, v1, u0, v1], [u0, v1, u0, v0]].forEach(([a, b, c, d]) => K.wall([a, b], [c, d], g, top, K.of(wall), 1, M.render));
  for (const v of [v0, v1]) K.tri(K.P(u0, v, top), K.P(u1, v, top), K.P(m, v, peak), K.of(wall), 1, M.render);
  for (const [u, o] of [[u0, -0.35], [u1, 0.35]]) K.quad(K.P(u + o, v0 - 0.3, top - 0.25), K.P(u + o, v1 + 0.3, top - 0.25), K.P(m, v1 + 0.3, peak + 0.1), K.P(m, v0 - 0.3, peak + 0.1), K.of(roof), 1, M.tile);
  K.box([u0 + 1.2, v0 + 2, u0 + 1.9, v0 + 2.6], top, peak + 0.4, K.of('#a5806b'));
  panes(K, [u0, v1], [u1, v1], [0, 1], g + 0.2, Math.max(1, Math.floor(h / 2.6)), K.of('#53606f'), true);
  K.wall([m - 0.45, v1 + 0.06], [m + 0.45, v1 + 0.06], top + 0.4, top + 1.5, K.of('#53606f'));
}

// Immeuble à la française : rez-de-chaussée en brique, étages clairs à balcons, comble brisé à lucarnes.
function mansard(K, p, g, h) {
  const brick = K.of('#9c5b47'); const top = g + h; const inner = []; const c = centre(p);
  for (const q of p) inner.push([q[0] - Math.sign(q[0] - c[0]) * 1.1, q[1] - Math.sign(q[1] - c[1]) * 1.1]);
  p.forEach((a, j) => {
    const k = (j + 1) % p.length; const b = p[k]; const n = outward(p, j); const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    const at = (t, o) => [a[0] + d[0] * t + n[0] * o, a[1] + d[1] * t + n[1] * o];
    K.wall(a, b, g, g + 3.1, brick, 1, M.cladding); K.wall(a, b, g + 3.1, top, K.of('#e9e2d2'), 1, M.render);
    for (const y of [g + 3.1, g + 6.1, top - 0.25]) K.wall(at(0, 0.05), at(L, 0.05), y, y + 0.25, y > top - 1 ? K.of('#efeae0') : brick);
    panes(K, a, b, n, g + 0.1, 3, K.of(GLASS), true);
    const bays = Math.floor((L - 0.6) / 3); const start = (L - bays * 3) / 2 + 0.9;
    for (let i = 0; i < bays; i++) {
      const t = start + i * 3;
      if (i % 3 === 1) for (const y of [g + 3.1, g + 6]) { // balcons
        K.quad(K.P(...at(t - 0.4, 0), y), K.P(...at(t + 1.6, 0), y), K.P(...at(t + 1.6, 0.9), y), K.P(...at(t - 0.4, 0.9), y), K.of('#d9d4c8'), 1, M.concrete);
        K.wall(at(t - 0.4, 0.9), at(t + 1.6, 0.9), y - 0.18, y, K.of('#d9d4c8'));
        K.wall(at(t - 0.4, 0.9), at(t + 1.6, 0.9), y + 0.95, y + 1.02, K.of('#2f3236'));
        for (let s = -0.4; s <= 1.6; s += 0.2) K.wall(at(t + s, 0.9), at(t + s + 0.035, 0.9), y, y + 0.95, K.of('#2f3236'));
      }
    }
    // pan du comble
    K.quad(K.P(...at(-0.0, 0.25), top), K.P(...at(L, 0.25), top), K.P(inner[k][0], inner[k][1], top + 2.8), K.P(inner[j][0], inner[j][1], top + 2.8), K.of('#7a473c'), 1, M.tile);
    for (let i = 0; i < bays; i += 1) { // lucarnes
      const t = start + i * 3 + 0.15; if (t + 0.9 > L - 1) continue;
      K.wall(at(t, -0.15), at(t + 0.9, -0.15), top + 0.5, top + 1.85, K.of('#ece8df'), 1, M.render);
      K.wall(at(t + 0.14, -0.11), at(t + 0.76, -0.11), top + 0.64, top + 1.68, K.of(GLASS));
      for (const s of [t, t + 0.9]) K.quad(K.P(...at(s, -0.15), top + 0.5), K.P(...at(s, -0.15), top + 1.85), K.P(...at(s, -0.85), top + 1.85), K.P(...at(s, -0.35), top + 0.5), K.of('#d8d3c8'));
      K.quad(K.P(...at(t - 0.08, -0.08), top + 1.85), K.P(...at(t + 0.98, -0.08), top + 1.85), K.P(...at(t + 0.98, -0.9), top + 1.98), K.P(...at(t - 0.08, -0.9), top + 1.98), K.of('#5b5f67'));
    }
  });
  for (const t of ears(inner)) K.tri(...t.map((q) => K.P(q[0], q[1], top + 2.8)), K.of('#6f6a66'), 1, M.concrete);
}

// Pavillon de brasserie : soubassement en brique, grandes baies à petits bois blancs, toit bas en zinc.
function pavilion(K, p, g, h) {
  const brick = K.of('#9c5b47'); const white = K.of('#ece8df'); const top = g + h;
  p.forEach((a, j) => {
    const b = p[(j + 1) % p.length]; const n = outward(p, j); const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    const at = (t, o) => [a[0] + d[0] * t + n[0] * o, a[1] + d[1] * t + n[1] * o];
    K.wall(a, b, g, top, K.of('#4f6275'), 1, M.render);
    for (const [y0, y1] of [[g, g + 0.6], [g + 3.3, g + 4.3], [top - 0.5, top]]) K.wall(at(0, 0.05), at(L, 0.05), y0, y1, brick, 1, M.cladding);
    const bays = Math.max(1, Math.round(L / 3)); const w = L / bays;
    for (let i = 0; i <= bays; i++) K.wall(at(Math.min(L - 0.3, i * w), 0.09), at(Math.min(L, i * w + 0.3), 0.09), g, top, white);
    for (let i = 0; i < bays; i++) for (const s of [0.36, 0.68]) K.wall(at((i + s) * w, 0.08), at((i + s) * w + 0.08, 0.08), g + 0.6, top - 0.5, white);
    for (const y of [g + 2.6, g + 6]) K.wall(at(0, 0.08), at(L, 0.08), y, y + 0.09, white);
  });
  hipRoof(K, p, top, 1.6, 0.55, 0.3, '#59606b');
  const c = centre(p); K.box([c[0] - 3, c[1] - 1.5, c[0] + 3, c[1] + 1.5], top + 1.5, top + 2.2, K.of('#565b64'));
}

function building(K, [h, kind, raw], i, g) {
  const p = pairs(raw); if (p.length < 3) return;
  const col = K.of(['#83715e', '#e0d6c1', '#d6ccb8', '#c9c9c3', '#bfae90'][kind] || BEIGE); const top = g + h;
  const c = centre(p); const close = Math.hypot(c[0], c[1]);
  if (close < 150) p.forEach((a, j) => K.shade(a, p[(j + 1) % p.length], outward(p, j), g + 0.11, 1.6, 0.3));
  if (kind === 6 || kind === 7) { // cabanes des jardins
    p.forEach((a, j) => { const b = p[(j + 1) % p.length]; K.wall(a, b, g, top, K.of(kind === 6 ? '#8a7560' : '#86623f'), 1, M.cladding); K.tri(K.P(a[0], a[1], top), K.P(b[0], b[1], top), K.P(c[0], c[1], top + (kind === 6 ? 0.9 : 0.75)), K.of(kind === 6 ? '#c3c0b8' : '#55463a'), 1, M.concrete); });
    return undefined;
  }
  if (kind === 10) return mansard(K, p, g, h);
  if (kind === 11) return pavilion(K, p, g, h);
  if (kind === 8) return gable(K, p, g, h, '#e9dcb8', '#4b4d55');
  if (kind === 9) return gable(K, p, g, h, '#d8c8ad', '#7d5446');
  if (kind === 5) { // les autres immeubles de la résidence : mêmes matériaux et même toit que le nôtre
    p.forEach((a, j) => {
      const b = p[(j + 1) % p.length];
      K.wall(a, b, g, g + 3, K.of(WOOD), 1, M.cladding); K.wall(a, b, g + 3, g + 9, K.of(BEIGE), 1, M.render);
      panes(K, a, b, outward(p, j), g + 0.1, 3, K.of(GLASS), true);
      const n = outward(p, j); K.wall([a[0] + n[0] * 0.03, a[1] + n[1] * 0.03], [b[0] + n[0] * 0.03, b[1] + n[1] * 0.03], g, g + 1.1, K.of('#c4c2bd'), 1, M.concrete);
    });
    return attic(K, p, g + 9, top, 2.6);
  }
  p.forEach((a, j) => K.wall(a, p[(j + 1) % p.length], g, top, col, 1, close < 180 ? M.render : 0));
  if (kind === 1) { // maison : toit à pentes et cheminée
    const roof = K.of(i % 3 ? '#9e624c' : '#5f636d'); const peak = top + 2.3;
    const xs = p.map((q) => q[0]); const ys = p.map((q) => q[1]); const long = Math.max(...xs) - Math.min(...xs) >= Math.max(...ys) - Math.min(...ys);
    const ridge = p.map((q) => (long ? [c[0] + (q[0] - c[0]) * 0.55, c[1]] : [c[0], c[1] + (q[1] - c[1]) * 0.55]));
    p.forEach((a, j) => { const k = (j + 1) % p.length; K.quad(K.P(a[0], a[1], top), K.P(p[k][0], p[k][1], top), K.P(ridge[k][0], ridge[k][1], peak), K.P(ridge[j][0], ridge[j][1], peak), roof, 1, M.tile); });
    if (close < 260) {
      K.box([c[0] - 0.3, c[1] - 0.3, c[0] + 0.3, c[1] + 0.3], top + 1.4, peak + 0.8, K.of('#a5806b'));
      p.forEach((a, j) => panes(K, a, p[(j + 1) % p.length], outward(p, j), g, Math.max(1, Math.floor((h - 1) / 2.9)), K.of('#53606f'), close < 160));
    }
    return undefined;
  }
  for (const t of ears(p)) K.tri(...t.map((q) => K.P(q[0], q[1], top)), K.of(kind ? '#98968f' : '#696560'), 1, M.concrete);
  if (kind >= 2 && close < 200) p.forEach((a, j) => { const b = p[(j + 1) % p.length]; panes(K, a, b, outward(p, j), g, Math.floor((h - 0.5) / 2.9), K.of('#5d6c80'), close < 90); K.wall(a, b, top, top + 0.35, K.of('#b9b5ab')); });
  if (kind === 4) p.forEach((a, j) => { const b = p[(j + 1) % p.length]; for (let y = g + 2; y < top - 1.5; y += 3) K.wall([a[0] + outward(p, j)[0] * 0.3, a[1] + outward(p, j)[1] * 0.3], [b[0] + outward(p, j)[0] * 0.3, b[1] + outward(p, j)[1] * 0.3], y, y + 1.1, K.of('#7b8899')); });
  return undefined;
}

// Pylône : quatre montants, des croisillons et trois bras.
function pylon(K, [u, v, h], g) {
  const col = K.of('#62676f'); const e = 0.13;
  const half = (y) => 3.4 - (2.9 * y) / h;
  const bar = (a, b) => { // poutre entre deux points [du, dv, y]
    const p = (q, x, z) => K.P(u + q[0] + x, v + q[1] + z, g + q[2]);
    K.quad(p(a, -e, 0), p(b, -e, 0), p(b, e, 0), p(a, e, 0), col); K.quad(p(a, 0, -e), p(b, 0, -e), p(b, 0, e), p(a, 0, e), col);
  };
  const corners = (y) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => [x * half(y), z * half(y), y]);
  for (let y = 0; y < h - 1; y += 4.5) {
    const a = corners(y); const b = corners(Math.min(h, y + 4.5));
    for (let j = 0; j < 4; j++) { bar(a[j], b[j]); bar(a[j], b[(j + 1) % 4]); bar(b[j], b[(j + 1) % 4]); }
  }
  for (const y of [h - 0.5, h - 6, h - 11.5]) { bar([-6, 0, y], [6, 0, y]); bar([-6, 0, y], [0, 0, y + 2.4]); bar([6, 0, y], [0, 0, y + 2.4]); }
}

// Une voiture : son profil, élargi selon la hauteur (flancs arrondis, toit plus étroit), vitres, roues, feux.
// s : vers l'avant ; t : vers le côté. Garée le long de v, elle pointe vers -v ; sinon vers +u.
const CARS = {
  city: { body: [[-1.98, 0.38], [-2.02, 0.76], [-1.94, 1], [-1.45, 1.03], [0.75, 0.98], [1.55, 0.86], [1.93, 0.72], [2.02, 0.5], [1.96, 0.3], [-1.86, 0.28]],
    top: [[-1.92, 1], [-1.6, 1.37], [-1.25, 1.48], [-0.5, 1.53], [0.15, 1.48], [0.95, 0.97]], wide: 0.86, axle: 1.3, r: 0.31,
    glass: [[[-1.55, 1.06], [-1.3, 1.37], [-0.9, 1.43], [-0.42, 1.44], [-0.42, 1.05]], [[-0.3, 1.05], [-0.3, 1.45], [0.12, 1.41], [0.72, 1.03]]] },
  smart: { body: [[-1.3, 0.34], [-1.37, 0.88], [-1.26, 1.06], [0.55, 1.03], [1.1, 0.9], [1.33, 0.68], [1.35, 0.38], [1.22, 0.27], [-1.2, 0.27]],
    top: [[-1.27, 1.04], [-1.19, 1.45], [-0.9, 1.57], [0.1, 1.56], [0.75, 1.02]], wide: 0.82, axle: 0.94, r: 0.29,
    glass: [[[-1.02, 1.11], [-0.96, 1.44], [0.05, 1.45], [0.56, 1.08]]] },
};
function car(K, u, v, along, col, g, kind = 'city') {
  const c = CARS[kind]; const end = Math.max(...c.body.map((p) => p[0]));
  const half = (s, y) => c.wide * (y > 1.02 ? 0.97 - 0.42 * (y - 1.02) : y < 0.45 ? 0.94 : 1) * (1 - 0.3 * Math.max(0, Math.abs(s) - end + 0.55));
  const at = (s, y, t) => (along ? K.P(u + t, v - s, g + y) : K.P(u + s, v + t, g + y));
  const side = (s, y, k, out = 0) => at(s, y, k * (half(s, y) + out));
  const dark = K.of('#17191c'); const glass = K.of('#27333f'); const roof = kind === 'smart' ? dark : col;
  // Le flanc est découpé aux endroits où il se rétrécit, pour ne pas montrer de facettes en biais.
  const clip = (pts, axis, lo, hi) => [[lo, 1], [hi, -1]].reduce((list, [lim, way]) => list.flatMap((a, i) => {
    const b = list[(i + 1) % list.length]; const x = (a[axis] - lim) * way; const y = (b[axis] - lim) * way;
    const cut = x * y < 0 ? [[a[0] + ((b[0] - a[0]) * x) / (x - y), a[1] + ((b[1] - a[1]) * x) / (x - y)]] : [];
    return x >= 0 ? [a, ...cut] : cut;
  }), pts);
  const poly = (pts, k, paint, out) => {
    for (const [s0, s1] of [[-9, 0.55 - end], [0.55 - end, end - 0.55], [end - 0.55, 9]]) for (const [y0, y1] of [[0, 0.45], [0.45, 1.02], [1.02, 9]]) {
      const part = clip(clip(pts, 0, s0, s1), 1, y0, y1);
      if (part.length > 2) for (const t of ears(part)) K.tri(...t.map(([s, y]) => side(s, y, k, out)), paint);
    }
  };
  const skin = (a, b, paint, inset = 0, up = 0) => { // une tranche de la carrosserie, d'un flanc à l'autre
    const p = (q, k) => at(q[0], q[1] + up, k * (half(q[0], q[1]) - inset));
    K.quad(p(a, -1), p(b, -1), p(b, 1), p(a, 1), paint);
  };
  for (const k of [-1, 1]) {
    poly(c.body, k, col, 0); poly([...c.top, c.body[3]], k, roof, 0);
    for (const w of c.glass) poly(w, k, glass, 0.012);
  }
  c.body.forEach((a, i) => skin(a, c.body[(i + 1) % c.body.length], a[1] < 0.45 && c.body[(i + 1) % c.body.length][1] < 0.55 ? dark : col));
  for (let i = 0; i + 1 < c.top.length; i++) skin(c.top[i], c.top[i + 1], roof);
  const screen = (a, b) => { const mix = (f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; skin(mix(0.1), mix(0.9), glass, 0.08, 0.014); };
  screen(c.top[c.top.length - 2], c.top[c.top.length - 1]); screen(c.top[0], c.top[1]);
  const plate = (s, y0, y1, t0, t1, paint) => K.quad(at(s, y0, t0), at(s, y0, t1), at(s, y1, t1), at(s, y1, t0), paint);
  const tail = Math.min(...c.body.map((p) => p[0])); const w = half(end, 0.6);
  for (const k of [-1, 1]) {
    plate(end + 0.012, 0.56, 0.7, k * w * 0.5, k * w * 0.92, K.of('#eef1f2'));
    plate(tail - 0.015, 0.72, 0.94, k * w * 0.68, k * w * 0.98, K.of('#a3231f'));
    const m = c.top[c.top.length - 1][0] - 0.05; // rétroviseurs
    K.quad(side(m, 1.02, k), side(m, 1.02, k, 0.17), side(m, 1.16, k, 0.17), side(m, 1.16, k), roof);
  }
  plate(end + 0.016, 0.38, 0.5, -0.26, 0.26, K.of('#f2f2ee')); plate(tail - 0.02, 0.56, 0.68, -0.26, 0.26, K.of('#f2f2ee'));
  for (const s of [-c.axle, c.axle]) for (const k of [-1, 1]) {
    const disc = (r, t, paint, n = 18, turn = Math.PI * 2) => {
      const p = (i) => at(s + r * Math.cos((i * turn) / n), c.r + r * Math.sin((i * turn) / n), k * t);
      for (let i = 0; i < n; i++) K.tri(at(s, c.r, k * t), p(i), p(i + 1), paint);
      return p;
    };
    const face = c.wide + 0.035;
    disc(c.r + 0.07, c.wide + 0.008, dark, 9, Math.PI);
    const rim = disc(c.r, face, K.of('#1b1c1f'));
    for (let i = 0; i < 18; i++) { const a = rim(i); const b = rim(i + 1); const d = (q) => (along ? [q[0] - k * 0.2, q[1], q[2]] : [q[0], q[1], q[2] - k * 0.2]); K.quad(a, b, d(b), d(a), dark); }
    disc(c.r * 0.66, face + 0.006, K.of('#b9bdc2')); disc(c.r * 0.5, face + 0.01, K.of('#6f747b'), 5); disc(c.r * 0.16, face + 0.014, K.of('#c9ccd0'), 8);
  }
  K.quad(at(tail, 0.085, -c.wide), at(end, 0.085, -c.wide), at(end, 0.085, c.wide), at(tail, 0.085, c.wide), [0.05, 0.05, 0.05], 0.4);
}

// Le quartier, sans notre immeuble.
export function around(o, T) {
  const K = kit(T); const g = o.ground;
  const R = 3200; K.flat([-R, -R, R, R], g - 0.1, K.of('#7c7c66'), 1, M.ground);
  for (const [type, raw] of o.zones || []) {
    const [col, y, m] = { water: ['#7590a6', 0.02, M.water], lawn: ['#647c46', 0, M.ground], grass: ['#6c7050', 0, M.ground], asphalt: ['#66686e', 0.05, M.road], paving: ['#ada298', 0.065, M.road], walk: ['#9a918a', 0.068, M.road], setts: ['#a7a6a2', 0.07, M.setts] }[type] || ['#676255', -0.03, M.ground];
    for (const t of ears(pairs(raw))) K.tri(...t.map((q) => K.P(q[0], q[1], g + y)), K.of(col), 1, m);
  }
  const style = { road: ['#77797f', 0.05, M.road], path: ['#b4a98f', 0.09, M.road], rail: ['#7a6857', 0.07, M.concrete] };
  for (const [type, w, raw] of o.lines || []) {
    const p = pairs(raw);
    for (let i = 0; i + 1 < p.length; i++) {
      const [a, b] = [p[i], p[i + 1]]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!L) continue;
      const d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
      if (type === 'wall') { // mur antibruit : panneaux et poteaux
        K.wall(a, b, g, g + 0.7, K.of('#c9c6bb'), 1, M.concrete); K.wall(a, b, g + 0.7, g + w, K.of('#8b9199'), 1, M.concrete);
        for (let t = 0; t < L; t += 4) { const q = [a[0] + d[0] * t, a[1] + d[1] * t]; K.wall(q, [q[0] + d[0] * 0.2, q[1] + d[1] * 0.2], g, g + w + 0.1, K.of('#5f656d')); }
        continue;
      }
      if (type === 'hedge') { // le bas des haies est plein ; le haut est dessiné avec les arbres
        const s2 = [-d[1] * 0.45, d[0] * 0.45];
        for (const k of [1, -1]) K.wall([a[0] + s2[0] * k, a[1] + s2[1] * k], [b[0] + s2[0] * k, b[1] + s2[1] * k], g, g + w, K.of('#4d3f30'), 1, M.ground);
        K.quad(...[[a, 1], [b, 1], [b, -1], [a, -1]].map(([p, k]) => K.P(p[0] + s2[0] * k, p[1] + s2[1] * k, g + w)), K.of('#584534'), 1, M.ground);
        continue;
      }
      if (type === 'bars' || type === 'screen') { // grille à barreaux ; brise-vue vert
        const col = K.of(type === 'bars' ? '#1f2226' : '#24382e'); const step = type === 'bars' ? 0.13 : 0.22;
        const at = (t) => [a[0] + d[0] * t, a[1] + d[1] * t];
        if (type === 'screen') K.wall(a, b, g + 0.12, g + w - 0.12, K.of('#2f4a3a'), 0.82);
        for (let t = 0; t < L; t += step) K.wall(at(t), at(t + 0.035), g + 0.05, g + w, col);
        for (const y of [0.15, w - 0.18]) K.wall(a, b, g + y, g + y + 0.06, col);
        for (let t = 0; t <= L; t += 2.2) { const q = at(Math.min(t, L - 0.05)); K.box([q[0] - 0.04, q[1] - 0.04, q[0] + 0.04, q[1] + 0.04], g, g + w + 0.08, col); }
        continue;
      }
      if (type === 'allee' || type === 'mark' || type === 'yellow') { // allée à deux bandes, ou marquage au sol
        const side = [-d[1], d[0]];
        const band = (k, half, y, c, m) => K.quad(...[[a, 1], [b, 1], [b, -1], [a, -1]].map(([p, s]) => K.P(p[0] + side[0] * (k + s * half), p[1] + side[1] * (k + s * half), g + y)), K.of(c), 1, m);
        if (type !== 'allee') { band(0, w / 2, 0.09, type === 'mark' ? '#d8d8d2' : '#cfbc72', M.road); continue; }
        band(0, w / 2, 0.075, '#66704a', M.ground);
        for (const k of [-w * 0.3, w * 0.3]) band(k, w * 0.14, 0.085, '#b9b09c', M.concrete);
        continue;
      }
      const e = w * 0.2; const n = [(-d[1] * w) / 2, (d[0] * w) / 2];
      const s = [a[0] - d[0] * e, a[1] - d[1] * e]; const t = [b[0] + d[0] * e, b[1] + d[1] * e]; const [col, y, m] = style[type] || style.road;
      const strip = (k0, k1, dy, c, mm) => K.quad(K.P(s[0] + n[0] * k0, s[1] + n[1] * k0, g + y + dy), K.P(t[0] + n[0] * k0, t[1] + n[1] * k0, g + y + dy), K.P(t[0] + n[0] * k1, t[1] + n[1] * k1, g + y + dy), K.P(s[0] + n[0] * k1, s[1] + n[1] * k1, g + y + dy), K.of(c), 1, mm);
      strip(-1, 1, 0, col, m);
    }
  }
  const park = o.parking;
  if (park) {
    K.flat([park[0], park[1], park[2], park[3]], g + 0.07, K.of('#73757b'), 1, M.road);
    for (let v = park[1] + 1; v < park[3]; v += 2.5) K.quad(K.P(park[0] + 0.3, v, g + 0.12), K.P(park[2] - 0.3, v + 1.4, g + 0.12), K.P(park[2] - 0.3, v + 1.52, g + 0.12), K.P(park[0] + 0.3, v + 0.12, g + 0.12), K.of('#d9d9d5'));
    K.wall([park[0], park[1]], [park[0], park[3]], g, g + 0.16, K.of('#bcb9b0'), 1, M.concrete);
  }
  const disc = (u, v, y, r, x, col) => { // panneau rond, face au logement
    for (let i = 0; i < 14; i++) { const a = (i * Math.PI) / 7; const b = ((i + 1) * Math.PI) / 7; K.tri(K.P(u + x, v, y), K.P(u + x, v + r * Math.cos(a), y + r * Math.sin(a)), K.P(u + x, v + r * Math.cos(b), y + r * Math.sin(b)), K.of(col)); }
  };
  for (const [u, v, kind, axis] of o.signs || []) {
    // axis 1 : le panneau regarde vers -v ; sinon vers +u
    const at = (s0, x) => (axis ? [u + s0, v - x] : [u + x, v + s0]);
    const plate = (s0, s1, y0, y1, x, col) => K.wall(at(s0, x), at(s1, x), y0, y1, K.of(col));
    const disc = (y, r, x, col) => {
      const rim = (j) => { const a = (j * Math.PI) / 7; const [p, q] = at(r * Math.cos(a), x); return K.P(p, q, y + r * Math.sin(a)); };
      for (let i = 0; i < 14; i++) K.tri(K.P(...at(0, x), y), rim(i), rim(i + 1), K.of(col));
    };
    if (kind !== 1) K.box([u - 0.04, v - 0.04, u + 0.04, v + 0.04], g, g + 2.4, K.of('#8d9095'));
    if (kind === 0) { // sens interdit
      disc(g + 2.6, 0.36, 0.05, '#f1f1ee'); disc(g + 2.6, 0.33, 0.06, '#c22f2b');
      plate(-0.22, 0.22, g + 2.55, g + 2.66, 0.07, '#f4f4f1');
    } else if (kind === 2) { // sens unique : carré bleu, flèche blanche
      plate(-0.32, 0.32, g + 2.28, g + 2.92, 0.05, '#2458a8');
      plate(-0.05, 0.05, g + 2.38, g + 2.64, 0.06, '#f4f4f1');
      K.tri(K.P(...at(-0.17, 0.065), g + 2.62), K.P(...at(0.17, 0.065), g + 2.62), K.P(...at(0, 0.065), g + 2.83), K.of('#f4f4f1'));
    } else { // stationnement interdit, fixé sur la grille
      plate(-0.34, 0.34, g + 0.8, g + 1.5, 0.03, '#eeeeea');
      disc(g + 1.15, 0.29, 0.05, '#c22f2b'); disc(g + 1.15, 0.22, 0.06, '#35589a');
      plate(-0.18, -0.13, g + 0.98, g + 1.32, 0.07, '#c22f2b');
    }
  }
  // petits volumes relevés dans la rue (poubelles, bordures, murets, claustras) et marquages
  for (const [u0, v0, u1, v1, y0, y1, col, mat] of o.boxes || []) K.box([u0, v0, u1, v1], g + y0, g + y1, K.of(col), 1, mat || 0);
  for (const [col, a, b, c, d, e, f] of o.marks || []) K.tri(K.P(a, b, g + 0.095), K.P(c, d, g + 0.095), K.P(e, f, g + 0.095), K.of(col));
  for (const [u, v, h] of o.poles || []) { // mât sombre et sa lanterne
    K.box([u - 0.09, v - 0.09, u + 0.09, v + 0.09], g, g + h, K.of('#47332c'));
    K.box([u - 0.22, v - 0.22, u + 0.22, v + 0.22], g + h, g + h + 0.18, K.of('#2b2b2e'));
  }
  for (const [u, v] of o.lamps || []) { // lampadaire à trois projecteurs
    const col = K.of('#3b302b'); K.box([u - 0.08, v - 0.08, u + 0.08, v + 0.08], g, g + 6.6, col);
    for (const [y, k] of [[6.5, -1], [5.7, 1], [4.7, 1]]) K.box([u - 0.2, v + k * 0.1 - 0.25 + (k > 0 ? 0.25 : -0.05), u + 0.2, v + k * 0.1 + 0.05 + (k > 0 ? 0.25 : -0.05)], g + y, g + y + 0.3, K.of('#2b2b2e'));
  }
  for (const [u, v] of o.bollards || []) K.box([u - 0.055, v - 0.055, u + 0.055, v + 0.055], g, g + 0.85, K.of('#4a4d52'));
  for (const [u, v] of o.hydrants || []) { K.box([u - 0.13, v - 0.13, u + 0.13, v + 0.13], g, g + 0.7, K.of('#b8332b')); K.box([u - 0.2, v - 0.08, u + 0.2, v + 0.08], g + 0.42, g + 0.56, K.of('#b8332b')); }
  for (const [u, v, along, c, kind] of o.cars || []) car(K, u, v, along, K.of(['#dfe0e2', '#3a3d44', '#b32b27', '#8d939c', '#2f4a6b'][c % 5]), g, kind);
  (o.buildings || []).forEach((b, i) => building(K, b, i, g));
  for (const [u, v, r, h, kind] of o.trees || []) { // ombre douce au pied des arbres proches
    if (o.shadow || kind === 3 || h < 3 || Math.hypot(u, v) > 120) continue;
    for (let j = 0; j < 8; j++) { const at = (k) => K.P(u + r * Math.cos((k * Math.PI) / 4), v + r * Math.sin((k * Math.PI) / 4), g + 0.13); K.tri(K.P(u, v, g + 0.13), at(j), at(j + 1), [0.07, 0.06, 0.04], [0.3, 0, 0]); }
  }
  for (const p of o.pylons || []) pylon(K, p, g);
  for (const [a, b, c, d] of o.cables || []) {
    const L = Math.hypot(c - a, d - b) || 1; const n = [-(d - b) / L, (c - a) / L];
    for (const k of [-5, 0, 5]) for (const y of [33, 38.5]) K.wall([a + n[0] * k, b + n[1] * k], [c + n[0] * k, d + n[1] * k], g + y, g + y + 0.07, K.of('#555b64'), 0.6);
  }
  return K.done();
}

// Les arbres : des panneaux dessinés, tournés vers le regard par reel.js.
export function sprites(o, T) {
  const out = []; const g = o.ground;
  // [case, largeur / hauteur, teintes]
  const bare = ['#b3aaa3', '#cbc4bd', '#9c928c', '#bbaea3', '#d9d4ce'];
  const add = (u, v, w, h, cell, tint, al = 1) => {
    const col = T.of(tint); const x = u + T.ox; const z = v + T.oz;
    const u0 = (cell % 4) / 4 + 0.002; const u1 = u0 + 0.246; const t0 = Math.floor(cell / 4) / 2 + 0.003; const t1 = t0 + 0.494;
    const corner = (k, y, s, t) => out.push(x, y, z, k, 0, 0, col[0], col[1], col[2], al, s, t, 6);
    const a = () => corner(-w / 2, g, u0, t1); const b = () => corner(w / 2, g, u1, t1); const c = () => corner(w / 2, g + h, u1, t0); const d = () => corner(-w / 2, g + h, u0, t0);
    a(); b(); c(); a(); c(); d();
  };
  (o.trees || []).forEach(([u, v, r, h, kind], i) => {
    const k = (i * 7919) % 101;
    if (kind === 2) return add(u, v, r * 2.9, h * 1.1, 5, '#a9b9a8');
    if (kind === 1) return add(u, v, r * 2.1, h * 1.05, k % 2 ? 6 : 4, '#ffffff');
    if (kind === 3) return add(u, v, r * 2.4, h, k % 4 ? 7 : 3, ['#d0b3a0', '#bfa595', '#b8a89c'][k % 3]);
    const cell = h < 4.5 ? (k % 2 ? 3 : 1) : [0, 0, 1, 1, 2][k % 5];
    return add(u, v, (cell === 2 ? 2 : 2.7) * r * (0.9 + (k % 7) / 30), h * (1 + (k % 5) / 14), cell, bare[(k >> 1) % 5]);
  });
  return new Float32Array(out);
}

// Garde-corps en tôle perforée : panneaux, main courante et montants.
function rail(K, a, b, y) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.05) return;
  const d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; const at = (t) => [a[0] + d[0] * t, a[1] + d[1] * t];
  const n = Math.max(1, Math.round(L / 0.72)); const nor = [-d[1], d[0]];
  K.wall(a, b, y + 0.02, y + 1.06, K.of('#4a3a31'), 1, M.mesh);
  const bar = (p, q, y0, y1, w, c) => {
    const s = [[p[0] + nor[0] * w, p[1] + nor[1] * w], [q[0] + nor[0] * w, q[1] + nor[1] * w], [q[0] - nor[0] * w, q[1] - nor[1] * w], [p[0] - nor[0] * w, p[1] - nor[1] * w]];
    s.forEach((v, i) => K.wall(v, s[(i + 1) % 4], y0, y1, K.of(c)));
    K.quad(...s.map((v) => K.P(v[0], v[1], y1)), K.of(c)); K.quad(...s.map((v) => K.P(v[0], v[1], y0)), K.of(c));
  };
  bar(a, b, y + 1.06, y + 1.115, 0.035, '#765e47'); bar(a, b, y - 0.02, y + 0.035, 0.022, DARK);
  for (let i = 0; i <= n; i++) bar(at((i / n) * (L - 0.05)), at((i / n) * (L - 0.05) + 0.05), y - 0.1, y + 1.06, 0.026, BRONZE);
}

// Façade a → b percée de trous [de, à, y0, y1] (mètres le long de la façade).
function pierced(K, a, b, y0, y1, holes, col, m) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const at = (t) => [a[0] + ((b[0] - a[0]) * t) / L, a[1] + ((b[1] - a[1]) * t) / L];
  const cuts = [...new Set([0, L, ...holes.flatMap((h) => [h[0], h[1]])])].filter((t) => t >= 0 && t <= L).sort((p, q) => p - q);
  for (let i = 0; i + 1 < cuts.length; i++) {
    const [s, e] = [cuts[i], cuts[i + 1]]; let y = y0;
    for (const h of holes.filter((q) => q[0] <= s + 1e-6 && q[1] >= e - 1e-6).sort((p, q) => p[2] - q[2])) {
      if (h[2] > y) K.wall(at(s), at(e), y, Math.min(h[2], y1), col, 1, m);
      y = Math.max(y, h[3]);
    }
    if (y < y1) K.wall(at(s), at(e), y, y1, col, 1, m);
  }
}

// Ouvertures de nos deux façades, lues sur le plan : f = 'n' (façade du plan) ou 'w' (pignon de la loggia).
function openings(plan) {
  const o = plan.outside; const u = plan.unit; const [x0, z0] = o.origin;
  return (plan.windows || []).map((w) => {
    const flat = w.o[2] - w.o[0] > w.o[3] - w.o[1];
    if (flat && w.o[1] - z0 < u) return { f: 'n', a: (w.o[0] - x0) / u, b: (w.o[2] - x0) / u, door: (w.b || 0) < 0.1 && !w.frost };
    if (!flat && w.o[0] - x0 < u) return { f: 'w', a: (w.o[1] - z0) / u, b: (w.o[3] - z0) / u, door: false };
    return null;
  }).filter(Boolean);
}
function loggiaOf(plan) {
  const [x0, z0] = plan.outside.origin; const u = plan.unit; const r = plan.rooms.find((x) => x.id === 'loggia')?.rects[0];
  return r ? { a: (r[1] - z0) / u, b: (r[3] - z0) / u, d: (r[2] - x0) / u } : null;
}

// Notre immeuble vu de dehors : deux logements par façade, en miroir ; le nôtre est entouré.
export function building1(plan, T) {
  const o = plan.outside; const K = kit(T); const g = o.ground; const H = o.own.h; const top = g + H;
  const poly = pairs(o.own.poly); const u = plan.unit; const [x0, z0] = o.origin;
  const W = Math.max(...poly.map((p) => p[0])); const D = Math.max(...poly.filter((p) => p[0] < 1).map((p) => p[1]));
  const floors = [g + 0.1, 0, 3]; const deck = g + 9;
  const L = loggiaOf(plan);
  const mine = openings(plan);
  const north = mine.filter((w) => w.f === 'n'); const west = mine.filter((w) => w.f === 'w' && (!L || w.a > L.b));
  const edges = poly.map((a, i) => [a, poly[(i + 1) % poly.length], outward(poly, i)]);
  for (const [a, b, n] of edges) {
    K.shade(a, b, n, g + 0.12, 2, 0.34);
    const face = n[1] < -0.9 ? 'n' : n[0] < -0.9 ? 'w' : '';
    const loggias = face === 'w' && L ? [0, 3].filter((y) => y + 2.6 < top) : [];
    const along = (p) => Math.hypot(p[0] - a[0], p[1] - a[1]);
    const holes = loggias.map((y) => { const s = along([0, L.a]); const e = along([0, L.b]); return [Math.min(s, e), Math.max(s, e), y, y + 2.55]; });
    pierced(K, a, b, g, g + 3, holes, K.of(WOOD), M.cladding);
    pierced(K, a, b, g + 3, deck, holes, K.of(BEIGE), M.render);
    const len = along(b); const d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    K.wall([a[0] + n[0] * 0.04, a[1] + n[1] * 0.04], [b[0] + n[0] * 0.04, b[1] + n[1] * 0.04], g, g + 1.1, K.of('#c4c2bd'), 1, M.concrete);
    K.wall([a[0] + n[0] * 0.03, a[1] + n[1] * 0.03], [b[0] + n[0] * 0.03, b[1] + n[1] * 0.03], g + 2.94, g + 3.06, K.of('#cfc6b0'));
    if (face) { // descente d'eau
      const q = [a[0] + d[0] * len * 0.5 + n[0] * 0.09, a[1] + d[1] * len * 0.5 + n[1] * 0.09];
      K.wall(q, [q[0] + d[0] * 0.1, q[1] + d[1] * 0.1], g, deck, K.of('#f1f0ec'));
    }
    if (!face) { panes(K, a, b, n, g + 0.1, floors.length, K.of(GLASS), true); continue; }
    // fenêtres : celles du plan, répétées à chaque étage et en miroir sur l'autre moitié
    const mirror = face === 'n' ? W : D;
    for (const w of face === 'n' ? north : west) {
      for (const [s, e] of [[w.a, w.b], [mirror - w.b, mirror - w.a]]) {
        for (const y of floors) {
          const at = (t, out) => (face === 'n' ? [t, a[1] - out] : [-out, t]);
          const low = y === floors[0]; // au rez-de-chaussée, des fenêtres au-dessus du soubassement
          const [b0, b1] = low ? [1.3, 2.55] : w.door ? [0.05, 2.2] : [0.9, 2.2];
          // notre fenêtre est laissée ouverte sur la pièce : on ne la redessine pas devant
          const own = y === 0 && s === w.a;
          if (!own) {
            K.wall(at(s - 0.06, 0.03), at(e + 0.06, 0.03), y + b0 - 0.05, y + b1 + 0.06, K.of(FRAME));
            const m = (s + e) / 2;
            for (const [p, q] of [[s + 0.07, m - 0.03], [m + 0.03, e - 0.07]]) K.wall(at(p, 0.05), at(q, 0.05), y + b0 + 0.07, y + b1 - 0.07, K.of(GLASS));
            K.wall(at(s - 0.06, 0.07), at(e + 0.06, 0.07), y + b1 + 0.06, y + b1 + 0.34, K.of('#dcd8cd'));
          }
          if (low && !own) K.wall(at(s - 0.06, 0.1), at(e + 0.06, 0.1), y + 1.75, y + 1.81, K.of('#8d9095'));
          if (w.door && y > g + 1) {
            K.box(face === 'n' ? [s - 0.06, a[1] - 0.2, e + 0.06, a[1]] : [-0.2, s - 0.06, 0, e + 0.06], y - 0.14, y - 0.02, K.of('#cdc7ba'), 1, M.concrete);
            rail(K, at(s - 0.06, 0.17), at(e + 0.06, 0.17), y);
          }
        }
      }
    }
  }
  // Loggias en creux, garde-corps en saillie.
  if (L) for (const y of [0, 3].filter((q) => q + 2.6 < top)) {
    const own = y === 0; // la nôtre est détaillée à part
    if (!own) {
      K.wall([L.d, L.a], [L.d, L.b], y, y + 2.55, K.of('#d8cfb8'), 1, M.render);
      for (const v of [L.a, L.b]) K.wall([0, v], [L.d, v], y, y + 2.55, K.of(BEIGE), 1, M.render);
      K.flat([0, L.a, L.d, L.b], y + 0.02, K.of('#7d6248'), 1, M.deck);
      K.wall([L.d - 0.03, L.a + 0.25], [L.d - 0.03, L.b - 0.3], y + 0.05, y + 2.2, K.of(GLASS));
      K.box([-0.18, L.a - 0.05, 0.02, L.b + 0.05], y - 0.16, y, K.of('#c6c0b2'), 1, M.concrete);
      rail(K, [-0.14, L.a - 0.02], [-0.14, L.b + 0.02], y);
    }
  }
  attic(K, poly, deck, top, o.own.roof);
  return K.done();
}

// Notre loggia, en détail : caillebotis, bordure béton, plafond, murs crépis, tôle perforée, table haute.
export function loggia(plan, T) {
  const K = kit(T); const L = loggiaOf(plan); if (!L) return K.done();
  const o = plan.outside; const [u0, u1, v0, v1] = [-0.16, L.d, L.a, L.b];
  K.flat([0.2, v0, u1, v1], 0.02, K.of('#9a8a78'), 1, M.deck);
  K.flat([u0, v0, 0.2, v1], 0.035, K.of('#8f8d86'), 1, M.concrete);
  K.box([u0 - 0.02, v0 - 0.05, u0 + 0.06, v1 + 0.05], -0.22, 0.02, K.of('#b9b4a8'), 1, M.concrete);
  // côtés : l'épaisseur du mur et son crépi
  for (const [a, b] of [[v1, v1 + 0.42], [v0 - 0.42, v0]]) K.box([u0 + 0.02, a, u1 + 0.35, b], -0.22, 2.46, K.of('#dddbd4'), 1, M.render);
  K.flat([u0, v0, u1 + 0.3, v1], 2.42, K.of('#c9c7c0'), 1, M.render);
  K.box([u0 - 0.03, v0, u0 + 0.05, v1], 2.34, 2.44, K.of('#4a3b30'));
  K.box([u0 - 0.03, v0, u0 + 0.2, v1], 2.43, 2.7, K.of('#d6d1c4'), 1, M.render);
  // ombres au pied des murs et du garde-corps
  K.shade([0.2, v1], [u1, v1], [0, -1], 0.04, 0.28, 0.4); K.shade([0.2, v0], [u1, v0], [0, 1], 0.04, 0.28, 0.4);
  K.shade([u0 + 0.05, v0], [u0 + 0.05, v1], [1, 0], 0.045, 0.25, 0.35);
  rail(K, [u0 + 0.02, v0], [u0 + 0.02, v1], 0.03);
  const t = o.table;
  if (t) { // table haute à lattes
    const [a, b, c, d] = t; const wood = K.of('#a8672f'); const H = 1.1;
    for (let v = b; v + 0.05 < d + 1e-6; v += 0.062) K.box([a, v, c, Math.min(d, v + 0.05)], H - 0.022, H, wood, 1, M.timber);
    for (const q of [[a, b, c, b + 0.022], [a, d - 0.022, c, d], [a, b, a + 0.022, d], [c - 0.022, b, c, d]]) K.box(q, H - 0.085, H - 0.022, wood, 1, M.timber);
    for (const [x, y] of [[a, b], [c - 0.05, b], [a, d - 0.05], [c - 0.05, d - 0.05]]) K.box([x, y, x + 0.05, y + 0.05], 0.03, H - 0.022, wood, 1, M.timber);
    for (const q of [[a, b + 0.012, c, b + 0.038], [a, d - 0.038, c, d - 0.012]]) K.box(q, 0.26, 0.3, wood, 1, M.timber);
    K.quad(K.P(a - 0.1, b - 0.1, 0.05), K.P(c + 0.1, b - 0.1, 0.05), K.P(c + 0.1, d + 0.1, 0.05), K.P(a - 0.1, d + 0.1, 0.05), [0.05, 0.05, 0.05], 0.18);
  }
  return K.done();
}

// Vu de l'intérieur : plafonds, encadrements, rideaux et aérations des portes-fenêtres.
// bare : sans le coffre du volet ni les rideaux (l'intérieur calculé les a déjà).
export function inside(plan, T, bare = false) {
  const o = plan.outside; const K = kit(T); const u = plan.unit; const [x0, z0] = o.origin; const h = plan.height;
  const local = (r) => [(r[0] - x0) / u, (r[1] - z0) / u, (r[2] - x0) / u, (r[3] - z0) / u];
  for (const room of plan.rooms) {
    if (room.id === 'loggia') continue;
    for (const r of room.rects) { const q = local(r); K.flat([q[0] - 0.08, q[1] - 0.08, q[2] + 0.08, q[3] + 0.08], h + 0.02, K.of('#e9e8e4')); }
  }
  for (const w of openings(plan).filter((x) => x.f === 'n' && x.door)) {
    const v = (plan.windows.find((x) => Math.abs((x.o[0] - x0) / u - w.a) < 0.01).o[3] - z0) / u;
    if (!bare) {
      // coffre du volet et ses deux aérations, tringle, rideaux, vitres
      K.box([w.a - 0.02, v - 0.04, w.b + 0.02, v + 0.03], 2.18, h, K.of('#dedfdc'));
      for (const c of [w.a + 0.45, w.b - 0.45]) { K.box([c - 0.2, v + 0.03, c + 0.2, v + 0.07], 2.3, 2.37, K.of('#f2f2ef')); K.wall([c - 0.17, v + 0.075], [c + 0.17, v + 0.075], 2.335, 2.347, K.of('#5b5d60')); }
      K.box([w.a - 0.4, v + 0.1, w.b + 0.4, v + 0.125], h - 0.09, h - 0.065, K.of('#8d8f94'));
      for (const [s, e] of [[w.a - 0.36, w.a + 0.06], [w.b - 0.06, w.b + 0.36]]) {
        const n = 8;
        for (let i = 0; i < n; i++) {
          const p = [s + ((e - s) * i) / n, v + 0.09 + (i % 2 ? 0.07 : 0)]; const q = [s + ((e - s) * (i + 1)) / n, v + 0.09 + (i % 2 ? 0 : 0.07)];
          K.wall(p, q, 0.04, h - 0.06, K.of(i % 2 ? '#ded9cf' : '#cbc6bc'));
        }
      }
    }
    // devant : un faux balcon, juste un garde-corps à un pas de la vitre, sur un petit rebord
    K.box([w.a - 0.06, -0.2, w.b + 0.06, 0], -0.16, -0.02, K.of('#b9b4a8'), 1, M.concrete);
    rail(K, [w.a - 0.06, -0.17], [w.b + 0.06, -0.17], 0);
  }
  // Les vitres : un voile et un reflet, pour ne pas voir à travers comme s'il n'y avait rien.
  for (const w of plan.windows || []) {
    const [a, b, c, d] = local(w.o); const flat = c - a > d - b; const f = flat ? (w.f - z0) / u : (w.f - x0) / u;
    const top = 2.12; const low = Math.max(0.06, (w.b || 0) + 0.04);
    const ends = flat ? [[a + 0.07, f], [c - 0.07, f]] : [[f, b + 0.07], [f, d - 0.07]];
    K.wall(ends[0], ends[1], low, top, K.of('#aebdd0'), 0.2);
  }
  return K.done();
}

// Le cadre de couleur autour de notre logement, pour la vue de l'immeuble.
export function marker(plan, T) {
  const K = kit(T); const u = plan.unit; const [x0, z0] = plan.outside.origin;
  const xs = plan.rooms.flatMap((r) => r.rects.flatMap((q) => [q[0], q[2]])); const zs = plan.rooms.flatMap((r) => r.rects.flatMap((q) => [q[1], q[3]]));
  const eu = (Math.max(...xs) - x0) / u; const ev = (Math.max(...zs) - z0) / u; const k = T.accent; const e = 0.14; const off = 0.66;
  for (const y of [-0.24, 2.72]) { K.box([-off, -off, eu, -off + e], y, y + e, k); K.box([-off, -off, -off + e, ev], y, y + e, k); }
  for (const [a, v] of [[-off, -off], [eu - e, -off], [-off, ev - e]]) K.box([a, v, a + e, v + e], -0.24, 2.86, k);
  return K.done();
}
