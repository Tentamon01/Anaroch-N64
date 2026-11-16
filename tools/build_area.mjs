// Builds the graveyard area: assets/graveyard.glb (vertex-coloured, split into 8x8 m chunks for culling)
// and src/area_graveyard.h (collision grid, lights, spawn points). Also writes assets/shadow.glb (blob shadow).
//
// Layout units: 1 cell = 1 metre. Cell (cx, cz) covers world x in [cx-16, cx-15], z in [cz-16, cz-15].
import fs from 'node:fs';
import { GLBWriter, f3dMaterial } from './glb.mjs';
import { writeArea, areaMaterials } from './meshlib.mjs';

const W = 32, H = 32, CHUNK = 8;
const grid = new Uint8Array(W * H); // 1 = blocked
const block = (cx, cz) => { if (cx >= 0 && cz >= 0 && cx < W && cz < H) grid[cz * W + cx] = 1; };
const blocked = (cx, cz) => cx < 0 || cz < 0 || cx >= W || cz >= H || grid[cz * W + cx] === 1;
const wx = cx => cx - W / 2, wz = cz => cz - H / 2;

// ---------- deterministic noise ----------
let seed = 1337;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const hash = (x, z) => { let h = (x * 374761393 + z * 668265263) ^ 0x5bd1e995; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
const smooth = t => t * t * (3 - 2 * t);
function vnoise(x, z) {
  const x0 = Math.floor(x), z0 = Math.floor(z), fx = smooth(x - x0), fz = smooth(z - z0);
  const a = hash(x0, z0), b = hash(x0 + 1, z0), c = hash(x0, z0 + 1), d = hash(x0 + 1, z0 + 1);
  return (a * (1 - fx) + b * fx) * (1 - fz) + (c * (1 - fx) + d * fx) * fz;
}
const fbm = (x, z) => vnoise(x, z) * 0.6 + vnoise(x * 2.3 + 7, z * 2.3 + 3) * 0.3 + vnoise(x * 5.1, z * 5.1) * 0.1;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const mul = (c, k) => c.map(v => Math.min(1, v * k));
const hex = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];

