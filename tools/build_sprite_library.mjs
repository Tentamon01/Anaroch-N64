// The sprite library: every 3D model there is, pre-rendered as the game's sprites, ready before the game needs them.
//   c_<name>   the 34 people (Anaroch_Engine/Models/VRM): stand, walk, punch, struck, die (the ghoul's set, 48x60)
//   m_<name>   the 63 creatures (Anaroch_Engine/public/models/creatures, Quaternius, CC0): stand, walk (fliers: hover),
//              and made from their idle pose: lunge (attack), recoil (struck), fall (die); scaled to their height
// Each lands in library/sprites/<name>/ (its sheets spr_<name>_<anim>_<dir>.png and header spr_<name>.h), OUT of the ROM
// (the Makefile takes only assets/): tools/use_sprite.sh <name> copies one into the game. Also writes library/index.json,
// library/README.md (the table) and library/contact.png (tools/library_sheet.mjs).
// usage: node tools/build_sprite_library.mjs [names...]   (none: all; already built ones are skipped unless named)
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, execFileSync } from 'node:child_process';
import { readHeader } from './library_sheet.mjs';

const ENGINE = 'G:/GitHub/Anaroch_Engine';
const LIB = 'library/sprites';
const PEOPLE_ANIMS = 'Idle_Loop:6,Walk_Loop:12,Punch_Cross:12,Hit_Chest:3,Death01:12';
const CREATURE_ANIMS = 'Idle:4,Walk:8,Lunge:8,Recoil:3,Fall:8';
const HEIGHT_K = 1.15;                                   // (the engine's heights: a person about 1.5; here metres)
const named = process.argv.slice(2);

const jobs = [];
for (const f of fs.readdirSync(`${ENGINE}/Models/VRM`).filter(f => f.endsWith('.vrm')).sort()) {
  const m = f.replace(/\.vrm$/, '');
  jobs.push({ name: `c_${m}`, kind: 'person', source: `Models/VRM/${f}`, args: ['--model', m, '--size', '48x60', '--anims', PEOPLE_ANIMS] });
}
const manifest = JSON.parse(fs.readFileSync(`${ENGINE}/public/models/manifest.json`, 'utf8'));
for (const [key, e] of Object.entries(manifest)) {
  if (!e.file || !e.file.startsWith('creatures/')) continue;
  const m = path.basename(e.file, '.glb'), h = +(e.height * HEIGHT_K).toFixed(2);
  if (jobs.some(j => j.name === `m_${m}`)) continue;
  jobs.push({ name: `m_${m}`, kind: 'creature', source: `public/models/${e.file}`, height: h, label: e.label,
    args: ['--creature', `${ENGINE}/public/models/${e.file}`, '--height', String(h), '--size', 'auto', '--anims', CREATURE_ANIMS] });
}
for (const f of fs.readdirSync(`${ENGINE}/public/models/creatures`).filter(f => f.endsWith('.glb'))) {   // (any not in the manifest)
  const m = path.basename(f, '.glb');
  if (!jobs.some(j => j.name === `m_${m}`)) jobs.push({ name: `m_${m}`, kind: 'creature', source: `public/models/creatures/${f}`, height: 1.15,
    args: ['--creature', `${ENGINE}/public/models/creatures/${f}`, '--height', '1.15', '--size', 'auto', '--anims', CREATURE_ANIMS] });
}

const todo = jobs.filter(j => named.length ? named.includes(j.name) : !fs.existsSync(path.join(LIB, j.name, `spr_${j.name}.h`)));
console.log(`${jobs.length} models, ${todo.length} to render`);
const run = j => new Promise(res => {
  const dir = path.join(LIB, j.name);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const p = spawn(process.execPath, ['tools/build_sprites.mjs', j.name, ...j.args, '--out', dir], { stdio: ['ignore', 'pipe', 'pipe'] });
  let err = '';
  p.stderr.on('data', d => { err += d; });
  p.on('close', code => { console.log(`${code ? 'FAILED' : 'ok    '} ${j.name}${code ? ': ' + err.split('\n').filter(l => /Error/.test(l))[0] : ''}`); res(); });
});
const workers = Math.max(2, Math.min(6, os.cpus().length - 2));
let next = 0;
await Promise.all(Array.from({ length: workers }, async () => { while (next < todo.length) await run(todo[next++]); }));

// the index: what each one is, its frame, its animations, what it takes in memory when loaded (all 8 directions)
const index = [];
for (const j of jobs) {
  const hf = path.join(LIB, j.name, `spr_${j.name}.h`);
  if (!fs.existsSync(hf)) continue;
  const h = readHeader(hf);
  const bytes = h.anims.reduce((s, a, ai) => s + h.cells[ai].reduce((t, [cw, ch]) => t + cw * ch * a.n, 0), 0);
  index.push({ name: j.name, kind: j.kind, source: j.source, height: j.height || 1.7, frame: `${h.W}x${h.H}`, anims: j.kind === 'person' ? PEOPLE_ANIMS : CREATURE_ANIMS, kb: Math.round(bytes / 1024) });
}
fs.writeFileSync('library/index.json', JSON.stringify(index, null, 1));
let md = `# The sprite library\n\nEvery 3D model there is, pre-rendered as the game's sprites (tools/build_sprite_library.mjs), kept out of the ROM until the\ngame needs one. To put one in the game: \`sh tools/use_sprite.sh <name>\` (copies its sheets into assets/ and its header\ninto src/), then \`#include "spr_<name>.h"\` and \`spr_load(&sprX, "<name>", SPR_<NAME>_W, SPR_<NAME>_H, SPR_<NAME>_ANCHOR_Y, spr_<name>_anim, spr_<name>_cell)\`.\n\n`;
md += `Animations, in the order the game's sprites use (SA_IDLE, SA_MOVE, SA_ATTACK, SA_HIT, SA_DEATH):\n- people (c_): ${PEOPLE_ANIMS}\n- creatures (m_): ${CREATURE_ANIMS} (Walk is the hover for the fliers; Lunge, Recoil and Fall are made from the idle pose)\n\n`;
md += `KB: the memory the sheets take when loaded (8 directions, 256 colours). Free memory in the game is about 1 MB: the\nbig ones would want fewer frames or directions before they go in.\n\n| name | kind | height (m) | frame | KB | source |\n|---|---|---|---|---|---|\n`;
for (const e of index) md += `| ${e.name} | ${e.kind} | ${e.height} | ${e.frame} | ${e.kb} | ${e.source} |\n`;
md += `\nlibrary/contact.png shows each one standing, walking, attacking and dead (direction 1, the game's scale).\n`;
fs.writeFileSync('library/README.md', md);
execFileSync(process.execPath, ['tools/library_sheet.mjs', LIB, 'library/contact.png'], { stdio: 'inherit' });
console.log(`library: ${index.length} models, ${Math.round(index.reduce((s, e) => s + e.kb, 0) / 1024)} MB of sheets in memory terms`);
