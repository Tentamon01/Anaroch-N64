// Top-down pictures of Act 1's places (from src/act1.h): white floor, dark walls. For checking the layouts.
// usage: node tools/act1_maps.mjs [id ...]   -> out/map_<id>.png
import fs from 'node:fs';
import { writePNG } from './iconlib.mjs';
const h = fs.readFileSync('src/act1.h', 'utf8');
const ids = process.argv.slice(2).length ? process.argv.slice(2) : [...h.matchAll(/a1_(\w+)_grid\[/g)].map(m => m[1]);
for (const id of ids) {
  const m = h.match(new RegExp(`a1_${id}_grid\\[(\\d+)\\] = \\{([^}]*)\\}`));
  const dims = h.match(new RegExp(`a1_${id}\\.t3dm", \\.w = (\\d+), \\.h = (\\d+)`));
  const W = +dims[1], H = +dims[2], g = m[2].split(',').map(Number);
  const px = new Uint8Array(W * H * 4);
  g.forEach((v, i) => px.set(v ? [40, 36, 34, 255] : [210, 200, 180, 255], i * 4));
  writePNG(`out/map_${id}.png`, W, H, px);
}
console.log(`wrote ${ids.length} maps`);
