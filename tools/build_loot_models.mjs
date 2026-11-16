// Models of the gear lying on the ground, one for every weapon family and every armor / jewelry slot, so a dropped piece
// shows what it is. Light grey (metal) and darker grey (wood, leather) so the game can tint them by quality.
// Writes assets/loot_<kind>.glb.
//
// usage: node tools/build_loot_models.mjs
import fs from 'node:fs';
import { f3dMaterial } from './glb.mjs';
import { makeScene, hex } from './meshlib.mjs';

const METAL = hex(0xdcdcdc), DARK = hex(0x8a8a8a), GRIP = hex(0x6e6e6e), GEM = hex(0xffffff);
const models = {};

function model(name, build) {
  const S = makeScene(4, 4, 4);
  const m = S.chunkAt(0, 0);
  build(S, m);
  models[name] = S;
}
const B = (S, m, x, y, z, sx, sy, sz, c, o = {}) => S.box(x, y, z, sx, sy, sz, c, { m, ao: 0.85, ...o });
const PR = (S, m, x, y, z, r0, r1, h, n, c, o = {}) => S.prism(x, y, z, r0, r1, h, n, c, { m, ao: 0.85, ...o });
// a long thin bar lying along x, from x0 to x1
const bar = (S, m, x0, x1, w, hgt, c, z = 0) => B(S, m, (x0 + x1) / 2, 0, z, x1 - x0, hgt, w, c);

// ---- weapons, lying flat along x (the grip at -x)
model('dagger', (S, m) => {
  bar(S, m, -0.05, 0.3, 0.07, 0.03, METAL); B(S, m, -0.06, 0, 0, 0.04, 0.05, 0.2, DARK); bar(S, m, -0.24, -0.08, 0.05, 0.05, GRIP);
});
model('sword', (S, m) => {
  bar(S, m, -0.1, 0.62, 0.09, 0.035, METAL); B(S, m, -0.12, 0, 0, 0.05, 0.06, 0.32, DARK); bar(S, m, -0.32, -0.14, 0.06, 0.06, GRIP);
  B(S, m, -0.35, 0, 0, 0.07, 0.07, 0.07, DARK);
});
model('axe', (S, m) => {
  bar(S, m, -0.4, 0.42, 0.06, 0.06, GRIP);
  B(S, m, 0.32, 0, 0.12, 0.2, 0.05, 0.24, METAL); B(S, m, 0.32, 0, 0.27, 0.3, 0.04, 0.08, METAL);   // the head with its edge
});
model('mace', (S, m) => {
  bar(S, m, -0.32, 0.25, 0.06, 0.06, GRIP);
  const S2 = S; PR(S2, m, 0.33, 0, 0, 0.12, 0.12, 0.2, 8, METAL);
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; B(S, m, 0.33 + Math.cos(a) * 0.13, 0.02, Math.sin(a) * 0.13, 0.06, 0.16, 0.06, METAL); }
});
model('flail', (S, m) => {
  bar(S, m, -0.38, -0.02, 0.06, 0.06, GRIP);
  for (let k = 0; k < 4; k++) B(S, m, 0.02 + k * 0.07, 0, 0.02 * (k % 2), 0.05, 0.03, 0.03, DARK);   // the chain
  PR(S, m, 0.42, 0, 0.03, 0.11, 0.11, 0.2, 8, METAL);
  for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; PR(S, m, 0.42 + Math.cos(a) * 0.12, 0.08, 0.03 + Math.sin(a) * 0.12, 0.03, 0.0, 0.08, 4, METAL, { cap: false }); }
});
model('hammer', (S, m) => {
  bar(S, m, -0.45, 0.35, 0.07, 0.07, GRIP);
  B(S, m, 0.4, 0, 0, 0.2, 0.18, 0.38, METAL);
});
model('spear', (S, m) => {
  bar(S, m, -0.75, 0.5, 0.05, 0.05, GRIP);
  B(S, m, 0.55, 0, 0, 0.12, 0.05, 0.12, DARK);
  S.poly(m, [[0.6, 0.04, -0.08], [0.6, 0.04, 0.08], [0.9, 0.03, 0]], METAL, [0, 1, 0]);                   // the leaf of the tip
  S.poly(m, [[0.6, 0.0, -0.08], [0.9, 0.0, 0], [0.6, 0.0, 0.08]], METAL, [0, -1, 0]);
});
model('whip', (S, m) => {
  bar(S, m, -0.4, -0.15, 0.06, 0.06, GRIP);
  for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2; B(S, m, 0.12 + Math.cos(a) * 0.22, 0, Math.sin(a) * 0.22, 0.09, 0.03, 0.04, DARK, { ry: -a }); }   // the coiled lash
});

