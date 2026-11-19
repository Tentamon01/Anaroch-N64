// The title's scene, painted in layers the game moves apart (parallax), sways (the trees) and lights (the glow on the
// horizon, the Abbey's windows, the haze), and the logo in parts the game animates (its glow, its body; the underline is
// drawn by the game). Night over Stormreach: a blood-red horizon under storm clouds, a pale moon; on the far hill the
// Ruined Abbey, its windows burning; out of it the dead come down through a field of graves (the game's own characters,
// rendered large and walked toward us, nearly black against the glow); on a rock in front the hero, from behind, sword
// in hand. Uses assets/spr_title{hero,ghoul,skel}_* (build.sh renders them first).
//
// Every layer is painted on a canvas larger than the screen by MG on each side (so a layer moved a little never shows
// its edge), darkened by the same frame as the screen (toward the edges and toward our feet), then cut to what it covers.
// Writes:
//   assets/tl_<layer>.png   256 colours, hard edges (CI8): sky (half size), hills, abbey, ground, horde, hero, tree<n>a/b
//                           (a dead tree: trunk and big boughs / the twigs, which sway more), logo, cursor
//   assets/tg_<glow>.png    grey = how much light (I8), coloured by the game: horizon, windows, haze, logoglow, bayer
//                           (the 8x8 ordered dither of the fades)
//   src/title_layers.h      where each sits on the screen, how deep it is, the trees' roots
// usage: node tools/build_title.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const W = 640, H = 480, MG = 40, CW = W + 2 * MG, CH = H + 2 * MG;
const O = n => path.resolve('out', `_tb_${n}.png`), M = (...a) => execFileSync('magick', a.flat(), { maxBuffer: 1 << 26 });
let seed = 11; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const T = `translate ${MG},${MG} `;                      // (screen coordinates onto the canvas)
fs.mkdirSync('out', { recursive: true });

// ---------------------------------------------------------------- drawing with polygons and lines, in screen coordinates
const draw = [];
const poly = (c, pts) => draw.push(['-fill', c, '-stroke', 'none', '-draw', `${T}polygon ${pts.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ')}`]);
const line = (c, w, a, b) => draw.push(['-stroke', c, '-strokewidth', String(w), '-fill', 'none', '-draw', `${T}line ${a[0].toFixed(1)},${a[1].toFixed(1)} ${b[0].toFixed(1)},${b[1].toFixed(1)}`]);
const rect = (c, x0, y0, x1, y1) => draw.push(['-fill', c, '-stroke', 'none', '-draw', `${T}rectangle ${x0},${y0} ${x1},${y1}`]);
function layer(name) { M('-size', `${CW}x${CH}`, 'xc:none', ...draw.flat(), O(name)); draw.length = 0; }
function ridge(y0, amp, step, c) { const pts = [[-MG, H + MG]]; for (let x = -MG; x <= W + MG; x += step) pts.push([x, y0 + Math.sin(x * 0.013 + y0) * amp * 0.5 + (rnd() - 0.5) * amp]); pts.push([W + MG, H + MG]); poly(c, pts); }

// the frame: darker toward the edges, and (all but the hero) toward our feet
M('-size', `${CW}x${CH}`, 'radial-gradient:white-black', '-level', '-120%,160%', O('vigR'));
M('-size', `${CW}x${CH}`, 'gradient:white-black', '-level', '-150%,100%', O('vigV'));
M(O('vigR'), O('vigV'), '-compose', 'multiply', '-composite', O('vigRV'));

