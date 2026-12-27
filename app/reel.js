// Rendu « réaliste » du dehors (vue des fenêtres et immeuble) : matières calculées, arbres dessinés,
// ciel nuageux et brume au loin. Aucune photo et aucune cote ici : la géométrie vient de dehors.js.

export const STRIDE = 13; // p(3) n(3) c(4) uv(2) matière(1)

const HEAD = 'precision highp float;';
const NOISE = `
float hash(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float s = 0.0; float a = 0.5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s / 0.9375; }`;

const VS = `attribute vec3 p; attribute vec3 n; attribute vec4 c; attribute vec2 uv; attribute float m;
uniform mat4 mvp; uniform vec3 right; uniform float inside;
varying vec4 col; varying vec3 pos; varying vec3 nor; varying vec2 st; varying float mat;
void main() {
  vec3 q = p;
  // Les arbres sont des panneaux qui font toujours face au regard : n.x porte le décalage.
  if (m > 5.5 && m < 6.5) q += right * n.x;
  float light = 0.74 + 0.17 * max(n.y, 0.0) + 0.13 * max(dot(n, vec3(0.36, 0.48, 0.8)), 0.0) + 0.06 * max(dot(n, vec3(-0.9, 0.0, 0.3)), 0.0);
  if (inside > 0.5) light = (0.80 + 0.20 * max(n.y, 0.0) + 0.10 * n.x + 0.07 * n.z) * 0.9;
  if (m > 5.5 && m < 6.5) light = 1.0;
  col = vec4(c.rgb * light, c.a); pos = q; nor = n; st = uv; mat = m;
  gl_Position = mvp * vec4(q, 1.0);
}`;

