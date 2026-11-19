// Paints the pictures of every piece of gear (each weapon family and armor slot in each of the 8 tiers), the potion and the
// two scrolls: detailed models made here from primitives, rendered by tools/iconlib.mjs with lighting and materials.
// Each picture is the piece's size in the bag (w x h cells, 32 px a cell). Writes assets/icons/i<id>.png and src/icons_list.h.
// Ids match src/icons.c: family * 8 + tier, then 48 armor pictures (slot - 1) * 8 + tier, then potion, portal, identify.
//
// usage: node tools/build_icons.mjs [--only <id,...>] [--sheet]   (--sheet also writes out/icons_sheet.png to look at)
import fs from 'node:fs';
import { Mesh, lathe, loft, box, sphere, torus, tube, render, writePNG, rotX, rotY, rotZ, mmul, metal, wood, leather, wrap, cloth, parchment, gem, flask, wax, col, norm } from './iconlib.mjs';

const CELL = 32;
export const FAMILIES = ['dagger', 'sword', 'axe', 'mace', 'flail', 'hammer', 'spear', 'whip', 'bow'];
const GRID = { dagger: [1, 2], sword: [1, 3], axe: [2, 3], mace: [1, 3], flail: [2, 3], hammer: [2, 3], spear: [1, 4], whip: [2, 2], bow: [2, 3] };
export const SLOTS = ['head', 'chest', 'legs', 'shield', 'ring', 'amulet'];
const SLOT_GRID = { head: [2, 2], chest: [2, 3], legs: [2, 2], shield: [2, 3], ring: [1, 1], amulet: [1, 1] };
export const TIERS = ['Wooden', 'Copper', 'Bronze', 'Iron', 'Steel', 'Mithril', 'Adamant', 'Runite'];

// the metal of each tier, its trim (guards, rims, pommels), and the stone set in its jewelry
const TIER_METAL = [
  null,
  metal(0xd2895c, 0.32, { worn: 0.3 }), metal(0xb98a42, 0.36, { worn: 0.25 }), metal(0x7c7d82, 0.5, { worn: 0.35 }),
  metal(0xd3d6db, 0.2, { worn: 0.1 }), metal(0xc9dcf2, 0.14, { worn: 0.05 }), metal(0x5f9e7f, 0.24, { worn: 0.12 }), metal(0x5aa6d6, 0.18, { worn: 0.08 }),
];
const GOLD = metal(0xe2b552, 0.25, { worn: 0.1 }), IRON = metal(0x6d6e72, 0.5, { worn: 0.4 }), DARKSTEEL = metal(0x4c5056, 0.3);
const TIER_TRIM = [IRON, TIER_METAL[1], TIER_METAL[2], IRON, GOLD, GOLD, DARKSTEEL, GOLD];
const TIER_GEM = [0xc9862f, 0xe0a33a, 0xa86b2a, 0x2b2b33, 0x2f5fd6, 0xeef4ff, 0x2fbf62, 0xd62f3c].map(gem);
const WOOD = wood(0x8a5a32), DARKWOOD = wood(0x4e3220), ASH = wood(0xb08a5c);
const LEATHER = leather(0x6b4426), DARK_LEATHER = leather(0x3b2618), GRIP = wrap(0x4a2e1a), GRIP_RED = wrap(0x5c1e1a);
const blade = t => t === 0 ? ASH : TIER_METAL[t];
const head = t => t === 0 ? DARKWOOD : TIER_METAL[t];

// ---------------------------------------------------------------- shapes
// a flat plate in the x-y plane (an axe head, a flange), thick in the middle, sharp at its rim
function plate(poly, thick, m, edge = 0.25) {
  const M = new Mesh();
  const c = poly.reduce((s, p) => [s[0] + p[0] / poly.length, s[1] + p[1] / poly.length], [0, 0]);
  for (const side of [1, -1]) for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const A = [a[0], a[1], side * thick * edge], B = [b[0], b[1], side * thick * edge], C = [c[0], c[1], side * thick];
    if (side > 0) M.tri(A, B, C, m); else M.tri(B, A, C, m);
  }
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    M.quad([a[0], a[1], thick * edge], [a[0], a[1], -thick * edge], [b[0], b[1], -thick * edge], [b[0], b[1], thick * edge], m);
  }
  return M;
}
// a blade with a central ridge and bevelled edges, from y0 to its point at y1
function bladeLoft(y0, y1, w0, wMid, t, m, { tipStart = 0.82, fuller = true } = {}) {
  const S = [];
  const N = 12;
  for (let i = 0; i <= N; i++) {
    const k = i / N, y = y0 + (y1 - y0) * k;
    let w = k < tipStart ? w0 + (wMid - w0) * (k / tipStart) : wMid * (1 - (k - tipStart) / (1 - tipStart));
    w = Math.max(w, 0.0008);
    const tt = Math.max(t * (w / Math.max(w0, wMid)), 0.0006);
    const f = fuller && k < 0.6 ? 0.55 : 0.9;
    S.push({ y, pts: [[w, 0], [w * 0.62, tt * f], [0, tt], [-w * 0.62, tt * f], [-w, 0], [-w * 0.62, -tt * f], [0, -tt], [w * 0.62, -tt * f]] });
  }
  return loft(S, m);
}
const cyl = (r, y0, y1, m, segs = 16) => lathe([[r, y0], [r, y1]], segs, m);
const at = (M, x, y, z, R) => new Mesh().put(M, R, [x, y, z]);

