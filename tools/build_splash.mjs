// The studio's splash: TENTA GAMES in silver capitals under an emblem (a ringed T: a blade for its stem, a crossguard
// for its arms), a faint blue glow behind. The game fades it in, sweeps a gleam across it and fades it out.
// Writes assets/title_tenta.png (RGBA32: shown only on the splash, freed after).
// usage: node tools/build_splash.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const W = 420, H = 200, T = n => path.resolve('out', `_sp_${n}.png`), M = (...a) => execFileSync('magick', a.flat());
// the mask: the emblem (a ring, the T as a sword point down), the words under it
M('-size', `${W}x${H}`, 'xc:black', '-fill', 'none', '-stroke', 'white', '-strokewidth', '6', '-draw', `circle ${W / 2},62 ${W / 2},20`,
  '-stroke', 'none', '-fill', 'white',
  '-draw', `polygon ${W / 2 - 34},44 ${W / 2 + 34},44 ${W / 2 + 34},54 ${W / 2 - 34},54`,            // the crossguard: the T's arms
  '-draw', `polygon ${W / 2 - 6},54 ${W / 2 + 6},54 ${W / 2 + 6},88 ${W / 2},100 ${W / 2 - 6},88`,   // the blade: its stem, to a point
  '-draw', `circle ${W / 2},38 ${W / 2},33`,                                                          // the pommel
  '-font', 'assets/hud.ttf', '-pointsize', '50', '-gravity', 'north', '-annotate', '+0+118', 'TENTA GAMES', T('mask'));
M('-size', `${W}x${H}`, 'gradient:#ffffff-#8a96a8', T('silver'));
M(T('silver'), T('mask'), '-alpha', 'off', '-compose', 'copy_opacity', '-composite', T('text'));
M('-size', `${W}x${H}`, 'xc:#3a6aff', '(', T('mask'), '-morphology', 'dilate', 'disk:3', '-blur', '0x9', '-level', '0%,160%', ')', '-alpha', 'off', '-compose', 'copy_opacity', '-composite',
  '-channel', 'A', '-evaluate', 'multiply', '0.55', '+channel', T('glow'));
M(T('glow'), T('text'), '-compose', 'over', '-composite', 'PNG32:assets/title_tenta.png');
for (const n of ['mask', 'silver', 'text', 'glow']) fs.rmSync(T(n), { force: true });
console.log('wrote assets/title_tenta.png');
