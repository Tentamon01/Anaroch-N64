// The spearmen's auras, drawn on the ground at their feet: four looping animations of light, painted here (no source
// pictures), 16 frames each. Each pattern turns by exactly one step of its own symmetry over a loop, and every flicker
// and pulse runs a whole number of times per loop, so the last frame leads straight into the first.
//   Might      a ring of flame tongues licking outward in turn, a band of runes turning the other way inside
//   Defiance   a ward: two rings, rune ticks, a six-pointed star turning slowly, a bright arc running round the rim
//   Thorns     hooked thorns curling round a jagged vine that writhes
//   Blight     a swirl of sick mist, bubbles swelling and bursting in it
// Grey (I8): the game colours them, deep where faint and hot where bright. Seen from the game's camera: the circle on the
// ground is squashed to an ellipse. Writes assets/aura_<n>.png (16 frames in a 4x4 grid: the RDP takes textures up to 1024 wide).
// usage: node tools/build_auras.mjs
import { writePNG } from './iconlib.mjs';

const FRAMES = 16, FW = 72, FH = 56, SS = 3, W = FW * SS, H = FH * SS;
const SQUASH = FH / FW;                                   // (the camera's view of a circle on the ground)
const TAU = Math.PI * 2;

// one frame: f(x, y, t) gives the light at a point of the unit disc (x, y in -1..1 on the ground), t in 0..1
function render(f) {
  const sheet = new Uint8Array(FW * FRAMES * FH * 4);
  for (let fr = 0; fr < FRAMES; fr++) {
    const t = fr / FRAMES, acc = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const gx = (x + 0.5) / W * 2 - 1, gy = ((y + 0.5) / H * 2 - 1) / 1;     // the ground point, as the camera sees it
      acc[y * W + x] = Math.max(0, f(gx, gy, t));
    }
    // a soft glow round the bright parts (a blur added back), then down to the frame
    const glow = blur(acc, W, H, 5 * SS / 3);
    for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
      let v = 0;
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) { const i = (y * SS + sy) * W + x * SS + sx; v += acc[i] + glow[i] * 0.9; }
      v = Math.min(1, v / (SS * SS) * 0.62);              // (bright parts still read as light; the rest stays deep)
      const o = (((fr >> 2) * FH + y) * FW * 4 + (fr & 3) * FW + x) * 4, g = Math.round(Math.pow(v, 0.85) * 255);
      sheet.set([g, g, g, 255], o);
    }
  }
  return sheet;
}
function blur(a, w, h, r) {
  const k = Math.ceil(r * 2), wt = []; let sum = 0;
  for (let i = -k; i <= k; i++) { const v = Math.exp(-(i * i) / (2 * r * r)); wt.push(v); sum += v; }
  const t = new Float32Array(w * h), o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let i = -k; i <= k; i++) { const xx = Math.min(w - 1, Math.max(0, x + i)); s += a[y * w + xx] * wt[i + k]; } t[y * w + x] = s / sum; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let i = -k; i <= k; i++) { const yy = Math.min(h - 1, Math.max(0, y + i)); s += t[yy * w + x] * wt[i + k]; } o[y * w + x] = s / sum; }
  return o;
}
const polar = (x, y) => [Math.hypot(x, y), Math.atan2(y, x)];
const wrapA = a => ((a % TAU) + TAU + Math.PI) % TAU - Math.PI;    // an angle in -pi..pi
const band = (d, w) => Math.exp(-(d * d) / (w * w));               // soft line of half-width w
const fade = r => r > 0.98 ? 0 : 1;

