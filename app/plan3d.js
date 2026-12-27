// Plan 3D du bien (WebGL, sans dépendance). La géométrie vient du fichier chiffré, rien n'est écrit ici.
// Glisser : tourner. Pincer ou molette : grossir. Toucher une pièce : la mettre en avant.

import { around, sprites, building1, loggia, inside, marker } from './dehors.js?v=87';
import { walker } from './visite.js?v=87';
import { reel } from './reel.js?v=87';

const DEG = Math.PI / 180;
const HOME = { yaw: 58 * DEG, tilt: 55 * DEG, zoom: 1, tx: 0, tz: 0 };
const view = { ...HOME, tx: 0, tz: 0, sel: null, top: false, glass: false, scene: 'appart' };
const foot = { grid: null, pos: null, path: [], frame: 0, turn: true }; // la visite à pied
const town = { yaw: -118 * DEG, tilt: 24 * DEG, zoom: 1 }; // l'immeuble vu de dehors
const eye = { at: [0, 1.6, 0], head: 0, pitch: -0.08, fov: 72 }; // le regard depuis une pièce
let rich = null; // l'intérieur calculé, chargé à l'ouverture d'Immo
let townData = null; // le quartier calculé sous Blender (data/quartier.json)
let awaited = false; // vrai tant qu'il est attendu : la visite ne montre pas l'ancienne maquette entre-temps
let cv = null; let gl = null; let prog = null; let buf = null; let labels = null; let root = null;
const STEP = 12; let real = null; let outer = null; const fade = new Float32Array(40).fill(1); let walls = []; let built = 0; let shaded = 0; let last = 0; let plan = null; let geo = null; let count = 0; let solid = 0; let frame = 0; let anim = 0; let colors = null; let onPick = null;

