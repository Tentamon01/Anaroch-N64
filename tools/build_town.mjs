// Builds the town of Stormreach for the N64 from the ORIGINAL game's own map (tools/export_town.mts runs its generator):
//   assets/town.glb      the town as vertex-coloured chunks (light baked in)
//   src/area_town.h      collision grid, lights, the spawn point and the gate
// 1 tile = 1 metre. The origin is the middle of the map: world x = tile x - W/2, world z = tile y - H/2.
//
// usage: node tools/build_town.mjs [zone]       (default stormreach)
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { f3dMaterial } from './glb.mjs';
import { makeScene, mix, mul, hex, hexStr, hash, fbm } from './meshlib.mjs';

const zone = process.argv[2] || 'stormreach';
const jsonFile = `out/town_${zone}.json`;
if (!fs.existsSync(jsonFile)) {
  execFileSync('node', ['G:/GitHub/Anaroch_Engine/node_modules/tsx/dist/cli.mjs', 'tools/export_town.mts', zone], { stdio: 'inherit' });
}
const M = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
const { W, H, terrain, blocked, owner } = M;
const S = makeScene(W, H, 8);
const wx = tx => tx - W / 2, wz = ty => ty - H / 2;
const T = { GRASS: 0, PATH: 1, WATER: 2, TREE: 3, ROCK: 4, PLAZA: 5, BRIDGE: 6, FLOWER: 7, SAND: 8, WALL: 9, DOOR: 10, GATE: 14, FEATURE: 15 };
const tileAt = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? T.ROCK : terrain[y * W + x];

// ---------- palette (stone keep on a highland, at night) ----------
const GRASS_A = hex(0x3f4a3a), GRASS_B = hex(0x58614a), STONE_DARK = hex(0x55524e), STONE = hex(0x77736c), STONE_PALE = hex(0x9a958a);
const IRON = hex(0x2c2a2e), BARK = hex(0x3b3129), WOOD = hex(0x4a3626), DOOR_WOOD = hex(0x2a1e16), PINE = hex(0x2c4430), GLOW = hex(0xffcf70);

function groundColor(t, x, y) {
  const n = fbm(x * 0.23, y * 0.23);
  switch (t) {
    case T.GRASS: case T.FLOWER: return mix(GRASS_A, GRASS_B, n);
    case T.PATH: case T.GATE: return mix(hex(0x6a6258), hex(0x7d7568), hash(x, y) * 0.9);
    case T.PLAZA: return mix(hex(0x7f7a72), hex(0x96918a), hash(x * 3, y * 7));
    case T.SAND: return mix(hex(0x8a7d5c), hex(0x9c9068), n);
    case T.WATER: return mix(hex(0x1b2f45), hex(0x27415c), n);
    case T.ROCK: return hex(0x4a4a4c);
    case T.TREE: return mix(GRASS_A, hex(0x2a392a), 0.6);
    default: return mix(hex(0x5b5851), hex(0x6a665e), hash(x, y));      // under walls, doors, the keep
  }
}

// ---------- ground: a quad per tile, textured by its kind; the corners share colour and height so it still blends ----------
const CH = 8;
const GROUND_MAT = t => t === T.GRASS || t === T.FLOWER || t === T.TREE ? 'grass' : t === T.PATH || t === T.GATE ? 'dirt' : t === T.SAND ? 'sand'
  : t === T.WATER ? 'water' : t === T.ROCK ? 'rock' : 'cobble';
const corner = (vx, vy) => {
  let c = [0, 0, 0], water = 0, solid = 0, cnt = 0;
  for (const [dx, dy] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
    const tx = vx + dx, ty = vy + dy;
    if (tx < 0 || ty < 0 || tx >= W || ty >= H) continue;
    const t = tileAt(tx, ty), col = groundColor(t, tx, ty);
    c = c.map((v, k) => v + col[k]); cnt++;
    if (t === T.WATER) water++;
    if (t === T.WALL || t === T.ROCK) solid++;
  }
  c = c.map(v => v / Math.max(1, cnt));
  c = mul(c, 1 - 0.3 * solid / 4);
  return { p: [wx(vx), -0.32 * water / 4 + (fbm(vx * 0.7, vy * 0.7) - 0.5) * 0.05, wz(vy)], c };
};
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const q = [corner(x, y), corner(x, y + 1), corner(x + 1, y + 1), corner(x + 1, y)];
  S.state.mat = GROUND_MAT(tileAt(x, y));
  S.poly(S.chunkAt(wx(x) + 0.5, wz(y) + 0.5), q.map(v => v.p), q.map(v => v.c), [0, 1, 0], true);
}

