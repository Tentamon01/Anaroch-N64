// Small helpers for building low-poly areas as vertex-coloured GLBs, split into chunks for culling.
// (build_area.mjs has its own older copy of these; the town builder uses this one.)
import { GLBWriter } from './glb.mjs';

// ---------- colours and noise ----------
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const mul = (c, k) => c.map(v => Math.min(1, v * k));
export const hex = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];
export const hexStr = s => hex(parseInt(s.replace('#', ''), 16));
export const hash = (x, z) => { let h = (x * 374761393 + z * 668265263) ^ 0x5bd1e995; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
const smooth = t => t * t * (3 - 2 * t);
export function vnoise(x, z) {
  const x0 = Math.floor(x), z0 = Math.floor(z), fx = smooth(x - x0), fz = smooth(z - z0);
  const a = hash(x0, z0), b = hash(x0 + 1, z0), c = hash(x0, z0 + 1), d = hash(x0 + 1, z0 + 1);
  return (a * (1 - fx) + b * fx) * (1 - fz) + (c * (1 - fx) + d * fx) * fz;
}
export const fbm = (x, z) => vnoise(x, z) * 0.6 + vnoise(x * 2.3 + 7, z * 2.3 + 3) * 0.3 + vnoise(x * 5.1, z * 5.1) * 0.1;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const norm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };

export function makeScene(W, H, CHUNK = 8) {
  const chunks = new Map();
  const lights = [];
  const state = { emit: false };           // polygons made while true keep their colour (windows, flames): no baked light

  function chunkAt(x, z) {
    const qx = Math.min(Math.ceil(W / CHUNK) - 1, Math.max(0, Math.floor((x + W / 2) / CHUNK)));
    const qz = Math.min(Math.ceil(H / CHUNK) - 1, Math.max(0, Math.floor((z + H / 2) / CHUNK)));
    const k = `${qx},${qz}`;
    if (!chunks.has(k)) chunks.set(k, { pos: [], nrm: [], col: [], idx: [], emit: [] });
    return chunks.get(k);
  }

  /** A flat-shaded convex polygon. `outward` (a direction) decides which side is the front, so winding never has to be right by hand. */
  function poly(m, pts, cols, outward) {
    let n = norm(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])));
    let order = pts.map((_, i) => i);
    if (outward && dot(n, outward) < 0) { order = order.reverse(); n = n.map(v => -v); }
    const base = m.pos.length / 3;
    order.forEach(i => {
      const p = pts[i];
      m.pos.push(...p); m.nrm.push(...n);
      const c = Array.isArray(cols[0]) ? cols[i] : cols;
      m.col.push(c[0], c[1], c[2]); m.emit.push(state.emit ? 1 : 0);
    });
    for (let i = 1; i < pts.length - 1; i++) m.idx.push(base, base + i, base + i + 1);
  }

  /** Box centred at (x, z), from y0 up, rotated by ry. Sides are darker at the bottom (ambient occlusion). */
  function box(x, y0, z, sx, sy, sz, color, { ry = 0, top = null, ao = 0.55, m = chunkAt(x, z) } = {}) {
    const c = Math.cos(ry), s = Math.sin(ry);
    const P = (dx, y, dz) => [x + dx * c + dz * s, y, z - dx * s + dz * c];
    const hx = sx / 2, hz = sz / 2, y1 = y0 + sy;
    const lo = mul(color, ao), hi = color, tp = top || mul(color, 1.12);
    const corners = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]];
    for (let i = 0; i < 4; i++) {
      const [ax, az] = corners[i], [bx, bz] = corners[(i + 1) % 4];
      const out = [(ax + bx) / 2 * c + (az + bz) / 2 * s, 0, -(ax + bx) / 2 * s + (az + bz) / 2 * c];
      poly(m, [P(ax, y0, az), P(ax, y1, az), P(bx, y1, bz), P(bx, y0, bz)], [lo, hi, hi, lo], out);
    }
    poly(m, [P(-hx, y1, -hz), P(-hx, y1, hz), P(hx, y1, hz), P(hx, y1, -hz)], tp, [0, 1, 0]);
  }

  /** n-sided prism (trunks, pillars, cones), radius r0 at the bottom and r1 at the top. */
  function prism(x, y0, z, r0, r1, h, n, color, { ao = 0.6, cap = true, m = chunkAt(x, z), tilt = [0, 0] } = {}) {
    const y1 = y0 + h, lo = mul(color, ao);
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2, am = (a0 + a1) / 2;
      const b0 = [x + Math.cos(a0) * r0, y0, z + Math.sin(a0) * r0], b1 = [x + Math.cos(a1) * r0, y0, z + Math.sin(a1) * r0];
      const t0 = [x + tilt[0] + Math.cos(a0) * r1, y1, z + tilt[1] + Math.sin(a0) * r1], t1 = [x + tilt[0] + Math.cos(a1) * r1, y1, z + tilt[1] + Math.sin(a1) * r1];
      poly(m, [b0, t0, t1, b1], [lo, color, color, lo], [Math.cos(am), 0.25, Math.sin(am)]);
    }
    if (cap && r1 > 0.001) {
      const pts = []; for (let i = n - 1; i >= 0; i--) { const a = (i / n) * Math.PI * 2; pts.push([x + tilt[0] + Math.cos(a) * r1, y1, z + tilt[1] + Math.sin(a) * r1]); }
      poly(m, pts, mul(color, 1.1), [0, 1, 0]);
    }
  }

  // ---------- baked light: ambient + moonlight + fire lights, into the vertex colours ----------
  const AMBIENT = [46 / 255, 50 / 255, 74 / 255], MOON = [120 / 255, 130 / 255, 175 / 255];
  const MOON_DIR = norm([-0.45, 0.8, 0.4]);
  const FIRE_COL = [1.0, 150 / 255, 60 / 255], FIRE_RADIUS = 6.5;
  function bakeLight(m) {
    for (let i = 0; i < m.pos.length / 3; i++) {
      if (m.emit[i]) continue;
      const p = [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]], n = [m.nrm[i * 3], m.nrm[i * 3 + 1], m.nrm[i * 3 + 2]];
      const nd = Math.max(0, dot(n, MOON_DIR));
      const L = AMBIENT.map((a, c) => a + MOON[c] * nd);
      for (const l of lights) {
        const d = [l[0] - p[0], l[1] - p[1], l[2] - p[2]], dist = Math.hypot(...d);
        if (dist >= FIRE_RADIUS) continue;
        const att = Math.pow(1 - dist / FIRE_RADIUS, 2) * 1.6;
        const facing = Math.max(0.15, dot(n, d) / (dist + 1e-6));
        for (let c = 0; c < 3; c++) L[c] += FIRE_COL[c] * att * facing;
      }
      for (let c = 0; c < 3; c++) m.col[i * 3 + c] = Math.min(1, m.col[i * 3 + c] * L[c] * 1.35);
    }
  }

  const lin = c => Math.pow(Math.min(1, Math.max(0, c)), 2.2);
  function write(file, material, { bake = true, prefix = 'chunk' } = {}) {
    const sorted = [...chunks.entries()].sort();
    for (const [k, m] of sorted) if (m.pos.length / 3 > 65535) throw new Error(`chunk ${k} too big (${m.pos.length / 3} vertices)`);
    const g = new GLBWriter(), j = g.json;
    j.scene = 0; j.nodes = []; j.meshes = []; j.materials = [material];
    let tris = 0, verts = 0;
    for (const [k, m] of sorted) {
      if (bake) bakeLight(m);
      const pos = new Float32Array(m.pos), col = new Float32Array(m.col.length / 3 * 4);
      for (let i = 0; i < m.col.length / 3; i++) col.set([lin(m.col[i * 3]), lin(m.col[i * 3 + 1]), lin(m.col[i * 3 + 2]), 1], i * 4);
      const mn = [0, 1, 2].map(c => Math.min(...m.pos.filter((_, q) => q % 3 === c)));
      const mx = [0, 1, 2].map(c => Math.max(...m.pos.filter((_, q) => q % 3 === c)));
      const name = `${prefix}_${k.replace(',', '_')}`;
      j.meshes.push({ name, primitives: [{
        attributes: { POSITION: g.addAccessor(pos, 'VEC3', { min: mn, max: mx }), NORMAL: g.addAccessor(new Float32Array(m.nrm), 'VEC3'), COLOR_0: g.addAccessor(col, 'VEC4') },
        indices: g.addAccessor(new Uint16Array(m.idx), 'SCALAR'), material: 0,
      }] });
      j.nodes.push({ name, mesh: j.meshes.length - 1 });
      tris += m.idx.length / 3; verts += m.pos.length / 3;
    }
    j.scenes = [{ nodes: j.nodes.map((_, i) => i) }];
    g.write(file);
    return { chunks: sorted.length, tris, verts };
  }

  return { chunks, lights, state, chunkAt, poly, box, prism, write, W, H };
}
