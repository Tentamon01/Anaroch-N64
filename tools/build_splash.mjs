// The studio's splash: TENTA GAMES, bone-white capitals fading into crimson, under an emblem: a ring pierced through by
// a tentacle, a drop of blood falling from its tip; a dark red glow behind. The game fades it in after the man is taken.
// Writes assets/title_tenta.png (RGBA32: shown only on the splash, freed after).
// usage: node tools/build_splash.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const W = 420, H = 210, T = n => path.resolve('out', `_sp_${n}.png`), M = (...a) => execFileSync('magick', a.flat());
// the tentacle of the emblem: a tapering curve from low left, through the ring, curling up at its tip (rounds along it)
const cx = W / 2, cy = 64, pts = [];
for (let i = 0; i <= 60; i++) {                          // (a sweep up through the ring, its tip curling back down like a hook)
  const s = i / 60;
  let x, y;
  if (s < 0.72) { const k = s / 0.72; x = cx - 92 + 150 * k; y = cy + 44 - 84 * k + 18 * Math.sin(k * 3.14159); }
  else { const k = (s - 0.72) / 0.28, a = -2.4 + k * 3.6; x = cx + 58 + 16 * Math.cos(a) + 16 * Math.cos(-2.4) * -1; y = cy - 40 + 16 * Math.sin(a) - 16 * Math.sin(-2.4); }
  pts.push([x, y, 11 * (1 - 0.85 * s) + 1.5]);
}
const rounds = (fill, grow = 0, every = 1) => pts.filter((_, i) => i % every === 0).map(([x, y, r]) => ['-fill', fill, '-draw', `circle ${x.toFixed(1)},${y.toFixed(1)} ${(x + r + grow).toFixed(1)},${y.toFixed(1)}`]).flat();
const tip = pts[pts.length - 1];
// the parts: the ring (back half behind the tentacle, front half over it), the tentacle, its suckers, the drop
M('-size', `${W}x${H}`, 'xc:none', '-fill', 'none', '-stroke', '#d8c8b4', '-strokewidth', '7', '-draw', `arc ${cx - 40},${cy - 40} ${cx + 40},${cy + 40} 180 360`, T('ringback'));
M('-size', `${W}x${H}`, 'xc:none', '-fill', 'none', '-stroke', '#e8dccb', '-strokewidth', '7', '-draw', `arc ${cx - 40},${cy - 40} ${cx + 40},${cy + 40} 0 180`, T('ringfront'));
M('-size', `${W}x${H}`, 'xc:none', ...rounds('#1e0c14', 1.5), ...rounds('#5a1a2a'), ...rounds('#8a3448', -4, 2), T('tent'));
M('-size', `${W}x${H}`, 'xc:none', ...pts.filter((_, i) => i % 5 === 2 && i < 52).map(([x, y, r]) => ['-fill', '#e0a0b0', '-draw', `circle ${(x + r * 0.3).toFixed(1)},${(y + r * 0.55).toFixed(1)} ${(x + r * 0.3 + r * 0.35).toFixed(1)},${(y + r * 0.55).toFixed(1)}`]).flat(), T('suckers'));
M('-size', `${W}x${H}`, 'xc:none', '-fill', '#c8101a', '-draw', `circle ${tip[0] + 2},${tip[1] + 14} ${tip[0] + 6},${tip[1] + 14}`, '-draw', `polygon ${tip[0] - 2},${tip[1] + 13} ${tip[0] + 6},${tip[1] + 13} ${tip[0] + 2},${tip[1] + 4}`, T('drop'));
// the words: bone at the top, crimson at the bottom
M('-size', `${W}x${H}`, 'xc:black', '-fill', 'white', '-font', 'assets/hud.ttf', '-pointsize', '52', '-gravity', 'north', '-annotate', '+0+128', 'TENTA GAMES', T('mask'));
M('-size', `${W}x${H}`, 'gradient:#f2e6d4-#8a0a10', T('blood'));
M(T('blood'), T('mask'), '-alpha', 'off', '-compose', 'copy_opacity', '-composite', T('text'));
// the glow: dark red, behind all of it
M(T('ringback'), T('tent'), '-compose', 'over', '-composite', T('ringfront'), '-compose', 'over', '-composite', T('text'), '-compose', 'over', '-composite', '-alpha', 'extract', T('shape'));
M('-size', `${W}x${H}`, 'xc:#b00810', '(', T('shape'), '-morphology', 'dilate', 'disk:3', '-blur', '0x10', '-level', '0%,150%', ')', '-alpha', 'off', '-compose', 'copy_opacity', '-composite',
  '-channel', 'A', '-evaluate', 'multiply', '0.6', '+channel', T('glow'));