S.state.mat = 'stonewall';
// ---------- the wall round the keep (stone tiles that belong to no house), in runs cut at chunk borders ----------
const isWall = (x, y) => tileAt(x, y) === T.WALL && owner[y * W + x] < 0;
const used = new Uint8Array(W * H);
let wallBoxes = 0;
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  if (!isWall(x, y) || used[y * W + x]) continue;
  let len = 1, horiz = true;
  while (x + len < W && isWall(x + len, y) && !used[y * W + x + len] && (x + len) % CH !== 0) len++;
  if (len === 1) { horiz = false; while (y + len < H && isWall(x, y + len) && !used[(y + len) * W + x] && (y + len) % CH !== 0) len++; }
  for (let k = 0; k < len; k++) used[(horiz ? y : y + k) * W + (horiz ? x + k : x)] = 1;
  const cx = wx(x) + (horiz ? len / 2 : 0.5), cz = wz(y) + (horiz ? 0.5 : len / 2);
  const tone = mix(STONE_DARK, STONE, 0.3 + hash(x, y) * 0.4);
  S.box(cx, 0, cz, horiz ? len : 1, 2.8, horiz ? 1 : len, tone, { top: STONE_PALE });
  wallBoxes++;
}
// a taller pilaster every 4 tiles along the wall, so it does not read as one flat slab
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  if (isWall(x, y) && (x % 4 === 0 && y % 4 === 0)) S.box(wx(x) + 0.5, 0, wz(y) + 0.5, 1.4, 3.3, 1.4, STONE, { top: STONE_PALE });
}

S.state.mat = 'rock';
// ---------- cliffs and boulders (rock tiles; the ones at the edge of the map are tall) ----------
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  if (tileAt(x, y) !== T.ROCK) continue;
  const edge = Math.min(x, y, W - 1 - x, H - 1 - y) < 3;
  const h = edge ? 2.0 + hash(x, y) * 1.8 : 0.45 + hash(x, y) * 0.7;
  const s = 0.95 + hash(y, x) * 0.5;
  const tone = mix(hex(0x484849), hex(0x6b6a66), hash(x * 5, y * 3));
  S.box(wx(x) + 0.5, 0, wz(y) + 0.5, s, h, s, tone, { ry: hash(x, y * 2) * 3, top: mix(tone, STONE_PALE, 0.25) });
}

// ---------- trees: pines ----------
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  if (tileAt(x, y) !== T.TREE) continue;
  const cx = wx(x) + 0.5, cz = wz(y) + 0.5, k = 0.9 + hash(x, y) * 0.5, g = mix(PINE, hex(0x3b5a3a), hash(y, x));
  S.state.mat = 'bark'; S.prism(cx, 0, cz, 0.2 * k, 0.13 * k, 1.3 * k, 6, BARK, { cap: false });
  S.state.mat = 'pine';                                    // three crossed cards of a fir's outline (tools/build_leaves.py)
  for (let q = 0; q < 3; q++) {
    const a = hash(x * 3, y * 5) * Math.PI + q * Math.PI / 3, dx = Math.cos(a) * 1.35 * k, dz = Math.sin(a) * 1.35 * k;
    S.card([cx - dx, 0.5 * k, cz - dz], [cx + dx, 0.5 * k, cz + dz], [cx + dx, 4.4 * k, cz + dz], [cx - dx, 4.4 * k, cz - dz], mul(g, 1.75), [-Math.sin(a) * 0.5, 0.8, Math.cos(a) * 0.5]);
  }
  S.state.mat = 'leaves';                                  // its boughs, seen from above
  for (const [sz, y, da, br] of [[2.2, 1.8, 0, 1.6], [1.4, 3.0, 0.8, 1.8]]) {
    const a = hash(y * 7, x) * Math.PI + da, r = sz * k / Math.SQRT2, P = q => [cx + Math.cos(a + q * Math.PI / 2) * r, y * k, cz + Math.sin(a + q * Math.PI / 2) * r];
    S.card(P(0), P(1), P(2), P(3), mul(g, br), [0, 1, 0]);
  }
}

