// Plan 3D du bien (WebGL, sans dépendance). La géométrie vient du fichier chiffré, rien n'est écrit ici.
// Glisser : tourner. Pincer ou molette : grossir. Toucher une pièce : la mettre en avant.

const DEG = Math.PI / 180;
const HOME = { yaw: 58 * DEG, tilt: 52 * DEG, zoom: 1 };
const view = { ...HOME, sel: null, top: false };
let cv = null; let gl = null; let prog = null; let buf = null; let labels = null; let root = null;
let plan = null; let geo = null; let count = 0; let solid = 0; let frame = 0; let anim = 0; let colors = null; let onPick = null;

const VS = `attribute vec3 p; attribute vec3 n; attribute vec4 c; uniform vec4 r; uniform vec4 s; varying vec4 v;
void main() {
  float x = p.x * r.x - p.z * r.y; float z = p.x * r.y + p.z * r.x;
  float up = p.y * r.z - z * r.w; float d = z * r.z + p.y * r.w;
  float nx = n.x * r.x - n.z * r.y; float nz = n.x * r.y + n.z * r.x;
  float light = n.y > 0.5 ? 1.0 : 0.80 + 0.10 * nx + 0.06 * nz;
  v = vec4(c.rgb * light * c.a, c.a);
  gl_Position = vec4(x * s.x + s.z, up * s.y + s.w, -d / 40.0, 1.0);
}`;
const FS = 'precision mediump float; varying vec4 v; void main() { gl_FragColor = v; }';

// Couleur CSS (#rrggbb) → [r, v, b] entre 0 et 1.
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
function palette() {
  const night = document.documentElement.dataset.theme === 'dark';
  const accent = rgb(getComputedStyle(document.documentElement).getPropertyValue('--immo').trim() || '#e1814e');
  const p = night
    ? { cap: '#c9cbe0', wall: '#6d7190', wood: '#5a4a42', tile: '#3c415c', water: '#2f4a60', deck: '#4a4038', unit: '#8b8fae', white: '#c4c7da', glass: '#8da5f7', door: '#a9744f' }
    : { cap: '#3b3e52', wall: '#e9e9f3', wood: '#e7d3bb', tile: '#dcdfea', water: '#cfe2ee', deck: '#d8c6ae', unit: '#c3c6d8', white: '#fbfbff', glass: '#5475de', door: '#c58a5c' };
  return { ...Object.fromEntries(Object.entries(p).map(([k, v]) => [k, rgb(v)])), accent };
}

// Centre et taille du plan, en mètres.
function measure(P) {
  const all = [...P.walls, ...P.rooms.flatMap((r) => r.rects)];
  const xs = all.flatMap((a) => [a[0], a[2]]); const zs = all.flatMap((a) => [a[1], a[3]]);
  const x0 = Math.min(...xs); const x1 = Math.max(...xs); const z0 = Math.min(...zs); const z1 = Math.max(...zs); const u = P.unit;
  return { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, u, w: (x1 - x0) / u, d: (z1 - z0) / u, h: P.height };
}
const mx = (x) => (x - geo.cx) / geo.u; const mz = (z) => (z - geo.cz) / geo.u;

function build() {
  const out = []; const C = colors;
  const quad = (pts, n, c, a = 1) => { for (const i of [0, 1, 2, 0, 2, 3]) out.push(...pts[i], ...n, ...c, a); };
  const box = (r, y0, y1, side, cap = side, a = 1) => {
    const [a0, b0, a1, b1] = [mx(r[0]), mz(r[1]), mx(r[2]), mz(r[3])];
    quad([[a0, y1, b0], [a1, y1, b0], [a1, y1, b1], [a0, y1, b1]], [0, 1, 0], cap, a);
    quad([[a0, y0, b1], [a1, y0, b1], [a1, y1, b1], [a0, y1, b1]], [0, 0, 1], side, a);
    quad([[a1, y0, b0], [a0, y0, b0], [a0, y1, b0], [a1, y1, b0]], [0, 0, -1], side, a);
    quad([[a1, y0, b1], [a1, y0, b0], [a1, y1, b0], [a1, y1, b1]], [1, 0, 0], side, a);
    quad([[a0, y0, b0], [a0, y0, b1], [a0, y1, b1], [a0, y1, b0]], [-1, 0, 0], side, a);
  };
  for (const room of plan.rooms) {
    const c = room.id === view.sel ? mix(C[room.floor] || C.tile, C.accent, 0.72) : C[room.floor] || C.tile;
    for (const r of room.rects) box(r, -0.12, 0, mix(c, C.cap, 0.25), c);
  }
  for (const w of plan.walls) box(w, 0, geo.h, C.wall, C.cap);
  for (const d of plan.doors || []) box(d, 0, 0.06, C.door);
  for (const i of plan.items || []) box(i, i[4], Math.min(i[5], geo.h), C[i[6]] || C.unit);
  solid = out.length / 10;
  // Vitres : dessinées après le reste, en transparence.
  for (const g of plan.glass || []) box(g, g[4], Math.min(g[5], geo.h), C.glass, C.glass, 0.38);
  count = out.length / 10;
  gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(out), gl.STATIC_DRAW);
}

