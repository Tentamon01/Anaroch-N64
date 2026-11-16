// Blood on the ground: flat irregular splashes in dark reds (vertex colours, drawn just above the ground, unlit like it).
//   blood0: a splash with droplets round it    blood1: a pool (under the fallen)    blood2: a trail of drops
// Writes assets/blood0.glb .. blood2.glb.
// usage: node tools/build_gore.mjs
import { GLBWriter, f3dMaterial } from './glb.mjs';

let s = 77;
const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
const lin = c => Math.pow(c, 2.2);
const RED = [0x5a / 255, 0x06 / 255, 0x06 / 255], DARK = [0x2a / 255, 0x02 / 255, 0x02 / 255];

function blob(P, C, I, cx, cz, r, n, wob) {
  const base = P.length / 3;
  P.push(cx, 0, cz); C.push(...RED.map(lin), 1);
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, rr = r * (1 - wob / 2 + rnd() * wob);
    P.push(cx + Math.cos(a) * rr, 0, cz + Math.sin(a) * rr);
    const k = rnd() * 0.5; C.push(...RED.map((v, c) => lin(v * (1 - k) + DARK[c] * k)), 1);
  }
  for (let i = 0; i < n; i++) I.push(base, base + 1 + ((i + 1) % n), base + 1 + i);   // (facing up)
}
function write(file, make) {
  const P = [], C = [], I = [];
  make(P, C, I);
  const g = new GLBWriter(), j = g.json;
  const N = new Float32Array(P.length); for (let i = 1; i < N.length; i += 3) N[i] = 1;
  const mn = [0, 1, 2].map(c => Math.min(...P.filter((_, q) => q % 3 === c))), mx = [0, 1, 2].map(c => Math.max(...P.filter((_, q) => q % 3 === c)));
  j.scene = 0; j.materials = [f3dMaterial('blood', null, 0, 0)];
  j.meshes = [{ name: file, primitives: [{ attributes: { POSITION: g.addAccessor(new Float32Array(P), 'VEC3', { min: mn, max: mx }), NORMAL: g.addAccessor(N, 'VEC3'), COLOR_0: g.addAccessor(new Float32Array(C), 'VEC4') },
    indices: g.addAccessor(new Uint16Array(I), 'SCALAR'), material: 0 }] }];
  j.nodes = [{ name: file, mesh: 0 }]; j.scenes = [{ nodes: [0] }];
  g.write(`assets/${file}.glb`);
}
write('blood0', (P, C, I) => { blob(P, C, I, 0, 0, 0.28, 9, 0.6); for (let k = 0; k < 6; k++) { const a = rnd() * 6.28, d = 0.35 + rnd() * 0.3; blob(P, C, I, Math.cos(a) * d, Math.sin(a) * d, 0.04 + rnd() * 0.05, 5, 0.4); } });
write('blood1', (P, C, I) => { blob(P, C, I, 0, 0, 0.55, 12, 0.45); blob(P, C, I, 0.35, 0.2, 0.25, 8, 0.5); blob(P, C, I, -0.3, -0.25, 0.2, 7, 0.5); });
write('blood2', (P, C, I) => { for (let k = 0; k < 7; k++) blob(P, C, I, (k - 3) * 0.16 + (rnd() - 0.5) * 0.06, (rnd() - 0.5) * 0.12, 0.03 + rnd() * 0.05, 5, 0.4); });
console.log('wrote assets/blood0..2.glb');