// ---------------------------------------------------------------- Might: flame tongues, a rune band
const MIGHT = (x, y, t) => {
  const [r, a] = polar(x, y);
  const N = 9, turn = t * TAU / N;                                   // a ninth of a turn each loop
  let v = 0;
  for (let i = 0; i < N; i++) {
    const c = i / N * TAU + turn, da = wrapA(a - c - (r - 0.5) * 0.15 * Math.sin(TAU * (t + i / N)));   // tongues standing out, swaying a little
    const lick = 0.62 + 0.24 * (0.5 + 0.5 * Math.sin(TAU * (2 * t + i * 3 / N)));   // each flickers twice a loop, in turn
    const along = (r - 0.42) / (lick - 0.42);
    if (along > 0 && along < 1) v += band(da, 0.17 * (1 - along) + 0.02) * (1 - along * 0.75) * 1.1;
  }
  // the rune band: short dashes turning the other way
  const ticks = 18, ta = a + t * TAU / ticks;
  const dash = band(wrapA(ta * ticks) / ticks, 0.06) ;
  v += band(r - 0.36, 0.025) * (0.35 + 0.65 * dash) * 0.9;
  v += band(r - 0.3, 0.012) * 0.4;
  return v * fade(r);
};
// ---------------------------------------------------------------- Defiance: the ward
const DEFIANCE = (x, y, t) => {
  const [r, a] = polar(x, y);
  let v = band(r - 0.86, 0.025) * 0.9 + band(r - 0.74, 0.015) * 0.7;
  // rune ticks between the rings
  const ticks = 24, ta = a - t * TAU / ticks;
  v += band(r - 0.8, 0.03) * band(wrapA(ta * ticks) / ticks, 0.035) * 0.9;
  // the star: two triangles turning a sixth of a turn each loop
  const rot = t * TAU / 6;
  for (let tri = 0; tri < 2; tri++) for (let e = 0; e < 3; e++) {
    const a0 = rot + tri * Math.PI / 3 + e * TAU / 3, a1 = a0 + TAU / 3, R = 0.72;
    const px = Math.cos(a0) * R, py = Math.sin(a0) * R, qx = Math.cos(a1) * R, qy = Math.sin(a1) * R;
    const ex = qx - px, ey = qy - py, len = Math.hypot(ex, ey), u = ((x - px) * ex + (y - py) * ey) / (len * len);
    if (u < 0 || u > 1) continue;
    const d = Math.abs((x - px) * ey - (y - py) * ex) / len;
    v += band(d, 0.02) * 0.75;
  }
  // a bright arc running once round the rim each loop
  const arc = band(wrapA(a - t * TAU), 0.5);
  v += band(r - 0.86, 0.05) * arc * 1.2;
  v += band(r, 0.22) * 0.12 * (0.6 + 0.4 * Math.cos(TAU * t * 2));   // a calm light at the centre, breathing twice
  return v * fade(r);
};
// ---------------------------------------------------------------- Thorns: hooked thorns round a writhing vine
const THORNS = (x, y, t) => {
  const [r, a] = polar(x, y);
  const N = 10, turn = t * TAU / N;
  // the vine: a jagged ring whose zigzag runs round
  const vr = 0.5 + 0.06 * Math.sin(a * 20 - t * TAU * 2) + 0.03 * Math.sin(a * 7 + t * TAU);
  let v = band(r - vr, 0.035) * 0.9;
  for (let i = 0; i < N; i++) {
    const c = i / N * TAU + turn;
    // a thorn: a curve leaving the vine and hooking round, thinning to a point
    for (let s = 0; s <= 1.0001; s += 0.05) {
      const rr = 0.52 + s * 0.38, ca = c + s * s * 0.75 + 0.08 * Math.sin(TAU * (t + i / N));   // they curl and twitch
      const px = Math.cos(ca) * rr, py = Math.sin(ca) * rr;
      v += band(Math.hypot(x - px, y - py), 0.045 * (1 - s) + 0.008) * 0.16;
    }
  }
  return Math.min(1.4, v) * fade(r);
};
// ---------------------------------------------------------------- Blight: a swirl of sick mist, bubbles
const n2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function vnoise(x, y) { const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = n2(ix, iy), b = n2(ix + 1, iy), c = n2(ix, iy + 1), d = n2(ix + 1, iy + 1); return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy; }
const BLIGHT = (x, y, t) => {
  const [r, a] = polar(x, y);
  const N = 5, turn = t * TAU / N;                                   // five arms of mist, a fifth of a turn each loop
  // the mist in the swirl's own frame: periodic in the angle, so the turn loops
  const sa = a - turn + r * 2.2;
  const mist = 0.55 + 0.45 * Math.sin(sa * N);
  const tex = vnoise(Math.cos(sa) * 3 + 5, Math.sin(sa) * 3 + r * 6) * 0.7 + vnoise(Math.cos(sa) * 7 + 9, Math.sin(sa) * 7 + r * 11) * 0.3;
  let v = Math.pow(mist * tex, 1.8) * band(r - 0.55, 0.28) * 1.3;   // (thin wisps, dark between)
  // bubbles: each swells and bursts once a loop, at its own moment
  for (let i = 0; i < 7; i++) {
    const ba = i * 2.399 + 0.3, br = 0.3 + (i * 0.37 % 0.5), life = (t + i / 7) % 1;
    const px = Math.cos(ba) * br, py = Math.sin(ba) * br, size = 0.03 + life * 0.09;
    const ring = band(Math.hypot(x - px, y - py) - size, 0.015) * (life < 0.85 ? 1 : (1 - life) / 0.15) * 0.8;
    v += ring;
  }
  return v * fade(r);
};

[MIGHT, DEFIANCE, THORNS, BLIGHT].forEach((f, k) => {
  // the ground seen from the camera: y squashed, so the circle is drawn on the ground
  const onGround = (x, y, t) => f(x, y / SQUASH, t);
  writePNG(`assets/aura_${k}.png`, FW * 4, FH * 4, render(onGround));
});
console.log(`wrote assets/aura_0..3.png (${FRAMES} frames of ${FW}x${FH})`);
