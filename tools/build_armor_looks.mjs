// The hero's body armor shows on him: his baked part textures (tools/charbake.mjs, the squire's clothes) restyled for
// each tier of body armor, the skin left as it is and the clothes' shading kept (their folds, the light on them):
//   Wooden: brown leather with stitched seams    Copper: dark leather with copper studs
//   Bronze, Iron: mail in the tier's metal       Steel, Mithril, Adamant, Runite: plate in the tier's metal
// The game swaps these into the hero's materials when the body armor changes (no armor: the clothes as they are).
// Writes assets/ch_hero_<part>_a<tier>.png (RGBA16 like the others, Makefile ch_ rule).
//
// usage: node tools/build_armor_looks.mjs
import { execFileSync } from 'node:child_process';
import { writePNG } from './iconlib.mjs';

const PARTS = [['torso', 64, 32], ['arml', 32, 64], ['armr', 32, 64], ['legl', 32, 64], ['legr', 32, 64]];
const hex = h => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
// per tier: the look and its colour (the metals as tools/build_icons.mjs paints them)
const TIERS = [
  ['leather', hex(0x7a4e2c)], ['studded', hex(0x4f3420)], ['mail', hex(0xb98a42)], ['mail', hex(0x8a8b90)],
  ['plate', hex(0xc4c8cf)], ['plate', hex(0xc0d4ec)], ['plate', hex(0x5f9e7f)], ['plate', hex(0x5aa6d6)],
];
const STUD = hex(0xd2895c);

function read(file, w, h) {
  return execFileSync('magick', [file, '-depth', '8', 'rgba:-'], { maxBuffer: 1 << 24 });
}
const lum = (r, g, b) => 0.3 * r + 0.59 * g + 0.11 * b;
// the hands and the neck: pinkish, light, with red well above green
const isSkinColour = (r, g, b) => r > 185 && g > 110 && r - g > 40 && g - b > -8 && g - b < 50;
const hash = (x, y) => { let n = x * 374761393 + y * 668265263; n = (n ^ (n >>> 13)) * 1274126177; return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };

let n = 0;
for (const [part, W, H] of PARTS) {
  const src = read(`assets/ch_hero_${part}.png`, W, H);
  const legs = part.startsWith('leg'), torso = part === 'torso';
  // skin only where there is some: the neck (the torso's top), the hands (the arms' ends)
  const isSkin = (r, g, b, y) => !legs && (torso ? y < H * 0.22 : y > H * 0.62) && isSkinColour(r, g, b);
  // the clothes' mean brightness: the shading is kept relative to it
  let sum = 0, cnt = 0;
  for (let i = 0; i < W * H; i++) { const r = src[i * 4], g = src[i * 4 + 1], b = src[i * 4 + 2]; if (!isSkin(r, g, b, (i / W) | 0)) { sum += lum(r, g, b); cnt++; } }
  const mean = sum / Math.max(1, cnt);
  TIERS.forEach(([look, base], t) => {
    const out = new Uint8Array(W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4, r = src[o], g = src[o + 1], b = src[o + 2];
      out[o + 3] = 255;
      if (isSkin(r, g, b, y)) { out[o] = r; out[o + 1] = g; out[o + 2] = b; continue; }
      let k = Math.min(1.5, Math.max(0.35, lum(r, g, b) / mean));       // the folds and light of the cloth
      // u: round the part (0.5 = the front), v: along it (0 = top)
      const u = x / W, v = y / H;
      const front = 0.5 + 0.5 * Math.cos((u - 0.5) * Math.PI * 2);
      let c = base.slice(), boost = 1;
      if (look === 'leather' || look === 'studded') {
        boost = 0.85 + 0.25 * hash(x >> 1, y >> 1);                       // the grain
        if ((Math.abs(u - 0.25) < 0.02 || Math.abs(u - 0.75) < 0.02) && (y & 1)) boost *= 0.55;   // the side seams
        if (torso && (y === 10 || y === 22)) boost *= 0.6;              // the panels
        if (look === 'studded' && (x % 6 === 3) && (y % 6 === 3)) { c = STUD; boost = 1.35; }
      } else if (look === 'mail') {
        boost = (((x >> 1) + (y >> 1)) & 1) ? 1.1 : 0.8;                 // the rings (2 texels: no shimmer)
        boost *= 0.9 + 0.2 * front;
      } else {                                                          // plate: plates over each other, shining in front
        const band = legs ? 9 : torso ? 7 : 8, p = y % band;
        boost = p === band - 1 ? 0.45 : p === 0 ? 1.35 : 1.0 - p * 0.03;
        boost *= 0.75 + 0.55 * Math.pow(front, 3);
        k = 0.6 + 0.4 * k;                                              // (plate keeps less of the cloth's folds)
        if (torso && Math.abs(u - 0.5) < 0.015) boost *= 1.3;           // the breastplate's ridge
      }
      if (legs && v > 0.82) { boost *= 0.55; c = hex(0x3a2818); }       // the boots stay leather
      for (let ch = 0; ch < 3; ch++) out[o + ch] = Math.max(0, Math.min(255, Math.round(c[ch] * k * boost)));
    }
    writePNG(`assets/ch_hero_${part}_a${t}.png`, W, H, out);
    n++;
  });
}
console.log(`wrote ${n} armor look textures`);
