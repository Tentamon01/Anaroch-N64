// The title's picture (640x480, CI8): night over Stormreach. A blood-red horizon under storm clouds, a pale moon, a
// fork of lightning; on the far hill the Ruined Abbey, its windows burning; out of it the dead come down through a
// field of graves, ghouls and skeletons (the game's own characters, rendered large and walked toward us, nearly black
// against the glow); on a rock in front the hero, from behind, sword in hand (the game's hero in plate, rendered large
// at eye level). The logo over it all. Uses assets/spr_title{hero,ghoul,skel}_* (build.sh renders them first).
// Writes assets/title_bg.png and assets/title_logo.png.
// usage: node tools/build_title.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const W = 640, H = 480, O = n => path.resolve('out', `_tb_${n}.png`), M = (...a) => execFileSync('magick', a.flat(), { maxBuffer: 1 << 26 });
let seed = 11; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

// ---------------------------------------------------------------- the logo (as before)
{
  const LW = 560, LH = 150, T = n => O(`logo_${n}`);
  M('-size', `${LW}x${LH}`, 'xc:black', '-font', 'assets/hud.ttf', '-pointsize', '92', '-fill', 'white', '-gravity', 'center', '-annotate', '+0-8', 'ANAROCH',
    '-fill', 'white', '-draw', `rectangle ${LW / 2 - 170},${LH - 26} ${LW / 2 + 170},${LH - 23}`, T('mask'));
  M('-size', `${LW}x${LH}`, 'gradient:#fff2b8-#7a4a1c', T('gold'));
  M(T('gold'), T('mask'), '-alpha', 'off', '-compose', 'copy_opacity', '-composite', T('text'));
  M('-size', `${LW}x${LH}`, 'xc:#140806', '(', T('mask'), '-morphology', 'dilate', 'disk:3', ')', '-alpha', 'off', '-compose', 'copy_opacity', '-composite', T('edge'));
  M('-size', `${LW}x${LH}`, 'xc:#a00e0a', '(', T('mask'), '-morphology', 'dilate', 'disk:4', '-blur', '0x10', '-level', '0%,130%', ')', '-alpha', 'off', '-compose', 'copy_opacity', '-composite', T('glow'));
  M(T('glow'), T('edge'), '-compose', 'over', '-composite', T('text'), '-compose', 'over', '-composite', 'PNG32:assets/title_logo.png');
}

// ---------------------------------------------------------------- the sky: storm clouds lit red from below, the moon
M('-size', `${W}x${H}`, 'gradient:#140c1c-#e86a28', O('grad'));
M('-size', `${W}x${H}`, '-seed', '7', 'plasma:fractal', '-blur', '0x4', '-colorspace', 'gray', '-level', '25%,95%', O('cloud'));
M(O('grad'), '(', O('cloud'), '-level', '-90%,100%', ')', '-compose', 'multiply', '-composite', O('sky0'));
// the moon behind thin cloud, with a halo
M('-size', `${W}x${H}`, 'xc:none', '-fill', '#e8e0cc', '-draw', 'circle 584,196 584,220', O('moon'));
M(O('moon'), '-blur', '0x22', '-channel', 'A', '-evaluate', 'multiply', '0.7', '+channel', O('halo'));
M(O('sky0'), O('halo'), '-compose', 'screen', '-composite', O('moon'), '-compose', 'over', '-composite', O('sky1'));
M(O('sky1'), '(', O('cloud'), '-level', '45%,100%', '-fill', '#2a1418', '-colorize', '60', '-alpha', 'copy', '-channel', 'A', '-evaluate', 'multiply', '0.35', '+channel', ')', '-compose', 'over', '-composite', O('sky'));

// ---------------------------------------------------------------- drawing with polygons and lines
const draw = [];                                   // [colour, magick draw primitive]
const poly = (c, pts) => draw.push(['-fill', c, '-stroke', 'none', '-draw', `polygon ${pts.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ')}`]);
const line = (c, w, a, b) => draw.push(['-stroke', c, '-strokewidth', String(w), '-fill', 'none', '-draw', `line ${a[0].toFixed(1)},${a[1].toFixed(1)} ${b[0].toFixed(1)},${b[1].toFixed(1)}`]);
const rect = (c, x0, y0, x1, y1) => draw.push(['-fill', c, '-stroke', 'none', '-draw', `rectangle ${x0},${y0} ${x1},${y1}`]);
function layer(name, base = 'xc:none') { M('-size', `${W}x${H}`, base, ...draw.flat(), O(name)); draw.length = 0; }
function ridge(y0, amp, step, c) { const pts = [[0, H]]; for (let x = 0; x <= W; x += step) pts.push([x, y0 + Math.sin(x * 0.013 + y0) * amp * 0.5 + (rnd() - 0.5) * amp]); pts.push([W, H]); poly(c, pts); }