const FS = `${HEAD}
uniform sampler2D atlas; uniform vec3 eye; uniform vec3 haze; uniform float pixel; uniform float mist; uniform float dim;
uniform sampler2D ombres; uniform vec4 carre; uniform float sol; uniform float gain; // ombres au sol, vues du dessus (Blender)
varying vec4 col; varying vec3 pos; varying vec3 nor; varying vec2 st; varying float mat;
${NOISE}
void main() {
  float d = distance(pos, eye); float px = d * pixel; // taille d'un pixel d'écran à cette distance, en mètres
  vec3 rgb = col.rgb; float a = col.a;
  vec2 g = abs(nor.y) > 0.6 ? pos.xz : vec2(pos.x + pos.z, pos.y);
  float fine = clamp(1.0 - px * 40.0, 0.0, 1.0);
  if (mat < 0.5) {
  } else if (mat < 1.5) { // crépi
    rgb *= 1.0 + (noise(g * 220.0) - 0.5) * 0.07 * clamp(1.0 - px * 160.0, 0.0, 1.0) + (noise(g * 45.0) - 0.5) * 0.03 * fine + (fbm(g * 1.3) - 0.5) * 0.07;
  } else if (mat < 2.5) { // tôle perforée : trous ronds en quinconce
    vec2 k = st / vec2(0.022, 0.019); k.x += 0.5 * mod(floor(k.y), 2.0);
    float r = length((fract(k) - 0.5) * vec2(0.022, 0.019));
    float hole = 1.0 - smoothstep(0.0068 - px * 0.6, 0.0068 + px * 0.6, r);
    hole = mix(hole, 0.34, clamp(px / 0.012 - 0.5, 0.0, 1.0));
    a *= 1.0 - 0.92 * hole; rgb *= 0.92 + 0.16 * noise(st * 7.0);
  } else if (mat < 3.5) { // caillebotis : dalles de lames rainurées, sens alterné
    vec2 t = floor(st / 0.45); vec2 q = mod(t.x + t.y, 2.0) < 0.5 ? st : st.yx;
    float blade = fract(q.x / 0.09);
    float groove = mix(1.0, 0.45 + 0.55 * smoothstep(0.03, 0.14, blade) * smoothstep(0.0, 0.1, 1.0 - blade), clamp(1.0 - px * 60.0, 0.0, 1.0));
    float rib = 1.0 - 0.14 * step(0.5, fract(q.x / 0.018)) * fine;
    float joint = step(0.006, fract(st.x / 0.45) * 0.45) * step(0.006, fract(st.y / 0.45) * 0.45);
    rgb *= groove * rib * (0.45 + 0.55 * joint) * (0.82 + 0.36 * fbm(vec2(q.x * 30.0, q.y * 3.0) + t * 7.0));
  } else if (mat < 4.5) { // sol : herbe, terre et feuilles mortes
    float big = fbm(pos.xz * 0.11); float small = noise(pos.xz * 2.3);
    rgb = mix(rgb, rgb * vec3(1.14, 1.0, 0.88), smoothstep(0.42, 0.7, big));
    rgb *= 0.84 + 0.22 * fbm(pos.xz * 0.6) + 0.12 * small * clamp(1.0 - px * 3.0, 0.0, 1.0);
  } else if (mat < 5.5) { // enrobé, allées
    rgb *= 0.9 + 0.12 * fbm(pos.xz * 0.7) + 0.14 * (noise(pos.xz * 22.0) - 0.5) * fine;
  } else if (mat < 6.5) { // arbre dessiné
    vec4 t = texture2D(atlas, st);
    if (t.a < 0.03) discard;
    float boost = min(1.5, 1.0 / max(t.a, 0.001));
    rgb = col.rgb * dim * t.rgb / max(t.a, 0.001); a = col.a * t.a * boost;
  } else if (mat < 7.5) { // tuiles
    float row = fract(pos.y / 0.16); float k = fract((pos.x + pos.z) / 0.2 + 0.5 * floor(pos.y / 0.16));
    float near = clamp(1.0 - px * 9.0, 0.0, 1.0);
    rgb *= 1.0 + (row - 0.5) * 0.32 * near - 0.2 * step(0.9, k) * near + (noise(floor(vec2((pos.x + pos.z) / 0.2, pos.y / 0.16))) - 0.5) * 0.3 * near + (fbm(pos.xz * 0.4) - 0.5) * 0.18;
  } else if (mat < 8.5) { // béton taché
    rgb *= 0.84 + 0.3 * fbm(g * 5.0) + (noise(g * 60.0) - 0.5) * 0.14 * fine - 0.16 * smoothstep(0.6, 0.78, fbm(g * 1.7 + 9.0));
  } else if (mat < 9.5) { // bois de la table
    rgb *= 0.78 + 0.44 * fbm(vec2(st.x * 45.0, st.y * 2.5));
  } else if (mat < 10.5) { // eau
    rgb *= 0.92 + 0.16 * noise(pos.xz * vec2(0.5, 2.0));
  } else if (mat > 11.5) { // pavés
    vec2 k = pos.xz / vec2(0.24, 0.16); k.x += 0.5 * mod(floor(k.y), 2.0); float near = clamp(1.0 - px * 14.0, 0.0, 1.0);
    rgb *= 1.0 - 0.3 * (1.0 - step(0.08, fract(k.x)) * step(0.1, fract(k.y))) * near + (hash(floor(k)) - 0.5) * 0.24 * near + (fbm(pos.xz * 0.8) - 0.5) * 0.16;
  } else { // bardage bois, lames verticales
    float b = (pos.x + pos.z) / 0.13; float near = clamp(1.0 - px * 12.0, 0.0, 1.0);
    rgb *= 1.0 - 0.35 * step(0.9, fract(b)) * near + (noise(vec2(floor(b) * 1.7, 3.0)) - 0.5) * 0.45 * near + (noise(vec2(b * 6.0, pos.y * 1.5)) - 0.5) * 0.14 * near;
  }
  if (gain > 0.0 && pos.y < sol && abs(nor.y) > 0.9 && (mat < 5.5 || mat > 6.5)) {
    vec2 k = (pos.xz - carre.xy) / (carre.zw - carre.xy); vec2 edge = smoothstep(vec2(0.0), vec2(0.06), min(k, 1.0 - k));
    rgb *= mix(vec3(1.0), texture2D(ombres, k).rgb * gain, 0.75 * edge.x * edge.y);
  }
  float f = (1.0 - exp(-max(d - 45.0, 0.0) / 1300.0)) * mist;
  rgb = mix(rgb, haze, f);
  gl_FragColor = vec4(rgb * a, a);
}`;