// ---------------------------------------------------------------- the layers
const header = [];
// a layer cut to what it covers (its width rounded up to 8), darkened by the frame; `half`: kept at half size (soft)
function emit(name, file, { vig = 'vigRV', depth = 0, half = false, extra = '', cut = 50 } = {}) {   // (cut: the alpha kept, percent)
  const lit = O(`${name}_lit`);
  if (vig) M(file, '-alpha', 'extract', O('a')), M(file, '-alpha', 'off', O(vig), '-compose', 'multiply', '-composite', O('a'), '-compose', 'copy_opacity', '-composite', lit);
  else fs.copyFileSync(file, lit);
  const bb = M(lit, '-format', '%@', 'info:').toString().match(/(\d+)x(\d+)\+(\d+)\+(\d+)/).slice(1).map(Number);
  let [w, h, x, y] = bb; w = Math.min(CW - x, Math.ceil(w / 8) * 8);
  let crop = [lit, '-crop', `${w}x${h}+${x}+${y}`, '+repage'];
  if (half) { crop.push('-resize', '50%'); }
  M(...crop, '-channel', 'A', '-threshold', `${cut}%`, '+channel', '-background', 'black', '-alpha', 'background', '-dither', 'FloydSteinberg', '-colors', '255', `PNG8:assets/tl_${name}.png`);
  header.push(`  {"tl_${name}", ${x - MG}, ${y - MG}, ${half ? 2 : 1}, ${depth.toFixed(2)}f},${extra}`);
  return { x: x - MG, y: y - MG, w, h };
}
// a glow (grey: the light's strength, from the picture's alpha), at `scale` of its size; returns where it sits
const glows = [];
function emitGlow(name, file, scale = 1, depth = 0) {
  const bb = M(file, '-format', '%@', 'info:').toString().match(/(\d+)x(\d+)\+(\d+)\+(\d+)/).slice(1).map(Number);
  let [w, h, x, y] = bb; w = Math.ceil(w / 8) * 8;
  M(file, '-crop', `${w}x${h}+${x}+${y}`, '+repage', '-alpha', 'extract', '-resize', `${100 / scale}%`, '-colorspace', 'gray', '-depth', '8', `PNG8:assets/tg_${name}.png`);
  glows.push(`  {"tg_${name}", ${x - MG}, ${y - MG}, ${scale}, ${depth.toFixed(2)}f},`);
}

// ---- the sky: storm clouds lit red from below, the moon (half size: it is soft)
M('-size', `${CW}x${CH}`, 'gradient:#140c1c-#e86a28', O('grad'));
M('-size', `${CW}x${CH}`, '-seed', '7', 'plasma:fractal', '-blur', '0x4', '-colorspace', 'gray', '-level', '25%,95%', O('cloud'));
M(O('grad'), '(', O('cloud'), '-level', '-90%,100%', ')', '-compose', 'multiply', '-composite', O('sky0'));
M('-size', `${CW}x${CH}`, 'xc:none', '-fill', '#e8e0cc', '-draw', `${T}circle 584,196 584,220`, O('moon'));
M(O('moon'), '-blur', '0x22', '-channel', 'A', '-evaluate', 'multiply', '0.7', '+channel', O('halo'));
M(O('sky0'), O('halo'), '-compose', 'screen', '-composite', O('moon'), '-compose', 'over', '-composite', O('sky1'));
M(O('sky1'), '(', O('cloud'), '-level', '45%,100%', '-fill', '#2a1418', '-colorize', '60', '-alpha', 'copy', '-channel', 'A', '-evaluate', 'multiply', '0.35', '+channel', ')', '-compose', 'over', '-composite',
  '-crop', `${CW}x${MG + 372}+0+0`, '+repage', O('sky'));                      // (below 372 the hills cover it)
emit('sky', O('sky'), { depth: 0.08, half: true });
// the horizon's glow: the light the game swells and ebbs (behind the hills)
M('-size', `${CW}x${CH}`, 'xc:none', '-fill', 'white', '-draw', `${T}ellipse 430,300 360,60 0,360`, '-blur', '0x40', O('horizon'));
emitGlow('horizon', O('horizon'), 4, 0.12);

// ---- far hills
ridge(296, 22, 16, '#3a1a20');
poly('#1c0e14', [[300, H + MG], [330, 318], [400, 296], [470, 286], [560, 292], [W + MG, 312], [W + MG, H + MG]]);
layer('hills');
emit('hills', O('hills'), { depth: 0.2 });

// ---- the Ruined Abbey on its hill: a nave, towers, a broken spire, burning windows
const AB = '#0d080b';
poly('#120a0e', [[340, H + MG], [362, 330], [390, 304], [420, 296], [520, 294], [556, 302], [590, 326], [620, H + MG]]);
rect(AB, 392, 236, 548, 312);
poly(AB, [[388, 238], [470, 196], [552, 238]]);
rect(AB, 396, 190, 426, 312); poly(AB, [[392, 192], [411, 150], [430, 192]]);
rect(AB, 516, 176, 546, 312); poly(AB, [[512, 178], [531, 120], [538, 140], [546, 128], [550, 178]]);
rect(AB, 455, 212, 470, 312);
layer('abbeyBody');
for (const [x, y, w, h] of [[404, 206, 6, 12], [416, 206, 6, 12], [524, 196, 6, 14], [536, 196, 5, 14], [440, 250, 7, 16], [456, 250, 7, 16], [482, 250, 7, 16], [498, 250, 7, 16], [514, 250, 7, 16]])
  draw.push(['-fill', '#ff6a20', '-draw', `${T}roundrectangle ${x},${y} ${x + w},${y + h} 3,3`]);