// far hills, and the Abbey's hill
ridge(296, 22, 16, '#3a1a20');
poly('#1c0e14', [[300, H], [330, 318], [400, 296], [470, 286], [560, 292], [640, 312], [640, H]]);
layer('hills');
// the Ruined Abbey: a nave, towers, a broken spire, burning windows
const AB = '#0d080b';
poly('#120a0e', [[340, H], [362, 330], [390, 304], [420, 296], [520, 294], [556, 302], [590, 326], [620, H]]);   // its hill
rect(AB, 392, 236, 548, 312);                                   // the nave
poly(AB, [[388, 238], [470, 196], [552, 238]]);                 // its roof, broken
poly('rgba(0,0,0,0)', [[470, 196], [486, 210], [478, 222]]);
rect(AB, 396, 190, 426, 312); poly(AB, [[392, 192], [411, 150], [430, 192]]);         // west tower
rect(AB, 516, 176, 546, 312); poly(AB, [[512, 178], [531, 120], [538, 140], [546, 128], [550, 178]]);   // the broken spire
rect(AB, 455, 212, 470, 312);
layer('abbeyBody');
for (const [x, y, w, h] of [[404, 206, 6, 12], [416, 206, 6, 12], [524, 196, 6, 14], [536, 196, 5, 14], [440, 250, 7, 16], [456, 250, 7, 16], [482, 250, 7, 16], [498, 250, 7, 16], [514, 250, 7, 16]]) {
  draw.push(['-fill', '#ff6a20', '-draw', `roundrectangle ${x},${y} ${x + w},${y + h} 3,3`]);
}
layer('windows');
M(O('abbeyBody'), '(', O('windows'), '-blur', '0x5', ')', '-compose', 'screen', '-composite', O('windows'), '-compose', 'over', '-composite', O('abbeyglow'));
// lightning from the clouds to the hill behind the abbey
{ let x = 228, y = 0; const pts = [[x, y]]; while (y < 240) { x += (rnd() - 0.5) * 26; y += 12 + rnd() * 14; pts.push([x, y]); }
  for (let i = 0; i + 1 < pts.length; i++) line('#f0f4ff', 2, pts[i], pts[i + 1]);
  let bx = pts[4][0], by = pts[4][1]; for (let k = 0; k < 5; k++) { const nx = bx + 8 + rnd() * 14, ny = by + 10 + rnd() * 12; line('#c8d4ff', 1, [bx, by], [nx, ny]); bx = nx; by = ny; } }
layer('bolt');
M(O('bolt'), '(', '+clone', '-blur', '0x7', ')', '-compose', 'screen', '-composite', O('boltglow'));

// the near ground: a field of graves going down toward us, dead trees, the hero's rock
ridge(352, 10, 20, '#5a2416');
for (let i = 0; i < 46; i++) {                                   // graves and crosses, bigger as they come near
  const t = rnd(), y = 366 + t * 90, s = 0.5 + t * 1.6, x = rnd() * W;   // (below the ground's edge, which is at 342 to 362)
  if (x < 250 && y > 400) continue;
  const c = t < 0.5 ? '#140809' : '#0a0506';
  if (rnd() < 0.5) { rect(c, x - 1.5 * s, y - 14 * s, x + 1.5 * s, y); rect(c, x - 5 * s, y - 10 * s, x + 5 * s, y - 7.5 * s); }
  else draw.push(['-fill', c, '-draw', `roundrectangle ${(x - 5 * s).toFixed(1)},${(y - 12 * s).toFixed(1)} ${(x + 5 * s).toFixed(1)},${y.toFixed(1)} ${(3 * s).toFixed(1)},${(3 * s).toFixed(1)}`]);
}
function tree(x, y, len, ang, w, depth) {                        // a dead tree: branches forking, thinning
  const x1 = x + Math.cos(ang) * len, y1 = y + Math.sin(ang) * len;
  line('#050304', w, [x, y], [x1, y1]);
  if (depth <= 0) return;
  for (let k = 0; k < 2 + (rnd() < 0.3 ? 1 : 0); k++) tree(x1, y1, len * (0.62 + rnd() * 0.15), ang + (rnd() - 0.5) * 1.3, Math.max(1, w * 0.6), depth - 1);
}
tree(600, 420, 70, -Math.PI / 2 - 0.15, 9, 5); tree(312, 372, 34, -Math.PI / 2 + 0.1, 4, 4); tree(26, 360, 46, -Math.PI / 2 + 0.2, 5, 4);
poly('#030203', [[0, H], [0, 392], [40, 384], [96, 380], [150, 386], [205, 398], [250, 420], [282, 452], [292, H]]);   // the hero's rock
layer('ground');

