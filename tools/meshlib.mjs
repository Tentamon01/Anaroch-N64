// Small helpers for building low-poly areas as vertex-coloured GLBs, split into chunks for culling.
// (build_area.mjs has its own older copy of these; the town builder uses this one.)
import { GLBWriter, f3dMaterial } from './glb.mjs';

// ---------- textures of the areas (tools/build_textures.py): metres one repeat covers ----------
// (leaves, pine: cut-out cards, their texture coordinates given with each corner)
export const TEX_SCALE = { leaves: 1, pine: 1, grass: 2, dirt: 2, cobble: 2.2, sand: 2, water: 3, rock: 2.5, stonewall: 2.4, plaster: 2.5, roof: 2, slate: 2, planks: 1.6, moss: 2.2, bark: 1.2, darkstone: 2.5, mud: 2 };
export function areaMaterials(prefix) {
  const mats = { plain: f3dMaterial(prefix, null, 0, 0) };
  for (const k of Object.keys(TEX_SCALE)) mats[k] = f3dMaterial(`${prefix}_${k}`, `tex_${k}.png`, 64, 64, CARDS.has(k) ? { oneCycle: true, cutout: true, cull: false } : { oneCycle: true });
  return mats;
}
const CARDS = new Set(['leaves', 'pine']);   // seen from both sides, cut where the texture is clear
const lin = c => Math.pow(Math.min(1, Math.max(0, c)), 2.2);
// Writes chunks (each { pos, nrm, col, idx, mat: a material name per vertex }) as one mesh per chunk with one primitive
// per material; textured ones get texture coordinates from their position: the ground (facing up) is mapped from above,
// walls from the side they face. Coordinates are taken from the chunk's corner so they stay small (the N64 needs that).
export function writeArea(file, list, mats) {
  const names = Object.keys(mats), g = new GLBWriter(), j = g.json;
  j.scene = 0; j.nodes = []; j.meshes = []; j.materials = names.map(n => mats[n]);
  let tris = 0, verts = 0;
  for (const [name, m] of list) {
    const byMat = new Map();
    for (let t = 0; t < m.idx.length; t += 3) { const k = (m.mat && m.mat[m.idx[t]]) || 'plain'; if (!byMat.has(k)) byMat.set(k, []); byMat.get(k).push(m.idx[t], m.idx[t + 1], m.idx[t + 2]); }
    const prims = [];
    for (const [k, idx] of byMat) {
      const remap = new Map(), pos = [], nrm = [], col = [], uv = [], out = [];
      const sc = TEX_SCALE[k];
      let ox = Infinity, oy = Infinity, oz = Infinity;
      for (const v of idx) { ox = Math.min(ox, m.pos[v * 3]); oy = Math.min(oy, m.pos[v * 3 + 1]); oz = Math.min(oz, m.pos[v * 3 + 2]); }
      if (sc) { ox = Math.floor(ox / sc) * sc; oy = Math.floor(oy / sc) * sc; oz = Math.floor(oz / sc) * sc; }
      // identical corners (same place, colour, texture coordinate; the areas are drawn unlit, so normals do not count) are welded: every polygon is
      // made with its own corners, and the ground's quads would otherwise send the RSP four times the vertices it needs
      const weld = new Map();
      for (const v of idx) {
        if (!remap.has(v)) {
          const x = m.pos[v * 3], y = m.pos[v * 3 + 1], z = m.pos[v * 3 + 2], nx = m.nrm[v * 3], ny = m.nrm[v * 3 + 1], nz = m.nrm[v * 3 + 2];
          const bright = sc && !(m.emit && m.emit[v]) ? 1.25 : 1;                 // the texture darkens a little on average
          const c = [lin(m.col[v * 3] * bright), lin(m.col[v * 3 + 1] * bright), lin(m.col[v * 3 + 2] * bright)];
          let u = null;
          if (sc && m.uv && m.uv[v]) u = m.uv[v];                                   // (given: a card)
          else if (sc) {
            if (Math.abs(ny) >= 0.7) u = [(x - ox) / sc, (z - oz) / sc];
            else if (Math.abs(nx) >= Math.abs(nz)) u = [(z - oz) / sc, -(y - oy) / sc];
            else u = [(x - ox) / sc, -(y - oy) / sc];
          }
          const key = [x, y, z].map(q => q.toFixed(3)).join() + '|' + c.map(q => q.toFixed(3)).join() + '|' + (u ? u.map(q => q.toFixed(3)).join() : '');
          let w = weld.get(key);
          if (w === undefined) {
            w = pos.length / 3; weld.set(key, w);
            pos.push(x, y, z); nrm.push(nx, ny, nz); col.push(c[0], c[1], c[2], 1);
            if (u) uv.push(u[0], u[1]);
          }
          remap.set(v, w);
        }
        out.push(remap.get(v));
      }
      const mn = [0, 1, 2].map(c => Math.min(...pos.filter((_, q) => q % 3 === c)));
      const mx = [0, 1, 2].map(c => Math.max(...pos.filter((_, q) => q % 3 === c)));
      const attributes = { POSITION: g.addAccessor(new Float32Array(pos), 'VEC3', { min: mn, max: mx }), NORMAL: g.addAccessor(new Float32Array(nrm), 'VEC3'), COLOR_0: g.addAccessor(new Float32Array(col), 'VEC4') };
      if (sc) attributes.TEXCOORD_0 = g.addAccessor(new Float32Array(uv), 'VEC2');
      prims.push({ attributes, indices: g.addAccessor(new Uint16Array(out), 'SCALAR'), material: names.indexOf(k) });
      tris += out.length / 3; verts += pos.length / 3;
    }
    j.meshes.push({ name, primitives: prims });
    j.nodes.push({ name, mesh: j.meshes.length - 1 });
  }
  j.scenes = [{ nodes: j.nodes.map((_, i) => i) }];
  g.write(file);
  return { chunks: list.length, tris, verts };
}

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