const VS = `attribute vec3 p; attribute vec3 n; attribute vec4 c; attribute float g; attribute float w; uniform vec4 r; uniform vec4 s; uniform vec2 o; uniform float f[40]; uniform float k; varying vec4 v;
void main() {
  vec2 q = p.xz - o;
  float x = q.x * r.x - q.y * r.y; float z = q.x * r.y + q.y * r.x;
  float up = p.y * r.z - z * r.w; float d = z * r.z + p.y * r.w;
  float nx = n.x * r.x - n.z * r.y; float nz = n.x * r.y + n.z * r.x;
  float light = 0.80 + 0.20 * max(n.y, 0.0) + (0.10 * nx + 0.07 * nz) * (1.0 - abs(n.y));
  // g = numéro du mur + opacité quand il gêne ; f dit s'il gêne (0) ou non (1).
  float a = c.a * (g < 1.0 ? 1.0 : mix(fract(g), 1.0, f[int(g) - 1]));
  v = vec4(c.rgb * light * a, a);
  gl_Position = vec4(x * s.x + s.z, up * s.y + s.w, -d / 24.0 - w * 0.000001, 1.0);
  // k = 0 : les surfaces pleines ; 1 : les surfaces translucides ; 2 : tout.
  if ((k < 0.5 && a < 0.99) || (k > 0.5 && k < 1.5 && a >= 0.99)) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const FS = 'precision mediump float; varying vec4 v; void main() { gl_FragColor = v; }';

// Couleur CSS (#rrggbb) → [r, v, b] entre 0 et 1.
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
// Les couleurs sont celles du logement ; la nuit, tout est seulement assombri et bleuté.
const BASE = { cap: '#565a6e', wall: '#eeedf1', wood: '#c9bfb2', tile: '#cdc9c4', water: '#c6c4c2', deck: '#b59474', unit: '#d9dade', white: '#f7f7f9',
  glass: '#8fb0e8', door: '#fdfcfa', gap: '#8e9099', frame: '#fbfbfc', black: '#26272c', metal: '#aeb1b8', timber: '#c49a66', fabric: '#6f7f8c', linen: '#ebe8e2', mirror: '#bcd3e6' };
function palette() {
  const night = document.documentElement.dataset.theme === 'dark';
  const tone = (c) => (night ? [c[0] * 0.76, c[1] * 0.76, c[2] * 0.86] : c);
  const accent = rgb(getComputedStyle(document.documentElement).getPropertyValue('--immo').trim() || '#e1814e');
  const P = Object.fromEntries(Object.entries(BASE).map(([k, v]) => [k, tone(rgb(v))]));
  return { ...P, accent, of: (c, fallback) => (typeof c === 'string' && c[0] === '#' ? tone(rgb(c)) : P[c] || P[fallback] || P.unit) };
}

// Centre et taille du plan, en mètres.
function measure(P) {
  const all = [...P.walls, ...P.rooms.flatMap((r) => r.rects)];
  const xs = all.flatMap((a) => [a[0], a[2]]); const zs = all.flatMap((a) => [a[1], a[3]]);
  const x0 = Math.min(...xs); const x1 = Math.max(...xs); const z0 = Math.min(...zs); const z1 = Math.max(...zs); const u = P.unit;
  return { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, u, w: (x1 - x0) / u, d: (z1 - z0) / u, h: P.height };
}
const mx = (x) => (x - geo.cx) / geo.u; const mz = (z) => (z - geo.cz) / geo.u;

// ---------- Murs ----------
// Tous les murs montent jusqu'au plafond. Les cloisons restent pleines ; un mur extérieur placé devant
// ce qu'on regarde devient translucide, d'un seul tenant.
const touches = (a, b, e) => a[0] <= b[2] + e && a[2] >= b[0] - e && a[1] <= b[3] + e && a[3] >= b[1] - e;
const lying = (r) => r[2] - r[0] >= r[3] - r[1];
const thin = (r) => (lying(r) ? [r[1], r[3]] : [r[0], r[2]]);
// Les morceaux alignés (de part et d'autre des portes et des fenêtres) forment un même mur.
function lines(walls) {
  const out = [];
  for (const w of walls) {
    const [a, b] = thin(w);
    const l = out.find((x) => x.lying === lying(w) && Math.min(b, x.b) - Math.max(a, x.a) > 0.5 * Math.min(b - a, x.b - x.a));
    if (l) { l.walls.push(w); l.a = Math.min(l.a, a); l.b = Math.max(l.b, b); } else out.push({ lying: lying(w), a, b, walls: [w] });
  }
  return out;
}
// Numéro (à partir de 1) du mur auquel appartient une porte, une fenêtre ou une peinture ; 0 s'il n'y en a pas.
function lineOf(r) {
  const flat = lying(r); const m = (thin(r)[0] + thin(r)[1]) / 2; const [p0, p1] = flat ? [r[0], r[2]] : [r[1], r[3]];
  let best = 0; let score = 14;
  walls.forEach((l, i) => {
    if (l.lying !== flat) return;
    const off = Math.max(0, l.a - m, m - l.b);
    const gap = Math.min(...l.walls.map((w) => Math.max(0, (flat ? w[0] : w[1]) - p1, p0 - (flat ? w[2] : w[3]))));
    if (off + gap / 20 < score) { score = off + gap / 20; best = i + 1; }
  });
  return best;
}
// Vrai si ce morceau de mur passe devant ce qu'on regarde (la pièce choisie, sinon tout le logement).
function hides(r) {
  if (view.top) return false;
  const sel = plan.rooms.find((x) => x.id === view.sel);
  if (sel && !sel.rects.some((a) => touches(r, a, 14))) return true;
  const rects = sel ? sel.rects : plan.rooms.filter((x) => x.id !== 'loggia').flatMap((x) => x.rects);
  const dx = -Math.sin(view.yaw) * geo.u; const dz = -Math.cos(view.yaw) * geo.u; // du spectateur vers le fond
  for (let i = 0; i <= 4; i++) {
    for (let j = 0; j <= 4; j++) {
      const x = r[0] + (i / 4) * (r[2] - r[0]); const z = r[1] + (j / 4) * (r[3] - r[1]);
      for (const k of [0.1, 0.35, 0.6, 0.9, 1.3]) if (rects.some((a) => x + dx * k > a[0] + 2 && x + dx * k < a[2] - 2 && z + dz * k > a[1] + 2 && z + dz * k < a[3] - 2)) return true;
    }
  }
  return false;
}
function behind(f) {
  const a = (f.r || 0) * DEG; const x = f.at[0] + Math.sin(a) * (f.d / 2 + 6); const z = f.at[1] - Math.cos(a) * (f.d / 2 + 6);
  return walls.findIndex((l) => l.walls.some((w) => touches([x, z, x, z], w, 6))) + 1;
}
// Mur extérieur : sur l'essentiel de sa longueur, il n'y a pas une pièce de chaque côté (la loggia compte dehors).
function outside(l) {
  const rooms = plan.rooms.filter((x) => x.id !== 'loggia').flatMap((x) => x.rects);
  const inside = (x, z) => rooms.some((a) => x > a[0] && x < a[2] && z > a[1] && z < a[3]);
  let out = 0; let all = 0;
  for (const w of l.walls) {
    const flat = lying(w); const len = flat ? w[2] - w[0] : w[3] - w[1];
    for (let i = 0; i < len; i += 8) {
      const both = flat ? inside(w[0] + i, w[1] - 9) && inside(w[0] + i, w[3] + 9) : inside(w[0] - 9, w[1] + i) && inside(w[2] + 9, w[1] + i);
      all++; if (!both) out++;
    }
  }
  return out > 0.6 * all;
}
// 1 : plein ; 0 : translucide ; 0,25 : semi-transparent (bouton « Murs transparents »).
const wanted = () => walls.map((l) => (l.outer && l.walls.some(hides) ? 0 : view.glass ? 0.25 : 1));

// ---------- Dehors ----------
// Deux autres regards sur plan.outside : l'immeuble dans son quartier, et ce qu'on voit depuis chaque pièce.
function zoomOutside(k) {
  if (view.scene !== 'immeuble') eye.fov = Math.max(35, Math.min(85, eye.fov / k));
  else town.zoom = Math.max(0.12, Math.min(4, town.zoom * k));
}
function lookFrom(id) {
  const [at, to, h = 1.6, pitch = -0.12, fov = 72] = plan.outside.vues?.[id] || plan.outside.vues?.sejour || [[geo.cx, geo.cz], [geo.cx, geo.cz - 100]];
  eye.at = [mx(at[0]), h, mz(at[1])]; eye.head = eye.home = Math.atan2(to[0] - at[0], at[1] - to[1]); eye.pitch = pitch; eye.fov = fov; eye.room = plan.outside.vues?.[id] ? id : 'sejour';
}
// ---------- Visite à pied ----------
const EYE = 1.55;
function look() { eye.at = [mx(foot.pos[0]), EYE, mz(foot.pos[1])]; }
function visit() {
  foot.grid ||= walker(plan);
  const [at, to] = plan.outside.vues?.sejour || [plan.rooms[0].at, [plan.rooms[0].at[0], plan.rooms[0].at[1] - 100]];
  const room = plan.rooms.find((r) => r.id === view.sel);
  const from = room ? room.at : at;
  foot.pos = foot.grid.path(from, from).at(-1) || from; foot.path = [];
  eye.head = eye.home = Math.atan2(to[0] - at[0], at[1] - to[1]); eye.pitch = -0.18; eye.fov = 78; eye.room = 'visite'; look(); swingDoors(9);
}
// Les portes de la visite calculée : seules celles qu'on traverse s'ouvrent, dans le sens où l'on pousse,
// et elles se referment une fois arrivé (sinon le battant resterait devant le regard).
const swing = { a: [], to: [] };
const crosses = (p, q, a, b) => {
  const side = (o, d, e) => (d[0] - o[0]) * (e[1] - o[1]) - (d[1] - o[1]) * (e[0] - o[0]);
  return side(p, q, a) * side(p, q, b) <= 0 && side(a, b, p) * side(a, b, q) <= 0;
};
function swingDoors(dt) {
  let moving = false;
  const way = [foot.pos, ...foot.path].map(([x, z]) => [mx(x), mz(z)]);
  (rich?.doors || []).forEach((d, i) => {
    const [hx, hz] = d.hinge; const [ux, uz] = d.dir; const px = eye.at[0] - hx; const pz = eye.at[2] - hz;
    const along = Math.max(0, Math.min(d.len, px * ux + pz * uz)); const far = Math.hypot(px - ux * along, pz - uz * along);
    const ahead = way.some((p, n) => n && crosses(way[n - 1], p, d.hinge, [hx + ux * d.len, hz + uz * d.len]));
    const a = swing.a[i] || 0; let to = swing.to[i] || 0;
    if (view.scene !== 'visite' || far > 1.6 || (!foot.path.length && far > 0.12)) to = 0;
    else if (!to && ahead && far < 1.4) to = pz * ux - px * uz > 0 ? -1.65 : 1.65;
    swing.to[i] = to; swing.a[i] = a + Math.max(-4 * dt, Math.min(4 * dt, to - a));
    if (swing.a[i] !== to) moving = true;
  });
  return moving;
}
// Marcher le long du chemin, le regard se tournant vers l'avant tant qu'on ne le dirige pas soi-même.
function walkTo(to, face) {
  cancelAnimationFrame(foot.frame);
  foot.path = foot.grid.path(foot.pos, to).slice(1); foot.turn = true;
  let before = 0;
  const step = (now) => {
    const dt = Math.min(0.05, before ? (now - before) / 1000 : 0.016); before = now;
    if (view.scene !== 'visite' || !cv?.isConnected) return;
    let go = 1.8 * geo.u * dt;
    while (go > 0 && foot.path.length) {
      const [x, z] = foot.path[0]; const d = Math.hypot(x - foot.pos[0], z - foot.pos[1]);
      if (d <= go) { foot.pos = foot.path.shift(); go -= d; } else { foot.pos = [foot.pos[0] + ((x - foot.pos[0]) * go) / d, foot.pos[1] + ((z - foot.pos[1]) * go) / d]; go = 0; }
    }
    // En chemin on regarde devant ; arrivé dans une pièce demandée, on se tourne vers son milieu.
    const next = foot.path[0] || face; let left = 0;
    if (next && foot.turn) {
      const aim = Math.atan2(next[0] - foot.pos[0], foot.pos[1] - next[1]);
      left = Math.atan2(Math.sin(aim - eye.head), Math.cos(aim - eye.head));
      eye.head += left * Math.min(1, dt * 5);
    }
    look(); const doors = swingDoors(dt); redraw();
    if (doors || foot.path.length || Math.abs(left) > 0.02) foot.frame = requestAnimationFrame(step);
  };
  foot.frame = requestAnimationFrame(step);
}
// Toucher l'écran : on vise le sol (ou le mur devant), et on y marche.
function walkToTap(px, py) {
  const W = cv.clientWidth; const H = cv.clientHeight; const t = Math.tan((eye.fov * Math.PI) / 360);
  const x = ((px / W) * 2 - 1) * t * (W / H); const y = (1 - (py / H) * 2) * t;
  const cp = Math.cos(eye.pitch); const sp = Math.sin(eye.pitch); const dy = sp + y * cp; const ahead = cp - y * sp;
  const dx = Math.sin(eye.head) * ahead + Math.cos(eye.head) * x; const dz = -Math.cos(eye.head) * ahead + Math.sin(eye.head) * x;
  const flat = Math.hypot(dx, dz) || 1; const far = dy < -0.02 ? Math.min(8, (EYE / -dy) * flat) : 4;
  let to = foot.pos;
  for (let d = 0.1; d <= far; d += 0.05) {
    const p = [foot.pos[0] + (dx / flat) * d * geo.u, foot.pos[1] + (dz / flat) * d * geo.u];
    if (foot.grid.blocked(...p)) break;
    to = p;
  }
  walkTo(to);
}
// Tout le dehors, préparé une fois : [quartier, immeuble, loggia, intérieur, repère].
function buildOutside() {
  const o = plan.outside; const C = colors;
  const T = { ox: (o.origin[0] - geo.cx) / geo.u, oz: (o.origin[1] - geo.cz) / geo.u, of: (c) => (Array.isArray(c) ? c : C.of(c)), accent: C.accent };
  const sets = [around(o, T), building1(plan, T), loggia(plan, T), inside(plan, T), marker(plan, T), inside(plan, T, true)];
  // avec le quartier calculé, la vue « Immeuble » ne dessine plus en direct que ce qui est plus loin
  if (townData) sets.push(around(o, T, townData.rect));
  real ||= reel(gl);
  real.load({ solid: sets.map((s) => s.full), see: sets.map((s) => s.see), trees: sprites(o, T, townData?.rect) });
  if (o.pano) real.setPano(o.pano, redraw);
  if (o.shadow) { const [a, b, c, d] = o.shadow.rect; real.setShade({ ...o.shadow, rect: [a + T.ox, b + T.oz, c + T.ox, d + T.oz], ground: o.ground }, redraw); }
  if (rich) real.setInside(rich, redraw);
  if (townData) real.setTown(townData, [T.ox, T.oz], redraw);
  return { T, town: !!townData };
}
function drawOutside() {
  const W = cv.clientWidth; const H = cv.clientHeight; if (!W || !H) return;
  const k = Math.min(window.devicePixelRatio || 1, 2);
  if (cv.width !== Math.round(W * k) || cv.height !== Math.round(H * k)) { cv.width = Math.round(W * k); cv.height = Math.round(H * k); }
  if (!outer || (townData && !outer.town)) outer = buildOutside();
  gl.viewport(0, 0, cv.width, cv.height); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  [...labels.children].forEach((el) => { el.hidden = true; });
  const night = document.documentElement.dataset.theme === 'dark';
  const room = real.hasInside() ? 5 : 3; // l'intérieur calculé a déjà ses rideaux
  // Avec l'intérieur calculé, seuls la tôle ajourée et les vitres restent dessinées en direct par-dessus.
  const baked = real.hasInside() ? { see: [2, 5], angles: swing.a } : null;
  const home = { buf, count: shaded, stride: STEP };
  if (view.scene === 'visite') return real.draw(eye, cv.width, cv.height, baked ? [] : [0, 2, room], home, night, baked);
  if (view.scene === 'vue') {
    // Sur la loggia, le logement est dans le dos : on ne le dessine pas.
    const out = eye.room === 'loggia';
    if (out && real.drawPano(eye, cv.width, cv.height, night)) return undefined;
    return real.draw(eye, cv.width, cv.height, out ? [0, 2] : baked ? [] : [0, 2, room], out ? null : home, night, out ? null : baked);
  }
  const b = plan.outside.own.poly; const us = b.filter((_, i) => !(i % 2)); const vs = b.filter((_, i) => i % 2);
  const at = [(Math.min(...us) + Math.max(...us)) / 2 + outer.T.ox, 2, (Math.min(...vs) + Math.max(...vs)) / 2 + outer.T.oz];
  const fov = 38; const d = (21 / Math.tan((fov * DEG) / 2) / Math.min(1, W / H)) / town.zoom / 1.25; const c = Math.cos(town.tilt);
  const cam = { at: [at[0] + d * c * Math.sin(town.yaw), at[1] + d * Math.sin(town.tilt), at[2] + d * c * Math.cos(town.yaw)], head: -town.yaw, pitch: -town.tilt, fov, near: 2, mist: 0.6 };
  const full = outer.town && real.hasTown();
  return real.draw(cam, cv.width, cv.height, full ? [6, 2, 4] : [0, 1, 2, 4], null, night, null, full);
}

// ---------- Formes ----------
// Un solide entre deux contours (mêmes nombres de points) : boîtes, cylindres, bords adoucis.
function shapes(out) {
  // g : mur en cours ; cls : ce qui passe devant quand deux faces sont confondues (mur 0, peinture 1,
  // porte et fenêtre 2, meuble 3) ; chaque solide a en plus son rang, pour que rien ne scintille.
  const S = { g: 0, cls: 3, n: 0, q: 0 };
  const rank = () => { S.n = (S.n + 1) % 32; S.q = S.cls * 32 + S.n; };
  const tri = (a, b, c, n, col, al) => { for (const p of [a, b, c]) out.push(...p, ...n, ...col, al, S.g, S.q); };
  const norm = (a, b, c) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n) || 1; return n.map((x) => x / l);
  };
  // contours donnés dans le sens direct vu de dessus (x, z)
  const loft = (low, y0, high, y1, col, al = 1, cap = col) => {
    rank(); const L = low.length;
    for (let i = 0; i < L; i++) {
      const j = (i + 1) % L; const a = [low[i][0], y0, low[i][1]]; const b = [low[j][0], y0, low[j][1]];
      const c = [high[j][0], y1, high[j][1]]; const d = [high[i][0], y1, high[i][1]];
      const n = norm(a, d, b); tri(a, b, c, n, col, al); tri(a, c, d, n, col, al);
    }
    for (let i = 1; i < L - 1; i++) tri([high[0][0], y1, high[0][1]], [high[i][0], y1, high[i][1]], [high[i + 1][0], y1, high[i + 1][1]], [0, 1, 0], cap, al);
  };
  S.loft = loft; S.rank = rank; S.tri = tri; return S;
}
const rect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

// ---------- Meubles ----------
// Chaque meuble est décrit chez lui : x = largeur, z = profondeur (l'avant vers +z), y = hauteur, en mètres.
function piece(S, f, C) {
  const u = geo.u; const W = f.w / u; const D = f.d / u; const [lo, hi] = f.y || [0, 0.8];
  const a = (f.r || 0) * DEG; const cos = Math.cos(a); const sin = Math.sin(a); const ox = mx(f.at[0]); const oz = mz(f.at[1]);
  const at = (x, z) => [ox + x * cos - z * sin, oz + x * sin + z * cos];
  const top = (y) => Math.min(y, geo.h);
  const col = C.of(f.c, 'unit'); const col2 = C.of(f.c2, 'timber');
  // boîte de x0..x1, z0..z1, entre les hauteurs y0..y1 ; e adoucit l'arête du dessus
  const box = (x0, z0, x1, z1, y0, y1, c, e = 0, al = 1) => {
    if (y0 >= geo.h) return; const t = top(y1); const p = rect(x0, z0, x1, z1).map((q) => at(...q));
    if (!e) return S.loft(p, y0, p, t, c, al);
    S.loft(p, y0, p, t - e, c, al); S.loft(p, t - e, rect(x0 + e, z0 + e, x1 - e, z1 - e).map((q) => at(...q)), t, c, al);
  };
  const round = (x, z, rx, rz, y0, y1, c, k = 1, n = 16) => {
    const ring = (s) => Array.from({ length: n }, (_, i) => { const t = (i / n) * 2 * Math.PI; return at(x + Math.cos(t) * rx * s, z + Math.sin(t) * rz * s); });
    S.loft(ring(1), y0, ring(k), top(y1), c);
  };
  const legs = (x, z, y1, c, r = 0.022) => { for (const i of [-1, 1]) for (const j of [-1, 1]) round(i * x, j * z, r * 0.7, r * 0.7, 0, y1, c, 1.5, 8); };
  const w = W / 2; const d = D / 2;
  const K = {
    sofa() {
      legs(w - 0.08, d - 0.08, 0.08, C.black); box(-w, -d, w, d, 0.08, 0.27, col, 0.02);
      box(-w, -d, w, -d + 0.24, 0.27, 0.86, col, 0.06); box(-w, -d + 0.24, -w + 0.16, d, 0.27, 0.62, col, 0.05); box(w - 0.16, -d + 0.24, w, d, 0.27, 0.62, col, 0.05);
      const n = Math.max(1, Math.round((W - 0.32) / 0.72)); const sw = (W - 0.32) / n;
      for (let i = 0; i < n; i++) { const x0 = -w + 0.16 + i * sw; box(x0 + 0.008, -d + 0.24, x0 + sw - 0.008, d - 0.01, 0.27, 0.45, col, 0.045); box(x0 + 0.04, -d + 0.22, x0 + sw - 0.04, -d + 0.42, 0.45, 0.78, C.of(f.c2 || f.c), 0.07); }
    },
    chaise() { legs(w - 0.08, d - 0.08, 0.08, C.black); box(-w, -d, w, d, 0.08, 0.27, col, 0.02); box(-w + 0.008, -d + 0.008, w - 0.008, d - 0.008, 0.27, 0.45, col, 0.05); },
    chair() {
      const wood = col2; legs(w * 0.72, d * 0.72, 0.43, wood, 0.02);
      box(-w * 0.82, -d * 0.74, w * 0.82, d * 0.82, 0.43, 0.51, col, 0.03);
      box(-w * 0.74, -d * 0.86, w * 0.74, -d * 0.62, 0.50, 0.90, col, 0.05);
    },
    office() {
      for (let i = 0; i < 5; i++) { const t = (i / 5) * 2 * Math.PI; const x = Math.cos(t) * 0.3; const z = Math.sin(t) * 0.3; const nx = -Math.sin(t) * 0.025; const nz = Math.cos(t) * 0.025; const p = [at(nx, nz), at(x + nx, z + nz), at(x - nx, z - nz), at(-nx, -nz)].reverse(); S.loft(p, 0.05, p, 0.09, C.black); round(x, z, 0.035, 0.035, 0, 0.06, C.black, 1, 8); }
      round(0, 0, 0.035, 0.035, 0.09, 0.43, C.metal, 1, 10); box(-0.25, -0.22, 0.25, 0.25, 0.43, 0.52, C.black, 0.035);
      box(-0.23, -0.30, 0.23, -0.23, 0.58, 1.08, C.black, 0.02); box(-0.13, -0.31, 0.13, -0.24, 1.11, 1.25, C.black, 0.02);
      for (const i of [-1, 1]) { box(i * 0.3 - 0.035, -0.12, i * 0.3 + 0.035, 0.14, 0.66, 0.70, C.black, 0.01); box(i * 0.3 - 0.015, -0.05, i * 0.3 + 0.015, 0.0, 0.48, 0.66, C.black); }
    },
    table() { box(-w, -d, w, d, hi - 0.045, hi, col, 0.008); if (f.foot === 'pied') { box(-0.3, -0.22, 0.3, 0.22, 0, 0.025, C.black); box(-0.05, -0.05, 0.05, 0.05, 0.025, hi - 0.045, C.black); } else legs(w - 0.06, d - 0.06, hi - 0.045, col2); },
    desk() {
      box(-w, -d, w, d, 0.72, 0.755, col, 0.006);
      for (const i of [-1, 1]) { box(i * (w - 0.15) - 0.03, -0.03, i * (w - 0.15) + 0.03, 0.03, 0.03, 0.72, C.white); box(i * (w - 0.15) - 0.04, -d + 0.03, i * (w - 0.15) + 0.04, d - 0.03, 0, 0.03, C.white); }
      for (const i of [-1, 1]) { const x = i * 0.29; box(x - 0.27, -d + 0.14, x + 0.27, -d + 0.17, 0.86, 1.19, C.black); box(x - 0.015, -d + 0.1, x + 0.015, -d + 0.14, 0.755, 0.95, C.black); box(x - 0.1, -d + 0.08, x + 0.1, -d + 0.2, 0.755, 0.765, C.black); }
      box(-0.17, d - 0.27, 0.17, d - 0.14, 0.755, 0.775, C.black); box(0.3, d - 0.22, 0.38, d - 0.11, 0.755, 0.785, C.black);
      box(-w + 0.04, -0.06, -w + 0.34, 0.16, 0.755, 0.77, C.metal);
    },
    tvstand() {
      for (const i of [-1, 1]) for (const j of [-1, 1]) box(i * (w - 0.015) - 0.015, j * (d - 0.015) - 0.015, i * (w - 0.015) + 0.015, j * (d - 0.015) + 0.015, 0, 0.42, C.black);
      box(-w, -d, w, d, 0.40, 0.44, col2, 0.006); box(-w + 0.03, -d + 0.02, w - 0.03, d - 0.02, 0.12, 0.15, col2);
      box(-0.34, -0.1, 0.02, 0.1, 0.15, 0.24, C.black); box(0.14, -0.09, 0.4, 0.09, 0.15, 0.21, C.white);
      box(-0.16, -0.08, 0.16, 0.08, 0.44, 0.455, C.black); box(-0.02, -0.05, 0.02, -0.02, 0.455, 0.54, C.black);
      box(-0.58, -0.05, 0.58, -0.012, 0.52, 1.19, C.black, 0.006);
    },
    bed() {
      box(-w - 0.02, -d, w + 0.02, -d + 0.07, 0, 0.98, col2, 0.015); legs(w - 0.07, d - 0.1, 0.1, C.black, 0.03);
      box(-w, -d + 0.07, w, d, 0.1, 0.3, col2, 0.01); box(-w + 0.03, -d + 0.09, w - 0.03, d - 0.03, 0.3, 0.5, C.linen, 0.05);
      box(-w + 0.015, -d + 0.66, w - 0.015, d - 0.015, 0.36, 0.545, col, 0.045); box(-w + 0.02, -d + 0.64, w - 0.02, -d + 0.86, 0.5, 0.57, C.linen, 0.02);
      for (const i of [-1, 1]) box(i * w * 0.48 - w * 0.38, -d + 0.14, i * w * 0.48 + w * 0.38, -d + 0.54, 0.5, 0.64, C.white, 0.06);
    },
    // Meuble fermé : façades avec leurs joints et leurs poignées.
    cabinet() {
      const t = f.top ? hi - 0.04 : hi; box(-w, -d, w, d - 0.02, 0, 0.09, C.black); box(-w, -d, w, d - 0.015, 0.09, top(t), C.of(f.c, 'unit'));
      const n = Math.max(1, Math.round(W / 0.55)); const sw = W / n;
      for (let i = 0; i < n; i++) { const x0 = -w + i * sw; box(x0 + 0.006, d - 0.015, x0 + sw - 0.006, d, 0.1, t - 0.01, C.of(f.c, 'unit')); box(x0 + sw * 0.2, d, x0 + sw * 0.8, d + 0.018, Math.min(t, geo.h) - 0.1, Math.min(t, geo.h) - 0.075, C.metal); }
      if (f.top) box(-w - 0.005, -d, w + 0.005, d + 0.02, t, hi, C.of(f.top), 0.004);
    },
    sink() { const y = f.y[1]; box(-w, -d, w, d, y, y + 0.012, col); box(-w + 0.05, -d + 0.09, w * 0.15, d - 0.05, y + 0.012, y + 0.015, C.cap); box(-0.02, -d + 0.03, 0.02, -d + 0.07, y, y + 0.24, C.metal); box(-0.015, -d + 0.05, 0.015, -d + 0.2, y + 0.21, y + 0.24, C.metal); },
    hob() { const y = f.y[1]; box(-w, -d, w, d, y, y + 0.01, C.black); for (const i of [-1, 1]) for (const j of [-1, 1]) { round(i * w * 0.45, j * d * 0.45, 0.09, 0.09, y + 0.01, y + 0.012, C.cap); round(i * w * 0.45, j * d * 0.45, 0.07, 0.07, y + 0.012, y + 0.013, C.black); } },
    coffee() { const y = f.y[0]; box(-w, -d, w, d, y, y + 0.3, C.black, 0.02); box(-w * 0.5, d, w * 0.5, d + 0.04, y + 0.02, y + 0.05, C.metal); },
    fridge() { box(-w, -d, w, d - 0.03, 0, hi, col); box(-w, d - 0.03, w, d, 0.02, 0.72, col, 0.004); box(-w, d - 0.03, w, d, 0.74, hi, col, 0.004); box(-w + 0.05, d, -w + 0.075, d + 0.025, 0.42, 0.68, C.metal); box(-w + 0.05, d, -w + 0.075, d + 0.025, 0.8, 1.1, C.metal); },
    ovens() { box(-w, -d, w, d - 0.015, 0, hi, col); box(-w + 0.006, d - 0.015, w - 0.006, d, 0.1, 0.55, col); box(-w * 0.6, d, w * 0.6, d + 0.018, 0.48, 0.5, C.metal); for (const [y0, y1] of [[0.6, 1.0], [1.04, 1.35]]) { box(-w + 0.02, d - 0.015, w - 0.02, d + 0.004, y0, y1, C.metal); box(-w + 0.06, d + 0.004, w - 0.06, d + 0.008, y0 + 0.04, y1 - 0.09, C.black); box(-w + 0.07, d + 0.004, w - 0.07, d + 0.03, y1 - 0.065, y1 - 0.045, C.metal); } },
    washer() { box(-w, -d, w, d, 0, hi, col, 0.012); const y = 0.42; const ring = (r, z, c) => { const n = 20; const p = (k) => Array.from({ length: n }, (_, i) => { const t = (i / n) * 2 * Math.PI; const q = at(Math.cos(t) * r, d + k); return [q[0], y + Math.sin(t) * r, q[1]]; }); S.disc(p(z), [-sin, 0, cos], c); }; ring(0.19, 0.004, C.metal); ring(0.14, 0.007, C.cap); box(-w + 0.04, d, -w + 0.2, d + 0.006, 0.74, 0.81, C.cap); },
    toilet() { box(-w * 0.85, -d, w * 0.85, -d + 0.2, 0.36, 0.78, col, 0.02); round(0, d * 0.06, w * 0.5, d * 0.42, 0, 0.3, col, 1.35); round(0, d * 0.18, w * 0.82, d * 0.6, 0.3, 0.41, col, 1.03); round(0, d * 0.2, w * 0.78, d * 0.56, 0.41, 0.44, C.of(f.c2, 'white')); box(-0.05, -d + 0.07, 0.05, -d + 0.13, 0.78, 0.79, C.metal); },
    bath() {
      box(-w, -d, w, d, 0, 0.5, C.of(f.c2, 'tile'));
      box(-w, -d, w, -d + 0.07, 0.5, 0.56, col, 0.01); box(-w, d - 0.07, w, d, 0.5, 0.56, col, 0.01); box(-w, -d + 0.07, -w + 0.09, d - 0.07, 0.5, 0.56, col, 0.01); box(w - 0.09, -d + 0.07, w, d - 0.07, 0.5, 0.56, col, 0.01);
      box(-w + 0.09, -d + 0.07, w - 0.09, d - 0.07, 0.5, 0.505, C.of('#d5e3ee'));
      box(-w + 0.02, -0.02, -w + 0.12, 0.02, 0.56, 0.68, C.metal); box(-w + 0.02, -0.12, -w + 0.05, -0.09, 0.5, 1.25, C.metal);
    },
    vanity() {
      legs(w - 0.05, d - 0.05, 0.2, C.metal); box(-w, -d, w, d - 0.02, 0.2, 0.8, col);
      for (const i of [-1, 1]) { box(i * w * 0.5 - w * 0.48, d - 0.02, i * w * 0.5 + w * 0.48, d, 0.21, 0.79, col); box(i * 0.05 - 0.012, d, i * 0.05 + 0.012, d + 0.02, 0.62, 0.66, C.metal); }
      box(-w - 0.01, -d, w + 0.01, d + 0.02, 0.8, 0.87, C.white, 0.02); box(-w * 0.62, -d + 0.14, w * 0.62, d - 0.04, 0.87, 0.873, C.of('#dde6ee')); box(-0.02, -d + 0.05, 0.02, -d + 0.09, 0.87, 1.03, C.metal); box(-0.015, -d + 0.07, 0.015, -d + 0.2, 1.0, 1.03, C.metal);
    },
    radiator() { const n = Math.max(3, Math.round(W / 0.07)); for (let i = 0; i < n; i++) box(-w + (i / n) * W + 0.008, -d, -w + ((i + 1) / n) * W - 0.008, d, 0.14, hi, C.white, 0.008); },
    // Étagère ouverte : montants, tablettes et quelques objets.
    shelves() {
      box(-w, -d, w, -d + 0.02, 0, hi, col); box(-w, -d, -w + 0.025, d, 0, hi, col); box(w - 0.025, -d, w, d, 0, hi, col);
      const tint = ['#4f7fb5', '#d0a23c', '#3f7d6a', '#b5574a', '#f1efe9', '#2f3138'];
      for (let y = 0.04, k = 0; y < top(hi) - 0.1; y += 0.3, k++) { box(-w, -d, w, d, y, y + 0.025, col); for (let i = 0; i < 3; i++) if ((i + k) % 2 === 0 || f.full) box(-w + 0.06 + i * (W - 0.1) / 3, -d + 0.05, -w + 0.01 + (i + 1) * (W - 0.1) / 3, d - 0.07, y + 0.025, y + 0.1 + ((i + k) % 3) * 0.04, C.of(f.deco || tint[(i + 2 * k) % tint.length]), 0.01); }
      box(-w, -d, w, d, top(hi) - 0.025, hi, col);
    },
    // Placard à portes coulissantes.
    sliding() { box(-w, -d, w, d - 0.04, 0, hi, col); const n = Math.max(2, Math.round(W / 0.65)); const sw = W / n; for (let i = 0; i < n; i++) { const x0 = -w + i * sw; const z = d - (i % 2 ? 0.02 : 0); box(x0, z - 0.02, x0 + sw, z, 0, hi, C.frame); for (const x of [x0, x0 + sw - 0.02]) box(x, z, x + 0.02, z + 0.006, 0, hi, C.metal); } },
    rack() { for (const i of [-1, 1]) for (const j of [-1, 1]) box(i * (w - 0.015) - 0.015, j * (d - 0.015) - 0.015, i * (w - 0.015) + 0.015, j * (d - 0.015) + 0.015, 0, hi, col); for (const y of [0.3, hi - 0.03]) box(-w, -d, w, d, y, y + 0.03, col); box(-w + 0.05, -d + 0.04, -0.02, d - 0.04, 0.33, 0.62, C.of('#3d3f45'), 0.03); box(0.04, -d + 0.04, w - 0.05, d - 0.04, 0.33, 0.6, C.of('#3d3f45'), 0.03); for (let i = 0; i < 4; i++) round(-w * 0.65 + i * w * 0.43, 0, 0.035, 0.035, hi, hi + 0.1 + (i % 2) * 0.05, C.of(['#f1efe9', '#c9a37a', '#e7e4de', '#8aa0b4'][i])); },
    bench() { box(-w, -d, w, d, 0.4, 0.45, col, 0.008); box(-w, -d, w, d, 0.14, 0.17, col); for (const x of [-w, -0.015, w - 0.03]) box(x, -d, x + 0.03, d, 0, 0.4, col); for (let i = 0; i < 5; i++) box(-w + 0.07 + i * (W - 0.14) / 5, -d + 0.05, -w + 0.02 + (i + 1) * (W - 0.14) / 5, d - 0.03, 0.17, 0.27, C.of(['#e8e6e2', '#2f3138', '#8b7763', '#e8e6e2', '#47586e'][i]), 0.03); for (const i of [-1, 1]) box(i * w * 0.48 - w * 0.36, -d + 0.03, i * w * 0.48 + w * 0.36, d - 0.03, 0.45, 0.5, C.black, 0.02); },
    stool() { legs(w - 0.04, d - 0.04, hi - 0.04, col2); box(-w, -d, w, d, hi - 0.04, hi, col, 0.008); },
    box() { box(-w, -d, w, d, lo, hi, col, 0.01); },
    // Placard haut : façades et poignées en bas.
    upper() { box(-w, -d, w, d - 0.015, lo, hi, col); const n = Math.max(1, Math.round(W / 0.45)); const sw = W / n; for (let i = 0; i < n; i++) { const x0 = -w + i * sw; box(x0 + 0.006, d - 0.015, x0 + sw - 0.006, d, lo + 0.008, hi - 0.008, col); box(x0 + sw - 0.05, d, x0 + sw - 0.03, d + 0.02, lo + 0.05, lo + 0.25, C.metal); } },
    // Hotte : le capot puis la cheminée jusqu'au plafond.
    hood() { box(-w, -d, w, d, lo, lo + 0.06, C.metal, 0.01); box(-w * 0.36, -d, w * 0.36, -d + 0.28, lo + 0.06, hi, C.metal, 0.01); },
    // Coffrage du couloir : trappe fermée en bas, niche à étagères au-dessus.
    niche() {
      box(-w, -d, w, -d + 0.012, 0, hi, C.of('#b9bac1'));
      for (const i of [-1, 1]) box(i * (w - 0.015) - 0.015, -d, i * (w - 0.015) + 0.015, d, 0, hi, col);
      box(-w + 0.03, -d, w - 0.03, d - 0.015, 0, 1.3, col); box(-w + 0.05, d - 0.015, w - 0.05, d - 0.01, 0.17, 1.24, C.gap); box(-w + 0.065, d - 0.015, w - 0.065, d, 0.185, 1.225, col); box(w - 0.12, d, w - 0.095, d + 0.012, 0.72, 0.78, C.metal);
      for (const y of [1.3, 1.58, 1.86].filter((v) => v < hi - 0.1)) box(-w + 0.03, -d, w - 0.03, d, y, y + 0.03, C.frame);
      if (hi < 1.8) return; // abaissé avec le mur : seule la trappe reste
      if (hi > 2.15) box(-w + 0.03, -d, w - 0.03, d, 2.15, hi, col);
      round(-w * 0.4, d * 0.4, 0.045, 0.045, 1.61, 1.74, C.of('#d9b98a')); round(w * 0.3, d * 0.4, 0.04, 0.04, 1.33, 1.45, C.of('#a8705a'));
      for (const k of [-0.02, 0, 0.02]) box(w * 0.3 + k - 0.005, d * 0.4 - 0.005, w * 0.3 + k + 0.005, d * 0.4 + 0.005, 1.45, 1.57, C.of('#8a4a52'));
    },
    // Porte-manteaux : barre murale, crochets et quelques manteaux simplifiés.
    coats() {
      box(-w, -d, w, -d + 0.025, hi - 0.09, hi, C.white);
      for (let i = 0; i < 6; i++) { const x = -w + 0.08 + i * (W - 0.16) / 5; box(x - 0.012, -d + 0.025, x + 0.012, -d + 0.08, hi - 0.06, hi - 0.035, C.metal); box(x - 0.012, -d + 0.065, x + 0.012, -d + 0.08, hi - 0.035, hi - 0.01, C.metal); }
      const ring = (x, hw, z0, z1) => rect(x - hw, z0, x + hw, z1).map((q) => at(...q));
      [['#26282f', 0.92], ['#2f3b54', 1.02], ['#6e5f4c', 0.86]].forEach(([tint, foot], i) => {
        const x = (i - 1) * W * 0.31; const c = C.of(tint); const zb = -d + 0.03; const zf = d - 0.02 * (i % 2);
        S.loft(ring(x, 0.13, zb, zf), foot, ring(x, 0.16, zb, zf), hi - 0.26, c); S.loft(ring(x, 0.16, zb, zf), hi - 0.26, ring(x, 0.05, zb, zf - 0.06), hi - 0.07, c);
        for (const k of [-1, 1]) box(x + k * 0.16 - 0.03, zb, x + k * 0.16 + 0.03, zf - 0.02, foot + 0.1, hi - 0.28, c, 0.015);
        if (i === 1) box(x - 0.1, zf - 0.04, x + 0.1, zf + 0.03, hi - 0.24, hi - 0.15, C.of('#a98d62'), 0.02);
      });
    },
    frame() { box(-w, -d, w, d * 0.4, lo, hi, C.black); for (let i = 0; i < 9; i++) { const x = -w * 0.8 + (i % 3) * w * 0.8; const y = lo + 0.02 + Math.floor(i / 3) * (hi - lo - 0.1) / 2; box(x - w * 0.22, d * 0.4, x + w * 0.22, d * (0.7 + (i % 2) * 0.3), y, y + 0.08, col, 0.02); } },
    tower() { round(0, 0, w, d, lo, hi - 0.03, col, 1, 18); round(0, 0, w * 0.82, d * 0.82, hi - 0.03, hi, col2, 0.9, 18); },
  };
  (K[f.k] || K.box)();
  // Ombre douce au sol, sous le meuble.
  if (lo < 0.05 && !['radiator', 'sink', 'hob'].includes(f.k)) for (const [e, al] of [[0.075, 0.03], [0.055, 0.035], [0.037, 0.04], [0.02, 0.045]]) { const p = rect(-w - e, -d - e, w + e, d + e).map((q) => at(...q)); S.shadow(p, al); }
}

// Porte fermée, dans l'épaisseur du mur : [côté gond x, y, largeur, direction en degrés].
// Blanche et pleine : cadre, joint gris tout autour du battant, poignée argentée des deux côtés.
function leaf(S, [x, z, len, dir], C, n) {
  const L = len / geo.u; const H = geo.h; const h = Math.min(2.04, H) + 0.002; const as = (ghost) => { S.g = n && n + ghost; }; const ox = mx(x); const oz = mz(z); const cos = Math.cos(dir * DEG); const sin = Math.sin(dir * DEG);
  const box = (p0, q0, p1, q1, y0, y1, col) => { const c = rect(p0, q0, p1, q1).map(([p, q]) => [ox + p * cos - q * sin, oz + p * sin + q * cos]); S.loft(c, y0, c, y1, col); };
  as(0.14); if (H > 2.1) box(0, -0.033, L, 0.033, 2.07, H, C.wall);
  as(0.55); if (H > 2.1) box(0, -0.033, L, 0.033, H + 0.008, H + 0.008, C.cap);
  as(0.3);
  for (const [a, b] of [[0, 0.05], [L - 0.05, L]]) box(a, -0.035, b, 0.035, 0, h + 0.004, C.frame);
  for (const [a, b] of [[0.05, 0.072], [L - 0.072, L - 0.05]]) box(a, -0.012, b, 0.012, 0, h - 0.004, C.gap);
  box(0.072, -0.028, L - 0.072, 0.028, 0, h, C.door);
  for (const q of [-1, 1]) {
    const side = (p0, p1, d0, d1, y0, y1) => box(p0, Math.min(q * d0, q * d1), p1, Math.max(q * d0, q * d1), y0, y1, C.metal);
    side(L - 0.155, L - 0.12, 0.028, 0.032, 0.92, 1.08); side(L - 0.25, L - 0.125, 0.033, 0.04, 1.02, 1.05);
  }
}

// Fenêtre ou porte-fenêtre. o : l'ouverture dans toute l'épaisseur du mur ; f : position du cadre dans cette épaisseur ;
// n : nombre de battants ; b : hauteur du seuil ; split : hauteur de la traverse ; frost : bas dépoli.
function pane(S, { o, f, n = 1, b = 0, split, frost }, C, glassy, w) {
  const H = geo.h; const top = Math.min(H, 2.15); const as = (ghost) => { S.g = w && w + ghost; };
  const u = geo.u; const flat = o[2] - o[0] > o[3] - o[1]; const [a0, a1] = flat ? [o[0], o[2]] : [o[1], o[3]];
  const at = (p0, p1, half) => (flat ? [p0, f - half * u, p1, f + half * u] : [f - half * u, p0, f + half * u, p1]);
  const solid = (r, y0, y1, c, cap = c) => { const p = rect(mx(r[0]), mz(r[1]), mx(r[2]), mz(r[3])); S.loft(p, y0, p, y1, c, 1, cap); };
  S.g = 0; solid(o, -0.12, Math.max(b, 0.012), C.of('#c6c5c0'), C.of('#dddcd6')); // seuil : l'ouverture n'est pas un trou
  const jamb = 0.06 * u; const leaf = (a1 - a0 - 2 * jamb) / n; const stile = 0.055 * u;
  if (H > 2.2) { as(0.14); solid(o, 2.15, H, C.wall); as(0.55); solid(o, H + 0.008, H + 0.008, C.cap); }
  as(0.45);
  for (const p of [a0, a1 - jamb]) solid(at(p, p + jamb, 0.05), 0, top, C.frame);
  for (let i = 0; i < n; i++) {
    const p0 = a0 + jamb + i * leaf; const p1 = p0 + leaf; const low = Math.max(b, 0.012);
    for (const p of [p0, p1 - stile]) solid(at(p, p + stile, 0.035), low, top, C.frame, C.metal);
    solid(at(p0, p1, 0.035), low, low + 0.09, C.frame);
    if (H > 2.2) solid(at(p0, p1, 0.035), top - 0.07, top, C.frame);
    if (split) solid(at(p0, p1, 0.035), split, split + 0.08, C.frame, C.metal);
    const glass = at(p0 + stile, p1 - stile, 0.012);
    if (split) glassy.push([w && w + 0.4, glass, low + 0.09, split, C.of(frost ? '#e4eaee' : '#8fb4e6'), frost ? 0.93 : 0.5]);
    glassy.push([w && w + 0.4, glass, split ? split + 0.08 : low + 0.09, top, C.of('#7ea8e4'), 0.5]);
  }
  const h = a0 + jamb + leaf - stile - 0.02 * u; // poignée
  solid(flat ? [h, f, h + 0.03 * u, f + 0.09 * u] : [f, h, f + 0.09 * u, h + 0.03 * u], 0.98, 1.1, C.black);
}

// Lattes et carreaux : de fins joints posés sur le sol.
function joints(S, room, c) {
  const u = geo.u;
  for (const r of room.rects) {
    const [x0, z0, x1, z1] = [mx(r[0]), mz(r[1]), mx(r[2]), mz(r[3])];
    const line = (a, b, d, e) => { if (d - a > 0 && e - b > 0) { const p = rect(a, b, d, e); S.loft(p, 0.004, p, 0.004, c); } };
    if (room.floor === 'deck') { // dalles de bois posées en damier
      for (let x = x0, i = 0; x < x1 - 0.01; x += 0.4, i++) for (let z = z0, j = 0; z < z1 - 0.01; z += 0.4, j++) {
        const X = Math.min(x + 0.4, x1); const Z = Math.min(z + 0.4, z1);
        for (let t = 0; t < 0.4; t += 0.08) (i + j) % 2 ? line(x, Math.min(z + t, Z) - 0.006, X, Math.min(z + t, Z) + 0.006) : line(Math.min(x + t, X) - 0.006, z, Math.min(x + t, X) + 0.006, Z);
      }
      continue;
    }
    const tile = room.floor === 'water' || room.floor === 'tile'; const step = tile ? 0.45 : 0.19;
    for (let z = Math.ceil((z0 + geo.cz / u) / step) * step - geo.cz / u, i = Math.round((z + geo.cz / u) / step); z < z1; z += step, i++) {
      line(x0, z - 0.004, x1, z + 0.004);
      const off = (((i * 0.47) % 1.3) + 1.3) % 1.3 - geo.cx / u;
      if (!tile) for (let x = off + Math.ceil((x0 - off) / 1.3) * 1.3; x < x1; x += 1.3) line(x - 0.004, z, x + 0.004, Math.min(z + step, z1));
    }
    if (tile) for (let x = Math.ceil((x0 + geo.cx / u) / step) * step - geo.cx / u; x < x1; x += step) line(x - 0.004, z0, x + 0.004, z1);
  }
}

function build() {
  const out = []; const C = colors; const S = shapes(out); const shade = []; const glassy = [];
  S.shadow = (p, al) => shade.push([p, al]);
  S.disc = (ring, n, c) => { S.rank(); for (let i = 1; i < ring.length - 1; i++) for (const q of [ring[0], ring[i], ring[i + 1]]) out.push(...q, ...n, ...c, 1, S.g, S.q); };
  const box = (r, y0, y1, side, cap = side, al = 1) => { const p = rect(mx(r[0]), mz(r[1]), mx(r[2]), mz(r[3])); S.loft(p, y0, p, y1, side, al, cap); };
  for (const room of plan.rooms) {
    let c = C.of(room.floor, 'tile'); if (view.top && room.id === view.sel) c = mix(c, C.accent, 0.45);
    for (const r of room.rects) { box(r, -0.12, -0.012, mix(c, C.cap, 0.35)); box(r, 0, 0, c); }
    joints(S, room, mix(c, C.cap, 0.2));
  }
  // Murs : les côtés, puis les dessus un peu plus haut, pour qu'aucun côté ne perce à travers un dessus.
  for (const d of plan.doors || []) box(d, 0, Math.min(2.04, geo.h), C.door);
  for (const i of plan.items || []) box(i, i[4], Math.min(i[5], geo.h), C.of(i[6], 'unit'));
  // Ce qui est accroché à un mur s'efface avec lui.
  for (const f of plan.furniture || []) { const n = f.up ? behind(f) : 0; S.g = n && n + 0.35; piece(S, f, C); }
  S.g = 0;
  // Garde-corps : montants, lisse et panneau ajouré (transparent).
  const rails = [];
  if (plan.rail) {
    const g = plan.rail; const e = 0.05 * geo.u; const n = Math.round((g[3] - g[1]) / geo.u / 0.6);
    for (let i = 0; i <= n; i++) { const z = g[1] + (i / n) * (g[3] - g[1] - e); box([g[0], z, g[2], z + e], 0, 1.04, C.of('#7a5c3c')); }
    box(g, 1.0, 1.05, C.of('#7a5c3c')); rails.push(g);
  }
  solid = out.length / STEP;
  // Les murs : une plinthe toujours pleine, puis le mur, son dessus, ses peintures, portes et fenêtres.
  S.cls = 0;
  walls.forEach((l, i) => {
    for (const w of l.walls) {
      S.g = 0; box(w, 0, 0.1, C.wall, mix(C.wall, C.cap, 0.5));
      S.g = i + 1 + 0.14; box(w, 0.1, geo.h, C.wall);
      S.g = i + 1 + 0.55; box(w, geo.h + 0.008, geo.h + 0.008, C.cap);
    }
  });
  S.cls = 1;
  for (const q of plan.paint || []) { const n = lineOf(q); S.g = n && n + 0.3; box(q, q[4], Math.min(q[5], geo.h - 0.004), C.of(q[6], 'wall')); }
  S.cls = 2;
  for (const l of plan.leaves || []) {
    const [x, z, len, dir] = l; const ex = x + Math.cos(dir * DEG) * len; const ez = z + Math.sin(dir * DEG) * len;
    leaf(S, l, C, lineOf([Math.min(x, ex), Math.min(z, ez) - 3, Math.max(x, ex), Math.max(z, ez) + 3].map((v, j) => (Math.abs(ex - x) >= Math.abs(ez - z) ? v : v + [-3, 3, 3, -3][j]))));
  }
  for (const w of plan.windows || []) pane(S, w, C, glassy, lineOf(w.o));
  S.g = 0; S.cls = 3; built = out.length / STEP;
  // Après le reste, en transparence : les ombres puis les vitres.
  for (const [p, al] of shade) S.loft(p, 0.008, p, 0.008, [0, 0, 0.04], al);
  shaded = out.length / STEP;
  for (const g of rails) box([g[0] + 1, g[1], g[2] - 1, g[3]], 0.08, 0.98, C.of('#7a5c3c'), C.of('#7a5c3c'), 0.45);
  for (const [g, r, y0, y1, c, al] of glassy) { S.g = g; box(r, y0, y1, c, c, al); }
  count = out.length / STEP;
  gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(out), gl.STATIC_DRAW);
}

// Échelle qui fait tenir tout le plan dans le cadre, pour l'angle en cours.
function fit(W, H) {
  const cos = Math.abs(Math.cos(view.yaw)); const sin = Math.abs(Math.sin(view.yaw));
  const wx = geo.w * cos + geo.d * sin; const wz = geo.w * sin + geo.d * cos;
  const tall = wz * Math.sin(view.tilt) + (geo.h + 0.12) * Math.cos(view.tilt);
  return Math.min((W - 8) / wx, (H - 8) / tall) * view.zoom;
}
const shift = () => -(geo.h / 2) * Math.cos(view.tilt); // le plan reste centré en hauteur

// Point du plan (mètres) → pixels CSS dans le cadre.
function project(x, y, z, W, H, s) {
  const cos = Math.cos(view.yaw); const sin = Math.sin(view.yaw);
  const rx = (x - view.tx) * cos - (z - view.tz) * sin; const rz = (x - view.tx) * sin + (z - view.tz) * cos;
  const up = y * Math.cos(view.tilt) - rz * Math.sin(view.tilt) + shift();
  return [W / 2 + rx * s, H / 2 - up * s];
}

function veil() {
  const shown = view.scene === 'visite' || view.scene === 'vue';
  root.parentElement?.toggleAttribute('data-wait', awaited && shown && !(real?.hasInside() && (!rich?.pano || real.hasRound())));
}
function draw() {
  frame = 0;
  if (!gl || !cv.isConnected || !plan) return;
  if (view.scene !== 'appart') { drawOutside(); return veil(); }
  veil();
  gl.useProgram(prog);
  const W = cv.clientWidth; const H = cv.clientHeight; if (!W || !H) return;
  const k = Math.min(window.devicePixelRatio || 1, 3);
  if (cv.width !== Math.round(W * k) || cv.height !== Math.round(H * k)) { cv.width = Math.round(W * k); cv.height = Math.round(H * k); }
  // Fondu des murs qui se mettent à gêner ou cessent de gêner.
  const to = wanted(); const now = performance.now(); const step = Math.min(1, (now - (last || now)) / 220);
  last = now; let moving = false;
  to.forEach((v, i) => { const d = v - fade[i]; if (!d) return; fade[i] = Math.abs(d) <= step ? v : fade[i] + Math.sign(d) * step; if (fade[i] !== v) moving = true; });
  if (moving) redraw(); else last = 0;
  const s = fit(W, H);
  bind(buf);
  gl.viewport(0, 0, cv.width, cv.height); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.uniform4f(gl.getUniformLocation(prog, 'r'), Math.cos(view.yaw), Math.sin(view.yaw), Math.cos(view.tilt), Math.sin(view.tilt));
  gl.uniform4f(gl.getUniformLocation(prog, 's'), 2 * s / W, 2 * s / H, 0, 2 * shift() * s / H);
  gl.uniform2f(gl.getUniformLocation(prog, 'o'), view.tx, view.tz);
  gl.uniform1fv(gl.getUniformLocation(prog, 'f[0]'), fade);
  const part = (mode, from, end) => { gl.uniform1f(gl.getUniformLocation(prog, 'k'), mode); if (end > from) gl.drawArrays(gl.TRIANGLES, from, end - from); };
  // D'abord tout ce qui est plein, puis les ombres, les murs translucides et les vitres.
  gl.depthMask(true); part(2, 0, solid);
  // Les murs passent à peine derrière ce qui les touche, pour que deux faces confondues ne scintillent pas.
  gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 4); part(0, solid, built); gl.disable(gl.POLYGON_OFFSET_FILL);
  gl.depthMask(false); part(2, built, shaded); part(2, shaded, count);
  // Une seule couche translucide par point : d'abord la profondeur de la plus proche, puis sa couleur.
  gl.depthMask(true); gl.colorMask(false, false, false, false); gl.enable(gl.POLYGON_OFFSET_FILL); part(1, solid, built);
  gl.colorMask(true, true, true, true); gl.depthMask(false); gl.depthFunc(gl.LEQUAL); part(1, solid, built); gl.disable(gl.POLYGON_OFFSET_FILL);
  gl.depthFunc(gl.LESS); gl.depthMask(true);
  // Noms : seulement vus de dessus (de près, le nom est écrit au-dessus du plan et ne cache aucun meuble).
  [...labels.children].forEach((el) => {
    const r = plan.rooms.find((x) => x.id === el.dataset.id);
    const on = view.top && view.tilt > 80 * DEG;
    el.hidden = !on; el.classList.toggle('sel', r.id === view.sel); if (!on) return;
    const [x, y] = project(mx(r.at[0]), 0, mz(r.at[1]), W, H, s);
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
  });
}
const redraw = () => { if (!frame) frame = requestAnimationFrame(draw); };

// Passage doux d'un angle à l'autre.
function moveTo(to) {
  cancelAnimationFrame(anim);
  const from = { yaw: view.yaw, tilt: view.tilt, zoom: view.zoom, tx: view.tx, tz: view.tz };
  from.yaw -= Math.round((from.yaw - to.yaw) / (2 * Math.PI)) * 2 * Math.PI; // par le plus court
  const ms = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 420; const t0 = performance.now();
  const step = (t) => {
    const q = ms ? Math.min(1, (t - t0) / ms) : 1; const e = 1 - (1 - q) ** 3;
    for (const k of ['yaw', 'tilt', 'zoom', 'tx', 'tz']) view[k] = from[k] + (to[k] - from[k]) * e;
    draw(); if (q < 1) anim = requestAnimationFrame(step);
  };
  anim = requestAnimationFrame(step);
}
export function setTop(top) {
  view.top = top;
  if (view.sel) { view.sel = null; if (gl && plan) build(); onPick?.(null); }
  moveTo(top ? { yaw: 0, tilt: 90 * DEG, zoom: 1, tx: 0, tz: 0 } : HOME); return top;
}
export const isTop = () => view.top;
export const selected = () => view.sel;
export const scene = () => view.scene;
export function setScene(name) {
  view.scene = plan?.outside ? name : 'appart';
  cancelAnimationFrame(anim); cancelAnimationFrame(foot.frame); if (view.scene === 'vue') lookFrom(view.sel || 'sejour');
  if (view.scene === 'visite') visit();
  if (root.parentElement) root.parentElement.dataset.scene = view.scene;
  redraw(); return view.scene;
}
export const hasInside = () => !!rich;
export const hasTown = () => !!townData;
export function setTown(data) { townData = data; redraw(); }
export function expectInside(on) { awaited = on; redraw(); }
export function setInside(data) { rich = data; if (outer && real && rich) real.setInside(rich, redraw); }
export const isGlass = () => view.glass;
export function setGlass(on) { view.glass = on; redraw(); return on; }
// Toucher une pièce s'en approche ; la toucher de nouveau revient à l'ensemble.
export function select(id) {
  if (view.scene === 'vue') { view.sel = id; lookFrom(id); redraw(); return onPick?.(view.sel); }
  if (view.scene === 'visite') { view.sel = id; const rects = plan.rooms.find((r) => r.id === id).rects;
    if (id === 'loggia') { // près de la porte, tourné vers le dehors
      const [, z0, x1, z1] = rects[0]; const at = [x1 - 0.3 * geo.u, (z0 + z1) / 2]; walkTo(at, [at[0] - 10 * geo.u, at[1]]);
    } else { const set = plan.visite?.[id]; const v = set ? { at: set[0], look: set[1] } : foot.grid.viewpoint(rects); walkTo(v.at, v.look); }
    return onPick?.(view.sel); }
  if (view.scene === 'immeuble') { view.scene = 'appart'; view.sel = null; root.parentElement.dataset.scene = view.scene; }
  view.sel = view.sel === id ? null : id;
  if (gl && plan) {
    build();
    const room = plan.rooms.find((r) => r.id === view.sel);
    let to = view.top ? { yaw: 0, tilt: 90 * DEG, zoom: 1, tx: 0, tz: 0 } : HOME;
    if (room && !view.top) {
      const rects = room.frame ? [room.frame] : room.rects; // pièce en L : partie à cadrer
      const xs = rects.flatMap((a) => [a[0], a[2]]); const zs = rects.flatMap((a) => [a[1], a[3]]);
      const x0 = Math.min(...xs); const x1 = Math.max(...xs); const z0 = Math.min(...zs); const z1 = Math.max(...zs);
      const size = Math.max((x1 - x0) / geo.u, (z1 - z0) / geo.u, 2.2);
      to = { yaw: (room.yaw ?? HOME.yaw / DEG) * DEG, tilt: (room.tilt ?? 58) * DEG, zoom: Math.min(3.4, Math.max(1, Math.max(geo.w, geo.d) / size * 0.92)), tx: mx((x0 + x1) / 2), tz: mz((z0 + z1) / 2) };
    }
    moveTo(to);
  }
  onPick?.(view.sel);
}

// Pièce sous le doigt : on remonte du point de l'écran jusqu'au sol.
function roomAt(px, py) {
  const W = cv.clientWidth; const H = cv.clientHeight; const s = fit(W, H);
  const rx = (px - W / 2) / s; const rz = -((H / 2 - py) / s - shift()) / Math.sin(view.tilt);
  const cos = Math.cos(view.yaw); const sin = Math.sin(view.yaw);
  const x = (rx * cos + rz * sin + view.tx) * geo.u + geo.cx; const z = (-rx * sin + rz * cos + view.tz) * geo.u + geo.cz;
  return plan.rooms.find((r) => r.rects.some((a) => x >= a[0] && x <= a[2] && z >= a[1] && z <= a[3]));
}

function gestures() {
  const pts = new Map(); let moved = 0; let gap = 0;
  const dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  cv.addEventListener('pointerdown', (e) => {
    cancelAnimationFrame(anim); if (!pts.size) moved = 0;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); cv.setPointerCapture?.(e.pointerId);
    if (pts.size === 2) { gap = dist(); moved = 99; }
  });
  cv.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x; const dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (view.scene !== 'appart') {
      if (pts.size === 2) { const g = dist(); if (gap) zoomOutside(g / gap); gap = g; return redraw(); }
      moved += Math.abs(dx) + Math.abs(dy); if (moved < 6) return;
      if (view.scene === 'visite') { foot.turn = false; eye.head -= dx * 0.005; eye.pitch = Math.max(-0.9, Math.min(0.6, eye.pitch + dy * 0.004)); } else if (view.scene === 'vue') { eye.head -= dx * 0.005; const out = eye.room === 'loggia'; if (out) eye.head = Math.max(eye.home - 0.3, Math.min(eye.home + 0.3, eye.head)); eye.pitch = Math.max(out ? -0.4 : -0.7, Math.min(out ? 0.15 : 0.5, eye.pitch + dy * 0.004)); } else { town.yaw -= dx * 0.01; town.tilt = Math.min(80 * DEG, Math.max(8 * DEG, town.tilt + dy * 0.006)); }
      return redraw();
    }
    if (pts.size === 2) {
      const g = dist(); if (gap) view.zoom = Math.min(5, Math.max(1, view.zoom * g / gap)); gap = g;
      const s = fit(cv.clientWidth, cv.clientHeight); const cos = Math.cos(view.yaw); const sin = Math.sin(view.yaw);
      const rx = -dx / 2 / s; const rz = -dy / 2 / s / Math.sin(view.tilt);
      view.tx = Math.max(-geo.w / 2, Math.min(geo.w / 2, view.tx + rx * cos + rz * sin)); view.tz = Math.max(-geo.d / 2, Math.min(geo.d / 2, view.tz - rx * sin + rz * cos));
      return redraw();
    }
    moved += Math.abs(dx) + Math.abs(dy); if (moved < 6) return;
    view.yaw -= dx * 0.01; if (!view.top) view.tilt = Math.min(85 * DEG, Math.max(25 * DEG, view.tilt + dy * 0.006));
    redraw();
  });
  const up = (e) => {
    if (!pts.delete(e.pointerId) || pts.size || moved >= 6 || e.type !== 'pointerup') return;
    if (view.scene === 'visite') { const r = cv.getBoundingClientRect(); return walkToTap(e.clientX - r.left, e.clientY - r.top); }
    if (view.scene !== 'appart') return;
    const b = cv.getBoundingClientRect(); const r = roomAt(e.clientX - b.left, e.clientY - b.top);
    if (r) select(r.id); else if (view.sel) select(view.sel);
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', (e) => { if (!e.ctrlKey) return; e.preventDefault(); if (view.scene !== 'appart') { zoomOutside(Math.exp(-e.deltaY * 0.01)); return redraw(); } view.zoom = Math.min(5, Math.max(1, view.zoom * Math.exp(-e.deltaY * 0.01))); redraw(); }, { passive: false });
}

function bind(b) {
  gl.bindBuffer(gl.ARRAY_BUFFER, b);
  [['p', 3, 0], ['n', 3, 3], ['c', 4, 6], ['g', 1, 10], ['w', 1, 11]].forEach(([name, size, off]) => { const l = gl.getAttribLocation(prog, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, STEP * 4, off * 4); });
}
const loc = (name) => gl.getUniformLocation(prog, name);

function init() {
  root = document.createElement('div'); root.className = 'p3d-in';
  cv = document.createElement('canvas'); cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Plan en 3D. Glisser pour tourner, toucher une pièce pour la repérer.');
  labels = document.createElement('div'); labels.className = 'p3d-labels'; labels.setAttribute('aria-hidden', 'true');
  root.append(cv, labels);
  const setup = () => {
    prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); gl.attachShader(prog, sh); }
    gl.linkProgram(prog); gl.useProgram(prog); buf = gl.createBuffer(); real = null; outer = null; bind(buf);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0);
  };
  gl = cv.getContext('webgl', { alpha: true, antialias: true });
  if (!gl) return;
  setup(); gestures();
  // iOS peut reprendre la mémoire graphique en arrière-plan : on reconstruit au retour.
  cv.addEventListener('webglcontextlost', (e) => e.preventDefault());
  cv.addEventListener('webglcontextrestored', () => { setup(); build(); redraw(); });
  new ResizeObserver(redraw).observe(cv);
  new MutationObserver(() => { if (plan && !gl.isContextLost()) { colors = palette(); outer = null; build(); redraw(); } }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
}

// Pose la vue dans la page. Le même dessin est réutilisé d'un rendu à l'autre : l'angle choisi reste.
export function mount(host, data, pick) {
  if (!cv) init();
  if (!gl) { host.textContent = 'La 3D n\'est pas disponible sur cet appareil.'; return; }
  onPick = pick; host.replaceChildren(root);
  const fresh = plan !== data;
  if (fresh) { outer = null; if (!data.outside) view.scene = 'appart'; }
  host.dataset.scene = view.scene;
  plan = data; geo = measure(plan); colors = palette(); walls = lines(plan.walls).slice(0, 40);
  for (const l of walls) l.outer = outside(l);
  if (fresh) fade.set(wanted());
  labels.innerHTML = '';
  for (const r of plan.rooms) {
    const el = document.createElement('span'); el.dataset.id = r.id; el.hidden = true;
    const n = document.createElement('b'); n.textContent = r.short || r.name;
    const a = document.createElement('small'); a.textContent = `${r.area.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} m²`;
    el.append(n, a); labels.append(el);
  }
  build(); draw();
}