layer('windows');
M(O('abbeyBody'), O('windows'), '-compose', 'over', '-composite', '-crop', `${CW}x${MG + 372}+0+0`, '+repage', O('abbey'));
emit('abbey', O('abbey'), { depth: 0.3 });
M(O('windows'), '-blur', '0x6', '-level', '0%,60%', O('winglow'));                // (the light round them, which flickers)
emitGlow('windows', O('winglow'), 1, 0.3);

// ---- red haze in the valley, behind and among the dead
M('-size', `${CW}x${CH}`, 'xc:none', '-fill', 'white', '-draw', `${T}ellipse 430,322 320,70 0,360`, '-blur', '0x34', O('haze'));
emitGlow('haze', O('haze'), 4, 0.38);

// ---- the near ground: a field of graves going down toward us
ridge(352, 10, 20, '#5a2416');
for (let i = 0; i < 46; i++) {
  const t = rnd(), y = 366 + t * 90, s = 0.5 + t * 1.6, x = rnd() * W;
  if (x < 250 && y > 400) continue;
  const c = t < 0.5 ? '#140809' : '#0a0506';
  if (rnd() < 0.5) { rect(c, x - 1.5 * s, y - 14 * s, x + 1.5 * s, y); rect(c, x - 5 * s, y - 10 * s, x + 5 * s, y - 7.5 * s); }
  else draw.push(['-fill', c, '-draw', `${T}roundrectangle ${(x - 5 * s).toFixed(1)},${(y - 12 * s).toFixed(1)} ${(x + 5 * s).toFixed(1)},${y.toFixed(1)} ${(3 * s).toFixed(1)},${(3 * s).toFixed(1)}`]);
}
layer('ground');
emit('ground', O('ground'), { depth: 0.55 });

// ---- dead trees: the trunk and big boughs, and apart from them the twigs (the game sways the twigs more)
const trees = [];
function tree(x, y, len, ang, w, depth, part) {
  const x1 = x + Math.cos(ang) * len, y1 = y + Math.sin(ang) * len;
  (depth >= 3 ? part.a : part.b).push(['#050304', w, [x, y], [x1, y1]]);
  if (depth <= 0) return;
  for (let k = 0; k < 2 + (rnd() < 0.3 ? 1 : 0); k++) tree(x1, y1, len * (0.62 + rnd() * 0.15), ang + (rnd() - 0.5) * 1.3, Math.max(1, w * 0.6), depth - 1, part);
}
for (const [x, y, len, ang, w, d, depth] of [[600, 420, 70, -Math.PI / 2 - 0.15, 9, 5, 0.75], [312, 372, 34, -Math.PI / 2 + 0.1, 4, 4, 0.55], [26, 360, 46, -Math.PI / 2 + 0.2, 5, 4, 0.55]]) {
  const part = { a: [], b: [] };
  tree(x, y, len, ang, w, d, part);
  const k = trees.length / 2;
  for (const p of ['a', 'b']) {
    for (const l of part[p]) line(...l);
    if (p === 'a') draw.push(['-fill', '#050304', '-draw', `${T}ellipse ${x},${y + 2} ${w * 1.6},${w * 0.6} 0,360`]);   // (its foot, in the ground)
    layer(`tree${k}${p}`);
    const r = emit(`tree${k}${p}`, O(`tree${k}${p}`), { depth, cut: 22 });   // (the twigs are thin: keep their faint edges)
    trees.push({ name: `tl_tree${k}${p}`, rx: x - r.x, ry: y - r.y, k, p });
  }
}