// ---------- mesh building ----------
const chunks = new Map(); // key -> {pos,nrm,col,idx}
let EMIT = false; // polygons made while set keep their colour (no baked light)
let MAT = 'plain'; // the material (texture) of what is made now (tools/meshlib.mjs TEX_SCALE)
function chunkAt(x, z) {
  const k = `${Math.min(W / CHUNK - 1, Math.max(0, Math.floor((x + W / 2) / CHUNK)))},${Math.min(H / CHUNK - 1, Math.max(0, Math.floor((z + H / 2) / CHUNK)))}`;
  if (!chunks.has(k)) chunks.set(k, { pos: [], nrm: [], col: [], idx: [], emit: [], mat: [] });
  return chunks.get(k);
}
function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function norm(a) { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }
/** Flat-shaded polygon (convex, counter-clockwise seen from outside). cols: one colour or one per vertex. */
function poly(m, pts, cols) {
  const n = norm(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])));
  const base = m.pos.length / 3;
  pts.forEach((p, i) => {
    m.pos.push(...p); m.nrm.push(...n);
    const c = Array.isArray(cols[0]) ? cols[i] : cols;
    m.col.push(c[0], c[1], c[2]); if (m.emit) m.emit.push(EMIT ? 1 : 0); if (m.mat) m.mat.push(EMIT ? 'plain' : MAT);
  });
  for (let i = 1; i < pts.length - 1; i++) m.idx.push(base, base + i, base + i + 1);
}
/** Box centred at (x, z), from y0 to y1, rotated by ry. Bottom edge of the sides is darkened (ambient occlusion). */
function box(x, y0, z, sx, sy, sz, color, { ry = 0, top = null, ao = 0.55, m = chunkAt(x, z), bottom = false } = {}) {
  const c = Math.cos(ry), s = Math.sin(ry);
  const P = (dx, y, dz) => [x + dx * c + dz * s, y, z - dx * s + dz * c];
  const hx = sx / 2, hz = sz / 2, y1 = y0 + sy;
  const lo = mul(color, ao), hi = color, tp = top || mul(color, 1.12);
  const corners = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]];
  for (let i = 0; i < 4; i++) {
    const [ax, az] = corners[i], [bx, bz] = corners[(i + 1) % 4];
    // outward-facing side, CCW from outside: a-bottom, a-top, b-top, b-bottom reversed accordingly
    poly(m, [P(ax, y0, az), P(ax, y1, az), P(bx, y1, bz), P(bx, y0, bz)], [lo, hi, hi, lo]);
  }
  poly(m, [P(-hx, y1, -hz), P(-hx, y1, hz), P(hx, y1, hz), P(hx, y1, -hz)], tp);
  if (bottom) poly(m, [P(-hx, y0, -hz), P(hx, y0, -hz), P(hx, y0, hz), P(-hx, y0, hz)], lo);
}
/** n-sided prism (trunks, pillars), tapered from r0 at y0 to r1 at y1. */
function prism(x, y0, z, r0, r1, h, n, color, { ao = 0.6, cap = true, m = chunkAt(x, z), tilt = [0, 0] } = {}) {
  const y1 = y0 + h, lo = mul(color, ao);
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
    const b0 = [x + Math.cos(a0) * r0, y0, z + Math.sin(a0) * r0], b1 = [x + Math.cos(a1) * r0, y0, z + Math.sin(a1) * r0];
    const t0 = [x + tilt[0] + Math.cos(a0) * r1, y1, z + tilt[1] + Math.sin(a0) * r1], t1 = [x + tilt[0] + Math.cos(a1) * r1, y1, z + tilt[1] + Math.sin(a1) * r1];
    poly(m, [b0, t0, t1, b1], [lo, color, color, lo]);
  }
  if (cap && r1 > 0.001) {
    const pts = []; for (let i = n - 1; i >= 0; i--) { const a = (i / n) * Math.PI * 2; pts.push([x + tilt[0] + Math.cos(a) * r1, y1, z + tilt[1] + Math.sin(a) * r1]); }
    poly(m, pts, mul(color, 1.1));
  }
}

// ---------- palette (sRGB) ----------
const GRASS_A = hex(0x3c4a2a), GRASS_B = hex(0x52583a), DIRT = hex(0x5a4632), DIRT_DARK = hex(0x3e3024), MOSS = hex(0x34422c);
const STONE = hex(0x77736c), STONE_DARK = hex(0x55524e), STONE_PALE = hex(0x9a958a), WOOD = hex(0x4a3626), BARK = hex(0x3b3129);
const IRON = hex(0x2c2a2a), ROOF = hex(0x3d3f46), FIRE = hex(0xffb040), BONE = hex(0xd8d0bc), DOOR = hex(0x1a1512);

// ---------- layout ----------
const isPath = (cx, cz) => (Math.abs(cx - 15.5) <= 1 && cz >= 8 && cz <= 18) || (cz >= 17 && cz <= 18 && cx >= 2 && cx <= 31);
const lights = [];
const spawns = [];

