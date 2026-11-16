// The 3D models of the gear (in the hero's hand and lying on the ground): the same detailed shapes the item pictures are
// painted from (tools/build_icons.mjs), one model per weapon family / armor slot and tier, reduced for the N64 and given
// N64 materials:
//   metal and gems: reflection mapping (tiny3d's sphere UV-gen) of a studio, tinted per vertex by the tier's metal, so a
//                   blade gleams as it turns;
//   wood and leather: their own grain textures; cloth and the rest: plain colour.
// Lit live by the game. Weapons lie along +X with the blade forward and its flat faces up (as the hand expects them, the
// grip at gearGrip below); armor sits on the ground (lowest point at y = 0).
// Writes assets/gear_w<family>_<tier>.glb, assets/gear_a<slot-1>_<tier>.glb, assets/gear_{env,wood,leather}.png and
// src/gear_grip.h.
//
// usage: node tools/build_gear_models.mjs
import fs from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';
import { GLBWriter, f3dMaterial } from './glb.mjs';
import { Mesh, rotX, rotZ, mmul, writePNG, noise, fbm, setDetail } from './iconlib.mjs';
import { BUILD, FAMILIES, SLOTS, TIERS, UNIQUE_WEAPONS } from './build_icons.mjs';

await MeshoptSimplifier.ready;
setDetail(0.4);                                        // fewer sides on round parts: the N64 draws a lot of these
const WEAPON_TRIS = 140, ARMOR_TRIS = 160;   // (small on screen: a lot of them can lie about at once)
// where the hand holds each weapon: along the long axis (metres; the model's +X after turning)
const GRIP = { dagger: -0.06, sword: -0.085, axe: -0.43, mace: -0.34, flail: -0.35, hammer: -0.41, spear: -0.45, whip: -0.18, bow: 0 };

// ---------------------------------------------------------------- textures (grey, multiplied by the vertex colours)
function grey(w, h, f) { const px = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = Math.max(0, Math.min(255, Math.round(f(x / w, y / h) * 255))); px.set([v, v, v, 255], (y * w + x) * 4); } return px; }
// the studio a metal reflects (sphere map): a bright soft box up-left, a lit sky, a dark floor, a rim of light
writePNG('assets/gear_env.png', 32, 32, grey(32, 32, (u, v) => {
  const x = u * 2 - 1, y = v * 2 - 1, r = Math.hypot(x, y);
  const sky = 0.55 - y * 0.3, box = Math.exp(-((x + 0.35) ** 2 * 9 + (y + 0.45) ** 2 * 14)) * 0.7;
  const floor = y > 0.25 ? -0.35 * Math.min(1, (y - 0.25) * 3) : 0, rim = r > 0.8 ? 0.25 : 0;
  return 0.25 + sky + box + floor + rim + (noise(u * 40, v * 40, 1) - 0.5) * 0.05;
}));
writePNG('assets/gear_wood.png', 32, 64, grey(32, 64, (u, v) => 0.72 + 0.14 * Math.sin((u * 9 + fbm(u * 3, v * 1.5, 2) * 3) * 6.28) + 0.18 * (fbm(u * 24, v * 3, 5) - 0.5)));
writePNG('assets/gear_leather.png', 32, 32, grey(32, 32, (u, v) => { const band = Math.abs(Math.sin((v * 4 + u * 0.5) * Math.PI)); return (0.55 + 0.45 * Math.pow(band, 0.4)) * (0.8 + 0.3 * fbm(u * 20, v * 20, 3)); }));

// ---------------------------------------------------------------- reduce and write one model
const CLASS = m => m.kind === 'metal' || m.kind === 'gem' ? 'shine' : m.kind === 'wood' ? 'wood' : m.kind === 'leather' ? 'leather' : 'plain';
const MATS = {
  shine: f3dMaterial('gear_shine', 'gear_env.png', 32, 32, { texGen: true }),
  wood: f3dMaterial('gear_wood', 'gear_wood.png', 32, 64),
  leather: f3dMaterial('gear_leather', 'gear_leather.png', 32, 32),
  plain: f3dMaterial('gear_plain', null, 0, 0),
};
const lin = c => c;   // the material colours are already linear (iconlib col())