function swordLike(t, len, width, guardW, gripLen, { curve = false } = {}) {
  const M = new Mesh();
  M.put(bladeLoft(0, len, width, width * 0.85, width * 0.22, blade(t)));
  const trim = TIER_TRIM[t];
  M.put(box(guardW, 0.022, 0.034, trim, { bevel: 0.007 }), undefined, [0, -0.008, 0]);
  M.put(sphere(0.012, trim, 12), undefined, [guardW / 2, -0.008, 0]); M.put(sphere(0.012, trim, 12), undefined, [-guardW / 2, -0.008, 0]);
  M.put(lathe([[0.014, -gripLen], [0.016, -gripLen * 0.5], [0.014, -0.02]], 16, t >= 4 ? GRIP_RED : GRIP));
  M.put(lathe([[0.0, -gripLen - 0.045], [0.018, -gripLen - 0.04], [0.024, -gripLen - 0.025], [0.016, -gripLen - 0.008], [0.012, -gripLen]], 16, trim));
  if (t >= 5) M.put(sphere(0.009, TIER_GEM[t], 10), undefined, [0, -0.008, 0.018]);
  return M;
}
export const BUILD = {
  dagger: t => swordLike(t, 0.3, 0.024, 0.11, 0.1),
  sword: t => swordLike(t, 0.82, 0.03, 0.2, 0.17),
  axe(t) {
    const M = new Mesh();
    M.put(lathe([[0.017, -0.5], [0.02, -0.46], [0.018, 0], [0.016, 0.42], [0.019, 0.45]], 14, t === 0 ? DARKWOOD : WOOD));
    M.put(lathe([[0.019, -0.5], [0.021, -0.42]], 14, GRIP));
    const bit = [[0.02, 0.42], [0.08, 0.4], [0.17, 0.47], [0.22, 0.38], [0.23, 0.25], [0.2, 0.15], [0.14, 0.2], [0.08, 0.25], [0.02, 0.26]];
    M.put(plate(bit, 0.022, head(t), 0.15));
    M.put(plate([[-0.02, 0.4], [-0.07, 0.36], [-0.07, 0.3], [-0.02, 0.27]], 0.024, head(t), 0.6));
    M.put(box(0.05, 0.17, 0.05, TIER_TRIM[t], { bevel: 0.008 }), undefined, [0, 0.335, 0]);
    return M;
  },
  mace(t) {
    const M = new Mesh();
    M.put(lathe([[0.016, -0.42], [0.017, 0], [0.015, 0.3]], 14, t === 0 ? DARKWOOD : DARKSTEEL));
    M.put(lathe([[0.019, -0.42], [0.019, -0.26]], 14, GRIP));
    M.put(sphere(0.022, TIER_TRIM[t], 12), undefined, [0, -0.44, 0]);
    M.put(lathe([[0.02, 0.27], [0.045, 0.3], [0.05, 0.36], [0.04, 0.42], [0.0, 0.45]], 16, head(t)));
    for (let k = 0; k < 7; k++) M.put(plate([[0.0, 0.29], [0.05, 0.31], [0.085, 0.37], [0.05, 0.43], [0.0, 0.44]], 0.008, head(t), 0.5), rotY(k / 7 * Math.PI * 2));
    return M;
  },
  flail(t) {
    const M = new Mesh();
    M.put(lathe([[0.018, -0.45], [0.02, -0.1], [0.017, 0.0]], 14, t === 0 ? DARKWOOD : WOOD));
    M.put(lathe([[0.021, -0.45], [0.021, -0.25]], 14, GRIP));
    M.put(cyl(0.022, -0.02, 0.02, TIER_TRIM[t]));
    // the chain to the ball, links turned alternately
    const pts = Array.from({ length: 5 }, (_, i) => [0.015 + i * 0.02, 0.03 + i * 0.028, 0]);
    pts.forEach((p, i) => M.put(torus(0.012, 0.0035, IRON, { segs: 12, sides: 6 }), mmul(rotZ(Math.atan2(0.03, 0.022) + Math.PI / 2), i % 2 ? rotY(Math.PI / 2) : rotX(Math.PI / 2)), p));
    const c = [0.17, 0.25, 0];
    M.put(sphere(0.075, head(t), 18), undefined, c);
    for (let k = 0; k < 14; k++) {
      const u = (k + 0.5) / 14, a = Math.acos(1 - 2 * u), b = k * 2.4;
      const d = norm([Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)]);
      const R = mmul(rotY(-b), rotZ(-Math.acos(d[1]) * Math.sign(1)));
      const spike = lathe([[0.012, 0], [0.0, 0.035]], 6, TIER_TRIM[t]);
      M.put(spike, R, [c[0] + d[0] * 0.07, c[1] + d[1] * 0.07, c[2] + d[2] * 0.07]);
    }
    return M;
  },
  hammer(t) {
    const M = new Mesh();
    M.put(lathe([[0.019, -0.5], [0.021, 0], [0.018, 0.36]], 14, t === 0 ? DARKWOOD : WOOD));
    M.put(lathe([[0.022, -0.5], [0.022, -0.32]], 14, GRIP));
    M.put(box(0.25, 0.12, 0.12, head(t), { bevel: 0.015 }), undefined, [0, 0.36, 0]);
    M.put(box(0.05, 0.14, 0.14, TIER_TRIM[t], { bevel: 0.01 }), undefined, [0.13, 0.36, 0]);
    M.put(box(0.05, 0.14, 0.14, TIER_TRIM[t], { bevel: 0.01 }), undefined, [-0.13, 0.36, 0]);
    return M;
  },
  spear(t) {
    const M = new Mesh();
    M.put(lathe([[0.013, -1.2], [0.015, -0.6], [0.014, 0.0]], 12, t === 0 ? DARKWOOD : ASH));
    M.put(lathe([[0.016, -0.55], [0.016, -0.35]], 12, GRIP));
    M.put(lathe([[0.016, -1.22], [0.012, -1.26], [0, -1.27]], 12, TIER_TRIM[t]));
    M.put(lathe([[0.016, -0.02], [0.019, 0.04], [0.013, 0.07]], 12, TIER_TRIM[t]));
    M.put(bladeLoft(0.06, 0.34, 0.012, 0.042, 0.009, head(t), { tipStart: 0.35, fuller: false }));
    return M;
  },
  whip(t) {
    const M = new Mesh();
    M.put(lathe([[0.016, -0.3], [0.018, -0.12], [0.014, -0.05]], 14, GRIP));
    M.put(lathe([[0.02, -0.33], [0.024, -0.31], [0.018, -0.29]], 14, TIER_TRIM[t]));
    // the lash coiled in loops beside the handle
    const pts = [];
    for (let i = 0; i <= 160; i++) { const k = i / 160, a = k * Math.PI * 2 * 3.2; const r = 0.13 - 0.03 * k; pts.push([0.04 + Math.cos(a) * r + 0.06, -0.05 + Math.sin(a) * r * 0.9 + 0.15, (k - 0.5) * 0.08 + Math.sin(a) * 0.02]); }
    pts.unshift([0, -0.05, 0]);
    M.put(tube(pts, k => 0.011 * (1 - k * 0.7), t === 0 ? LEATHER : DARK_LEATHER, 8));
    M.put(sphere(0.012, TIER_TRIM[t], 8), undefined, pts[pts.length - 1]);
    return M;
  },
  bow(t) {
    const M = new Mesh();
    const limb = (s) => { const P = []; for (let i = 0; i <= 30; i++) { const k = i / 30, y = k * 0.55 * s; const x = -0.12 * Math.sin(k * Math.PI * 0.75) + 0.05 * Math.pow(k, 3); P.push([x, y, 0]); } return P; };
    const up = limb(1), dn = limb(-1);
    const mat = t === 0 ? WOOD : t < 4 ? DARKWOOD : wood(0x3a2a20);
    M.put(tube(up, k => 0.026 * (1 - k * 0.5), mat, 10)); M.put(tube(dn, k => 0.026 * (1 - k * 0.5), mat, 10));
    M.put(lathe([[0.021, -0.07], [0.022, 0.07]], 12, GRIP), undefined, [up[0][0], 0, 0]);
    if (t > 0) { M.put(lathe([[0.012, 0], [0.006, 0.03]], 8, TIER_METAL[t]), undefined, up[30]); M.put(lathe([[0.012, 0], [0.006, -0.03]], 8, TIER_METAL[t]), undefined, dn[30]); }
    M.put(tube([up[30], dn[30]], 0.004, cloth(0xd8d0bc), 6));
    return M;
  },
  head(t) {
    const M = new Mesh();
    if (t === 0) {                                       // a leather cap
      M.put(lathe([[0.11, 0], [0.115, 0.05], [0.105, 0.1], [0.075, 0.14], [0.0, 0.155]], 22, LEATHER));
      M.put(torus(0.112, 0.008, DARK_LEATHER, { segs: 26 }), undefined, [0, 0.004, 0]);
      return M;
    }
    const m = TIER_METAL[t], trim = TIER_TRIM[t];
    M.put(lathe([[0.112, 0], [0.118, 0.06], [0.112, 0.12], [0.085, 0.18], [0.04, 0.205], [0.0, 0.21]], 24, m));
    M.put(torus(0.115, 0.009, trim, { segs: 28 }), undefined, [0, 0.005, 0]);
    M.put(box(0.022, 0.13, 0.02, trim, { bevel: 0.005 }), undefined, [0, 0.0, 0.12]);                    // nose guard
    M.put(box(0.018, 0.2, 0.018, trim, { bevel: 0.005 }), mmul(rotX(-0.15), rotZ(0)), [0, 0.12, 0.05]);  // a ridge over the crown
    if (t >= 5) M.put(sphere(0.012, TIER_GEM[t], 10), undefined, [0, 0.09, 0.12]);
    return M;
  },
  chest(t) {
    const M = new Mesh();
    const m = t === 0 ? LEATHER : TIER_METAL[t], trim = t === 0 ? DARK_LEATHER : TIER_TRIM[t];
    M.put(lathe([[0.13, 0], [0.135, 0.06], [0.125, 0.12], [0.15, 0.2], [0.17, 0.27], [0.165, 0.32], [0.12, 0.36], [0.07, 0.38]], 26, m, { sz: 0.62 }));
    M.put(torus(0.135, 0.012, t === 0 ? DARK_LEATHER : leather(0x4a3020), { segs: 30 }), [[1, 0, 0], [0, 1, 0], [0, 0, 0.62]], [0, 0.07, 0]);   // the belt
    M.put(box(0.035, 0.03, 0.02, trim, { bevel: 0.005 }), undefined, [0, 0.07, 0.085]);
    for (const s of [1, -1]) M.put(sphere(0.085, trim, 16, { sy: 0.7 }), undefined, [0.17 * s, 0.33, 0]);       // pauldrons
    if (t > 0) for (let k = 0; k < 4; k++) M.put(torus(0.13 + k * 0.006, 0.004, trim, { segs: 30 }), [[1, 0, 0], [0, 1, 0], [0, 0, 0.62]], [0, 0.14 + k * 0.045, 0]);
    return M;
  },
  legs(t) {
    // a pair of boots (Diablo's 2x2 boots slot)
    const M = new Mesh();
    const m = t === 0 ? LEATHER : TIER_METAL[t], trim = t === 0 ? DARK_LEATHER : TIER_TRIM[t];
    for (const s of [-1, 1]) {
      const B = new Mesh();
      B.put(lathe([[0.042, 0.02], [0.045, 0.12], [0.05, 0.2], [0.056, 0.22]], 16, m));
      B.put(box(0.085, 0.045, 0.16, t === 0 ? DARK_LEATHER : m, { bevel: 0.018 }), undefined, [0, 0.02, 0.04]);
      B.put(torus(0.054, 0.008, trim, { segs: 18 }), undefined, [0, 0.21, 0]);
      M.put(B, rotY(s * 0.25), [s * 0.065, 0, 0]);
    }
    return M;
  },
  shield(t) {
    const M = new Mesh();
    if (t === 0) {                                       // a round wooden shield with an iron rim and boss
      M.put(lathe([[0.0, 0.03], [0.2, 0.02], [0.21, 0.0], [0.0, -0.005]], 32, wood(0x7a5030)), rotX(Math.PI / 2));
      M.put(torus(0.205, 0.01, IRON, { segs: 40 }), rotX(Math.PI / 2), [0, 0, 0.012]);
      M.put(sphere(0.045, IRON, 16, { sy: 0.6 }), rotX(Math.PI / 2), [0, 0, 0.03]);
      return M;
    }
    // a heater shield: a plate a little domed, its rim, a boss and the tier's trim
    const poly = [];
    for (let i = 0; i <= 10; i++) { const a = i / 10; poly.push([-0.16 + 0.32 * a, 0.2 + 0.02 * Math.sin(a * Math.PI)]); }
    for (let i = 1; i <= 12; i++) { const a = i / 12; poly.push([0.16 * (1 - a * a) * Math.cos(a * 0.6), 0.2 - 0.48 * a]); }
    for (let i = 11; i >= 1; i--) { const a = i / 12; poly.push([-0.16 * (1 - a * a) * Math.cos(a * 0.6), 0.2 - 0.48 * a]); }
    M.put(plate(poly.slice().reverse(), 0.03, TIER_METAL[t], 0.55));
    M.put(tube([...poly, poly[0]].map(([x, y]) => [x, y, 0.012]), 0.009, TIER_TRIM[t], 6));
    M.put(sphere(0.04, TIER_TRIM[t], 16, { sy: 0.6 }), rotX(Math.PI / 2), [0, 0.0, 0.025]);
    if (t >= 5) M.put(sphere(0.016, TIER_GEM[t], 10), undefined, [0, 0.0, 0.05]);
    return M;
  },
  ring(t) {
    const M = new Mesh();
    const m = t === 0 ? IRON : TIER_TRIM[t] === GOLD ? GOLD : TIER_METAL[t];
    M.put(torus(0.03, 0.0065, m, { segs: 32, sides: 12 }), rotX(Math.PI / 2 - 0.5));
    M.put(lathe([[0.0, -0.004], [0.013, 0.0], [0.009, 0.007], [0.0, 0.011]], 8, TIER_GEM[t]), rotX(-0.5), [0, 0.03, 0.006]);
    M.put(torus(0.012, 0.0025, m, { segs: 16 }), rotX(-0.5), [0, 0.029, 0.005]);
    return M;
  },
  amulet(t) {
    const M = new Mesh();
    const m = t === 0 ? IRON : TIER_TRIM[t] === GOLD ? GOLD : TIER_METAL[t];
    const chain = []; for (let i = 0; i <= 40; i++) { const a = Math.PI * (0.1 + 0.8 * i / 40); chain.push([Math.cos(a) * 0.08, 0.02 + Math.sin(a) * 0.1, 0]); }
    chain.forEach((p, i) => { if (i % 2) return; M.put(torus(0.006, 0.0018, m, { segs: 10, sides: 5 }), i % 4 ? rotX(Math.PI / 2) : rotY(Math.PI / 2), p); });
    M.put(lathe([[0.0, -0.006], [0.032, -0.004], [0.034, 0.002], [0.0, 0.006]], 20, m), rotX(Math.PI / 2), [0, -0.035, 0]);
    M.put(lathe([[0.0, -0.002], [0.018, 0.0], [0.012, 0.008], [0.0, 0.012]], 10, TIER_GEM[t]), rotX(Math.PI / 2), [0, -0.035, 0.004]);
    M.put(torus(0.007, 0.002, m, { segs: 10 }), rotY(Math.PI / 2), [0, 0.0, 0]);
    return M;
  },
};