// Échelle qui fait tenir tout le plan dans le cadre, pour l'angle en cours.
function fit(W, H) {
  const cos = Math.abs(Math.cos(view.yaw)); const sin = Math.abs(Math.sin(view.yaw));
  const wx = geo.w * cos + geo.d * sin; const wz = geo.w * sin + geo.d * cos;
  const tall = wz * Math.sin(view.tilt) + (geo.h + 0.12) * Math.cos(view.tilt);
  return Math.min((W - 16) / wx, (H - 16) / tall) * view.zoom;
}
const shift = () => -(geo.h / 2) * Math.cos(view.tilt); // le plan reste centré en hauteur

// Point du plan (mètres) → pixels CSS dans le cadre.
function project(x, y, z, W, H, s) {
  const cos = Math.cos(view.yaw); const sin = Math.sin(view.yaw);
  const rx = x * cos - z * sin; const rz = x * sin + z * cos;
  const up = y * Math.cos(view.tilt) - rz * Math.sin(view.tilt) + shift();
  return [W / 2 + rx * s, H / 2 - up * s];
}

function draw() {
  frame = 0;
  if (!gl || !cv.isConnected || !plan) return;
  const W = cv.clientWidth; const H = cv.clientHeight; if (!W || !H) return;
  const k = Math.min(window.devicePixelRatio || 1, 3);
  if (cv.width !== Math.round(W * k) || cv.height !== Math.round(H * k)) { cv.width = Math.round(W * k); cv.height = Math.round(H * k); }
  const s = fit(W, H);
  gl.viewport(0, 0, cv.width, cv.height); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.uniform4f(gl.getUniformLocation(prog, 'r'), Math.cos(view.yaw), Math.sin(view.yaw), Math.cos(view.tilt), Math.sin(view.tilt));
  gl.uniform4f(gl.getUniformLocation(prog, 's'), 2 * s / W, 2 * s / H, 0, 2 * shift() * s / H);
  gl.depthMask(true); gl.drawArrays(gl.TRIANGLES, 0, solid);
  gl.depthMask(false); gl.drawArrays(gl.TRIANGLES, solid, count - solid); gl.depthMask(true);
  // Noms : tous vus de dessus, sinon seulement celui de la pièce touchée.
  [...labels.children].forEach((el) => {
    const r = plan.rooms.find((x) => x.id === el.dataset.id);
    const on = view.top ? view.tilt > 80 * DEG || r.id === view.sel : r.id === view.sel;
    el.hidden = !on; el.classList.toggle('sel', r.id === view.sel); if (!on) return;
    const [x, y] = project(mx(r.at[0]), view.top ? 0 : geo.h, mz(r.at[1]), W, H, s);
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
  });
}
const redraw = () => { if (!frame) frame = requestAnimationFrame(draw); };

