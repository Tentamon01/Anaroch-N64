// A small offline renderer for item pictures: meshes made of primitives (lathe, loft, box, sphere, torus), drawn with a
// z-buffer at 4x resolution, then lit per pixel: a warm key light, a cool fill, a rim light, a studio environment reflected
// by metals (so steel, copper and gold read as metal), Blinn-Phong highlights, screen-space contact shadow (ambient
// occlusion) and procedural textures (wood grain, brushed metal, leather, parchment, gems, glass). Down-sampled to the
// final size with soft edges, a faint drop shadow added, written as PNG.
import fs from 'node:fs';
import zlib from 'node:zlib';

// ---------------------------------------------------------------- vectors
export const v3 = (x, y, z) => [x, y, z];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;

// rotations as 3x3 matrices (rows)
export const rotX = a => [[1, 0, 0], [0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]];
export const rotY = a => [[Math.cos(a), 0, Math.sin(a)], [0, 1, 0], [-Math.sin(a), 0, Math.cos(a)]];
export const rotZ = a => [[Math.cos(a), -Math.sin(a), 0], [Math.sin(a), Math.cos(a), 0], [0, 0, 1]];
export const mmul = (A, B) => A.map(r => [0, 1, 2].map(j => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
const apply = (M, p) => [dot(M[0], p), dot(M[1], p), dot(M[2], p)];
const I3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

// ---------------------------------------------------------------- noise (for the textures)
const hash = (x, y, z) => { let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const s = t => t * t * (3 - 2 * t), u = s(xf), v = s(yf), w = s(zf);
  const L = (a, b, t) => a + (b - a) * t;
  const c = (dx, dy, dz) => hash(xi + dx, yi + dy, zi + dz);
  return L(L(L(c(0, 0, 0), c(1, 0, 0), u), L(c(0, 1, 0), c(1, 1, 0), u), v), L(L(c(0, 0, 1), c(1, 0, 1), u), L(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
export const fbm = (x, y, z, o = 4) => { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * noise(x * f, y * f, z * f); a *= 0.5; f *= 2.03; } return s; };

// ---------------------------------------------------------------- materials
// albedo (linear 0..1), metal 0..1, rough 0..1, and tex(p, n) -> { k: albedo factor or colour, r: roughness change }
const srgb = c => Math.pow(c, 2.2);
export const col = hex => [srgb(((hex >> 16) & 255) / 255), srgb(((hex >> 8) & 255) / 255), srgb((hex & 255) / 255)];
export function metal(hex, rough, { brushed = true, worn = 0.15 } = {}) {
  return { kind: 'metal', albedo: col(hex), metal: 1, rough, tex: p => {
    const b = brushed ? noise(p[0] * 260, p[1] * 6, p[2] * 260) : noise(p[0] * 60, p[1] * 60, p[2] * 60);
    const scratch = noise(p[0] * 90 + p[1] * 40, p[1] * 90, p[2] * 90) > 0.82 ? 0.85 : 1;
    const grime = 1 - worn * fbm(p[0] * 9, p[1] * 9, p[2] * 9);
    return { k: (0.88 + 0.24 * b) * scratch * grime, r: (b - 0.5) * 0.12 };
  } };
}
export function wood(hex, { grain = 1 } = {}) {
  return { kind: 'wood', albedo: col(hex), metal: 0, rough: 0.6, tex: p => {
    const ring = Math.sin((p[0] * 14 + p[2] * 9 + fbm(p[0] * 3, p[1] * 0.7, p[2] * 3) * 6 * grain) * 6.28);
    const streak = fbm(p[0] * 40, p[1] * 2.2, p[2] * 40);
    return { k: 0.72 + 0.16 * ring + 0.32 * (streak - 0.5) + 0.1, r: 0.1 * ring };
  } };
}
export function leather(hex) {
  return { kind: 'leather', albedo: col(hex), metal: 0, rough: 0.55, tex: p => {
    const n = fbm(p[0] * 60, p[1] * 60, p[2] * 60), c = noise(p[0] * 180, p[1] * 180, p[2] * 180);
    return { k: 0.75 + 0.4 * n + 0.08 * c, r: 0.15 * (0.5 - n) };
  } };
}
// a grip of leather strips wound round (bands along the long axis y)
export function wrap(hex) {
  const l = leather(hex);
  return { ...l, tex: p => { const b = Math.abs(Math.sin((p[1] * 55 + Math.atan2(p[2], p[0]) * 0.32) * Math.PI)); const t = l.tex(p); return { k: t.k * (0.55 + 0.45 * Math.pow(b, 0.4)), r: t.r }; } };
}
export function cloth(hex) {
  return { kind: 'cloth', albedo: col(hex), metal: 0, rough: 0.85, tex: p => { const w = (Math.sin(p[0] * 600) * Math.sin(p[1] * 600) + 1) * 0.5; return { k: 0.8 + 0.25 * fbm(p[0] * 30, p[1] * 30, p[2] * 30) + 0.08 * w, r: 0 }; } };
}
export function parchment(hex = 0xd9c6a0) {
  return { albedo: col(hex), metal: 0, rough: 0.8, tex: p => { const n = fbm(p[0] * 25, p[1] * 25, p[2] * 25, 5); return { k: 0.8 + 0.35 * n - (n > 0.68 ? 0.25 : 0), r: 0 }; } };
}
export function gem(hex) { return { kind: 'gem', albedo: col(hex), metal: 0, rough: 0.05, gem: true, tex: p => ({ k: 0.7 + 0.6 * noise(p[0] * 80, p[1] * 80, p[2] * 80), r: 0 }) }; }
// glass with a liquid inside, up to `level` (model y): glossy, the liquid seen through it
export function flask(liquidHex, level, glassHex = 0x8fa3a8) {
  return { albedo: col(liquidHex), glassAlbedo: col(glassHex), metal: 0, rough: 0.04, glass: true, level, tex: () => ({ k: 1, r: 0 }) };
}
export const wax = hex => ({ albedo: col(hex), metal: 0, rough: 0.3, tex: p => ({ k: 0.85 + 0.3 * noise(p[0] * 120, p[1] * 120, p[2] * 120), r: 0 }) });

// ---------------------------------------------------------------- meshes
// a mesh is a list of triangles { p: [a, b, c], n: [na, nb, nc], m: material }
// how round round things are: 1 for the pictures; the N64 models (build_gear_models.mjs) turn it down
let DETAIL = 1;
export function setDetail(f) { DETAIL = f; }
const seg = (n, min = 4) => Math.max(min, Math.round(n * DETAIL));

export class Mesh {
  constructor() { this.tris = []; }
  tri(a, b, c, m, na, nb, nc) {
    const fn = norm(cross(sub(b, a), sub(c, a)));
    this.tris.push({ p: [a, b, c], n: [na || fn, nb || fn, nc || fn], m });
  }
  quad(a, b, c, d, m, ns) { this.tri(a, b, c, m, ns && ns[0], ns && ns[1], ns && ns[2]); this.tri(a, c, d, m, ns && ns[0], ns && ns[2], ns && ns[3]); }
  // a copy of `other` turned by R and moved by t
  put(other, R = I3, t = [0, 0, 0]) {
    for (const tr of other.tris) this.tris.push({ p: tr.p.map(p => add(apply(R, p), t)), n: tr.n.map(n => apply(R, n)), m: tr.m });
    return this;
  }
}

// turns a profile [[radius, y], ...] round the y axis (smooth, as a lathe makes it)
export function lathe(profile, segs, m, { capTop = true, capBottom = true, sx = 1, sz = 1 } = {}) {
  segs = seg(segs, 5);
  const M = new Mesh();
  const ring = (r, y, a) => [Math.cos(a) * r * sx, y, Math.sin(a) * r * sz];
  for (let i = 0; i < profile.length - 1; i++) {
    const [r0, y0] = profile[i], [r1, y1] = profile[i + 1];
    // the profile's normal in (r, y), from the neighbours for smoothness
    const nOf = k => { const a = profile[Math.max(0, k - 1)], b = profile[Math.min(profile.length - 1, k + 1)]; const dr = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dr, dy) || 1; return [dy / l, -dr / l]; };
    const n0 = nOf(i), n1 = nOf(i + 1);
    for (let s = 0; s < segs; s++) {
      const a0 = s / segs * Math.PI * 2, a1 = (s + 1) / segs * Math.PI * 2;
      const N = (n, a) => norm([Math.cos(a) * n[0] / sx, n[1], Math.sin(a) * n[0] / sz]);
      M.quad(ring(r0, y0, a0), ring(r0, y0, a1), ring(r1, y1, a1), ring(r1, y1, a0), m, [N(n0, a0), N(n0, a1), N(n1, a1), N(n1, a0)]);
    }
  }
  const cap = (r, y, up) => { if (r <= 1e-4) return; for (let s = 0; s < segs; s++) { const a0 = s / segs * Math.PI * 2, a1 = (s + 1) / segs * Math.PI * 2; const c = [0, y, 0], n = [0, up ? 1 : -1, 0]; if (up) M.tri(c, ring(r, y, a1), ring(r, y, a0), m, n, n, n); else M.tri(c, ring(r, y, a0), ring(r, y, a1), m, n, n, n); } };
  if (capBottom) cap(profile[0][0], profile[0][1], false);
  if (capTop) cap(profile[profile.length - 1][0], profile[profile.length - 1][1], true);
  return M;
}

// stacks cross-sections (closed loops of [x, z], all of the same length) along y: blades, limbs, plates.
// smooth: averaged normals round the loop; otherwise every face is flat (crisp bevels, as a ground edge)
export function loft(sections, m, { smooth = false, caps = true } = {}) {
  const M = new Mesh();
  const P = sections.map(s => s.pts.map(([x, z]) => [x, s.y, z]));
  const n = P[0].length;
  for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < n; k++) {
    const a = P[i][k], b = P[i][(k + 1) % n], c = P[i + 1][(k + 1) % n], d = P[i + 1][k];
    if (smooth) {
      const vn = (row, kk) => { const p = P[row], prev = p[(kk - 1 + n) % n], next = p[(kk + 1) % n]; const t = sub(next, prev); return norm([t[2], 0, -t[0]]); };
      M.quad(a, b, c, d, m, [vn(i, k), vn(i, (k + 1) % n), vn(i + 1, (k + 1) % n), vn(i + 1, k)]);
    } else M.quad(a, b, c, d, m);
  }
  if (caps) {
    const capOf = (ring, up) => { const c = mul(ring.reduce((s, p) => add(s, p), [0, 0, 0]), 1 / ring.length); for (let k = 0; k < n; k++) { if (up) M.tri(c, ring[k], ring[(k + 1) % n], m); else M.tri(c, ring[(k + 1) % n], ring[k], m); } };
    capOf(P[0], false); capOf(P[P.length - 1], true);
  }
  return M;
}

export function box(sx, sy, sz, m, { bevel = 0 } = {}) {
  // a bevelled box: a loft of rounded rectangles
  const b = Math.min(bevel, sx / 2 - 1e-4, sz / 2 - 1e-4, sy / 2 - 1e-4);
  const rect = (w, d) => { const x = w / 2, z = d / 2; return b > 0 ? [[x - b, -z], [x, -z + b], [x, z - b], [x - b, z], [-x + b, z], [-x, z - b], [-x, -z + b], [-x + b, -z]] : [[x, -z], [x, z], [-x, z], [-x, -z]]; };
  const S = b > 0 ? [{ y: -sy / 2, pts: rect(sx - 2 * b, sz - 2 * b) }, { y: -sy / 2 + b, pts: rect(sx, sz) }, { y: sy / 2 - b, pts: rect(sx, sz) }, { y: sy / 2, pts: rect(sx - 2 * b, sz - 2 * b) }]
                  : [{ y: -sy / 2, pts: rect(sx, sz) }, { y: sy / 2, pts: rect(sx, sz) }];
  return loft(S, m);
}
export const sphere = (r, m, segs = 18, { sy = 1 } = {}) => (segs = seg(segs, 6) & ~1, lathe(Array.from({ length: segs / 2 + 1 }, (_, i) => { const a = -Math.PI / 2 + i / (segs / 2) * Math.PI; return [Math.cos(a) * r, Math.sin(a) * r * sy]; }), segs / DETAIL, m, { capTop: false, capBottom: false }));
export function torus(R, r, m, { segs = 24, sides = 10, arc = Math.PI * 2 } = {}) {
  segs = seg(segs, 6); sides = seg(sides, 3);
  const M = new Mesh();
  const P = (u, v) => { const c = [Math.cos(u) * R, 0, Math.sin(u) * R], n = [Math.cos(u) * Math.cos(v), Math.sin(v), Math.sin(u) * Math.cos(v)]; return { p: add(c, mul(n, r)), n }; };
  for (let i = 0; i < segs; i++) for (let j = 0; j < sides; j++) {
    const u0 = i / segs * arc, u1 = (i + 1) / segs * arc, w0 = j / sides * Math.PI * 2, w1 = (j + 1) / sides * Math.PI * 2;
    const a = P(u0, w0), b = P(u1, w0), c = P(u1, w1), d = P(u0, w1);
    M.quad(a.p, d.p, c.p, b.p, m, [a.n, d.n, c.n, b.n]);
  }
  return M;
}
// a tube along a path of points (a bow's limb, a chain, a coiled whip), radius per point
export function tube(path, radius, m, sides = 10) {
  sides = seg(sides, 3);
  if (DETAIL < 1 && path.length > 8) { const step = Math.max(1, Math.round(1 / DETAIL)); path = path.filter((_, i) => i % step === 0 || i === path.length - 1); }
  const M = new Mesh();
  const frames = path.map((p, i) => {
    const t = norm(sub(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)]));
    const up = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const nx = norm(cross(up, t)), ny = cross(t, nx);
    return { p, nx, ny, r: typeof radius === 'function' ? radius(i / (path.length - 1)) : radius };
  });
  for (let i = 0; i < frames.length - 1; i++) for (let j = 0; j < sides; j++) {
    const ring = (f, a) => { const n = add(mul(f.nx, Math.cos(a)), mul(f.ny, Math.sin(a))); return { p: add(f.p, mul(n, f.r)), n }; };
    const a0 = j / sides * Math.PI * 2, a1 = (j + 1) / sides * Math.PI * 2;
    const A = ring(frames[i], a0), B = ring(frames[i], a1), C = ring(frames[i + 1], a1), D = ring(frames[i + 1], a0);
    M.quad(A.p, B.p, C.p, D.p, m, [A.n, B.n, C.n, D.n]);
  }
  return M;
}

// ---------------------------------------------------------------- the renderer
const KEY = norm([-0.55, 0.75, 0.65]), FILL = norm([0.75, 0.15, 0.55]), RIM = norm([0.35, 0.45, -0.85]);
function env(R, rough) {
  // a studio: a bright soft box up left, a lighter sky, a dark floor; blurred toward its average by roughness
  let c;
  if (R[1] >= 0) {
    c = mix([0.30, 0.31, 0.34], [0.95, 0.93, 0.9], Math.pow(R[1], 0.6));
    const box = Math.exp(-(Math.pow((R[0] + 0.45) * 2.2, 2) + Math.pow((R[1] - 0.55) * 2.6, 2)));
    c = add(c, mul([2.4, 2.3, 2.1], box));
  } else c = mix([0.30, 0.31, 0.34], [0.03, 0.03, 0.035], Math.pow(-R[1], 0.5));
  return mix(c, [0.45, 0.44, 0.43], clamp(rough * 1.3));
}

// renders the mesh turned by R into a w x h picture (the mesh fitted inside with `margin` pixels); returns RGBA bytes
export function render(mesh, w, h, { R = I3, margin = 2, ss = 4, shadow = true, fit = 'contain' } = {}) {
  const W = w * ss, H = h * ss;
  const tris = mesh.tris.map(t => ({ p: t.p.map(p => apply(R, p)), n: t.n.map(n => apply(R, n)), o: t.p, m: t.m }));
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const t of tris) for (const p of t.p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  const sc = Math.min((W - 2 * margin * ss) / (x1 - x0), (H - 2 * margin * ss) / (y1 - y0));
  const ox = W / 2 - (x0 + x1) / 2 * sc, oy = H / 2 + (y0 + y1) / 2 * sc;
  const sx = p => [ox + p[0] * sc, oy - p[1] * sc, p[2] * sc];
  const zb = new Float32Array(W * H).fill(-Infinity);
  const nb = new Float32Array(W * H * 3), pb = new Float32Array(W * H * 3), mb = new Array(W * H).fill(null);
  for (const t of tris) {
    const A = sx(t.p[0]), B = sx(t.p[1]), C = sx(t.p[2]);
    const area = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
    if (Math.abs(area) < 1e-9) continue;
    const minx = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]))), maxx = Math.min(W - 1, Math.ceil(Math.max(A[0], B[0], C[0])));
    const miny = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]))), maxy = Math.min(H - 1, Math.ceil(Math.max(A[1], B[1], C[1])));
    for (let y = miny; y <= maxy; y++) for (let x = minx; x <= maxx; x++) {
      const px = x + 0.5, py = y + 0.5;
      let w0 = ((B[0] - px) * (C[1] - py) - (B[1] - py) * (C[0] - px)) / area;
      let w1 = ((C[0] - px) * (A[1] - py) - (C[1] - py) * (A[0] - px)) / area;
      const w2 = 1 - w0 - w1;
      if (w0 < 0 || w1 < 0 || w2 < 0) continue;
      const z = w0 * A[2] + w1 * B[2] + w2 * C[2];
      const i = y * W + x;
      if (z <= zb[i]) continue;
      zb[i] = z;
      let n = norm(add(add(mul(t.n[0], w0), mul(t.n[1], w1)), mul(t.n[2], w2)));
      if (n[2] < 0) n = mul(n, -1);                        // two-sided: always facing us
      const o = add(add(mul(t.o[0], w0), mul(t.o[1], w1)), mul(t.o[2], w2));
      nb.set(n, i * 3); pb.set(o, i * 3); mb[i] = t.m;
    }
  }
  // shading, with a contact shadow from the depth around each pixel
  const out = new Float32Array(W * H * 4);
  const rAO = 3 * ss;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, m = mb[i];
    if (!m) continue;
    const N = [nb[i * 3], nb[i * 3 + 1], nb[i * 3 + 2]], p = [pb[i * 3], pb[i * 3 + 1], pb[i * 3 + 2]];
    let occ = 0, cnt = 0;
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * Math.PI * 2, xx = Math.round(x + Math.cos(a) * rAO), yy = Math.round(y + Math.sin(a) * rAO);
      if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      const d = zb[yy * W + xx] - zb[i]; cnt++;
      if (d > 0) occ += clamp(d / (rAO * 1.5));
    }
    const ao = 1 - 0.55 * (cnt ? occ / cnt : 0);
    const t = m.tex(p, N);
    let albedo = Array.isArray(t.k) ? t.k : mul(m.albedo, t.k);
    let rough = clamp(m.rough + (t.r || 0), 0.02, 1), metalness = m.metal;
    if (m.glass) {                                       // the liquid below its level, empty glass above
      if (p[1] > m.level) { albedo = m.glassAlbedo; }
    }
    const V = [0, 0, 1];
    const F0 = metalness ? albedo : [0.04, 0.04, 0.04];
    const shin = Math.max(2, 2 / Math.pow(rough, 4) - 2), normK = (shin + 8) / (8 * Math.PI);
    let c = [0, 0, 0];
    const lights = [[KEY, [1.25, 1.18, 1.05]], [FILL, [0.32, 0.36, 0.45]], [RIM, [0.7, 0.72, 0.8]]];
    for (const [L, Lc] of lights) {
      const nl = Math.max(0, dot(N, L));
      if (nl <= 0) continue;
      const H2 = norm(add(L, V)), nh = Math.max(0, dot(N, H2)), vh = Math.max(0, dot(V, H2));
      const F = F0.map(f => f + (1 - f) * Math.pow(1 - vh, 5));
      const spec = normK * Math.pow(nh, shin) * 0.35;
      const diff = mul(albedo, (1 - metalness) * nl);
      c = add(c, [ (diff[0] + F[0] * spec * nl) * Lc[0], (diff[1] + F[1] * spec * nl) * Lc[1], (diff[2] + F[2] * spec * nl) * Lc[2] ]);
    }
    // ambient from above and below, and the environment in metals and glass
    const amb = mix([0.05, 0.045, 0.04], [0.2, 0.21, 0.24], N[1] * 0.5 + 0.5);
    c = add(c, [albedo[0] * amb[0] * (1 - metalness), albedo[1] * amb[1] * (1 - metalness), albedo[2] * amb[2] * (1 - metalness)]);
    const Rf = sub(mul(N, 2 * dot(N, V)), V);
    const fres = Math.pow(1 - Math.max(0, dot(N, V)), 5);
    const E = env(Rf, rough);
    if (metalness) c = add(c, [E[0] * albedo[0], E[1] * albedo[1], E[2] * albedo[2]].map(v => v * 0.75));
    else if (m.glass || m.gem) c = add(c, mul(E, 0.08 + 0.6 * fres));
    else c = add(c, mul(E, 0.04 * (1 - rough) + 0.12 * fres * (1 - rough)));
    if (m.gem) c = add(c, mul(albedo, 0.35 + 0.4 * Math.pow(Math.max(0, N[2]), 3)));   // light inside the stone
    if (m.glass && p[1] <= m.level) c = add(c, mul(albedo, 0.25));                      // the liquid glows a little
    c = mul(c, ao);
    // a soft rim of light on the silhouette, as items in a dark inventory have
    c = add(c, mul([0.55, 0.5, 0.45], Math.pow(1 - Math.abs(N[2]), 3) * 0.25));
    out.set([c[0], c[1], c[2], 1], i * 4);
  }
  // down-sample (box filter), tone map, sRGB
  const px = new Uint8Array(w * h * 4);
  const tone = v => Math.pow(clamp(v / (1 + v * 0.55) * 1.25), 1 / 2.2);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let yy = 0; yy < ss; yy++) for (let xx = 0; xx < ss; xx++) { const i = ((y * ss + yy) * W + x * ss + xx) * 4; r += out[i] * out[i + 3]; g += out[i + 1] * out[i + 3]; b += out[i + 2] * out[i + 3]; a += out[i + 3]; }
    const o = (y * w + x) * 4;
    if (a > 0) { px[o] = Math.round(tone(r / a) * 255); px[o + 1] = Math.round(tone(g / a) * 255); px[o + 2] = Math.round(tone(b / a) * 255); }
    px[o + 3] = Math.round(a / (ss * ss) * 255);
  }
  if (shadow) {                                          // a faint drop shadow down-right, under the item
    const sh = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x - 2 + dx, yy = y - 2 + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h) { s += px[(yy * w + xx) * 4 + 3]; n++; } }
      sh[y * w + x] = n ? s / n * 0.55 : 0;
    }
    for (let i = 0; i < w * h; i++) {
      const a = px[i * 4 + 3] / 255, s = sh[i] / 255 * (1 - a);
      const na = a + s;
      if (na > 0) { for (let c = 0; c < 3; c++) px[i * 4 + c] = Math.round(px[i * 4 + c] * a / na); px[i * 4 + 3] = Math.round(na * 255); }
    }
  }
  return px;
}

// ---------------------------------------------------------------- PNG
const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = buf => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export function writePNG(file, w, h, rgba) {
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1); }
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