// ---------------------------------------------------------------- the horde: the dead coming down from the abbey
function framesOf(name) {                                         // the four walking frames, facing us
  const file = `assets/spr_${name}_0_0.png`, wh = M(file, '-format', '%w %h', 'info:').toString().split(' ').map(Number);
  return { file, fw: wh[0] / 4, fh: wh[1] };
}
const G = framesOf('titleghoul'), S = framesOf('titleskel');
const horde = [];
for (let i = 0; i < 34; i++) {
  const t = Math.pow(rnd(), 0.8);                                 // 0 at the abbey's door, 1 near us
  const x = 470 + (rnd() - 0.5) * (60 + t * 330) - t * 30, y = 304 + t * 156, s = 0.18 + t * 0.95;
  if (x < 270 && y > 380) continue;
  horde.push({ x, y, s, kind: rnd() < 0.35 ? S : G, f: Math.floor(rnd() * 4) });
}
horde.sort((a, b) => a.y - b.y);
let hordeArgs = ['-size', `${W}x${H}`, 'xc:none'];
for (const h of horde) {
  const k = h.kind, w = Math.max(2, Math.round(k.fw * h.s)), hh = Math.max(2, Math.round(k.fh * h.s));
  // nearly black against the glow, a little of their own colour on the near ones; two red eyes
  hordeArgs.push('(', k.file, '-crop', `${k.fw}x${k.fh}+${h.f * k.fw}+0`, '+repage', '-resize', `${w}x${hh}`, '-fill', '#060203', '-colorize', '93', ')',
    '-geometry', `+${Math.round(h.x - w / 2)}+${Math.round(h.y - hh * 0.92)}`, '-compose', 'over', '-composite');
  // two red eyes in the head (a seventh of the way down, near the middle)
  const ex = h.x, ey = h.y - hh * 0.92 + hh * 0.14, r = Math.max(0.6, h.s * 1.6), gap = Math.max(1, h.s * 3.2);
  hordeArgs.push('-fill', '#ff3a10', '-stroke', 'none', '-draw', `circle ${(ex - gap).toFixed(1)},${ey.toFixed(1)} ${(ex - gap + r).toFixed(1)},${ey.toFixed(1)}`,
    '-draw', `circle ${(ex + gap).toFixed(1)},${ey.toFixed(1)} ${(ex + gap + r).toFixed(1)},${ey.toFixed(1)}`);
}
M(...hordeArgs, O('horde'));
// red haze in the valley, behind and among them
M('-size', `${W}x${H}`, 'xc:none', '-fill', '#d8501c', '-draw', 'ellipse 430,322 320,70 0,360', '-blur', '0x34', '-channel', 'A', '-evaluate', 'multiply', '0.85', '+channel', O('haze'));

// ---------------------------------------------------------------- the hero on his rock, from behind
const hero = 'assets/spr_titlehero_0_3.png';
const hw = +M(hero, '-format', '%w', 'info:').toString(), hh = +M(hero, '-format', '%h', 'info:').toString();
// dark, lit at the edge by the red glow before him
M(hero, '-fill', '#120a0a', '-colorize', '55', '(', '+clone', '-alpha', 'extract', '-morphology', 'edgein', 'disk:2', '-blur', '0x1', ')', '-alpha', 'off', '-compose', 'copy_opacity', '-composite', O('heroBody'));
M(hero, '-fill', '#ff5020', '-colorize', '100', '(', hero, '-alpha', 'extract', '-morphology', 'edgein', 'disk:1', ')', '-alpha', 'off', '-compose', 'copy_opacity', '-composite', '-channel', 'A', '-evaluate', 'multiply', '0.9', '+channel', O('heroRim'));
M(hero, '-modulate', '60,40', '-fill', '#0c0606', '-colorize', '70', O('heroDark'));
M(O('heroDark'), O('heroRim'), '-compose', 'over', '-composite', O('heroLit'));

// ---------------------------------------------------------------- all together
M(O('sky'), O('boltglow'), '-compose', 'screen', '-composite',
  O('hills'), '-compose', 'over', '-composite', O('haze'), '-compose', 'screen', '-composite',
  O('abbeyglow'), '-compose', 'over', '-composite',
  O('ground'), '-compose', 'over', '-composite', O('horde'), '-compose', 'over', '-composite',
  '(', '-size', `${W}x${H}`, 'gradient:white-black', '-level', '-150%,100%', ')', '-compose', 'multiply', '-composite',   // (darker toward our feet)
  '(', O('heroLit'), '-resize', `${Math.round(hw * 1.05)}x${Math.round(hh * 1.05)}`, ')', '-geometry', `+${150 - Math.round(hw * 0.52)}+${H - Math.round(hh * 1.05) + 4}`, '-compose', 'over', '-composite',
  // a dark frame round the edges
  '(', '-size', `${W}x${H}`, 'radial-gradient:white-black', '-level', '-120%,160%', ')', '-compose', 'multiply', '-composite',
  '(', 'assets/title_logo.png', '-resize', '86%', ')', '-geometry', `+${Math.round((W - 560 * 0.86) / 2)}+16`, '-compose', 'over', '-composite',
  O('full'));
M(O('full'), '-dither', 'FloydSteinberg', '-colors', '256', 'PNG8:assets/title_bg.png');
for (const f of fs.readdirSync('out')) if (f.startsWith('_tb_')) fs.rmSync(path.join('out', f));
console.log('wrote assets/title_bg.png (and the logo)');