function writeModel(file, mesh, R, target, groundIt) {
  // turn, and (armor) set it on the ground
  const tris = mesh.tris.map(t => ({ p: t.p.map(p => [0, 1, 2].map(k => R[k][0] * p[0] + R[k][1] * p[1] + R[k][2] * p[2])), n: t.n.map(n => [0, 1, 2].map(k => R[k][0] * n[0] + R[k][1] * n[1] + R[k][2] * n[2])), m: t.m }));
  if (groundIt) { let ymin = Infinity; for (const t of tris) for (const p of t.p) ymin = Math.min(ymin, p[1]); for (const t of tris) for (const p of t.p) p[1] -= ymin; }
  const total = tris.length, ratio = Math.min(1, target / total);
  const g = new GLBWriter(), j = g.json;
  j.scene = 0; j.materials = []; const prims = [];
  let outTris = 0;
  for (const cls of ['shine', 'wood', 'leather', 'plain']) {
    const mine = tris.filter(t => CLASS(t.m) === cls);
    if (!mine.length) continue;
    // weld: shared position + normal + colour
    const key = new Map(), pos = [], nrm = [], col = [], idx = [];
    for (const t of mine) for (let c = 0; c < 3; c++) {
      const p = t.p[c], n = t.n[c], a = t.m.albedo;
      const k = `${p.map(v => v.toFixed(4)).join()}|${n.map(v => v.toFixed(2)).join()}|${a.map(v => v.toFixed(3)).join()}`;
      let i = key.get(k);
      if (i === undefined) { i = pos.length / 3; key.set(k, i); pos.push(...p); nrm.push(...n); const b = cls === 'shine' ? 1.35 : 1.1; col.push(...a.map(v => Math.min(1, lin(v) * b)), 1); }
      idx.push(i);
    }
    let I = new Uint32Array(idx);
    const want = Math.max(8, Math.floor(mine.length * ratio)) * 3;
    if (want < I.length) [I] = MeshoptSimplifier.simplify(I, new Float32Array(pos), 3, want, 0.25, []);
    if (!I.length) continue;
    // texture coordinates: wood and leather mapped along the long axis (x), round it by the side they face
    const uv = [];
    for (let v = 0; v < pos.length / 3; v++) {
      const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
      uv.push(Math.atan2(z, y) / Math.PI * 0.5 + 0.5, x * (cls === 'wood' ? 2.5 : 8));
    }
    // compact
    const remap = new Map(), P = [], N = [], C = [], U = [], O = [];
    for (const v of I) { let r = remap.get(v); if (r === undefined) { r = P.length / 3; remap.set(v, r); P.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); N.push(nrm[v * 3], nrm[v * 3 + 1], nrm[v * 3 + 2]); C.push(col[v * 4], col[v * 4 + 1], col[v * 4 + 2], 1); U.push(uv[v * 2], uv[v * 2 + 1]); } O.push(r); }
    const mn = [0, 1, 2].map(c => Math.min(...P.filter((_, q) => q % 3 === c))), mx = [0, 1, 2].map(c => Math.max(...P.filter((_, q) => q % 3 === c)));
    j.materials.push(MATS[cls]);
    prims.push({ attributes: { POSITION: g.addAccessor(new Float32Array(P), 'VEC3', { min: mn, max: mx }), NORMAL: g.addAccessor(new Float32Array(N), 'VEC3'), COLOR_0: g.addAccessor(new Float32Array(C), 'VEC4'), TEXCOORD_0: g.addAccessor(new Float32Array(U), 'VEC2') },
      indices: g.addAccessor(new Uint16Array(O), 'SCALAR'), material: j.materials.length - 1 });
    outTris += O.length / 3;
  }
  j.meshes = [{ name: file, primitives: prims }]; j.nodes = [{ name: file, mesh: 0 }]; j.scenes = [{ nodes: [0] }];
  g.write(`assets/${file}.glb`);
  return { total, outTris };
}

// weapons: the long axis (the shapes' y) turned to +x, the flat of the blade facing up
const WEAPON_R = mmul(rotX(Math.PI / 2), rotZ(-Math.PI / 2));
const ARMOR_R = { head: rotX(0), chest: rotX(-Math.PI / 2), legs: rotX(0), shield: rotX(-Math.PI / 2), ring: rotX(0), amulet: rotX(-Math.PI / 2) };
let n = 0, sum = 0;
FAMILIES.forEach((f, fi) => TIERS.forEach((_, t) => { const r = writeModel(`gear_w${fi}_${t}`, BUILD[f](t), WEAPON_R, WEAPON_TRIS, false); n++; sum += r.outTris; }));
SLOTS.forEach((s, si) => TIERS.forEach((_, t) => { const r = writeModel(`gear_a${si}_${t}`, BUILD[s](t), ARMOR_R[s], ARMOR_TRIS, true); n++; sum += r.outTris; }));
UNIQUE_WEAPONS.forEach((u, k) => { const r = writeModel(`gear_u${k}`, u.build(), WEAPON_R, WEAPON_TRIS + 30, false); n++; sum += r.outTris; });   // the uniques, each its own
let h = '// Generated by tools/build_gear_models.mjs. Do not edit.\n#pragma once\n// where the hand holds each weapon family\'s model: along its x (metres)\n';
h += `static const float gearGrip[${FAMILIES.length}] = {${FAMILIES.map(f => GRIP[f].toFixed(3) + 'f').join(', ')}};\n`;
fs.writeFileSync('src/gear_grip.h', h);
console.log(`wrote ${n} gear models, ${Math.round(sum / n)} triangles each on average; src/gear_grip.h`);