// ---------- the houses ----------
const FACE = { s: [0, 1], n: [0, -1], e: [1, 0], w: [-1, 0] };
for (const b of M.buildings) {
  const x0 = wx(b.x), z0 = wz(b.y), x1 = x0 + b.w, z1 = z0 + b.h, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const wall = mul(hexStr(b.wall), 1.1), roof = hexStr(b.roof);
  const hW = 2.9 + hash(b.seed, 1) * 0.7, fv = FACE[b.face];
  S.state.mat = 'stonewall'; S.box(cx, 0, cz, b.w + 0.25, 0.32, b.h + 0.25, STONE_DARK, { top: STONE });             // plinth
  S.state.mat = 'plaster';
  S.box(cx, 0.3, cz, b.w, hW - 0.3, b.h, wall, { top: mul(wall, 0.8) });                  // walls

  // roof: gabled along the longer side, with eaves
  const m = S.chunkAt(cx, cz), alongX = b.w >= b.h;
  const hx = b.w / 2 + 0.35, hz = b.h / 2 + 0.35, yE = hW + 0.05, rise = 0.9 + Math.min(b.w, b.h) * 0.3, yR = yE + rise;
  const eaveC = mul(roof, 0.85), ridgeC = mul(roof, 1.25);
  S.state.mat = 'roof';
  if (alongX) {
    S.poly(m, [[cx - hx, yE, cz - hz], [cx + hx, yE, cz - hz], [cx + hx, yR, cz], [cx - hx, yR, cz]], [eaveC, eaveC, ridgeC, ridgeC], [0, 1, -1]);
    S.poly(m, [[cx - hx, yE, cz + hz], [cx + hx, yE, cz + hz], [cx + hx, yR, cz], [cx - hx, yR, cz]], [eaveC, eaveC, ridgeC, ridgeC], [0, 1, 1]);
    const ya = yE + rise * (b.h / 2) / hz;
    S.state.mat = 'plaster';
    for (const sx of [-1, 1]) S.poly(m, [[cx + sx * b.w / 2, hW, cz - b.h / 2], [cx + sx * b.w / 2, hW, cz + b.h / 2], [cx + sx * b.w / 2, ya, cz]], [mul(wall, 0.9), mul(wall, 0.9), wall], [sx, 0, 0]);
  } else {
    S.poly(m, [[cx - hx, yE, cz - hz], [cx - hx, yE, cz + hz], [cx, yR, cz + hz], [cx, yR, cz - hz]], [eaveC, eaveC, ridgeC, ridgeC], [-1, 1, 0]);
    S.poly(m, [[cx + hx, yE, cz - hz], [cx + hx, yE, cz + hz], [cx, yR, cz + hz], [cx, yR, cz - hz]], [eaveC, eaveC, ridgeC, ridgeC], [1, 1, 0]);
    const ya = yE + rise * (b.w / 2) / hx;
    S.state.mat = 'plaster';
    for (const sz of [-1, 1]) S.poly(m, [[cx - b.w / 2, hW, cz + sz * b.h / 2], [cx + b.w / 2, hW, cz + sz * b.h / 2], [cx, ya, cz + sz * b.h / 2]], [mul(wall, 0.9), mul(wall, 0.9), wall], [0, 0, sz]);
  }
  if (hash(b.seed, 2) < 0.7) {                                                            // a chimney
    const ox = alongX ? (hash(b.seed, 3) - 0.5) * b.w * 0.5 : 0, oz = alongX ? 0 : (hash(b.seed, 3) - 0.5) * b.h * 0.5;
    S.state.mat = 'stonewall'; S.box(cx + ox, yR - 0.4, cz + oz, 0.6, 1.2, 0.6, STONE_DARK, { top: IRON });
  }

  // a point on the front/side faces: tangent offset t (m, along the face), height y, pushed out by d
  const faceOf = (f) => {
    const [fx, fz] = FACE[f];
    const px = (t, y, d = 0.03) => fx !== 0 ? [fx > 0 ? x1 + d : x0 - d, y, cz + t] : [cx + t, y, fz > 0 ? z1 + d : z0 - d];
    return { px, out: [fx, 0, fz], len: fx !== 0 ? b.h : b.w };
  };
  const front = faceOf(b.face);
  const doorOff = fv[0] !== 0 ? (wz(b.doorY) + 0.5) - cz : (wx(b.doorX) + 0.5) - cx;
  const quad = (F, t0, t1, y0, y1, col, d) => S.poly(m, [F.px(t0, y0, d), F.px(t1, y0, d), F.px(t1, y1, d), F.px(t0, y1, d)], col, F.out);

  S.state.mat = 'stonewall'; quad(front, doorOff - 0.75, doorOff + 0.75, 0.3, 2.65, STONE_PALE, 0.02);               // door frame
  S.state.mat = 'planks'; quad(front, doorOff - 0.55, doorOff + 0.55, 0.3, 2.45, DOOR_WOOD, 0.04);                // door
  S.state.mat = 'plain';
  for (const f of ['n', 's', 'e', 'w']) {                                                 // windows
    const F = faceOf(f);
    for (let t = -F.len / 2 + 1.2; t < F.len / 2 - 0.6; t += 2.3) {
      if (f === b.face && Math.abs(t - doorOff) < 1.5) continue;
      quad(F, t - 0.55, t + 0.55, 1.35, 2.55, IRON, 0.02);
      if (hash(b.seed + Math.round(t * 10), f.charCodeAt(0)) < 0.8) {
        S.state.emit = true;
        quad(F, t - 0.4, t + 0.4, 1.5, 2.4, mul(GLOW, 0.8 + hash(Math.round(t * 7), b.seed) * 0.3), 0.04);
        S.state.emit = false;
      }
    }
  }
  if (b.id === 'tavern') {                                                                // the lantern of The Storm Lantern
    const p = front.px(doorOff, 2.9, 0.5);
    S.box(p[0], p[1] - 0.2, p[2], 0.3, 0.45, 0.3, IRON, { ao: 0.9 });
    S.state.emit = true; S.box(p[0], p[1] - 0.15, p[2], 0.22, 0.35, 0.22, GLOW, { ao: 1 }); S.state.emit = false;
    S.lights.push([p[0], 2.4, p[2]]);
  }
}