export function potion(liquid = 0xc0141c) {
  const M = new Mesh();
  M.put(lathe([[0.0, 0.0], [0.045, 0.004], [0.07, 0.03], [0.075, 0.07], [0.06, 0.105], [0.03, 0.125], [0.022, 0.14], [0.022, 0.175], [0.027, 0.18]], 22, flask(liquid, 0.095)));
  M.put(lathe([[0.019, 0.17], [0.021, 0.205], [0.017, 0.21]], 14, wood(0x9a7448)));
  M.put(torus(0.024, 0.003, cloth(0x6a4a2a), { segs: 16 }), undefined, [0, 0.165, 0]);
  return M;
}
export function scroll(sealHex) {
  const M = new Mesh();
  const paper = parchment();
  M.put(lathe([[0.022, -0.1], [0.024, -0.095], [0.024, 0.095], [0.022, 0.1]], 18, paper), rotZ(Math.PI / 2), [0, 0.055, 0]);
  M.put(lathe([[0.015, -0.1], [0.016, 0.1]], 14, paper), rotZ(Math.PI / 2), [0, -0.06, 0.01]);
  M.put(plate([[-0.095, 0.05], [0.095, 0.05], [0.095, -0.06], [-0.095, -0.06]], 0.002, paper, 1), undefined, [0, 0, 0.012]);
  M.put(cyl(0.006, -0.11, 0.11, wood(0x5a3a22), 8), rotZ(Math.PI / 2), [0, 0.055, 0]);
  M.put(lathe([[0.0, -0.004], [0.024, -0.003], [0.026, 0.002], [0.0, 0.004]], 18, wax(sealHex)), rotX(Math.PI / 2), [0.0, 0.0, 0.03]);
  M.put(tube([[0.0, 0.0, 0.025], [-0.02, -0.03, 0.022], [-0.026, -0.07, 0.02]], 0.006, cloth(sealHex), 6));
  M.put(tube([[0.0, 0.0, 0.025], [0.016, -0.035, 0.022], [0.02, -0.075, 0.02]], 0.006, cloth(sealHex), 6));
  return M;
}