M(T('glow'), T('ringback'), '-compose', 'over', '-composite', T('tent'), '-compose', 'over', '-composite', T('suckers'), '-compose', 'over', '-composite',
  T('ringfront'), '-compose', 'over', '-composite', T('drop'), '-compose', 'over', '-composite', T('text'), '-compose', 'over', '-composite', 'PNG32:assets/title_tenta.png');
// the studio's seal (docs/seal.html, look A with the eye in its middle, rendered at 840 pixels into tools/seal_840.png):
// the emblem in place of the ring and tentacle above, over the same big words; the same dark red glow behind them
if (fs.existsSync('tools/seal_840.png')) {
  M('tools/seal_840.png', '-resize', '124x124', '-background', 'none', '-gravity', 'north', '-extent', `${W}x${H}`, T('seal0'));
  M(T('seal0'), T('text'), '-compose', 'over', '-composite', T('seal'));
  M(T('seal'), '-alpha', 'extract', T('sshape'));
  M('-size', `${W}x${H}`, 'xc:#b00810', '(', T('sshape'), '-morphology', 'dilate', 'disk:3', '-blur', '0x10', '-level', '0%,150%', ')', '-alpha', 'off', '-compose', 'copy_opacity', '-composite',
    '-channel', 'A', '-evaluate', 'multiply', '0.6', '+channel', T('sglow'));
  M(T('sglow'), T('seal'), '-compose', 'over', '-composite', 'PNG32:assets/title_tenta.png');
}
for (const n of ['ringback', 'ringfront', 'tent', 'suckers', 'drop', 'mask', 'blood', 'text', 'shape', 'glow', 'seal', 'seal0', 'sshape', 'sglow']) fs.rmSync(T(n), { force: true });
console.log('wrote assets/title_tenta.png');