S.state.mat = 'plain';
// ---------- props: torches, crates, barrels ----------
for (const p of M.props) {
  const x = wx(p.x) + 0.5, z = wz(p.y) + 0.5;
  if (p.type === 'torch') {
    S.prism(x, 0, z, 0.1, 0.07, 1.6, 6, IRON, { ao: 0.9 });
    S.prism(x, 1.55, z, 0.2, 0.24, 0.2, 8, IRON, { ao: 1.3 });
    S.state.emit = true;
    S.prism(x, 1.72, z, 0.24, 0.0, 0.6, 5, hex(0xffb040), { ao: 1.5, cap: false });
    S.prism(x + 0.04, 1.72, z - 0.03, 0.14, 0.0, 0.85, 4, hex(0xffe080), { ao: 1.3, cap: false });
    S.state.emit = false;
    S.lights.push([x, 2.0, z]);
  } else if (p.type === 'crate') {
    S.state.mat = 'planks'; S.box(x, 0, z, 0.8, 0.8, 0.8, WOOD, { ry: hash(p.x, p.y) * 1.5 }); S.state.mat = 'plain';
  } else if (p.type === 'barrel') {
    S.state.mat = 'planks'; S.prism(x, 0, z, 0.38, 0.33, 0.95, 8, WOOD, { ao: 0.7 }); S.state.mat = 'plain';
  }
}

// ---------- the storm keep: a stone platform with an iron spire the lightning is drawn to ----------
{
  const lm = M.landmarks.find(l => l.id === 'stormkeep');
  if (lm) {
    const cx = wx(lm.x) + lm.w / 2, cz = wz(lm.y) + lm.h / 2;
    S.state.mat = 'stonewall'; S.box(cx, 0, cz, lm.w, 0.35, lm.h, STONE_DARK, { top: STONE });
    S.box(cx, 0.35, cz, lm.w - 1.2, 0.3, lm.h - 1.2, STONE, { top: STONE_PALE });
    // its bell tower: a stone shaft, an open belfry (four pillars, a roof), the Storm Bell hung in it by its headstock, the
    // axle's ends resting on two timbers; the lightning rod on the roof's point
    const BRONZE = hex(0x8a6a34), half = 0.97;
    S.box(cx, 0.65, cz, 2.6, 0.5, 2.6, STONE_DARK, { top: STONE });
    S.box(cx, 1.15, cz, 2.4, 7.9, 2.4, STONE, { top: STONE_PALE });
    S.box(cx, 9.05, cz, 2.7, 0.25, 2.7, STONE_DARK, { top: STONE_PALE });                 // the belfry's floor
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) S.box(cx + sx * half, 9.3, cz + sz * half, 0.45, 2.6, 0.45, STONE, { top: STONE_PALE });
    S.box(cx, 11.9, cz, 2.8, 0.3, 2.8, STONE_DARK, { top: STONE });                       // its cornice
    S.state.mat = 'planks'; for (const sz of [-1, 1]) S.box(cx, 11.15, cz + sz * half, 1.6, 0.25, 0.3, WOOD);   // the bearing timbers
    S.box(cx, 11.4, cz, 0.55, 0.3, 2.0, WOOD);                                            // the headstock, across them
    S.state.mat = 'plain';
    for (const sz of [-1, 1]) S.box(cx, 11.0, cz + sz * 0.22, 0.6, 0.45, 0.05, IRON);     // its straps
    S.prism(cx, 9.75, cz, 0.7, 0.42, 0.9, 12, BRONZE, { ao: 0.7 });                       // the bell: its waist and lip
    S.prism(cx, 10.65, cz, 0.42, 0.24, 0.4, 12, BRONZE, { ao: 0.7 });                     // its shoulder and crown
    S.prism(cx, 9.65, cz, 0.76, 0.7, 0.1, 12, BRONZE, { ao: 0.8, cap: false });
    S.state.mat = 'stonewall'; S.prism(cx, 12.2, cz, 2.0, 0.06, 2.3, 4, hex(0x4a4448), { ao: 0.6 });
    S.state.mat = 'plain'; S.prism(cx, 14.5, cz, 0.06, 0.03, 1.7, 4, IRON, { ao: 1, cap: false });
    S.state.mat = 'stonewall'; for (let k = 0; k < 4; k++) S.box(cx + (k < 2 ? -1 : 1) * (lm.w / 2 - 0.4), 0.35, cz + (k % 2 ? -1 : 1) * (lm.h / 2 - 0.4), 0.5, 1.1, 0.5, STONE_DARK, { top: STONE_PALE });
    S.state.emit = true; S.box(cx, 16.2, cz, 0.18, 0.3, 0.18, hex(0xcfe6ff), { ao: 1 }); S.state.emit = false;
  }
}