// ---- armor and jewelry
model('helm', (S, m) => {
  PR(S, m, 0, 0, 0, 0.26, 0.2, 0.14, 10, METAL); PR(S, m, 0, 0.14, 0, 0.2, 0.06, 0.13, 10, METAL);
  PR(S, m, 0, 0, 0, 0.3, 0.3, 0.03, 10, DARK, { cap: false }); B(S, m, 0, 0, 0.25, 0.05, 0.2, 0.04, DARK);   // rim and nose guard
});
model('chest', (S, m) => {
  B(S, m, 0, 0, 0, 0.42, 0.12, 0.46, METAL);
  B(S, m, -0.29, 0, -0.14, 0.16, 0.1, 0.18, DARK); B(S, m, 0.29, 0, -0.14, 0.16, 0.1, 0.18, DARK);          // shoulders
  B(S, m, 0, 0.1, 0.04, 0.3, 0.03, 0.3, DARK);
});
model('legs', (S, m) => {
  B(S, m, -0.1, 0, 0.06, 0.15, 0.08, 0.56, METAL); B(S, m, 0.1, 0, 0.06, 0.15, 0.08, 0.56, METAL);
  B(S, m, 0, 0, -0.25, 0.4, 0.09, 0.1, DARK);                                                                   // the belt
});
model('shield', (S, m) => {
  PR(S, m, 0, 0, 0, 0.36, 0.36, 0.05, 12, METAL); PR(S, m, 0, 0.05, 0, 0.1, 0.05, 0.06, 8, DARK);
  B(S, m, 0, 0.05, 0, 0.6, 0.012, 0.05, DARK); B(S, m, 0, 0.05, 0, 0.05, 0.012, 0.6, DARK);                    // the bands
});
model('ring', (S, m) => {
  for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; B(S, m, Math.cos(a) * 0.09, 0, Math.sin(a) * 0.09, 0.06, 0.03, 0.03, METAL, { ry: -a + Math.PI / 2 }); }
  PR(S, m, 0.11, 0.02, 0, 0.04, 0.02, 0.05, 6, GEM);
});
model('amulet', (S, m) => {
  for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; B(S, m, Math.cos(a) * 0.2, 0, -0.08 + Math.sin(a) * 0.16, 0.05, 0.02, 0.02, DARK, { ry: -a + Math.PI / 2 }); }   // the chain
  PR(S, m, 0, 0, 0.13, 0.08, 0.06, 0.04, 6, METAL); PR(S, m, 0, 0.04, 0.13, 0.04, 0.02, 0.03, 6, GEM);
});

model('bow', (S, m) => {
  // a recurve: the limbs curve back from the grip, the string straight across
  for (let k = -6; k <= 6; k++) { const t = k / 6, x = t * 0.55, z = -0.12 * (1 - t * t) + 0.05 * Math.abs(t) ** 3; B(S, m, x, 0, z, 0.1, 0.04, 0.045, k === 0 ? GRIP : DARK, { ry: Math.atan2(-0.24 * t, 1) }); }
  bar(S, m, -0.56, 0.56, 0.012, 0.012, METAL, 0.0);                                               // the string
});
model('arrow', (S, m) => {
  bar(S, m, -0.35, 0.3, 0.02, 0.02, GRIP); B(S, m, 0.33, 0, 0, 0.08, 0.02, 0.06, METAL); B(S, m, -0.32, 0, 0, 0.1, 0.06, 0.012, GEM);
});
model('scroll', (S, m) => {
  PR(S, m, 0, 0, 0, 0.06, 0.06, 0.34, 8, METAL, { rz: Math.PI / 2 }); B(S, m, 0, 0.02, 0.08, 0.3, 0.012, 0.16, METAL);   // rolled, a flap open
  B(S, m, 0, 0.01, 0, 0.05, 0.125, 0.125, DARK);                                                     // the seal ribbon
});
model('portal', (S, m) => {
  // an upright oval ring of stones with a flat glowing pane inside
  for (let k = 0; k < 18; k++) { const a = k / 18 * Math.PI * 2; B(S, m, Math.cos(a) * 0.55, 1.05 + Math.sin(a) * 0.95, 0, 0.16, 0.2, 0.12, METAL, { rz: a }); }
  S.poly(m, Array.from({ length: 16 }, (_, k) => { const a = k / 16 * Math.PI * 2; return [Math.cos(a) * 0.5, 1.05 + Math.sin(a) * 0.88, 0]; }), GEM, [0, 0, 1]);
});
// effects of skills (drawn tinted and scaled by the game): a flat ring of radius 1, an orb, a bolt 1 m long along +x
model('fx_ring', (S, m) => { for (let k = 0; k < 28; k++) { const a = k / 28 * Math.PI * 2; B(S, m, Math.cos(a), 0.02, Math.sin(a), 0.24, 0.05, 0.1, GEM, { ry: -a + Math.PI / 2, ao: 1 }); } });
model('fx_orb', (S, m) => { PR(S, m, 0, -0.25, 0, 0.0, 0.25, 0.25, 8, GEM, { ao: 1, cap: false }); PR(S, m, 0, 0, 0, 0.25, 0.0, 0.25, 8, GEM, { ao: 1, cap: false }); });
model('fx_bolt', (S, m) => { B(S, m, 0.5, -0.03, 0, 1.0, 0.06, 0.06, GEM, { ao: 1 }); });
model('tome', (S, m) => {
  B(S, m, 0, 0, 0, 0.34, 0.1, 0.44, DARK);                                                                     // the covers
  B(S, m, 0.02, 0.01, 0, 0.31, 0.08, 0.41, METAL);                                                             // the pages
  B(S, m, 0, 0.055, 0, 0.12, 0.012, 0.12, GEM);                                                                // a clasp on the cover
});
for (const [name, S] of Object.entries(models)) S.write(`assets/loot_${name}.glb`, f3dMaterial(`loot_${name}`, null, 0, 0, { cull: false }), { bake: false, prefix: name });
for (const f of ['item_weapon', 'item_helm', 'item_chest', 'item_legs', 'item_shield', 'item_jewel']) fs.rmSync(`assets/${f}.glb`, { force: true });
console.log(`wrote ${Object.keys(models).length} loot models`);