// perimeter wall with an east gate (cells z 16..19 open): the town of Stormreach lies east, its west gate leads here
const GATE = [16, 17, 18, 19];
for (let i = 0; i < W; i++) { block(i, 0); block(0, i); block(i, H - 1); if (!GATE.includes(i)) block(W - 1, i); }
function wallRun(x0, z0, x1, z1) { // along x or z, in world metres; split at chunk borders
  const len = Math.hypot(x1 - x0, z1 - z0); const steps = Math.ceil(len / 4);
  for (let i = 0; i < steps; i++) {
    const t0 = i / steps, t1 = (i + 1) / steps;
    const ax = x0 + (x1 - x0) * t0, az = z0 + (z1 - z0) * t0, bx = x0 + (x1 - x0) * t1, bz = z0 + (z1 - z0) * t1;
    const mx = (ax + bx) / 2, mz = (az + bz) / 2, along = x0 === x1 ? 'z' : 'x';
    const l = Math.hypot(bx - ax, bz - az);
    const tone = mix(STONE_DARK, STONE, 0.35 + hash(i * 7, mx * 13) * 0.4);
    if (along === 'x') box(mx, 0, mz, l, 1.7, 0.7, tone, { top: MOSS });
    else box(mx, 0, mz, 0.7, 1.7, l, tone, { top: MOSS });
  }
  // pillars every 4 m
  const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 4);
  for (let i = 0; i <= n; i++) {
    const px = x0 + (x1 - x0) * (i / n), pz = z0 + (z1 - z0) * (i / n);
    box(px, 0, pz, 0.95, 2.1, 0.95, STONE_DARK, { top: STONE_PALE });
    box(px, 2.1, pz, 0.65, 0.25, 0.65, STONE_PALE);
  }
}
MAT = 'stonewall';
const E = W / 2 - 0.5;
wallRun(-E, -E, E, -E); wallRun(-E, -E, -E, E); wallRun(-E, E, E, E);
wallRun(E, -E, E, wz(GATE[0]) - 0.5); wallRun(E, wz(GATE[3]) + 1.5, E, E);
// gate posts
for (const gz of [wz(GATE[0]) - 0.1, wz(GATE[3]) + 1.1]) { box(E, 0, gz, 1.1, 2.8, 1.1, STONE, { top: STONE_PALE }); box(E, 2.8, gz, 0.8, 0.5, 0.8, STONE_DARK); }

// crypt (cells 12..19, 2..7)
for (let cz = 2; cz <= 7; cz++) for (let cx = 12; cx <= 19; cx++) block(cx, cz);
{
  const x = 0, z = wz(5);
  box(x, 0, z, 8.4, 0.35, 6.4, STONE_DARK, { top: STONE });
  box(x, 0.35, z, 7.6, 2.9, 5.6, STONE, { top: STONE_PALE });
  // gabled roof along z
  MAT = 'slate';
  const m = chunkAt(x, z), y0 = 3.25, y1 = 5.0, hx = 4.1, hz = 3.1;
  const R = pts => pts.map(([px, py, pz]) => [x + px, py, z + pz]); // roof corners are relative to the crypt centre
  poly(m, R([[-hx, y0, -hz], [-hx, y0, hz], [0, y1, hz], [0, y1, -hz]]), [ROOF, ROOF, mul(ROOF, 1.25), mul(ROOF, 1.25)]);
  poly(m, R([[hx, y0, hz], [hx, y0, -hz], [0, y1, -hz], [0, y1, hz]]), [ROOF, ROOF, mul(ROOF, 1.25), mul(ROOF, 1.25)]);
  MAT = 'stonewall';
  poly(m, R([[-hx, y0, hz], [hx, y0, hz], [0, y1, hz]]), STONE);
  poly(m, R([[hx, y0, -hz], [-hx, y0, -hz], [0, y1, -hz]]), STONE_DARK);
  // door, columns and steps on the south face
  const fz = z + 2.8;
  MAT = 'planks'; poly(m, [[-0.9, 0.35, fz + 0.02], [0.9, 0.35, fz + 0.02], [0.9, 2.4, fz + 0.02], [-0.9, 2.4, fz + 0.02]], DOOR); MAT = 'stonewall';
  for (const cx of [-1.6, 1.6]) prism(cx, 0.35, fz + 0.35, 0.28, 0.24, 2.9, 6, STONE_PALE);
  box(0, 0, fz + 0.9, 3.2, 0.2, 0.8, STONE_DARK, { top: STONE });
  // skull above the door
  MAT = 'plain'; box(0, 2.65, fz + 0.06, 0.45, 0.4, 0.12, BONE); MAT = 'stonewall';
}