// ---------- the gate to the fields: two posts and a lintel on the west edge ----------
const gate = M.gates.find(g => String(g.map).startsWith('field:'));
const gy0 = gate.y - 1, gy1 = gate.y + 2;                 // the gate is three tiles tall (the tiles of type GATE)
{
  const gx = wx(gate.x) + 0.5;
  S.state.mat = 'stonewall'; for (const z of [wz(gy0) - 0.2, wz(gy1) + 0.2]) S.box(gx, 0, z, 0.8, 3.6, 0.8, STONE, { top: STONE_PALE });
  S.box(gx, 3.2, (wz(gy0) + wz(gy1)) / 2, 0.6, 0.45, wz(gy1) - wz(gy0) + 1.2, STONE_DARK, { top: STONE });
}

// ---------- write ----------
const res = S.writeTextured('assets/town.glb', 'tile', 'town');
console.log(`${zone}: ${W}x${H} tiles, ${M.buildings.length} houses, ${wallBoxes} wall boxes, ${S.lights.length} lights`);
console.log(`assets/town.glb: ${res.chunks} chunks, ${res.tris} triangles, ${res.verts} vertices`);

const start = [wx(M.spawn.x) + 0.5, wz(M.spawn.y) + 0.5];
const gateRect = [wx(0), wz(gy0), wx(gate.x) + 1.4, wz(gy1)];        // x0 z0 x1 z1: walking in here leaves for the fields
const arrive = [wx(gate.arrive.x) + 0.5, wz(gate.y) + 0.5];
let h = '// Generated by tools/build_town.mjs. Do not edit.\n#pragma once\n#include <stdint.h>\n\n';
h += `#define TN_W ${W}\n#define TN_H ${H}\n\n`;
h += 'static const uint8_t tn_grid[TN_W * TN_H] = {\n';
for (let y = 0; y < H; y++) h += '  ' + blocked.slice(y * W, y * W + W).map(v => (v ? 1 : 0)).join(',') + ',\n';
h += '};\n\n';
h += `#define TN_LIGHTS ${S.lights.length}\nstatic const float tn_lights[TN_LIGHTS][3] = {\n${S.lights.map(l => `  {${l.map(v => v.toFixed(2) + 'f').join(', ')}},`).join('\n')}\n};\n\n`;
h += `static const float tn_start[2] = {${start.map(v => v.toFixed(2) + 'f').join(', ')}};\n`;
h += `static const float tn_gate[4] = {${gateRect.map(v => v.toFixed(2) + 'f').join(', ')}};      // x0 z0 x1 z1\n`;
h += `static const float tn_arrive[2] = {${arrive.map(v => v.toFixed(2) + 'f').join(', ')}};      // where you stand when you come back from the fields\n`;
fs.writeFileSync('src/area_town.h', h);
console.log('wrote src/area_town.h; start', start.map(v => v.toFixed(1)).join(','), 'gate', gateRect.map(v => v.toFixed(1)).join(','), 'arrive', arrive.map(v => v.toFixed(1)).join(','));