const SKY_VS = 'attribute vec2 a; varying vec2 s; void main() { s = a; gl_Position = vec4(a, 0.99999, 1.0); }';
const SKY_FS = `${HEAD}
uniform vec3 fwd; uniform vec3 right; uniform vec3 up; uniform vec2 tans; uniform vec3 haze; uniform vec3 top; uniform vec3 cloud;
varying vec2 s;
${NOISE}
void main() {
  vec3 r = normalize(fwd + right * s.x * tans.x + up * s.y * tans.y);
  float y = max(r.y, 0.0);
  vec3 col = mix(haze, top, pow(min(y * 1.7, 1.0), 0.7));
  vec2 q = r.xz / (y + 0.16);
  float big = fbm(q * vec2(0.9, 1.7) + 3.0);
  float wisp = fbm(q * vec2(2.2, 7.0) + big * 1.6);
  float cover = smoothstep(0.40, 0.72, big * 0.65 + wisp * 0.45) * smoothstep(0.0, 0.14, y);
  col = mix(col, cloud * (0.9 + 0.2 * fbm(q * 3.0 + 11.0)), cover * 0.85);
  col += (smoothstep(0.62, 0.8, wisp) * 0.07) * smoothstep(0.02, 0.2, y);
  gl_FragColor = vec4(col, 1.0);
}`;

// ---------- Les arbres, dessinés une fois dans une planche de 4 × 2 cases ----------
function atlasCanvas() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 1024; const x = c.getContext('2d');
  let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const line = (a, b, w, col) => { x.strokeStyle = col; x.lineWidth = w; x.lineCap = 'round'; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke(); };
  const tones = ['#463d37', '#524841', '#625850', '#72685f', '#827a71', '#90887f'];
  // Une ramure d'hiver : chaque branche en porte d'autres, de plus en plus fines et claires.
  function branch(p, ang, len, w, depth, lift) {
    if (depth <= 0 || len < 4) return;
    const a2 = ang + (rnd() - 0.5) * 0.35;
    const q = [p[0] + Math.sin(a2) * len, p[1] - Math.cos(a2) * len];
    if (q[0] < 8 || q[0] > 504 || q[1] < 6) return;
    line(p, q, Math.max(1.1, w), tones[Math.min(5, 6 - depth < 0 ? 0 : 6 - depth)]);
    const kids = depth > 4 ? 3 : 3 + (rnd() < 0.5 ? 1 : 0);
    for (let i = 0; i < kids; i++) {
      const t = i === 0 ? 1 : 0.25 + 0.7 * rnd();
      const from = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      const side = i === 0 ? (rnd() - 0.5) * 0.5 : (rnd() < 0.5 ? -1 : 1) * (0.45 + rnd() * 0.7);
      branch(from, (a2 + side) * (1 - lift), len * (0.6 + rnd() * 0.22), w * 0.55, depth - 1, lift);
    }
  }
  const cell = (i, draw) => { x.save(); x.translate((i % 4) * 512, Math.floor(i / 4) * 512); x.beginPath(); x.rect(2, 2, 508, 508); x.clip(); draw(); x.restore(); };
  const trunk = (h, w) => { line([256, 510], [256, 510 - h], w, '#4f453e'); };
  cell(0, () => { trunk(150, 17); for (let i = 0; i < 7; i++) branch([256, 420 - i * 32], (i % 2 ? 1 : -1) * (0.55 + rnd() * 0.5), 100 - i * 6, 8 - i * 0.7, 6, 0.12); branch([256, 360], 0, 120, 9, 6, 0.1); });
  cell(1, () => { trunk(90, 14); for (const a of [-1.0, -0.45, 0.05, 0.5, 1.05]) branch([256, 440], a, 135, 9, 6, 0.06); });
  cell(2, () => { trunk(330, 11); for (let i = 0; i < 16; i++) branch([256, 450 - i * 24], (i % 2 ? 1 : -1) * (0.35 + rnd() * 0.3), 66 - i * 2, 4.5, 4, 0.25); });
  cell(3, () => { for (let i = 0; i < 11; i++) branch([200 + rnd() * 112, 510], (rnd() - 0.5) * 1.9, 125 + rnd() * 60, 5, 5, 0.04); });
  const leaves = (cx, cy, rx, ry, n, cols, s) => {
    for (let i = 0; i < n; i++) {
      const a = rnd() * 7; const r = Math.sqrt(rnd());
      const lx = cx + Math.cos(a) * r * rx; const ly = cy + Math.sin(a) * r * ry;
      x.fillStyle = cols[Math.min(cols.length - 1, Math.floor(rnd() * cols.length * 0.6 + (ly < cy ? cols.length * 0.4 : 0)))];
      x.beginPath(); x.ellipse(lx, ly, s * (0.5 + rnd()), s * 0.45, rnd() * 3, 0, 7); x.fill();
    }
  };
  const greens = ['#1f3322', '#2b442b', '#37552f', '#476836', '#5a7a41'];
  cell(4, () => { trunk(60, 14); leaves(256, 310, 220, 190, 3200, greens, 9); });
  cell(5, () => { trunk(200, 20); branch([256, 330], -0.8, 90, 8, 3, 0); branch([256, 330], 0.8, 90, 8, 3, 0); leaves(256, 245, 160, 125, 1500, greens, 8); for (let i = 0; i < 90; i++) { const a = rnd() * 7; const r = Math.sqrt(rnd()); leaves(256 + Math.cos(a) * r * 200, 232 + Math.sin(a) * r * 165, 34, 24, 55, greens, 6); } });
  cell(6, () => { trunk(60, 12); for (let i = 0; i < 24; i++) leaves(256, 70 + i * 18, 14 + i * 5.6, 17, 130, greens, 7); });
  cell(7, () => { for (let i = 0; i < 14; i++) branch([150 + rnd() * 212, 510], (rnd() - 0.5) * 1.6, 110, 4, 4, 0.05); leaves(256, 440, 200, 70, 900, ['#4a2a22', '#5e362a', '#74462f', '#8a5a39'], 7); });
  return c;
}