// ---- the horde: the dead coming down from the abbey
function framesOf(name) {
  const file = `assets/spr_${name}_0_0.png`, wh = M(file, '-format', '%w %h', 'info:').toString().split(' ').map(Number);
  return { file, fw: wh[0] / 4, fh: wh[1] };
}
const G = framesOf('titleghoul'), S = framesOf('titleskel');
const horde = [];
for (let i = 0; i < 34; i++) {
  const t = Math.pow(rnd(), 0.8);
  const x = 470 + (rnd() - 0.5) * (60 + t * 330) - t * 30, y = 304 + t * 156, s = 0.18 + t * 0.95;
  if (x < 270 && y > 380) continue;
  horde.push({ x, y, s, kind: rnd() < 0.35 ? S : G, f: Math.floor(rnd() * 4) });
}
horde.sort((a, b) => a.y - b.y);
const hordeArgs = ['-size', `${CW}x${CH}`, 'xc:none'];
for (const h of horde) {
  const k = h.kind, w = Math.max(2, Math.round(k.fw * h.s)), hh = Math.max(2, Math.round(k.fh * h.s));
  hordeArgs.push('(', k.file, '-crop', `${k.fw}x${k.fh}+${h.f * k.fw}+0`, '+repage', '-resize', `${w}x${hh}`, '-fill', '#060203', '-colorize', '93', ')',
    '-geometry', `+${Math.round(h.x - w / 2 + MG)}+${Math.round(h.y - hh * 0.92 + MG)}`, '-compose', 'over', '-composite');
  const ex = h.x + MG, ey = h.y - hh * 0.92 + hh * 0.14 + MG, r = Math.max(0.6, h.s * 1.6), gap = Math.max(1, h.s * 3.2);
  hordeArgs.push('-fill', '#ff3a10', '-stroke', 'none', '-draw', `circle ${(ex - gap).toFixed(1)},${ey.toFixed(1)} ${(ex - gap + r).toFixed(1)},${ey.toFixed(1)}`,
    '-draw', `circle ${(ex + gap).toFixed(1)},${ey.toFixed(1)} ${(ex + gap + r).toFixed(1)},${ey.toFixed(1)}`);
}
M(...hordeArgs, O('horde'));
emit('horde', O('horde'), { depth: 0.45 });

// ---- the hero on his rock, from behind: dark, lit at the edge by the red glow before him
const hero = 'assets/spr_titlehero_0_3.png';
const hw = +M(hero, '-format', '%w', 'info:').toString(), hh = +M(hero, '-format', '%h', 'info:').toString();
M(hero, '-fill', '#ff5020', '-colorize', '100', '(', hero, '-alpha', 'extract', '-morphology', 'edgein', 'disk:1', ')', '-alpha', 'off', '-compose', 'copy_opacity', '-composite', '-channel', 'A', '-evaluate', 'multiply', '0.9', '+channel', O('heroRim'));
M(hero, '-modulate', '60,40', '-fill', '#0c0606', '-colorize', '70', O('heroDark'));
M(O('heroDark'), O('heroRim'), '-compose', 'over', '-composite', '-resize', `${Math.round(hw * 1.05)}x${Math.round(hh * 1.05)}`, O('heroLit'));
poly('#030203', [[-MG, H + MG], [-MG, 392], [0, 392], [40, 384], [96, 380], [150, 386], [205, 398], [250, 420], [282, 452], [296, H + MG]]);   // his rock
layer('rock');
M(O('rock'), O('heroLit'), '-geometry', `+${150 - Math.round(hw * 0.52) + MG}+${H - Math.round(hh * 1.05) + 4 + MG}`, '-compose', 'over', '-composite', O('herorock'));
emit('hero', O('herorock'), { vig: 'vigR', depth: 1.0 });

// ---- the logo: the gold letters with their dark edge (hard), and its red glow apart (soft); 86% of the old size
{
  const LW = 560, LH = 150, L = n => O(`logo_${n}`), SC = 0.86;
  M('-size', `${LW}x${LH}`, 'xc:black', '-font', 'assets/hud.ttf', '-pointsize', '92', '-fill', 'white', '-gravity', 'center', '-annotate', '+0-8', 'ANAROCH', L('mask'));
  M('-size', `${LW}x${LH}`, 'gradient:#fff2b8-#7a4a1c', L('gold'));
  M(L('gold'), L('mask'), '-alpha', 'off', '-compose', 'copy_opacity', '-composite', L('text'));
  M('-size', `${LW}x${LH}`, 'xc:#140806', '(', L('mask'), '-morphology', 'dilate', 'disk:3', ')', '-alpha', 'off', '-compose', 'copy_opacity', '-composite', L('edge'));
  M(L('edge'), L('text'), '-compose', 'over', '-composite', '-resize', `${SC * 100}%`, L('body'));
  M('-size', `${LW}x${LH}`, 'xc:white', '(', L('mask'), '-morphology', 'dilate', 'disk:4', '-blur', '0x10', '-level', '0%,130%', ')', '-alpha', 'off', '-compose', 'copy_opacity', '-composite', '-resize', `${SC * 100}%`, L('glow'));
  const lx = Math.round((W - LW * SC) / 2), ly = 16;
  const place = (src, dst) => M('-size', `${CW}x${CH}`, 'xc:none', src, '-geometry', `+${lx + MG}+${ly + MG}`, '-compose', 'over', '-composite', dst);
  place(L('body'), O('logobody')); place(L('glow'), O('logoglow'));
  const r = emit('logo', O('logobody'), { vig: null });
  emitGlow('logoglow', O('logoglow'), 1, 0);
  // the underline (drawn by the game): its middle and half-width, on the screen
  header.push(`  // the underline: centre ${Math.round(lx + LW * SC / 2)}, ${Math.round(ly + (LH - 24.5) * SC)}, half-width ${Math.round(170 * SC)}`);
  fs.writeFileSync(O('ul'), `${Math.round(lx + LW * SC / 2)} ${Math.round(ly + (LH - 24.5) * SC)} ${Math.round(170 * SC)}`);
  void r;
}

