// Visite à pied : où l'on peut marcher dans le logement, et par quel chemin aller d'un point à un autre.
// Tout est en pixels du plan (x, z). Aucune dépendance au dessin : testé dans tests/visite.test.mjs.
export function walker(plan) {
  const u = plan.unit; const cell = u / 10; const body = 0.17 * u;
  const loggia = plan.rooms.find((r) => r.id === 'loggia')?.rects || [];
  const near = (x, z, r, m) => x > r[0] - m && x < r[2] + m && z > r[1] - m && z < r[3] + m;
  const touches = (a, b) => a[0] <= b[2] + 2 && a[2] >= b[0] - 2 && a[1] <= b[3] + 2 && a[3] >= b[1] - 2;
  // Une fenêtre ne se traverse pas, sauf la porte-fenêtre de la loggia.
  const shut = (plan.windows || []).map((w) => w.o).filter((o) => !loggia.some((r) => touches(o, r)));
  const solids = [...plan.walls, ...shut, ...(plan.rail ? [plan.rail] : [])];
  const pieces = (plan.furniture || []).filter((f) => { const [lo, hi] = f.y || [0, 0.8]; return lo < 0.9 && hi > 0.25; }).map((f) => {
    const a = ((f.r || 0) * Math.PI) / 180; return { at: f.at, c: Math.cos(a), s: Math.sin(a), w: f.w / 2 + 0.07 * u, d: f.d / 2 + 0.07 * u };
  });
  const rooms = plan.rooms.flatMap((r) => r.rects);
  const pad = 0.5 * u; const x0 = Math.min(...rooms.map((r) => r[0])) - pad; const z0 = Math.min(...rooms.map((r) => r[1])) - pad;
  const W = Math.ceil((Math.max(...rooms.map((r) => r[2])) + pad - x0) / cell) + 1; const H = Math.ceil((Math.max(...rooms.map((r) => r[3])) + pad - z0) / cell) + 1;
  // wall : arrête le regard ; open : on peut s'y tenir.
  const wall = new Uint8Array(W * H); const open = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const x = x0 + i * cell; const z = z0 + j * cell; const k = j * W + i;
      if (solids.some((r) => near(x, z, r, 0.02 * u))) wall[k] = 1;
      if (!rooms.some((r) => near(x, z, r, 0.2 * u)) || solids.some((r) => near(x, z, r, body))) continue;
      if (pieces.some((p) => { const dx = x - p.at[0]; const dz = z - p.at[1]; return Math.abs(dx * p.c + dz * p.s) < p.w && Math.abs(dz * p.c - dx * p.s) < p.d; })) continue;
      open[k] = 1;
    }
  }
  const index = (x, z) => { const i = Math.round((x - x0) / cell); const j = Math.round((z - z0) / cell); return i < 0 || j < 0 || i >= W || j >= H ? -1 : j * W + i; };
  const point = (k) => [x0 + (k % W) * cell, z0 + Math.floor(k / W) * cell];
  const free = (x, z) => open[index(x, z)] === 1;
  const blocked = (x, z) => wall[index(x, z)] === 1;
  const clear = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (cell / 2)); for (let i = 1; i < n; i++) if (!free(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n)) return false; return true; };
  // Case libre la plus proche d'un point, parmi celles retenues.
  const closest = (x, z, ok) => { let best = -1; let d = Infinity; for (let k = 0; k < W * H; k++) { if (!ok(k)) continue; const p = point(k); const e = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (e < d) { d = e; best = k; } } return best; };
  // Chemin de from vers to (ou au plus près de to qu'on puisse atteindre), en quelques segments droits.
  function path(from, to) {
    const start = closest(from[0], from[1], (k) => open[k]); if (start < 0) return [];
    const cost = new Float32Array(W * H).fill(Infinity); const back = new Int32Array(W * H).fill(-1); cost[start] = 0;
    const queue = [start];
    while (queue.length) {
      const k = queue.shift(); const i = k % W; const j = Math.floor(k / W);
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const a = i + di; const b = j + dj; const n = b * W + a;
        if (a < 0 || b < 0 || a >= W || b >= H || !open[n] || (di && dj && (!open[j * W + a] || !open[b * W + i]))) continue;
        const c = cost[k] + (di && dj ? 1.414 : 1);
        if (c < cost[n] - 1e-3) { cost[n] = c; back[n] = k; queue.push(n); }
      }
    }
    const end = closest(to[0], to[1], (k) => cost[k] < Infinity);
    const steps = []; for (let k = end; k >= 0; k = back[k]) steps.unshift(point(k));
    const out = [from]; let i = 0;
    while (i < steps.length - 1) { let j = steps.length - 1; while (j > i + 1 && !clear(steps[i], steps[j])) j--; out.push(steps[j]); i = j; }
    return out;
  }
  // D'où regarder une pièce : le point libre le plus reculé d'où l'on voit son milieu.
  function viewpoint(rects) {
    const seat = (plan.furniture || []).find((f) => f.k === 'toilet' && rects.some((r) => near(f.at[0], f.at[1], r, 0)));

    const big = rects.reduce((a, b) => ((b[2] - b[0]) * (b[3] - b[1]) > (a[2] - a[0]) * (a[3] - a[1]) ? b : a));
    const look = seat ? seat.at : [(big[0] + big[2]) / 2, (big[1] + big[3]) / 2];
    const sees = (p, q) => { const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / (cell / 2)); for (let i = 0; i < n; i++) if (blocked(p[0] + ((q[0] - p[0]) * i) / n, p[1] + ((q[1] - p[1]) * i) / n)) return false; return true; };
    // Du milieu et de quatre points autour : on préfère voir toute la pièce plutôt que d'être loin derrière une porte.
    const spots = [look, ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j]) => [look[0] + i * (big[2] - big[0]) * 0.3, look[1] + j * (big[3] - big[1]) * 0.3])];
    let at = null; let best = -1;
    for (let k = 0; k < W * H; k++) {
      if (!open[k]) continue; const p = point(k); if (!rects.some((r) => near(p[0], p[1], r, 0)) || !sees(p, look)) continue;
      // La vue la plus dégagée : jusqu'où porte le regard sur toute la largeur de l'écran.
      const aim = Math.atan2(look[1] - p[1], look[0] - p[0]); let depth = 0;
      for (let i = -4; i <= 4; i++) { let d = 0; while (d < 3.5 * u && !blocked(p[0] + Math.cos(aim + i * 0.13) * d, p[1] + Math.sin(aim + i * 0.13) * d)) d += cell; depth += d / u; }
      const score = spots.filter((q) => sees(p, q)).length * 0.3 + depth / 9 + (seat ? Math.hypot(p[0] - look[0], p[1] - look[1]) / u * 3 : 0);
      if (score > best) { best = score; at = p; }
    }
    return { at: at || look, look };
  }
  return { free, blocked, path, viewpoint, cell };
}