// Passage doux d'un angle à l'autre.
function moveTo(to) {
  cancelAnimationFrame(anim);
  const from = { yaw: view.yaw, tilt: view.tilt, zoom: view.zoom };
  from.yaw -= Math.round((from.yaw - to.yaw) / (2 * Math.PI)) * 2 * Math.PI; // par le plus court
  const ms = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 420; const t0 = performance.now();
  const step = (t) => {
    const q = ms ? Math.min(1, (t - t0) / ms) : 1; const e = 1 - (1 - q) ** 3;
    for (const k of ['yaw', 'tilt', 'zoom']) view[k] = from[k] + (to[k] - from[k]) * e;
    draw(); if (q < 1) anim = requestAnimationFrame(step);
  };
  anim = requestAnimationFrame(step);
}
export function setTop(top) { view.top = top; moveTo(top ? { yaw: 0, tilt: 90 * DEG, zoom: 1 } : HOME); return top; }
export const isTop = () => view.top;
export const selected = () => view.sel;
export function select(id) {
  view.sel = view.sel === id ? null : id;
  if (gl && plan) { build(); redraw(); }
  onPick?.(view.sel);
}

// Pièce sous le doigt : on remonte du point de l'écran jusqu'au sol.
function roomAt(px, py) {
  const W = cv.clientWidth; const H = cv.clientHeight; const s = fit(W, H);
  const rx = (px - W / 2) / s; const rz = -((H / 2 - py) / s - shift()) / Math.sin(view.tilt);
  const cos = Math.cos(view.yaw); const sin = Math.sin(view.yaw);
  const x = (rx * cos + rz * sin) * geo.u + geo.cx; const z = (-rx * sin + rz * cos) * geo.u + geo.cz;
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
    if (pts.size === 2) { const g = dist(); if (gap) view.zoom = Math.min(3, Math.max(1, view.zoom * g / gap)); gap = g; return redraw(); }
    moved += Math.abs(dx) + Math.abs(dy); if (moved < 6) return;
    view.yaw -= dx * 0.01; if (!view.top) view.tilt = Math.min(85 * DEG, Math.max(25 * DEG, view.tilt + dy * 0.006));
    redraw();
  });
  const up = (e) => {
    if (!pts.delete(e.pointerId) || pts.size || moved >= 6 || e.type !== 'pointerup') return;
    const b = cv.getBoundingClientRect(); const r = roomAt(e.clientX - b.left, e.clientY - b.top);
    if (r) select(r.id); else if (view.sel) select(view.sel);
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', (e) => { if (!e.ctrlKey) return; e.preventDefault(); view.zoom = Math.min(3, Math.max(1, view.zoom * Math.exp(-e.deltaY * 0.01))); redraw(); }, { passive: false });
}

function init() {
  root = document.createElement('div'); root.className = 'p3d-in';
  cv = document.createElement('canvas'); cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Plan en 3D. Glisser pour tourner, toucher une pièce pour la repérer.');
  labels = document.createElement('div'); labels.className = 'p3d-labels'; labels.setAttribute('aria-hidden', 'true');
  root.append(cv, labels);
  const setup = () => {
    prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); gl.attachShader(prog, sh); }
    gl.linkProgram(prog); gl.useProgram(prog); buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    [['p', 3, 0], ['n', 3, 3], ['c', 4, 6]].forEach(([name, size, off]) => { const l = gl.getAttribLocation(prog, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 40, off * 4); });
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0);
  };
  gl = cv.getContext('webgl', { alpha: true, antialias: true });
  if (!gl) return;
  setup(); gestures();
  // iOS peut reprendre la mémoire graphique en arrière-plan : on reconstruit au retour.
  cv.addEventListener('webglcontextlost', (e) => e.preventDefault());
  cv.addEventListener('webglcontextrestored', () => { setup(); build(); redraw(); });
  new ResizeObserver(redraw).observe(cv);
  new MutationObserver(() => { if (plan && !gl.isContextLost()) { colors = palette(); build(); redraw(); } }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
}

// Pose la vue dans la page. Le même dessin est réutilisé d'un rendu à l'autre : l'angle choisi reste.
export function mount(host, data, pick) {
  if (!cv) init();
  if (!gl) { host.textContent = 'La 3D n\'est pas disponible sur cet appareil.'; return; }
  onPick = pick; host.replaceChildren(root);
  plan = data; geo = measure(plan); colors = palette();
  labels.innerHTML = '';
  for (const r of plan.rooms) {
    const el = document.createElement('span'); el.dataset.id = r.id; el.hidden = true;
    const n = document.createElement('b'); n.textContent = r.short || r.name;
    const a = document.createElement('small'); a.textContent = `${r.area.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} m²`;
    el.append(n, a); labels.append(el);
  }
  build(); draw();
}
