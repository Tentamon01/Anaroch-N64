// The title's logo: ANAROCH in the HUD's capitals, cast gold (light at the top, bronze at the foot), a dark edge round
// the letters and a blood-red glow behind them; a line under it. Writes assets/title_logo.png (RGBA32, shown on the title
// screen only and freed after).
// usage: node tools/build_title.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const W = 560, H = 150, T = n => path.resolve('out', `_title_${n}.png`), M = (...a) => execFileSync('magick', a);
M('-size', `${W}x${H}`, 'xc:black', '-font', 'assets/hud.ttf', '-pointsize', '92', '-fill', 'white', '-gravity', 'center', '-annotate', '+0-8', 'ANAROCH',
  '-fill', 'white', '-draw', `rectangle ${W / 2 - 170},${H - 26} ${W / 2 + 170},${H - 23}`, T('mask'));
M('-size', `${W}x${H}`, 'gradient:#fff2b8-#7a4a1c', T('gold'));
M(T('gold'), T('mask'), '-alpha', 'off', '-compose', 'copy_opacity', '-composite', T('text'));
M('-size', `${W}x${H}`, 'xc:#140806', '(', T('mask'), '-morphology', 'dilate', 'disk:3', ')', '-alpha', 'off', '-compose', 'copy_opacity', '-composite', T('edge'));
M('-size', `${W}x${H}`, 'xc:#a00e0a', '(', T('mask'), '-morphology', 'dilate', 'disk:4', '-blur', '0x10', '-level', '0%,130%', ')', '-alpha', 'off', '-compose', 'copy_opacity', '-composite', T('glow'));
M(T('glow'), T('edge'), '-compose', 'over', '-composite', T('text'), '-compose', 'over', '-composite', 'PNG32:assets/title_logo.png');
for (const n of ['mask', 'gold', 'text', 'edge', 'glow']) fs.rmSync(T(n), { force: true });
console.log('wrote assets/title_logo.png');