// graves along the rows
const graveRows = [11, 14, 21, 24, 27];
const graveCols = [3, 5, 7, 9, 11, 20, 22, 24, 26, 28];
for (const cz of graveRows) for (const cx of graveCols) {
  if (rnd() < 0.22) continue;
  block(cx, cz);
  const x = wx(cx) + 0.5 + (rnd() - 0.5) * 0.2, z = wz(cz) + 0.5, ry = (rnd() - 0.5) * 0.35;
  const tone = mix(STONE_DARK, STONE_PALE, rnd() * 0.8);
  const kind = rnd();
  if (kind < 0.5) { // headstone with a rounded-ish top
    box(x, 0, z, 0.62, 0.75, 0.16, tone, { ry });
    box(x, 0.75, z, 0.44, 0.12, 0.16, tone, { ry });
  } else if (kind < 0.8) { // cross
    box(x, 0, z, 0.16, 1.05, 0.16, tone, { ry });
    box(x, 0.62, z, 0.62, 0.15, 0.15, tone, { ry });
    box(x, 0, z, 0.4, 0.15, 0.4, mul(tone, 0.85), { ry });
  } else { // obelisk
    box(x, 0, z, 0.5, 0.25, 0.5, STONE_DARK);
    prism(x, 0.25, z, 0.22, 0.08, 1.35, 4, tone);
  }
  // grave mound in front (walkable)
  if (rnd() < 0.7) { MAT = 'mud'; box(x, 0, z + 0.85, 0.7, 0.12, 1.2, mix(DIRT_DARK, DIRT, rnd() * 0.5), { ry, top: mix(DIRT, MOSS, 0.3) }); MAT = 'stonewall'; }
}

// dead trees
MAT = 'bark';
for (const [cx, cz] of [[4, 4], [27, 4], [3, 19], [28, 15], [6, 29], [25, 29], [9, 8], [23, 9]]) {
  block(cx, cz);
  const x = wx(cx) + 0.5, z = wz(cz) + 0.5;
  prism(x, 0, z, 0.32, 0.16, 2.6, 6, BARK, { tilt: [0.15, -0.1] });
  const nb = 4 + Math.floor(rnd() * 3);
  for (let b = 0; b < nb; b++) {
    const a = rnd() * Math.PI * 2, y = 1.4 + rnd() * 1.1, l = 0.8 + rnd() * 0.9;
    prism(x + 0.1, y, z - 0.05, 0.09, 0.02, l, 4, BARK, { tilt: [Math.cos(a) * l * 0.8, Math.sin(a) * l * 0.8], cap: false, ao: 0.85 });
  }
  // roots
  for (let r = 0; r < 3; r++) { const a = rnd() * 6.28; box(x + Math.cos(a) * 0.35, 0, z + Math.sin(a) * 0.35, 0.5, 0.12, 0.14, BARK, { ry: -a }); }
}

// braziers with fire: point lights
MAT = 'plain';
for (const [cx, cz] of [[11, 9], [20, 9], [12, 30], [19, 30], [3, 17], [29, 14], [29, 21]]) {
  block(cx, cz);
  const x = wx(cx) + 0.5, z = wz(cz) + 0.5;
  prism(x, 0, z, 0.3, 0.22, 0.25, 6, STONE_DARK);
  prism(x, 0.25, z, 0.1, 0.1, 0.75, 6, IRON, { ao: 0.9 });
  prism(x, 1.0, z, 0.18, 0.38, 0.22, 8, IRON, { ao: 1.4 });
  EMIT = true;
  // flames: crossed pyramids, bright (vertex colours above lighting)
  prism(x, 1.18, z, 0.3, 0.0, 0.55, 5, FIRE, { ao: 1.5, cap: false });
  prism(x + 0.06, 1.18, z - 0.04, 0.18, 0.0, 0.8, 4, hex(0xffe080), { ao: 1.3, cap: false });
  EMIT = false;
  lights.push([x, 1.6, z]);
}