// ---------------------------------------------------------------- the pictures
const VIEW_WEAPON = mmul(rotX(0.18), rotY(0.55));
const VIEW_ARMOR = mmul(rotX(0.32), rotY(0.45));
const pics = [];
FAMILIES.forEach((f, fi) => TIERS.forEach((_, t) => pics.push({ id: fi * 8 + t, name: `${TIERS[t]} ${f}`, w: GRID[f][0], h: GRID[f][1], mesh: () => BUILD[f](t), R: f === 'bow' ? mmul(rotX(0.1), rotY(0.35)) : VIEW_WEAPON })));
SLOTS.forEach((s, si) => TIERS.forEach((_, t) => pics.push({ id: FAMILIES.length * 8 + si * 8 + t, name: `${TIERS[t]} ${s}`, w: SLOT_GRID[s][0], h: SLOT_GRID[s][1], mesh: () => BUILD[s](t), R: s === 'shield' ? mmul(rotX(0.12), rotY(0.35)) : s === 'ring' ? rotY(0.3) : VIEW_ARMOR })));
const base = FAMILIES.length * 8 + SLOTS.length * 8;
pics.push({ id: base, name: 'potion', w: 1, h: 1, mesh: potion, R: mmul(rotX(0.25), rotY(0.4)) });
pics.push({ id: base + 1, name: 'portal scroll', w: 1, h: 1, mesh: () => scroll(0x2c5fd0), R: mmul(rotX(0.35), rotZ(0.5)) });
pics.push({ id: base + 3, name: 'stamina potion', w: 1, h: 1, mesh: () => potion(0x2a9a22), R: mmul(rotX(0.25), rotY(0.4)) });
pics.push({ id: base + 2, name: 'identify scroll', w: 1, h: 1, mesh: () => scroll(0xb0201c), R: mmul(rotX(0.35), rotZ(0.5)) });