// La vue calculée à l'avance (Blender) : une image tout autour du regard, qu'on recadre selon où l'on regarde.
const PANO_VS = 'attribute vec2 a; varying vec2 q; void main() { q = a; gl_Position = vec4(a, 0.99999, 1.0); }';
const PANO_FS = `precision highp float; varying vec2 q; uniform sampler2D img; uniform vec3 fwd, right, up, tint; uniform vec2 tans, lon, lat; uniform float home;
void main() {
  vec3 d = normalize(fwd + right * q.x * tans.x + up * q.y * tans.y);
  float a = atan(d.x * cos(home) + d.z * sin(home), d.x * sin(home) - d.z * cos(home));
  float b = asin(d.y);
  gl_FragColor = vec4(texture2D(img, vec2((a - lon.x) / (lon.y - lon.x), (lat.y - b) / (lat.y - lat.x))).rgb * tint, 1.0);
}`;

// L'intérieur calculé à l'avance (Blender) : la lumière et les matières sont déjà peintes dans une image.
const BAKE_VS = 'attribute vec3 p; attribute vec2 uv; uniform mat4 mvp, model; varying vec2 st; void main() { st = vec2(uv.x, 1.0 - uv.y); gl_Position = mvp * model * vec4(p * 0.001, 1.0); }';
const BAKE_FS = `${HEAD} uniform sampler2D img; uniform vec3 tint; varying vec2 st; void main() { gl_FragColor = vec4(texture2D(img, st).rgb * tint, 1.0); }`;
const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

// Le quartier calculé sous Blender (vue « Immeuble ») : immeubles dépliés dans une image, sol vu du dessus.
// fade : largeur du fondu au bord du sol, en part de l'image.
const TOWN_VS = `attribute vec3 p; attribute vec2 uv; uniform mat4 mvp; uniform vec3 off; uniform float scale; uniform vec3 eye; varying vec2 st; varying float far;
void main() { vec3 q = p * scale + off; st = uv; far = distance(q, eye); gl_Position = mvp * vec4(q, 1.0); }`;
const TOWN_FS = `${HEAD} uniform sampler2D img; uniform vec3 tint, haze; uniform float mist, fade; varying vec2 st; varying float far;
void main() {
  vec3 rgb = mix(texture2D(img, st).rgb * tint, haze, (1.0 - exp(-max(far - 45.0, 0.0) / 1300.0)) * mist);
  vec2 e = min(st, 1.0 - st); float a = fade > 0.0 ? smoothstep(0.0, fade, min(e.x, e.y)) : 1.0;
  gl_FragColor = vec4(rgb * a, a);
}`;

// ---------- Programme ----------
function program(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p); return p;
}
const ATTRS = [['p', 3, 0], ['n', 3, 3], ['c', 4, 6], ['uv', 2, 10], ['m', 1, 12]];