// bones and rocks scattered on free ground
for (let i = 0; i < 70; i++) {
  const cx = 1 + Math.floor(rnd() * (W - 2)), cz = 1 + Math.floor(rnd() * (H - 2));
  if (blocked(cx, cz) || isPath(cx, cz)) continue;
  const x = wx(cx) + rnd(), z = wz(cz) + rnd();
  if (rnd() < 0.35) { MAT = 'plain'; box(x, 0, z, 0.32, 0.09, 0.08, BONE, { ry: rnd() * 3 }); box(x + 0.1, 0, z + 0.05, 0.14, 0.12, 0.14, BONE); }
  else if ((MAT = 'rock')) box(x, 0, z, 0.25 + rnd() * 0.3, 0.1 + rnd() * 0.15, 0.2 + rnd() * 0.3, mix(STONE_DARK, STONE, rnd()), { ry: rnd() * 3 });
}

// ---------- ground ----------
// a grid with shared vertices per chunk so colours blend smoothly; AO near blocked cells
const occ = (x, z) => { // 0..1 how enclosed a ground vertex is
  let n = 0; for (const [dx, dz] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) if (blocked(Math.floor(x + W / 2) + dx, Math.floor(z + H / 2) + dz)) n++;
  return n / 4;
};
const groundAt = (x, z) => {
  const gx = x + W / 2, gz = z + H / 2;
  let c = mix(GRASS_A, GRASS_B, fbm(x * 0.25, z * 0.25));
  let p = 0;                                                       // path: dirt with soft edges
  for (const [dx, dz] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) if (isPath(Math.floor(gx) + dx, Math.floor(gz) + dz)) p += 0.25;
  c = mix(c, mix(DIRT, DIRT_DARK, vnoise(x * 0.9, z * 0.9) * 0.6), p);
  c = mix(c, DIRT_DARK, Math.max(0, fbm(x * 0.4 + 11, z * 0.4) - 0.62) * 1.5); // dark patches
  c = mul(c, 1 - occ(x, z) * 0.45);
  return { p: [x, (p > 0 ? -0.02 : 0) + (vnoise(x * 1.7, z * 1.7) - 0.5) * 0.06, z], c };
};
// a quad per cell (so each takes its own texture), corners shared in colour and height so the ground still blends
for (let cz = 0; cz < H; cz++) for (let cx = 0; cx < W; cx++) {
  const x = cx - W / 2, z = cz - H / 2;
  const q = [groundAt(x, z), groundAt(x, z + 1), groundAt(x + 1, z + 1), groundAt(x + 1, z)];
  MAT = isPath(cx, cz) ? 'dirt' : 'grass';
  poly(chunkAt(x + 0.5, z + 0.5), q.map(v => v.p), q.map(v => v.c));
}
MAT = 'plain';

// ---------- spawns ----------
for (const [cx, cz] of [[8, 12], [24, 12], [6, 22], [26, 22], [15, 13], [10, 26], [22, 26], [15, 20], [5, 6], [26, 7]]) spawns.push([wx(cx) + 0.5, wz(cz) + 0.5]);