// ---------------------------------------------------------------- the unique weapons: each its own look
// A unique is its family's shape at its tier, remade in its own materials, with an ornament of its own (its power shown:
// poison green, ember, frost, storm blue, a king's gold). In the order of items_data.h's uniques (the weapons come first).
function restyle(M, map) { const N = new Mesh(); for (const t of M.tris) N.tris.push({ ...t, m: map[t.m && t.m.kind] || t.m }); return N; }
function span(M) { let lo = Infinity, hi = -Infinity; for (const t of M.tris) for (const p of t.p) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); } return [lo, hi]; }
// small spikes standing out round the long axis at height y
function crownAt(M, y, r, n, len, m) { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; M.put(lathe([[0.009, 0], [0.0, len]], 6, m), mmul(rotY(-a), rotZ(-Math.PI / 2 + 0.35)), [Math.cos(a) * r, y, Math.sin(a) * r]); } }
export const UNIQUE_WEAPONS = [
  { name: 'Gloomfang', fam: 'dagger', build() {                       // black steel, a poison-green fang stone
    const M = restyle(BUILD.dagger(4), { metal: metal(0x2a2d33, 0.18, { worn: 0.05 }), gem: gem(0x3fd06a), leather: leather(0x1f2a1c) });
    const [lo, hi] = span(M); M.put(sphere(0.022, gem(0x52f07c), 12), undefined, [0, lo - 0.005, 0]);
    M.put(lathe([[0.014, 0], [0.0, 0.07]], 8, metal(0x2a2d33, 0.2)), rotZ(0.5), [0.015, hi * 0.55, 0]);   // a second fang
    return M; } },
  { name: 'Venomspire', fam: 'spear', build() {                        // verdigris head, green stones down the shaft
    const M = restyle(BUILD.spear(4), { metal: metal(0x4f8a5a, 0.3, { worn: 0.3 }), gem: gem(0x3fd06a), wood: wood(0x2f3a22), leather: leather(0x26401f) });
    const [lo, hi] = span(M); for (const k of [0.25, 0.45, 0.62]) M.put(sphere(0.016, gem(0x52f07c), 10), undefined, [0, lo + (hi - lo) * k, 0.012]);
    return M; } },
  { name: 'Cinderwhip', fam: 'whip', build() {                         // dark red leather, glowing ember metal
    const M = restyle(BUILD.whip(4), { metal: metal(0xd2541c, 0.3), gem: gem(0xff8a2a), leather: leather(0x5a1a12), wood: wood(0x3a1a10) });
    const [lo] = span(M); M.put(sphere(0.024, gem(0xffa040), 12), undefined, [0, lo, 0]);
    return M; } },
  { name: 'Soulreaper', fam: 'sword', build() {                         // dark violet steel, a soul stone, spikes on the guard
    const M = restyle(BUILD.sword(5), { metal: metal(0x4a3a66, 0.15, { worn: 0.05 }), gem: gem(0x9a3ad6), leather: leather(0x1c1424) });
    const [lo, hi] = span(M); M.put(sphere(0.026, gem(0xb050ff), 12), undefined, [0, lo - 0.01, 0]);
    crownAt(M, lo + (hi - lo) * 0.2, 0.03, 6, 0.05, metal(0x6a5a86, 0.2));
    return M; } },
  { name: 'Stormpiercer', fam: 'bow', build() {                         // dark wood, storm-blue tips and string
    return restyle(BUILD.bow(5), { metal: metal(0x5ab0ff, 0.15), gem: gem(0x9fe0ff), wood: wood(0x26303c), leather: leather(0x1a2a3a), cloth: cloth(0x9fe0ff) }); } },
  { name: "Winter's Edge", fam: 'axe', build() {                        // pale ice steel, frost crystals on the head
    const M = restyle(BUILD.axe(6), { metal: metal(0xcfe8ff, 0.08, { worn: 0.02 }), gem: gem(0xa8e4ff), wood: wood(0xb8c8d4), leather: leather(0x52708a) });
    const [lo, hi] = span(M);
    for (let i = 0; i < 5; i++) M.put(lathe([[0.012, 0], [0.0, 0.05 + i * 0.008]], 6, gem(0xbfeaff)), rotZ(-0.6 + i * 0.3), [0, hi - 0.03 - i * 0.012, 0.01]);
    void lo; return M; } },
  { name: 'Kingsfall', fam: 'hammer', build() {                         // gold, a ruby, a crown of spikes on the head
    const M = restyle(BUILD.hammer(6), { metal: metal(0xe2b552, 0.25, { worn: 0.1 }), gem: gem(0xd62f3c), wood: wood(0x3a2414), leather: leather(0x5c1e1a) });
    const [, hi] = span(M); crownAt(M, hi - 0.02, 0.05, 8, 0.06, metal(0xe2b552, 0.25));
    M.put(sphere(0.03, gem(0xd62f3c), 12), undefined, [0, hi + 0.01, 0]);
    return M; } },
];
const UNIQUE_BASE = FAMILIES.length * 8 + SLOTS.length * 8 + 4;
// a key (opens locked chests): an iron ring bow, a shaft, a toothed bit, a brass collar
function key() {
  const M = new Mesh(), I = metal(0x5a5650, 0.4, { worn: 0.3 }), B = metal(0xb08a3a, 0.3);
  M.put(torus(0.045, 0.012, I, { segs: 20 }), rotX(Math.PI / 2), [0, 0.2, 0]);
  M.put(lathe([[0.012, 0.0], [0.012, 0.16]], 10, I));
  M.put(lathe([[0.017, 0.14], [0.017, 0.16]], 10, B));
  for (const [y, w] of [[0.01, 0.05], [0.04, 0.035]]) M.put(box(w, 0.018, 0.012, I), undefined, [w / 2 + 0.01, y, 0]);
  return M;
}
pics.push({ id: FAMILIES.length * 8 + SLOTS.length * 8 + 4 + 7, name: 'key', w: 1, h: 1, mesh: key, R: mmul(rotX(0.3), rotZ(-0.6)) });
// the Book of Skill: a thick book bound in dark red leather, gilt corners, a gem on its cover; the Elixir of the Mire: a
// squat flask of gold-green liquor
function book() {
  const M = new Mesh(), L = leather(0x5a1a14), P = parchment(), G = metal(0xd8b048, 0.25);
  M.put(box(0.15, 0.2, 0.012, L), undefined, [0, 0.1, 0.022]); M.put(box(0.15, 0.2, 0.012, L), undefined, [0, 0.1, -0.022]);
  M.put(box(0.142, 0.19, 0.034, P), undefined, [0.004, 0.1, 0]); M.put(box(0.014, 0.2, 0.056, L), undefined, [-0.072, 0.1, 0]);
  for (const [x, y] of [[0.062, 0.012], [0.062, 0.188], [-0.06, 0.012], [-0.06, 0.188]]) M.put(box(0.026, 0.026, 0.06, G), undefined, [x, y, 0]);
  M.put(sphere(0.018, gem(0x3a9aff), 12), undefined, [0.005, 0.1, 0.03]);
  M.put(torus(0.03, 0.004, G, { segs: 18 }), undefined, [0.005, 0.1, 0.029]);
  return M;
}
pics.push({ id: FAMILIES.length * 8 + SLOTS.length * 8 + 4 + 7 + 1, name: 'book of skill', w: 1, h: 1, mesh: book, R: mmul(rotX(0.3), rotY(0.5)) });
pics.push({ id: FAMILIES.length * 8 + SLOTS.length * 8 + 4 + 7 + 2, name: 'elixir', w: 1, h: 1, mesh: () => potion(0xb8c030), R: mmul(rotX(0.25), rotY(0.4)) });
UNIQUE_WEAPONS.forEach((u, k) => pics.push({ id: UNIQUE_BASE + k, name: u.name, w: GRID[u.fam][0], h: GRID[u.fam][1], mesh: () => u.build(), R: u.fam === 'bow' ? mmul(rotX(0.1), rotY(0.35)) : VIEW_WEAPON }));