export function reel(gl) {
  const main = program(gl, VS, FS); const sky = program(gl, SKY_VS, SKY_FS);
  const tri = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, tri); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlasCanvas());
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  const solid = gl.createBuffer(); const see = gl.createBuffer(); const trees = gl.createBuffer();
  const U = (p, n) => gl.getUniformLocation(p, n);
  let sets = null; let sorted = null; let nSolid = []; let nSee = [];

  const fill = (b, data, use) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, use || gl.STATIC_DRAW); };
  const attach = (b, stride, offs) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    for (const [name, size, off] of ATTRS) {
      const l = gl.getAttribLocation(main, name); if (l < 0) continue;
      if (off < offs) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, stride * 4, off * 4); } else { gl.disableVertexAttribArray(l); gl.vertexAttrib4f(l, 0, 0, 0, 0); }
    }
  };
  const detach = () => { for (let i = 0; i < 8; i++) gl.disableVertexAttribArray(i); };

  // Les panneaux transparents doivent être dessinés du plus loin au plus près.
  function sort(cam) {
    const key = `${cam.at.map((v) => v.toFixed(0))}|${cam.head.toFixed(1)}|${cam.pitch.toFixed(1)}`;
    if (key === sorted) return; sorted = key;
    const f = [Math.sin(cam.head), -Math.cos(cam.head)]; const t = sets.trees; const n = t.length / (STRIDE * 6);
    const order = Array.from({ length: n }, (_, i) => [(t[i * STRIDE * 6] - cam.at[0]) * f[0] + (t[i * STRIDE * 6 + 2] - cam.at[2]) * f[1], i]).sort((a, b) => b[0] - a[0]);
    const out = new Float32Array(t.length);
    order.forEach(([, i], k) => out.set(t.subarray(i * STRIDE * 6, (i + 1) * STRIDE * 6), k * STRIDE * 6));
    fill(trees, out, gl.DYNAMIC_DRAW);
  }

  const shadeTex = gl.createTexture(); let shade = null;
  gl.bindTexture(gl.TEXTURE_2D, shadeTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255]));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  const panoProg = program(gl, PANO_VS, PANO_FS); const panoTex = gl.createTexture(); let pano = null;
  const bake = program(gl, BAKE_VS, BAKE_FS); const bPos = gl.createBuffer(); const bUv = gl.createBuffer(); const bIdx = gl.createBuffer(); const bTex = gl.createTexture();
  const wide = gl.getExtension('OES_element_index_uint'); let baked = 0; let asked = null;
  const townProg = program(gl, TOWN_VS, TOWN_FS); let town = null; let townAsked = null;
  // Une image en texture fine : avec ses réductions, donc aux côtés en puissances de deux.
  const fine = (src) => new Promise((done, fail) => {
    const img = new Image();
    img.onload = () => {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
      if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
      done(t);
    };
    img.onerror = fail; img.src = src;
  });
  const buffer = (target, data) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, gl.STATIC_DRAW); return b; };
  const drawTown = (mvp, eye, haze, mist, night) => {
    detach(); gl.useProgram(townProg);
    const p = gl.getAttribLocation(townProg, 'p'); const uv = gl.getAttribLocation(townProg, 'uv');
    gl.enableVertexAttribArray(p); gl.enableVertexAttribArray(uv);
    gl.uniformMatrix4fv(U(townProg, 'mvp'), false, mvp); gl.uniform3fv(U(townProg, 'eye'), eye); gl.uniform3fv(U(townProg, 'haze'), haze);
    gl.uniform1f(U(townProg, 'mist'), mist); gl.uniform3fv(U(townProg, 'tint'), night ? [0.42, 0.46, 0.62] : [1, 1, 1]);
    // le sol (flottants, déjà en mètres), puis les immeubles (entiers, en centimètres)
    gl.uniform3f(U(townProg, 'off'), 0, 0, 0); gl.uniform1f(U(townProg, 'scale'), 1); gl.uniform1f(U(townProg, 'fade'), 0.035);
    for (const s of town.ground) {
      gl.bindTexture(gl.TEXTURE_2D, s.tex); gl.bindBuffer(gl.ARRAY_BUFFER, s.buf);
      gl.vertexAttribPointer(p, 3, gl.FLOAT, false, 20, 0); gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, 20, 12); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.uniform3fv(U(townProg, 'off'), town.off); gl.uniform1f(U(townProg, 'scale'), 0.01); gl.uniform1f(U(townProg, 'fade'), 0);
    gl.bindTexture(gl.TEXTURE_2D, town.tex);
    gl.bindBuffer(gl.ARRAY_BUFFER, town.pos); gl.vertexAttribPointer(p, 3, gl.SHORT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, town.uv); gl.vertexAttribPointer(uv, 2, gl.UNSIGNED_SHORT, true, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, town.idx); gl.drawElements(gl.TRIANGLES, town.count, gl.UNSIGNED_INT, 0);
    detach();
  };
  // Le quartier calculé tout autour, vu par les fenêtres de l'intérieur calculé.
  const roundTex = gl.createTexture(); let round = null; let leaves = [];
  const picture = (tex, data, ready) => {
    const img = new Image();
    img.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      ready();
    };
    img.src = data.src;
  };
  const backdrop = (tex, data, home, cam, W, H, tint) => {
    const t = Math.tan((cam.fov * Math.PI) / 360); const cp = Math.cos(cam.pitch); const sp = Math.sin(cam.pitch);
    const fwd = [Math.sin(cam.head) * cp, sp, -Math.cos(cam.head) * cp]; const right = [Math.cos(cam.head), 0, Math.sin(cam.head)];
    const up = [-Math.sin(cam.head) * sp, cp, Math.cos(cam.head) * sp];
    detach(); gl.useProgram(panoProg); gl.bindTexture(gl.TEXTURE_2D, tex); gl.bindBuffer(gl.ARRAY_BUFFER, tri);
    const a = gl.getAttribLocation(panoProg, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    gl.uniform3fv(U(panoProg, 'fwd'), fwd); gl.uniform3fv(U(panoProg, 'right'), right); gl.uniform3fv(U(panoProg, 'up'), up);
    gl.uniform2f(U(panoProg, 'tans'), (t * W) / H, t); gl.uniform2fv(U(panoProg, 'lon'), data.lon); gl.uniform2fv(U(panoProg, 'lat'), data.lat);
    gl.uniform1f(U(panoProg, 'home'), home); gl.uniform3fv(U(panoProg, 'tint'), tint);
    gl.drawArrays(gl.TRIANGLES, 0, 3); detach();
  };
  // Un battant tourné de a autour de sa charnière (verticale).
  const turned = (door, a) => {
    const c = Math.cos(a); const s = Math.sin(a); const [x, z] = door?.hinge || [0, 0];
    return new Float32Array([c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, x - x * c + z * s, 0, z - x * s - z * c, 1]);
  };
  const drawBaked = (mvp, night, angles = []) => {
    detach(); gl.useProgram(bake); gl.bindTexture(gl.TEXTURE_2D, bTex);
    for (const [name, b, size, type, norm] of [['p', bPos, 3, gl.SHORT, false], ['uv', bUv, 2, gl.UNSIGNED_SHORT, true]]) {
      const l = gl.getAttribLocation(bake, name); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, type, norm, 0, 0);
    }
    gl.uniformMatrix4fv(U(bake, 'mvp'), false, mvp); gl.uniform3fv(U(bake, 'tint'), night ? [0.62, 0.63, 0.74] : [1, 1, 1]);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bIdx);
    gl.uniformMatrix4fv(U(bake, 'model'), false, turned(null, 0)); gl.drawElements(gl.TRIANGLES, leaves[0]?.first ?? baked, gl.UNSIGNED_INT, 0);
    leaves.forEach((d, i) => { gl.uniformMatrix4fv(U(bake, 'model'), false, turned(d, angles[i] || 0)); gl.drawElements(gl.TRIANGLES, d.count, gl.UNSIGNED_INT, d.first * 4); });
    detach();
  };
  return {
    // Faux tant que l'intérieur n'est pas prêt : on dessine alors la maquette.
    hasInside: () => baked > 0,
    hasRound: () => !!round,
    hasTown: () => !!town,
    // data : { pos (Int16, cm : u, hauteur, v), uv (Uint16), idx (Uint32), img, y, ground: [{ rect, img }] },
    // off : le décalage du repère de l'immeuble.
    setTown(data, off, ready) {
      if (townAsked === data || !wide) return;
      townAsked = data;
      Promise.all([fine(data.img), ...data.ground.map((s) => fine(s.img))]).then(([tex, ...tops]) => {
        const ground = data.ground.map((s, i) => {
          const [u0, v0, u1, v1] = s.rect; const y = data.y + 0.13 + i * 0.015;
          const q = [[u0, v0, 0, 0], [u1, v0, 1, 0], [u0, v1, 0, 1], [u1, v1, 1, 1]].flatMap(([u, v, a, b]) => [u + off[0], y, v + off[1], a, b]);
          return { tex: tops[i], buf: buffer(gl.ARRAY_BUFFER, new Float32Array(q)) };
        });
        // l'image des immeubles sort de Blender : son bas est à la ligne 0, d'où les places retournées
        const uv = new Uint16Array(bytes(data.uv).buffer); for (let i = 1; i < uv.length; i += 2) uv[i] = 65535 - uv[i];
        const idx = bytes(data.idx);
        town = { tex, ground, off: [off[0], 0, off[1]], pos: buffer(gl.ARRAY_BUFFER, bytes(data.pos)), uv: buffer(gl.ARRAY_BUFFER, uv), idx: buffer(gl.ELEMENT_ARRAY_BUFFER, idx), count: idx.length / 4 };
        ready();
      }).catch(() => { townAsked = null; });
    },
    // data : { pos, uv, idx } en base 64 (millimètres, repère du plan), img l'image de la lumière,
    // doors les battants (à la fin de idx) et pano le quartier vu des fenêtres.
    setInside(data, ready) {
      if (asked === data || !wide) return;
      asked = data;
      const img = new Image();
      img.onload = () => {
        gl.bindTexture(gl.TEXTURE_2D, bTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
        const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
        if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4);
        const fill = (target, b, d) => { gl.bindBuffer(target, b); gl.bufferData(target, d, gl.STATIC_DRAW); };
        fill(gl.ARRAY_BUFFER, bPos, bytes(data.pos)); fill(gl.ARRAY_BUFFER, bUv, bytes(data.uv));
        const idx = bytes(data.idx); fill(gl.ELEMENT_ARRAY_BUFFER, bIdx, idx); baked = idx.length / 4; leaves = data.doors || []; ready();
        if (data.pano) picture(roundTex, data.pano, () => { round = data.pano; ready(); });
      };
      img.src = data.img;
    },
    // data : { src, rect: [x0, z0, x1, z1], ground, gain } : les ombres au sol calculées à l'avance.
    setShade(data, ready) {
      picture(shadeTex, data, () => {
        gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); shade = data; ready();
      });
    },
    // L'image se charge une fois ; ready() redessine quand elle est là.
    setPano(data, ready) {
      const img = new Image();
      img.onload = () => {
        gl.bindTexture(gl.TEXTURE_2D, panoTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
        pano = data; ready();
      };
      img.src = data.src;
    },
    // Faux tant que l'image n'est pas prête : on dessine alors la maquette.
    drawPano(cam, W, H, night) {
      if (!pano) return false;
      backdrop(panoTex, pano, cam.home, cam, W, H, night ? [0.24, 0.3, 0.46] : [1, 1, 1]);
      return true;
    },
    // scene : { solid: [Float32Array…], see: [Float32Array…], trees: Float32Array }
    load(scene) {
      sets = scene; sorted = null;
      const join = (list) => { const all = new Float32Array(list.reduce((s, a) => s + a.length, 0)); const at = []; let o = 0; for (const a of list) { all.set(a, o); at.push([o / STRIDE, a.length / STRIDE]); o += a.length; } return [all, at]; };
      const [a, ra] = join(scene.solid); const [b, rb] = join(scene.see); fill(solid, a); fill(see, b); nSolid = ra; nSee = rb;
    },
    // cam : { at, head, pitch, fov } ; flat : { buf, count, stride } le logement, ou null ; show : les lots à dessiner.
    // baked : { see, angles } quand l'intérieur calculé remplace la maquette et le dehors dessiné en direct.
    // withTown : ajoute le quartier calculé (vue « Immeuble »).
    draw(cam, W, H, show, flat, night, baking = null, withTown = false) {
      const haze = night ? [0.20, 0.25, 0.36] : [0.79, 0.83, 0.88];
      const t = Math.tan((cam.fov * Math.PI) / 360); const aspect = W / H;
      const cp = Math.cos(cam.pitch); const fwd = [Math.sin(cam.head) * cp, Math.sin(cam.pitch), -Math.cos(cam.head) * cp];
      const right = [Math.cos(cam.head), 0, Math.sin(cam.head)];
      const up = [right[1] * fwd[2] - right[2] * fwd[1], right[2] * fwd[0] - right[0] * fwd[2], right[0] * fwd[1] - right[1] * fwd[0]];
      const near = cam.near || 0.08; const far = 9000; const dot = (a) => a[0] * cam.at[0] + a[1] * cam.at[1] + a[2] * cam.at[2];
      const k = 1 / t;
      const rows = [[...right.map((x) => (x * k) / aspect), (-dot(right) * k) / aspect], [...up.map((x) => x * k), -dot(up) * k],
        [...fwd.map((x) => (x * (far + near)) / (far - near)), -(dot(fwd) * (far + near) + 2 * far * near) / (far - near)], [...fwd, -dot(fwd)]];
      const mvp = new Float32Array([0, 1, 2, 3].flatMap((c) => rows.map((row) => row[c])));
      detach(); gl.useProgram(main); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniformMatrix4fv(U(main, 'mvp'), false, mvp); gl.uniform3fv(U(main, 'right'), right); gl.uniform3fv(U(main, 'eye'), cam.at);
      gl.uniform3fv(U(main, 'haze'), haze); gl.uniform1f(U(main, 'pixel'), (2 * t) / H); gl.uniform1f(U(main, 'mist'), cam.mist ?? 1); gl.uniform1f(U(main, 'inside'), 0); gl.uniform1f(U(main, 'dim'), night ? 0.6 : 1);
      gl.depthMask(true);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, shadeTex); gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(U(main, 'ombres'), 1); gl.uniform1f(U(main, 'gain'), shade?.gain || 0);
      if (shade) { gl.uniform4fv(U(main, 'carre'), shade.rect); gl.uniform1f(U(main, 'sol'), shade.ground + 0.25); }
      attach(solid, STRIDE, STRIDE);
      for (const i of show) if (nSolid[i]?.[1]) gl.drawArrays(gl.TRIANGLES, nSolid[i][0], nSolid[i][1]);
      if (withTown && town) drawTown(mvp, cam.at, haze, cam.mist ?? 1, night);
      const inner = flat && baked ? baking : null;
      if (flat && baked) drawBaked(mvp, night, inner?.angles);
      gl.useProgram(main); gl.bindTexture(gl.TEXTURE_2D, tex);
      if (flat && !baked) { gl.uniform1f(U(main, 'inside'), 1); gl.uniform1f(U(main, 'mist'), 0); attach(flat.buf, flat.stride, 10); gl.drawArrays(gl.TRIANGLES, 0, flat.count); gl.uniform1f(U(main, 'inside'), 0); gl.uniform1f(U(main, 'mist'), cam.mist ?? 1); }
      // le ciel, ou le quartier calculé, là où rien n'a été dessiné
      if (inner && round) backdrop(roundTex, round, 0, cam, W, H, night ? [0.24, 0.3, 0.46] : [0.9, 0.91, 0.93]);
      else {
        detach(); gl.useProgram(sky); gl.bindBuffer(gl.ARRAY_BUFFER, tri);
        const a = gl.getAttribLocation(sky, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
        gl.uniform3fv(U(sky, 'fwd'), fwd); gl.uniform3fv(U(sky, 'right'), right); gl.uniform3fv(U(sky, 'up'), up); gl.uniform2f(U(sky, 'tans'), t * aspect, t);
        gl.uniform3fv(U(sky, 'haze'), haze); gl.uniform3fv(U(sky, 'top'), night ? [0.07, 0.11, 0.22] : [0.60, 0.70, 0.86]); gl.uniform3fv(U(sky, 'cloud'), night ? [0.22, 0.26, 0.36] : [0.87, 0.89, 0.92]);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      // puis tout ce qui laisse voir à travers
      detach(); gl.useProgram(main); gl.depthMask(false);
      sort(cam); if (!(inner && round)) { attach(trees, STRIDE, STRIDE); gl.drawArrays(gl.TRIANGLES, 0, sets.trees.length / STRIDE); }
      attach(see, STRIDE, STRIDE);
      for (const i of inner?.see || show) if (nSee[i]?.[1]) gl.drawArrays(gl.TRIANGLES, nSee[i][0], nSee[i][1]);
      gl.depthMask(true); detach();
    },
  };
}
