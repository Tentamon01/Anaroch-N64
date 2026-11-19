// Exports the sprite library as plain PNGs anyone can open: full colour with real transparency (not the game's 256-colour
// sheets). Per model a folder with one picture per animation (stand, walk, attack, hit, death): a row per direction (8),
// a column per frame, every frame in a same-size box so they line up, feet on the same line; plus a preview on grey.
// usage: node tools/export_for_friend.mjs [out = sprites_for_friend]
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { readHeader } from './library_sheet.mjs';

const LIB = 'library/sprites', OUT = process.argv[2] || 'sprites_for_friend';
const PEOPLE = ['idle', 'walk', 'punch', 'hit', 'death'], CREATURE = ['idle', 'walk', 'attack', 'hit', 'death'];
const DIRS = ['front', 'front-right', 'right', 'back-right', 'back', 'back-left', 'left', 'front-left'];   // (as the game numbers them: 0 faces the camera, turning)
const magick = args => new Promise((res, rej) => { const p = spawn('magick', args); let e = ''; p.stderr.on('data', d => { e += d; }); p.on('close', c => c ? rej(new Error(e)) : res()); });

fs.rmSync(OUT, { recursive: true, force: true });
const jobs = [];
for (const d of fs.readdirSync(LIB).sort()) {
  const dir = path.join(LIB, d), hf = path.join(dir, `spr_${d}.h`);
  if (!fs.existsSync(hf)) continue;
  const hd = readHeader(hf), names = d.startsWith('c_') ? PEOPLE : CREATURE;
  const dst = path.join(OUT, d.startsWith('c_') ? 'people' : 'creatures', d.replace(/^[cm]_/, ''));
  fs.mkdirSync(dst, { recursive: true });
  hd.anims.forEach((an, a) => {
    const args = [];
    for (let k = 0; k < 8; k++) {
      const [cw, ch, x0, y0] = hd.cells[a][k];
      args.push('(', path.join(dir, `spr_${d}_${a}_${k}.png`), '-crop', `${cw}x${ch}`, '+repage', '-background', 'none', '-extent', `${hd.W}x${hd.H}-${x0}-${y0}`, '+append', ')');
    }
    args.push('-background', 'none', '-append', `PNG32:${path.join(dst, `${names[a]}.png`)}`);
    jobs.push(() => magick(args));
  });
  jobs.push(() => magick([path.join(dir, 'preview.png'), `PNG32:${path.join(dst, 'preview_on_grey.png')}`]));
  fs.writeFileSync(path.join(dst, 'info.txt'), `${d.replace(/^[cm]_/, '')}\nframe size ${hd.W}x${hd.H} px; feet at row ${hd.AY}, centred\n` +
    hd.anims.map((an, a) => `${names[a]}.png: ${an.n} frames, ${an.secs.toFixed(2)} s${an.loop ? ', loops' : ''}`).join('\n') +
    `\nrows, top to bottom: ${DIRS.join(', ')}\n`);
}
let next = 0, done = 0;
await Promise.all(Array.from({ length: Math.max(2, os.cpus().length - 2) }, async () => { while (next < jobs.length) { await jobs[next++](); if (++done % 100 === 0) console.log(`${done}/${jobs.length}`); } }));
fs.copyFileSync('library/contact.png', path.join(OUT, 'overview_all_models.png'));
fs.writeFileSync(path.join(OUT, 'README.txt'), `Anaroch sprites: 97 models rendered as game sprites (people/ 34, creatures/ 63).

Each model's folder:
  idle.png walk.png attack.png (people: punch.png) hit.png death.png
      PNG with transparency. One row per direction (front, front-right, right, back-right, back, back-left, left, front-left),
      one column per frame; every frame has the same size, so they line up. info.txt gives the frame size and timing.
  preview_on_grey.png   every frame of the five animations, 3x size, on grey, to look at.
overview_all_models.png   every model standing.

Creatures' attack, hit and death are made from their idle pose (a lunge, a recoil, a fall onto their side).
Models: Medieval Characters pack (people) and Quaternius Ultimate Animated Animals / Ultimate Monsters (creatures, CC0).
`);
console.log(`exported ${fs.readdirSync(path.join(OUT, 'people')).length} people and ${fs.readdirSync(path.join(OUT, 'creatures')).length} creatures to ${OUT}`);