// ---- the menu's cursor: a small gold blade pointing at the choice
M('-size', '40x18', 'xc:none',
  '-fill', '#3a1c08', '-draw', 'polygon 2,9 8,4 30,7 38,9 30,11 8,14',                      // its dark edge
  '-fill', '#ffd870', '-draw', 'polygon 12,7 30,8 36,9 30,10 12,11',                         // the blade
  '-fill', '#fff4c8', '-draw', 'polygon 14,8 32,9 14,9',
  '-fill', '#c08030', '-draw', 'rectangle 9,3 11,15',                                       // the guard
  '-fill', '#8a5020', '-draw', 'rectangle 3,8 9,10', '-fill', '#ffcc60', '-draw', 'circle 3,9 4.5,9',   // the grip, the pommel
  O('cursor'));
M(O('cursor'), '-dither', 'None', '-colors', '255', 'PNG8:assets/tl_cursor.png');

// ---- the 8x8 ordered dither (Bayer) the fades eat the screen with: grey = when that pixel goes black
{
  const B = [[0, 32, 8, 40, 2, 34, 10, 42], [48, 16, 56, 24, 50, 18, 58, 26], [12, 44, 4, 36, 14, 46, 6, 38], [60, 28, 52, 20, 62, 30, 54, 22],
    [3, 35, 11, 43, 1, 33, 9, 41], [51, 19, 59, 27, 49, 17, 57, 25], [15, 47, 7, 39, 13, 45, 5, 37], [63, 31, 55, 23, 61, 29, 53, 21]];
  const px = B.flat().map(v => Math.round((v + 0.5) * 4)).join(' ');
  fs.writeFileSync(O('bayer.pgm'), `P2 8 8 255 ${px}`);
  M(O('bayer.pgm'), '-depth', '8', 'PNG8:assets/tg_bayer.png');
}

// ---------------------------------------------------------------- where everything goes
const [ulx, uly, ulw] = fs.readFileSync(O('ul'), 'utf8').split(' ').map(Number);
let h = '// Generated by tools/build_title.mjs. Do not edit.\n#pragma once\n\n';
h += '// a layer of the title: its picture, its top-left on the 640x480 screen (at rest), drawn at `scale` (2: kept at half\n';
h += '// size), and how deep it lies (0 the sky far off .. 1 the hero before us: how far it moves with the view)\n';
h += 'typedef struct { const char *file; int x, y, scale; float depth; } TitleLayer;\n';
h += `enum { TL_SKY, TL_HILLS, TL_ABBEY, TL_GROUND, ${trees.map(t => `TL_TREE${t.k}${t.p.toUpperCase()}`).join(', ')}, TL_HORDE, TL_HERO, TL_LOGO, TL_COUNT };\n`;
h += `static const TitleLayer titleLayers[TL_COUNT] = {\n${header.filter(l => !l.trimStart().startsWith('//')).join('\n')}\n};\n`;
h += `enum { TG_HORIZON, TG_WINDOWS, TG_HAZE, TG_LOGOGLOW, TG_COUNT };\nstatic const TitleLayer titleGlows[TG_COUNT] = {\n${glows.join('\n')}\n};\n`;
h += `#define TITLE_TREES ${trees.length / 2}\n// each tree's root (where it sways from), in its pictures (a and b)\n`;
h += `static const float titleTreeRoot[TITLE_TREES * 2][2] = {${trees.map(t => `{${t.rx.toFixed(1)}f, ${t.ry.toFixed(1)}f}`).join(', ')}};\n`;
h += `#define TITLE_UL_X ${ulx}\n#define TITLE_UL_Y ${uly}\n#define TITLE_UL_HALF ${ulw}\n`;
fs.writeFileSync('src/title_layers.h', h);
for (const f of fs.readdirSync('out')) if (f.startsWith('_tb_')) fs.rmSync(path.join('out', f));
console.log(`wrote the title's ${header.length} layers, ${glows.length} glows, src/title_layers.h`);