// ---------------------------------------------------------------- the splash's scene (the game plays it)
// A man of today walks in from the right; a tentacle comes out of the dark on the left, takes his ankle, pulls his feet
// from under him and drags him off into the dark; behind him, where he was dragged, TENTA GAMES is left.
// The man: build.sh renders him first (spr_guy: Walk_Loop, Hit_Chest, Death01, his left ankle tracked, facing left). Only
// his left-facing frames are kept, laid out in rows (the RDP takes textures up to 1024 wide): assets/sg_<anim>.png, and
// src/splash_guy.h. The tentacle is drawn by the game from two small pictures: a round of its flesh, a sucker.
if (fs.existsSync('src/spr_guy.h')) {                 // (else kept from the last time the man was rendered)
  const hdr = fs.readFileSync('src/spr_guy.h', 'utf8');
  const DIR = 6;
  const anims = [...hdr.match(/spr_guy_anim\[\d+\] = \{(.*)\};/)[1].matchAll(/\{(\d+), ([\d.]+)f, (\d)\}/g)].map(m => ({ n: +m[1], secs: +m[2] }));
  const cellRows = hdr.match(/spr_guy_cell\[\d+\]\[8\] = \{(.*)\};/)[1];
  const cells = [...cellRows.matchAll(/\{\{(.*?)\}\}/g)].map(m => [...m[1].matchAll(/(\d+), (\d+), (\d+), (\d+)/g)].map(q => q.slice(1).map(Number)));
  const track = hdr.match(/spr_guy_track(\[\d+\]\[\d+\]\[2\]) = (\{.*\});/);
  const anchorY = +hdr.match(/SPR_GUY_ANCHOR_Y (\d+)/)[1], FWg = +hdr.match(/SPR_GUY_W (\d+)/)[1];
  const rows = [];
  anims.forEach((a, ai) => {
    const [cw, ch, x0, y0] = cells[ai][DIR], cols = Math.floor(1024 / cw);
    const src = `assets/spr_guy_${ai}_${DIR}.png`, strips = [];
    for (let r = 0; r * cols < a.n; r++) {
      const k = Math.min(cols, a.n - r * cols);
      M(src, '-crop', `${k * cw}x${ch}+${r * cols * cw}+0`, '+repage', T(`row${r}`)); strips.push(T(`row${r}`));
    }
    M('-background', 'none', ...strips, '-append', '-background', 'black', '-alpha', 'background', '-dither', 'None', '-colors', '255', `PNG8:assets/sg_${ai}.png`);
    strips.forEach(f => fs.rmSync(f, { force: true }));
    rows.push(`{${a.n}, ${a.secs.toFixed(3)}f, ${cols}, ${cw}, ${ch}, ${x0}, ${y0}}`);
  });
  for (const f of fs.readdirSync('assets')) if (f.startsWith('spr_guy_')) fs.rmSync(path.join('assets', f));
  let h = '// Generated by tools/build_splash.mjs. Do not edit.\n#pragma once\n';
  h += `// the man of the splash, facing left: per animation (0 walking, 1 struck, 2 falling): frames, seconds, frames a row in its\n// sheet sg_<anim>, the cell's size, where it sits in the full ${FWg}-wide frame whose feet are at row ${anchorY}\n`;
  h += `#define SG_W ${FWg}\n#define SG_ANCHOR_Y ${anchorY}\nstatic const struct { int frames; float secs; int cols, cw, ch, x0, y0; } sgAnim[${anims.length}] = {${rows.join(', ')}};\n`;
  h += `// his left ankle per animation and frame: pixels from his feet's anchor\nstatic const float sgAnkle${track[1]} = ${track[2]};\n`;
  fs.writeFileSync('src/splash_guy.h', h);
  fs.rmSync('src/spr_guy.h', { force: true });

  // the tentacle's flesh: a dark, wet round, lit from above left, mottled; and a sucker (a pale ring, dark inside)
  M('-size', '32x32', 'xc:none', '-fill', '#24141e', '-draw', 'circle 16,16 16,1', T('tdisc'));
  M('-size', '32x32', 'xc:none', '-fill', '#7a4a66', '-draw', 'circle 12,11 12,3', '-blur', '0x4', T('thi'));
  M('-size', '32x32', 'xc:none', '-fill', '#e8c8d8', '-draw', 'circle 10,9 10,7', '-blur', '0x1.2', T('tspec'));
  M('-size', '32x32', '-seed', '5', 'plasma:fractal', '-colorspace', 'gray', '-blur', '0x1', '-level', '30%,70%', T('tmot'));
  M(T('tdisc'), T('thi'), '-compose', 'screen', '-composite', '(', T('tmot'), '-level', '-40%,100%', ')', '-compose', 'multiply', '-composite',
    T('tdisc'), '-compose', 'dst_in', '-composite', T('tspec'), '-compose', 'screen', '-composite', T('tdisc'), '-compose', 'dst_in', '-composite',
    '-background', 'black', '-alpha', 'background', 'PNG32:assets/title_tent.png');
  M('-size', '16x16', 'xc:none', '-fill', '#d8a2b0', '-draw', 'circle 8,8 8,1.5', '-fill', '#5a2034', '-draw', 'circle 8,8 8,4.5', '-fill', '#f0d0d8', '-draw', 'circle 6,5 6,4', 'PNG32:assets/title_sucker.png');
  for (const n of ['tdisc', 'thi', 'tspec', 'tmot']) fs.rmSync(T(n), { force: true });
  console.log('wrote assets/sg_*.png, src/splash_guy.h, assets/title_tent.png, title_sucker.png');
}
// the splash's lights: a smooth round glow (grey; the game colours it and stretches it), finely dithered against banding
M('-size', '64x64', 'radial-gradient:white-black', '-evaluate', 'pow', '1.6', '(', '-size', '64x64', 'xc:gray50', '+noise', 'Uniform', '-colorspace', 'gray', '-evaluate', 'multiply', '0.03', ')', '-compose', 'plus', '-composite',
  '-colorspace', 'gray', '-depth', '8', 'PNG8:assets/tg_spot.png');
console.log('wrote assets/tg_spot.png');