// ---------- write glb ----------
const lin = c => Math.pow(Math.min(1, Math.max(0, c)), 2.2);
// Static lighting baked into the vertex colours (the game draws the area unlit): ambient + moonlight + braziers.
// Must match the light setup in src/main.c (the characters are lit live with the same colours).
const AMBIENT = [46 / 255, 50 / 255, 74 / 255], MOON = [120 / 255, 130 / 255, 175 / 255];
const MOON_DIR = norm([-0.45, 0.8, 0.4]);
const FIRE_COL = [1.0, 150 / 255, 60 / 255], FIRE_RADIUS = 6.5;
function bakeLight(m) {
  for (let i = 0; i < m.pos.length / 3; i++) {
    if (m.emit && m.emit[i]) continue; // flames keep their own colour
    const p = [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]], n = [m.nrm[i * 3], m.nrm[i * 3 + 1], m.nrm[i * 3 + 2]];
    const nd = Math.max(0, n[0] * MOON_DIR[0] + n[1] * MOON_DIR[1] + n[2] * MOON_DIR[2]);
    const L = AMBIENT.map((a, c) => a + MOON[c] * nd);
    for (const l of lights) {
      const d = [l[0] - p[0], l[1] - p[1], l[2] - p[2]], dist = Math.hypot(...d);
      if (dist >= FIRE_RADIUS) continue;
      const att = Math.pow(1 - dist / FIRE_RADIUS, 2) * 1.6;
      const facing = Math.max(0.15, (n[0] * d[0] + n[1] * d[1] + n[2] * d[2]) / (dist + 1e-6));
      for (let c = 0; c < 3; c++) L[c] += FIRE_COL[c] * att * facing;
    }
    for (let c = 0; c < 3; c++) m.col[i * 3 + c] = Math.min(1, m.col[i * 3 + c] * L[c] * 1.35);
  }
}

function writeMeshes(file, meshes, material, { bake = false } = {}) {
  const g = new GLBWriter(), j = g.json;
  j.scene = 0; j.nodes = []; j.meshes = []; j.materials = [material];
  let tris = 0;
  for (const [name, m] of meshes) {
    if (bake) bakeLight(m);
    const pos = new Float32Array(m.pos), col = new Float32Array(m.col.length / 3 * 4);
    for (let i = 0; i < m.col.length / 3; i++) col.set([lin(m.col[i * 3]), lin(m.col[i * 3 + 1]), lin(m.col[i * 3 + 2]), m.alpha ? m.alpha[i] : 1], i * 4);
    const mn = [0, 1, 2].map(c => Math.min(...m.pos.filter((_, k) => k % 3 === c)));
    const mx = [0, 1, 2].map(c => Math.max(...m.pos.filter((_, k) => k % 3 === c)));
    j.meshes.push({ name, primitives: [{
      attributes: { POSITION: g.addAccessor(pos, 'VEC3', { min: mn, max: mx }), NORMAL: g.addAccessor(new Float32Array(m.nrm), 'VEC3'), COLOR_0: g.addAccessor(col, 'VEC4') },
      indices: g.addAccessor(new Uint16Array(m.idx), 'SCALAR'), material: 0,
    }] });
    j.nodes.push({ name, mesh: j.meshes.length - 1 });
    tris += m.idx.length / 3;
  }
  j.scenes = [{ nodes: j.nodes.map((_, i) => i) }];
  g.write(file);
  return tris;
}
const sorted = [...chunks.entries()].sort();
for (const [k, m] of sorted) if (m.pos.length / 3 > 65535) throw new Error(`chunk ${k} too big`);
for (const [, m] of sorted) bakeLight(m);
const tris = writeArea('assets/graveyard.glb', sorted.map(([k, m]) => [`chunk_${k.replace(',', '_')}`, m]), areaMaterials('area')).tris;
console.log(`graveyard: ${sorted.length} chunks, ${tris} tris, ${lights.length} lights, ${spawns.length} spawns`);

// blob shadow: a 12-gon, darker in the middle (alpha comes from the prim colour at runtime)
{
  const m = { pos: [0, 0, 0], nrm: [0, 1, 0], col: [0, 0, 0], idx: [] };
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; m.pos.push(Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45); m.nrm.push(0, 1, 0); m.col.push(0, 0, 0); }
  for (let i = 0; i < 12; i++) m.idx.push(0, 1 + ((i + 1) % 12), 1 + i);
  const mat = f3dMaterial('shadow', null, 0, 0, { fog: false });
  mat.extras.f3d_mat.combiner1 = { A: 8, B: 8, C: 8, D: 7, A_alpha: 7, B_alpha: 7, C_alpha: 7, D_alpha: 3 };
  mat.extras.f3d_mat.combiner2 = mat.extras.f3d_mat.combiner1;
  mat.extras.f3d_mat.draw_layer = { sm64: 5, oot: 0 };
  writeMeshes('assets/shadow.glb', [['shadow', m]], mat);
}

