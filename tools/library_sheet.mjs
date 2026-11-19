// A contact sheet of the sprite library: a row per character or creature, four pictures each (standing, walking, its
// attack, dead), seen from the front-left (direction 1), on the same scale (the game's), with its name.
// usage: node tools/library_sheet.mjs [library dir = library/sprites] [out = library/contact.png] [names...]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const LIB = process.argv[2] || 'library/sprites', OUT = process.argv[3] || 'library/contact.png';
const only = process.argv.slice(4);
const M = (...a) => execFileSync('magick', a.flat(), { maxBuffer: 1 << 28 });
const DIR = 1, TILE = 120;
const tmp = n => path.resolve('out', `_lib_${n}.png`);
fs.mkdirSync('out', { recursive: true });

// one model's header: its frame size and feet, per animation its frame count, per animation and direction its cell
export function readHeader(file) {
  const h = fs.readFileSync(file, 'utf8');
  const name = h.match(/static const struct \{ int frames; float secs; int loop; \} spr_(\w+)_anim/)[1];
  const num = k => +h.match(new RegExp(`#define SPR_${name.toUpperCase()}_${k} (\\d+)`))[1];
  const anims = [...h.match(/_anim\[\d+\] = \{(.*)\};/)[1].matchAll(/\{(\d+), ([\d.]+)f, (\d)\}/g)].map(m => ({ n: +m[1], secs: +m[2], loop: !!+m[3] }));
  const cellRows = [...h.match(/_cell\[\d+\]\[8\] = \{(.*)\};/)[1].matchAll(/\{\{(.*?)\}\}/g)].map(m => [...m[1].matchAll(/(\d+), (\d+), (\d+), (\d+)/g)].map(q => q.slice(1).map(Number)));
  return { name, W: num('W'), H: num('H'), AY: num('ANCHOR_Y'), anims, cells: cellRows };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {   // (run, not imported for readHeader)
const dirs = fs.readdirSync(LIB).filter(d => fs.existsSync(path.join(LIB, d, `spr_${d}.h`)) && (!only.length || only.includes(d))).sort();
const rows = [];
for (const d of dirs) {
  const hd = readHeader(path.join(LIB, d, `spr_${d}.h`));
  const pics = [];
  [[0, 0], [1, 0.5], [2, 0.5], [4, 1]].forEach(([a, at], k) => {
    const an = hd.anims[a], [cw, ch, x0, y0] = hd.cells[a][DIR];
    const f = Math.min(an.n - 1, Math.round(at * (an.n - 1)));
    // the frame put back in its full-size box (feet where they belong), then all at the game's scale on a tile
    M(path.join(LIB, d, `spr_${d}_${a}_${DIR}.png`), '-crop', `${cw}x${ch}+${f * cw}+0`, '+repage',
      '-background', 'none', '-extent', `${hd.W}x${hd.H}-${x0}-${y0}`, '-background', '#3a3632', '-gravity', 'south', '-flatten',
      '-gravity', 'center', '-extent', `${Math.max(hd.W, TILE)}x${Math.max(hd.H, TILE)}`, '-resize', `${TILE}x${TILE}>`, '-extent', `${TILE}x${TILE}`, tmp(`${d}_${k}`));
    pics.push(tmp(`${d}_${k}`));
  });
  M('-background', '#1c1a18', '-fill', '#e8dcc0', '-font', 'assets/hud.ttf', '-pointsize', '15', '-size', `150x${TILE}`, '-gravity', 'west', `caption:${d}`, tmp(`${d}_label`));
  M(tmp(`${d}_label`), ...pics, '+append', tmp(`${d}_row`));
  rows.push(tmp(`${d}_row`));
  for (let k = 0; k < 4; k++) fs.rmSync(tmp(`${d}_${k}`)); fs.rmSync(tmp(`${d}_label`));
}
// two columns of rows, so the sheet is not too tall
const half = Math.ceil(rows.length / 2);
M('-background', '#1c1a18', ...rows.slice(0, half), '-append', tmp('colA'));
if (rows.length > half) { M('-background', '#1c1a18', ...rows.slice(half), '-append', tmp('colB')); M('-background', '#1c1a18', tmp('colA'), tmp('colB'), '-gravity', 'north', '+append', OUT); }
else fs.copyFileSync(tmp('colA'), OUT);
for (const r of rows) fs.rmSync(r); fs.rmSync(tmp('colA'), { force: true }); fs.rmSync(tmp('colB'), { force: true });
console.log(`wrote ${OUT}: ${rows.length} models`);
}
