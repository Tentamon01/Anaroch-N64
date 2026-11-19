// Pictures of the sprite library, as the sprites are: every frame side by side, three times their size, sharp pixels, on
// grey.
//   library/sprites/<name>/preview.png   a row per animation (stand, walk, attack, struck, die), every frame
//   library/contact.png                  every model standing (its idle frames), with its name, eight to a row
// usage: node tools/library_sheet.mjs [library dir = library/sprites] [contact = library/contact.png] [names...]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const LIB = process.argv[2] || 'library/sprites', OUT = process.argv[3] || 'library/contact.png';
const only = process.argv.slice(4);
const M = (...a) => execFileSync('magick', a.flat(), { maxBuffer: 1 << 28 });
const ZOOM = 3, BG = '#505050';
const tmp = n => path.resolve('out', `_lib_${n}.png`);

// one model's header: its frame size and feet, per animation its frame count, per animation and direction its cell
export function readHeader(file) {
  const h = fs.readFileSync(file, 'utf8');
  const name = h.match(/static const struct \{ int frames; float secs; int loop; \} spr_(\w+)_anim/)[1];
  const num = k => +h.match(new RegExp(`#define SPR_${name.toUpperCase()}_${k} (\\d+)`))[1];
  const anims = [...h.match(/_anim\[\d+\] = \{(.*)\};/)[1].matchAll(/\{(\d+), ([\d.]+)f, (\d)\}/g)].map(m => ({ n: +m[1], secs: +m[2], loop: !!+m[3] }));
  const cellRows = [...h.match(/_cell\[\d+\]\[8\] = \{(.*)\};/)[1].matchAll(/\{\{(.*?)\}\}/g)].map(m => [...m[1].matchAll(/(\d+), (\d+), (\d+), (\d+)/g)].map(q => q.slice(1).map(Number)));
  return { name, W: num('W'), H: num('H'), AY: num('ANCHOR_Y'), anims, cells: cellRows };
}

// the frames of one animation as the sheet holds them (side by side, already lined up), on grey; the people facing us,
// the creatures turned a little (a wolf seen head on is a stick)
function strip(dir, name, hd, a, out) {
  const d = name.startsWith('m_') ? 1 : 0;
  M(path.join(dir, `spr_${name}_${a}_${d}.png`), '-background', BG, '-flatten', out);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  fs.mkdirSync('out', { recursive: true });
  const names = fs.readdirSync(LIB).filter(d => fs.existsSync(path.join(LIB, d, `spr_${d}.h`)) && (!only.length || only.includes(d))).sort();
  const tiles = [];
  for (const d of names) {
    const dir = path.join(LIB, d), hd = readHeader(path.join(dir, `spr_${d}.h`));
    // its preview: the five animations, one under the other
    const rows = hd.anims.map((_, a) => { strip(dir, d, hd, a, tmp(`${d}_r${a}`)); return tmp(`${d}_r${a}`); });
    M('-background', BG, ...rows, '-gravity', 'west', '-append', '-filter', 'point', '-resize', `${ZOOM * 100}%`, path.join(dir, 'preview.png'));
    rows.forEach(r => fs.rmSync(r));
    // its tile on the contact sheet: standing (the idle frames), the name under it
    strip(dir, d, hd, 0, tmp(`${d}_idle`));
    M(tmp(`${d}_idle`), '-filter', 'point', '-resize', `${ZOOM * 100}%`, '-background', BG, '-gravity', 'south', '-splice', '0x22',
      '-fill', '#f0e6d0', '-font', 'assets/hud.ttf', '-pointsize', '18', '-annotate', '+0+2', d, tmp(`${d}_tile`));
    fs.rmSync(tmp(`${d}_idle`));
    tiles.push(tmp(`${d}_tile`));
  }
  // eight to a row, each row as tall as its tallest
  const rowFiles = [];
  for (let i = 0; i < tiles.length; i += 8) {
    const f = tmp(`row${i}`);
    M('-background', '#2a2826', ...tiles.slice(i, i + 8).flatMap(t => ['(', t, '-bordercolor', '#2a2826', '-border', '6', ')']), '-gravity', 'south', '+append', f);
    rowFiles.push(f);
  }
  M('-background', '#2a2826', ...rowFiles, '-gravity', 'west', '-append', '+repage', OUT);
  [...tiles, ...rowFiles].forEach(f => fs.rmSync(f));
  console.log(`wrote ${names.length} previews (library/sprites/<name>/preview.png) and ${OUT}`);
}
