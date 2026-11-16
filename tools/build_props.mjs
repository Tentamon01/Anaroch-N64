// Small models placed by the game (not part of a place's model):
//   waypoint: a round stone dais with a ring of runes and a glowing heart (drawn unlit: its colours are its light)
// Writes assets/<name>.glb.
// usage: node tools/build_props.mjs
import { GLBWriter, f3dMaterial } from './glb.mjs';

const lin = c => Math.pow(c, 2.2);
const hex = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];
class M { constructor() { this.P = []; this.N = []; this.C = []; this.I = []; }
  v(p, n, c) { this.P.push(...p); this.N.push(...n); this.C.push(...c.map(lin), 1); return this.P.length / 3 - 1; }
  // a ring / disc band between radii r0 and r1 at heights y0 (inner) and y1 (outer), n sides
  band(r0, r1, y0, y1, n, c0, c1) { const b = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a); b.push([this.v([ca * r0, y0, sa * r0], [0, 1, 0], c0), this.v([ca * r1, y1, sa * r1], [0, 1, 0], c1)]); }
    for (let i = 0; i < n; i++) { const [a0, a1] = b[i], [b0, b1] = b[(i + 1) % n]; this.I.push(a0, b0, a1, a1, b0, b1); } }
  side(r, y0, y1, n, c) { const b = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a); b.push([this.v([ca * r, y0, sa * r], [ca, 0, sa], c.map(v => v * 0.6)), this.v([ca * r, y1, sa * r], [ca, 0, sa], c)]); }
    for (let i = 0; i < n; i++) { const [a0, a1] = b[i], [b0, b1] = b[(i + 1) % n]; this.I.push(a0, a1, b0, b0, a1, b1); } }
  box(x, y, z, sx, sy, sz, c) { const hx = sx / 2, hz = sz / 2; for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const t = [nz, -nx]; const p = (s, yy) => [x + nx * hx + t[0] * s * (nx ? hz : hx), yy, z + nz * hz + t[1] * s * (nx ? hz : hx)];
      const a = this.v(p(-1, y), [nx, 0, nz], c.map(v => v * 0.6)), b = this.v(p(1, y), [nx, 0, nz], c.map(v => v * 0.6)), cc = this.v(p(1, y + sy), [nx, 0, nz], c), d = this.v(p(-1, y + sy), [nx, 0, nz], c); this.I.push(a, d, b, b, d, cc); }
    const t0 = this.v([x - hx, y + sy, z - hz], [0, 1, 0], c), t1 = this.v([x + hx, y + sy, z - hz], [0, 1, 0], c), t2 = this.v([x + hx, y + sy, z + hz], [0, 1, 0], c), t3 = this.v([x - hx, y + sy, z + hz], [0, 1, 0], c); this.I.push(t0, t3, t1, t1, t3, t2); }
  write(file) {
    const g = new GLBWriter(), j = g.json;
    const mn = [0, 1, 2].map(c => Math.min(...this.P.filter((_, q) => q % 3 === c))), mx = [0, 1, 2].map(c => Math.max(...this.P.filter((_, q) => q % 3 === c)));
    j.scene = 0; j.materials = [f3dMaterial(file, null, 0, 0)];
    j.meshes = [{ name: file, primitives: [{ attributes: { POSITION: g.addAccessor(new Float32Array(this.P), 'VEC3', { min: mn, max: mx }), NORMAL: g.addAccessor(new Float32Array(this.N), 'VEC3'), COLOR_0: g.addAccessor(new Float32Array(this.C), 'VEC4') },
      indices: g.addAccessor(new Uint16Array(this.I), 'SCALAR'), material: 0 }] }];
    j.nodes = [{ name: file, mesh: 0 }]; j.scenes = [{ nodes: [0] }];
    g.write(`assets/${file}.glb`);
  }
}

// the waypoint: a stone dais (two steps), runes round its top, a glowing heart; four short stones at its rim
{
  const m = new M(), STONE = hex(0x8a8478), DARK = hex(0x4a4640), RUNE = hex(0x9fd8ff), CORE = hex(0xd8f2ff), DEEP = hex(0x2a6ac8);
  m.side(1.35, 0, 0.12, 12, DARK); m.band(0, 1.35, 0.12, 0.12, 12, STONE, STONE);
  m.side(1.1, 0.12, 0.22, 12, STONE); m.band(0.95, 1.1, 0.22, 0.22, 12, STONE, STONE);
  m.band(0.75, 0.95, 0.225, 0.225, 16, RUNE, DEEP);         // the ring of runes
  m.band(0.0, 0.75, 0.225, 0.225, 16, CORE, DEEP);          // the heart
  for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + Math.PI / 4; m.box(Math.cos(a) * 1.22, 0.12, Math.sin(a) * 1.22, 0.22, 0.45, 0.22, STONE); m.box(Math.cos(a) * 1.22, 0.57, Math.sin(a) * 1.22, 0.14, 0.06, 0.14, RUNE); }
  m.write('waypoint');
}
console.log('wrote assets/waypoint.glb');