// the life vial of the HUD (as on Diablo's PlayStation release): a tall flask in a gilded cage, painted full and empty with
// the same framing; the game draws the empty one, then the full one cut at the level of life
function vial(level, liquid = 0xc4101a) {
  // an open glass vial: a slim tube with a rounded bottom and a lipped rim, no stopper; two gilded bands hold it
  const M = new Mesh();
  M.put(lathe([[0.0, 0.0], [0.018, 0.003], [0.028, 0.011], [0.033, 0.024], [0.034, 0.04], [0.034, 0.3], [0.036, 0.306], [0.04, 0.31]], 24,
              flask(liquid, level, 0x30282a), { capTop: false }));
  M.put(torus(0.039, 0.0035, flask(0xc4101a, -1, 0x6a6668), { segs: 28, sides: 8 }), undefined, [0, 0.31, 0]);   // the rolled lip
  if (level > 0) M.put(lathe([[0.0, level], [0.033, level]], 24, flask(0xe0303a, 1, 0x30282a), { capTop: false, capBottom: false }));   // the surface
  for (const y of [0.035, 0.27]) M.put(torus(0.035, 0.0035, GOLD, { segs: 28 }), undefined, [0, y, 0]);
  return M;
}
const MAIN = (process.argv[1] || '').includes('build_icons');   // run directly (not imported by build_gear_models.mjs)
const args = MAIN ? process.argv.slice(2) : ['--only', '-1'];
const only = args.includes('--only') ? new Set(args[args.indexOf('--only') + 1].split(',').map(Number)) : null;
fs.mkdirSync('assets/icons', { recursive: true });
const done = [];
for (const p of pics) {
  if (only && !only.has(p.id)) continue;
  const W = p.w * CELL, H = p.h * CELL;
  const px = render(p.mesh(), W, H, { R: p.R, margin: 2 });
  writePNG(`assets/icons/i${String(p.id).padStart(3, '0')}.png`, W, H, px);
  done.push({ ...p, px, W, H });
}
if (!only) {
  const empty = render(vial(-1), 40, 128, { R: rotX(0.22), margin: 2 });
  writePNG('assets/hud_vial_empty.png', 40, 128, empty);
  // the liquids; Stamina's green 15 % darker than painted (only where the liquid is: the glass and gold stay)
  for (const [file, liquid, dim] of [['hud_vial_full', 0xc4101a, 1], ['hud_vial_stamina', 0x2f9a26, 0.85]]) {
    const px = render(vial(0.295, liquid), 40, 128, { R: rotX(0.22), margin: 2 });
    for (let i = 0; i < px.length; i += 4) {
      const diff = Math.abs(px[i] - empty[i]) + Math.abs(px[i + 1] - empty[i + 1]) + Math.abs(px[i + 2] - empty[i + 2]);
      if (diff > 30) for (let c = 0; c < 3; c++) px[i + c] = Math.round(px[i + c] * dim);
    }
    writePNG(`assets/${file}.png`, 40, 128, px);
  }
}
fs.writeFileSync('src/icons_list.h', `// Generated by tools/build_icons.mjs. Do not edit.\n#pragma once\n#define ICONS_BUILT 1\n`);
console.log(`painted ${done.length} pictures`);

// a contact sheet to look at them all (on a dark ground, as in the game)
if (args.includes('--sheet')) {
  const SW = 1024, rows = [];
  let x = 0, y = 0, rowH = 0;
  const place = done.map(p => { if (x + p.W + 6 > SW) { x = 0; y += rowH + 6; rowH = 0; } const r = { p, x, y }; x += p.W + 6; rowH = Math.max(rowH, p.H); return r; });
  const SH = y + rowH;
  const img = new Uint8Array(SW * SH * 4);
  for (let i = 0; i < SW * SH; i++) img.set([24, 20, 18, 255], i * 4);
  for (const { p, x: ox, y: oy } of place) for (let yy = 0; yy < p.H; yy++) for (let xx = 0; xx < p.W; xx++) {
    const s = (yy * p.W + xx) * 4, d = ((oy + yy) * SW + ox + xx) * 4, a = p.px[s + 3] / 255;
    for (let c = 0; c < 3; c++) img[d + c] = Math.round(img[d + c] * (1 - a) + p.px[s + c] * a);
  }
  writePNG('out/icons_sheet.png', SW, SH, img);
  console.log('wrote out/icons_sheet.png');
}