// opts.ambient / opts.moon: the baked light's colours (underground: no moon, a dim ambient)
export function makeScene(W, H, CHUNK = 8, opts = {}) {
  const chunks = new Map();
  const lights = [];
  const state = { emit: false, mat: 'plain' };   // emit: polygons keep their colour (windows, flames), no baked light; mat: the material of what is made

  function chunkAt(x, z) {
    const qx = Math.min(Math.ceil(W / CHUNK) - 1, Math.max(0, Math.floor((x + W / 2) / CHUNK)));
    const qz = Math.min(Math.ceil(H / CHUNK) - 1, Math.max(0, Math.floor((z + H / 2) / CHUNK)));
    const k = `${qx},${qz}`;
    if (!chunks.has(k)) chunks.set(k, { pos: [], nrm: [], col: [], idx: [], emit: [], mat: [] });
    return chunks.get(k);
  }

  /** A flat-shaded convex polygon. `outward` (a direction) decides which side is the front, so winding never has to be right by hand. */
  function poly(m, pts, cols, outward, flat = false, uvs = null) {   // flat: the normal is `outward` itself (ground: corners then bake alike); uvs: given texture coordinates
    let n = norm(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])));
    let order = pts.map((_, i) => i);
    if (outward && dot(n, outward) < 0) { order = order.reverse(); n = n.map(v => -v); }
    if (flat && outward) n = norm(outward);
    const base = m.pos.length / 3;
    order.forEach(i => {
      const p = pts[i];
      m.pos.push(...p); m.nrm.push(...n);
      const c = Array.isArray(cols[0]) ? cols[i] : cols;
      m.col.push(c[0], c[1], c[2]); m.emit.push(state.emit ? 1 : 0); m.mat.push(state.emit ? 'plain' : state.mat);
      if (!m.uv) m.uv = [];
      m.uv[m.pos.length / 3 - 1] = uvs ? uvs[i] : null;
    });
    for (let i = 1; i < pts.length - 1; i++) m.idx.push(base, base + i, base + i + 1);
  }

  /** A card: a quad showing the whole texture of the current material (leaves, a fir's outline), corners p0..p3 from
   *  the texture's bottom left, going round; n: the normal its light is baked with (both sides look alike). */
  function card(p0, p1, p2, p3, color, n, m = chunkAt((p0[0] + p2[0]) / 2, (p0[2] + p2[2]) / 2)) {
    poly(m, [p0, p1, p2, p3], [mul(color, 0.8), mul(color, 0.8), color, color], n, true, [[0, 1], [1, 1], [1, 0], [0, 0]]);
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
  const AMBIENT = opts.ambient || [46 / 255, 50 / 255, 74 / 255], MOON = opts.moon || [120 / 255, 130 / 255, 175 / 255];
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

  // the chunks, light baked, written with their materials (see writeArea)
  function writeTextured(file, prefix, matPrefix) {
    const sorted = [...chunks.entries()].sort();
    for (const [, m] of sorted) bakeLight(m);
    return writeArea(file, sorted.map(([k, m]) => [`${prefix}_${k.replace(',', '_')}`, m]), areaMaterials(matPrefix));
  }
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

  return { chunks, lights, state, chunkAt, poly, card, box, prism, write, writeTextured, W, H };
}