// loot: a small pile of gold coins and a red potion bottle (lit live like the characters, not baked)
{
  const GOLD = hex(0xffd040), GOLD_DARK = hex(0xb08020);
  const m = { pos: [], nrm: [], col: [], idx: [] };
  const coins = [[0, 0, 0], [0.09, 0, 0.05], [-0.08, 0, 0.06], [0.02, 0.03, -0.08], [-0.03, 0.06, 0.0], [0.05, 0.09, 0.02], [0, 0.12, -0.01]];
  for (const [x, y, z] of coins) prism(x, y, z, 0.075, 0.075, 0.03, 8, GOLD, { ao: 0.75, m });
  const mGold = { ...m };
  writeMeshes('assets/gold.glb', [['gold', mGold]], f3dMaterial('gold', null, 0, 0));
  const p = { pos: [], nrm: [], col: [], idx: [] };
  const RED = hex(0xd02020), GLASS = hex(0xffb0b0), CORK = hex(0x8a6038);
  prism(0, 0, 0, 0.11, 0.13, 0.16, 8, RED, { ao: 0.7, m: p });        // belly
  prism(0, 0.16, 0, 0.13, 0.05, 0.08, 8, RED, { ao: 0.9, m: p });     // shoulder
  prism(0, 0.24, 0, 0.045, 0.045, 0.08, 6, GLASS, { ao: 1, m: p });   // neck
  prism(0, 0.32, 0, 0.05, 0.04, 0.05, 6, CORK, { ao: 1, m: p });      // cork
  writeMeshes('assets/potion.glb', [['potion', p]], f3dMaterial('potion', null, 0, 0));
  void GOLD_DARK;
}

// ---------- C header ----------
let h = '// Generated by tools/build_area.mjs. Do not edit.\n#pragma once\n#include <stdint.h>\n\n';
h += `#define GY_W ${W}\n#define GY_H ${H}\n\n`;
h += 'static const uint8_t gy_grid[GY_W * GY_H] = {\n';
for (let z = 0; z < H; z++) h += '  ' + Array.from(grid.subarray(z * W, z * W + W)).join(',') + ',\n';
h += '};\n\n';
h += `#define GY_LIGHTS ${lights.length}\nstatic const float gy_lights[GY_LIGHTS][3] = {\n${lights.map(l => `  {${l.map(v => v.toFixed(2) + 'f').join(', ')}},`).join('\n')}\n};\n\n`;
h += `#define GY_SPAWNS ${spawns.length}\nstatic const float gy_spawns[GY_SPAWNS][2] = {\n${spawns.map(s => `  {${s.map(v => v.toFixed(2) + 'f').join(', ')}},`).join('\n')}\n};\n\n`;
h += `static const float gy_start[2] = {0.0f, ${(wz(29) + 0.5).toFixed(2)}f};\n`;
// the east gate (cells z 16..19) leads back to the town; you come in from the town just inside it, facing west
h += `static const float gy_gate[4] = {${(W / 2 - 0.9).toFixed(2)}f, ${wz(16).toFixed(2)}f, ${(W / 2 + 2).toFixed(2)}f, ${wz(20).toFixed(2)}f};      // x0 z0 x1 z1: walking in here leaves for the town\n`;
h += `static const float gy_arrive[2] = {${(W / 2 - 2.2).toFixed(2)}f, ${wz(18).toFixed(2)}f};      // where you stand when you come from the town\n`;
fs.writeFileSync('src/area_graveyard.h', h);
console.log('wrote src/area_graveyard.h');

