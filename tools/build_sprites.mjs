// Pre-rendered characters (the PlayStation Diablo way): the engine's full-detail VRM characters, posed by the same
// clips as the 3D version (tools/convert_char.mjs) and drawn by a small software renderer from the game's camera angle
// in 8 directions. One sheet per character and animation: a row per direction (0 = facing the camera, then turning
// the way the heading grows), a column per frame. 256 colours (CI8).
//
// usage: node tools/build_sprites.mjs <name> --model squire --anims Idle_Loop:8,Jog_Fwd_Loop:8,... [--weapon gear_w1_2]
//        [--size 64x72] [--tint ghoul]
//        or --glb assets/skel.glb --hold src/skel_rig.h:skel_bow_hold: a converted model (convert_char.mjs) with its own clips
//        and vertex colours, the weapon held by that matrix (the skeleton archer)
// Writes assets/spr_<name>_<anim index>.png and src/spr_<name>.h (frame sizes, counts, durations, the anchor).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import * as THREE from 'three';
import { readGLB, accessor, imageBytes } from './glb.mjs';
import { writePNG } from './iconlib.mjs';

const ENGINE = 'G:/GitHub/Anaroch_Engine/Models';
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const outName = args[0];
const modelName = opt('model', outName);
const anims = opt('anims', 'Idle_Loop:8').split(',').map(s => { const [clip, n] = s.split(':'); return { clip, n: +n || 8 }; });
// --creature <file.glb> --height <metres>: a creature with its own skeleton and clips (the Quaternius monsters and animals)
// instead of a VRM: scaled to that height, standing on the ground; its clips are Idle and Walk (or only Flying_Idle) and
// three more are made from its idle pose: Lunge (an attack: it throws itself forward), Recoil (struck), Fall (it dies,
// tipping onto its side). --size auto: a frame big enough for it. --out <dir>: where the sheets and the header go
// (default assets/ and src/: the sprite library keeps its own, out of the ROM)
const creaturePath = opt('creature', ''), creatureHeight = +opt('height', 1.0), outDir = opt('out', '');
const sizeOpt = opt('size', '64x72');
let [FW, FH] = sizeOpt === 'auto' ? [64, 72] : sizeOpt.split('x').map(Number);
const tint = opt('tint', '');
const undead = process.argv.includes('--undead');   // --undead: the head (face, hair, beard) taken off, a skull on the head bone (the ghouls)
const weaponName = opt('weapon', '');
const glbPath = opt('glb', ''), holdSpec = opt('hold', '');
// --look leather|mail|plate [--metal rrggbb]: the clothes of the body, arms and legs restyled as that armor (the hero in
// body armor; the skin, head, hands and boots stay), keeping the clothes' shading
// --look modern: a man of today (the splash): a dark hoodie, jeans, white sneakers
// --track leftFoot --track-dir 6: that bone's place per frame in that direction (sprite pixels from the feet's anchor) into
// the header, spr_<name>_track[anim][frame] (the splash's tentacle holds the ankle)
const trackBone = opt('track', ''), trackDir = +opt('track-dir', 0);
const look = opt('look', ''), lookCol = parseInt(opt('metal', look === 'leather' ? '7a4e2c' : look === 'mail' ? '8a8b90' : 'a4aab4'), 16);
const DIRS = 8, SS = 4;
const PPM = +opt('ppm', 24);   // pixels per metre: 24 is the game's camera at its usual distance (12.75 m, 44 degrees, 240 lines)
let ANCHOR_Y = FH - Math.round(14 * PPM / 24);     // the feet's pixel row (the frame's centre column)
const CAM_PITCH = +opt('pitch', 0.90);   // as the game's camera (the title's picture looks from lower)

const vrm = readGLB(creaturePath || `${ENGINE}/VRM/${modelName}.vrm`);
const J = vrm.json;
const humanBones = creaturePath ? {} : J.extensions.VRMC_vrm.humanoid.humanBones;

// ---------------------------------------------------------------- rest skeleton
const parentOf = new Array(J.nodes.length).fill(-1);
J.nodes.forEach((n, i) => (n.children || []).forEach(c => (parentOf[c] = i)));
const restLocal = J.nodes.map(n => {
  const m = new THREE.Matrix4();
  if (n.matrix) m.fromArray(n.matrix);
  else m.compose(new THREE.Vector3(...(n.translation || [0, 0, 0])), new THREE.Quaternion(...(n.rotation || [0, 0, 0, 1])), new THREE.Vector3(...(n.scale || [1, 1, 1])));
  return m;
});
const restT = restLocal.map(m => { const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); m.decompose(p, q, s); return { p, q, s }; });
function worlds(locals) {
  const w = new Array(J.nodes.length);
  const get = i => w[i] || (w[i] = parentOf[i] < 0 ? locals[i].clone() : get(parentOf[i]).clone().multiply(locals[i]));
  for (let i = 0; i < J.nodes.length; i++) get(i);
  return w;
}
const restWorld = worlds(restLocal);
const rotOf = m => { const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); m.decompose(p, q, s); return q; };
const hipsNode = humanBones.hips ? humanBones.hips.node : 0;
const roleOfNode = new Map(Object.entries(humanBones).map(([r, b]) => [b.node, r]));
const modelHipsY = new THREE.Vector3().setFromMatrixPosition(restWorld[hipsNode]).y;

// ---------------------------------------------------------------- clips (as tools/convert_char.mjs)
const VRM_PARENT = {
  hips: null, spine: 'hips', chest: 'spine', upperChest: 'chest', neck: 'upperChest', head: 'neck',
  leftUpperLeg: 'hips', leftLowerLeg: 'leftUpperLeg', leftFoot: 'leftLowerLeg', leftToes: 'leftFoot',
  rightUpperLeg: 'hips', rightLowerLeg: 'rightUpperLeg', rightFoot: 'rightLowerLeg', rightToes: 'rightFoot',
  leftShoulder: 'upperChest', leftUpperArm: 'leftShoulder', leftLowerArm: 'leftUpperArm', leftHand: 'leftLowerArm',
  rightShoulder: 'upperChest', rightUpperArm: 'rightShoulder', rightLowerArm: 'rightUpperArm', rightHand: 'rightLowerArm',
  leftEye: 'head', rightEye: 'head', jaw: 'head',
};
function sampleTrack(times, values, n, t, quat) {
  if (t <= times[0]) return values.slice(0, n);
  const last = times.length - 1;
  if (t >= times[last]) return values.slice(last * n, last * n + n);
  let k = 0; while (times[k + 1] < t) k++;
  const f = (t - times[k]) / (times[k + 1] - times[k]);
  if (quat) return new THREE.Quaternion().fromArray(values, k * 4).slerp(new THREE.Quaternion().fromArray(values, (k + 1) * 4), f).toArray();
  return Array.from({ length: n }, (_, c) => values[k * n + c] * (1 - f) + values[(k + 1) * n + c] * f);
}
function loadClip(clipName) {
  const va = readGLB(`${ENGINE}/animations/${clipName}.vrma`);
  const VJ = va.json;
  const vh = VJ.extensions.VRMC_vrm_animation.humanoid.humanBones;
  const vParent = new Array(VJ.nodes.length).fill(-1);
  VJ.nodes.forEach((n, i) => (n.children || []).forEach(c => (vParent[c] = i)));
  const vLocal = VJ.nodes.map(n => new THREE.Matrix4().compose(new THREE.Vector3(...(n.translation || [0, 0, 0])), new THREE.Quaternion(...(n.rotation || [0, 0, 0, 1])), new THREE.Vector3(...(n.scale || [1, 1, 1]))));
  const vWorld = []; const vw = i => vWorld[i] || (vWorld[i] = vParent[i] < 0 ? vLocal[i].clone() : vw(vParent[i]).clone().multiply(vLocal[i]));
  const vNodeRole = new Map(Object.entries(vh).map(([r, b]) => [b.node, r]));
  const vHipsParentWorld = vParent[vh.hips.node] < 0 ? new THREE.Matrix4() : vw(vParent[vh.hips.node]);
  const vHipsY = new THREE.Vector3().setFromMatrixPosition(vw(vh.hips.node)).y;
  const anim = VJ.animations[0];
  const tracks = { rot: new Map(), pos: null };
  let duration = 0;
  for (const ch of anim.channels) {
    const role = vNodeRole.get(ch.target.node); if (!role) continue;
    const s = anim.samplers[ch.sampler];
    const times = accessor(va, s.input).data, vals = accessor(va, s.output).data;
    duration = Math.max(duration, times[times.length - 1]);
    if (ch.target.path === 'rotation') {
      let pr = VRM_PARENT[role]; while (pr && !vh[pr]) pr = VRM_PARENT[pr];
      const pw = pr ? rotOf(vw(vh[pr].node)) : rotOf(vHipsParentWorld);
      const invW = rotOf(vw(ch.target.node)).invert();
      const out = new Float32Array(vals.length);
      for (let k = 0; k < vals.length / 4; k++) out.set(new THREE.Quaternion().fromArray(vals, k * 4).premultiply(pw).multiply(invW).toArray(), k * 4);
      tracks.rot.set(role, { times, vals: out });
    } else if (ch.target.path === 'translation' && role === 'hips') {
      const out = new Float32Array(vals.length), sc = modelHipsY / vHipsY;
      for (let k = 0; k < vals.length / 3; k++) { const p = new THREE.Vector3().fromArray(vals, k * 3).applyMatrix4(vHipsParentWorld).multiplyScalar(sc); out.set([p.x, p.y, p.z], k * 3); }
      tracks.pos = { times, vals: out };
    }
  }
  return {
    duration,
    rotAt: (role, t) => { const tr = tracks.rot.get(role); return tr ? new THREE.Quaternion().fromArray(sampleTrack(tr.times, tr.vals, 4, t, true)) : null; },
    hipsAt: t => tracks.pos ? new THREE.Vector3().fromArray(sampleTrack(tracks.pos.times, tracks.pos.vals, 3, t, false)) : null,
  };
}
// the weapon attacks, from the original game's poses (the same table as tools/convert_char.mjs)
let G0;
const PERSON = {
  sword: { ms: 540, kf: [[0, {}], [0.28, { rx: -2.5, rz: -0.35, lx: -0.6, cx: -0.12, cy: 0.38 }], [0.44, { rx: 0.45, rz: 0.35, lx: -0.3, cx: 0.28, cy: -0.42 }], [0.62, { rx: 0.9, rz: 0.25, cx: 0.2, cy: -0.3 }], [1, {}]] },
  fist: { ms: 380, kf: [[0, {}], [0.2, { rx: -0.5, rz: -0.3, cy: 0.3 }], [0.4, { rx: -1.35, rz: 0.1, cy: -0.35, cx: 0.12 }], [1, {}]] },
  // the hero's blow, for every weapon: raised overhead, then brought straight down in front of him (along the way he
  // faces, the blade before his middle), a step into it; the strike at 0.45 of the swing (the game deals it at 0.44)
  chop: { ms: 560, stance: 'Idle_Loop', kf: [[0, {}], [0.28, { rx: -2.9, rz: 0.05, lx: -0.5, lz: -0.2, cx: -0.14 }], [0.45, { rx: -1.05, rz: 0.18, lx: -0.7, lz: -0.25, cx: 0.32, lg: 0.22 }],
    [0.64, { rx: -0.65, rz: 0.15, lx: -0.5, cx: 0.26, lg: 0.18 }], [1, {}]] },
  // the hero's own attacks, one for each kind of weapon, all from a square stance and aimed along the way he faces; each
  // lands at the moment the game deals the blow (heroAtkHit in src/main.c: the second number of the strike's key)
  // dagger: a quick stab from the hip (0.40)
  hdagger: { ms: 380, stance: 'Idle_Loop', kf: [[0, {}], [0.22, { rx: -0.35, rz: -0.2, re: -1.7, cy: 0.35, lx: -0.4, le: -1.0 }],
    [0.40, { rx: -1.5, rz: 0.15, re: -0.05, cy: -0.4, cx: 0.18, lg: 0.25, lx: 0.3 }], [0.62, { rx: -1.35, rz: 0.1, re: -0.2, cy: -0.3, cx: 0.14, lg: 0.2 }], [1, {}]] },
  // sword: a slash from high over the right shoulder, down across him to the left (0.44)
  hsword: { ms: 540, stance: 'Idle_Loop', kf: [[0, {}], [0.26, { rx: -2.6, rz: -0.55, re: -0.6, cy: 0.45, cx: -0.1, lx: -0.5, lz: -0.3 }],
    [0.44, { rx: -1.3, rz: 0.45, re: -0.1, cy: -0.2, cx: 0.22, lg: 0.2, lx: -0.3 }], [0.62, { rx: -0.7, rz: 0.85, cy: -0.5, cx: 0.2, lg: 0.18 }], [1, {}]] },
  // axe: both hands high behind the head, leaning back, then a hard chop straight down before him (0.52)
  haxe: { ms: 640, stance: 'Idle_Loop', kf: [[0, {}], [0.32, { rx: -3.0, lx: -3.0, rz: 0.3, lz: -0.3, re: -0.9, le: -0.9, cx: -0.25, dy: 0.02 }],
    [0.52, { rx: -0.9, lx: -0.9, rz: 0.4, lz: -0.4, re: -0.1, le: -0.1, cx: 0.45, lg: 0.3, dy: -0.06 }], [0.72, { rx: -0.6, lx: -0.6, rz: 0.4, lz: -0.4, cx: 0.4, lg: 0.26, dy: -0.06 }], [1, {}]] },
  // mace: a flat sweep at chest height, out to the right and round across the front (0.50)
  hmace: { ms: 560, stance: 'Idle_Loop', kf: [[0, {}], [0.28, { rx: -1.35, rz: -1.25, re: -0.5, cy: 0.65, lx: -0.4 }],
    [0.50, { rx: -1.45, rz: 0.2, re: -0.05, cy: 0.0, cx: 0.12, lg: 0.15, lx: -0.2 }], [0.70, { rx: -1.3, rz: 1.0, cy: -0.6, cx: 0.1, lg: 0.15 }], [1, {}]] },
  // flail: the head whirled round above him, then brought down before him on its chain (0.50)
  hflail: { ms: 620, stance: 'Idle_Loop', kf: [[0, {}], [0.12, { rx: -2.4, rz: -0.6, re: -0.3, cx: -0.08 }], [0.22, { rx: -2.8, rz: 0.4, re: -0.3, cy: -0.2 }],
    [0.32, { rx: -2.4, rz: -0.7, re: -0.3, cy: 0.3, cx: -0.12 }], [0.50, { rx: -1.0, rz: 0.2, re: 0, cx: 0.35, lg: 0.22 }], [0.70, { rx: -0.7, rz: 0.2, cx: 0.3, lg: 0.2 }], [1, {}]] },
  // hammer: swung up from low behind him, crouching, over the top and slammed into the ground before him (0.56)
  hhammer: { ms: 800, stance: 'Idle_Loop', kf: [[0, {}], [0.20, { rx: 0.6, lx: 0.6, rz: 0.3, lz: -0.3, cx: 0.15, cy: 0.5, dy: -0.06, lg: 0.2 }],
    [0.38, { rx: -3.1, lx: -3.1, rz: 0.3, lz: -0.3, re: -0.7, le: -0.7, cx: -0.3, cy: 0.1 }],
    [0.56, { rx: -0.45, lx: -0.45, rz: 0.4, lz: -0.4, cx: 0.6, lg: 0.35, dy: -0.12 }], [0.80, { rx: -0.4, lx: -0.4, rz: 0.4, lz: -0.4, cx: 0.55, lg: 0.32, dy: -0.12 }], [1, {}]] },
  // spear: drawn back in both hands, then a long lunge straight ahead (0.45)
  hspear: { ms: 620, stance: 'Idle_Loop', kf: [[0, {}], [0.25, { rx: -0.6, re: -1.6, lx: -0.9, lz: -0.2, le: -1.0, cy: 0.45, cx: -0.1 }],
    [0.45, { rx: -1.55, rz: 0.2, re: 0, lx: -1.35, lz: -0.45, le: -0.2, cy: -0.15, cx: 0.25, lg: 0.35 }], [0.66, { rx: -1.45, rz: 0.2, lx: -1.3, lz: -0.4, le: -0.3, cy: -0.1, cx: 0.2, lg: 0.3 }], [1, {}]] },
  // whip: cocked back over the shoulder, elbow high, then a quick snap out in front (0.50)
  hwhip: { ms: 520, stance: 'Idle_Loop', kf: [[0, {}], [0.30, { rx: -2.5, rz: -0.35, re: -1.8, cy: 0.4, cx: -0.12, lx: -0.6 }],
    [0.42, { rx: -2.0, rz: -0.1, re: -0.6, cy: 0.1 }], [0.50, { rx: -1.2, rz: 0.15, re: 0, cy: -0.25, cx: 0.2, lg: 0.15 }], [0.70, { rx: -0.8, rz: 0.2, cy: -0.2, cx: 0.15, lg: 0.12 }], [1, {}]] },
  // bow: held out before him, the string drawn back to his cheek, aimed, loosed (0.50): no swing
  hbow: { ms: 760, stance: 'Idle_Loop', kf: [[0, {}], [0.18, { rx: -1.5, rz: 0.05, re: 0, lx: -1.3, lz: -0.55, le: -0.6, cy: -0.25 }],
    [0.46, { rx: -1.5, rz: 0.05, re: 0, lx: -1.45, lz: -1.05, le: -2.2, cy: -0.35 }], [0.50, { rx: -1.5, rz: 0.05, re: 0, lx: -1.2, lz: -1.25, le: -1.6, cy: -0.4 }],
    [0.72, { rx: -1.45, rz: 0.05, re: -0.1, lx: -0.8, lz: -1.0, le: -1.0, cy: -0.3 }], [1, {}]] },
  // bare hands: a right jab (0.40)
  hfist: { ms: 380, stance: 'Idle_Loop', kf: [[0, {}], [0.2, { rx: -0.7, rz: -0.15, re: -1.9, lx: -0.9, le: -1.8, cy: 0.3 }],
    [0.40, { rx: -1.5, rz: 0.3, re: 0, lx: -0.8, le: -1.8, cy: -0.4, cx: 0.12, lg: 0.15 }], [0.62, { rx: -1.3, rz: 0.25, re: -0.4, lx: -0.8, le: -1.8, cy: -0.3 }], [1, {}]] },
  // the splash's man: both hands on the tentacle in his stomach, straining to push it out (close, then shoving, leaning back)
  grab: { ms: 900, stance: 'Idle_Loop', kf: [[0, G0 = { rx: -0.8, lx: -0.8, rz: 0.35, lz: -0.35, re: -1.3, le: -1.3, cx: 0.12 }],
    [0.5, { rx: -0.75, lx: -0.75, rz: 0.4, lz: -0.4, re: -0.25, le: -0.25, cx: -0.38, cy: 0.2 }], [1, G0]] },
  spear: { ms: 620, kf: [[0, {}], [0.25, { rx: -0.5, rz: -0.25, lx: -0.2, cy: 0.35, cx: -0.1 }], [0.45, { rx: -1.6, rz: 0.1, lx: -0.35, cy: -0.25, cx: 0.2, lg: 0.25 }], [0.62, { rx: -1.5, lx: -0.3, cy: -0.15, cx: 0.14, lg: 0.2 }], [1, {}]] },
};
const SWINGS = new Set(['sword', 'axe', 'mace', 'hammer', 'whip']);
const ease = k => k * k * (3 - 2 * k);
function samplePose(kf, k) {
  let i = 0; while (i < kf.length - 2 && k > kf[i + 1][0]) i++;
  const a = kf[i], b = kf[i + 1], t = ease(Math.min(1, Math.max(0, (k - a[0]) / Math.max(1e-6, b[0] - a[0]))));
  const o = {}; for (const key of ['rx', 'rz', 'lx', 'lz', 'cx', 'cy', 'dy', 'lg', 're', 'le']) o[key] = (a[1][key] || 0) * (1 - t) + (b[1][key] || 0) * t;
  return o;
}
const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1);
const qa = (axis, a) => new THREE.Quaternion().setFromAxisAngle(axis, a);
const ELB = { X: AX, Y: AY, Z: AZ }[process.env.ELB || 'Z'], ELBS = +(process.env.ELBS || -1);   // (the elbow's axis in the VRMs' rest pose)
function poseClip(kind) {
  const def = PERSON[kind], dur = def.ms / 1000;
  const stance = loadClip(def.stance || 'Sword_Idle');
  return {
    duration: dur,
    rotAt: (role, t) => {
      const P = samplePose(def.kf, t / dur);
      const base = stance.rotAt(role, 0) || new THREE.Quaternion();
      if (role === 'spine') return qa(AX, P.cx).multiply(qa(AY, -P.cy)).multiply(base);
      // the overhead swings were keyed for a figure facing the other way: their arms turn the other way round here, so the
      // blow winds up over the shoulder and lands in front (the thrusts keep their sign: forward is forward)
      const sw = SWINGS.has(kind) ? -1 : 1;
      if (role === 'rightUpperArm') return qa(AX, P.rx * sw).multiply(qa(AZ, P.rz)).multiply(base);
      if (role === 'leftUpperArm') return qa(AX, P.lx * sw).multiply(qa(AZ, P.lz)).multiply(base);
      if (role === 'rightLowerArm' && P.re) return qa(ELB, P.re * ELBS).multiply(base);   // (an elbow bent: the grab)
      if (role === 'leftLowerArm' && P.le) return qa(ELB, -P.le * ELBS).multiply(base);
      if (role === 'leftUpperLeg') return qa(AX, -P.lg).multiply(base);
      if (role === 'rightUpperLeg') return qa(AX, P.lg * 0.8).multiply(base);
      if (role === 'leftLowerLeg' || role === 'rightLowerLeg') return qa(AX, P.lg * 0.6).multiply(base);
      return base;
    },
    hipsAt: t => { const p = stance.hipsAt(0); if (p) p.y += samplePose(def.kf, t / dur).dy * modelHipsY; return p; },
  };
}
// the whole skeleton's world matrices at time t of a clip (held in place: the game moves the character)
function poseAt(c, t) {
  if (c.worlds) return c.worlds(t);
  const locals = restLocal.map(m => m.clone());
  const restHipsWorld = new THREE.Vector3().setFromMatrixPosition(restWorld[hipsNode]);
  for (const [role, b] of Object.entries(humanBones)) {
    const node = b.node;
    const qn = c.rotAt(role, t) || new THREE.Quaternion();
    const pw = parentOf[node] < 0 ? new THREE.Quaternion() : rotOf(restWorld[parentOf[node]]);
    const q = qn.clone().multiply(pw).premultiply(pw.clone().invert()).multiply(restT[node].q);
    let p = restT[node].p;
    const hp = role === 'hips' ? c.hipsAt(t) : null;
    if (hp) { hp.x = restHipsWorld.x; hp.z = restHipsWorld.z; p = parentOf[node] < 0 ? hp : hp.applyMatrix4(restWorld[parentOf[node]].clone().invert()); }
    locals[node] = new THREE.Matrix4().compose(p, q, restT[node].s);
  }
  return worlds(locals);
}

// ---------------------------------------------------------------- the mesh, its textures
function decodeImage(bytes, size) {
  const raw = path.resolve('out', `_spr_tex_${outName}.png`);
  fs.writeFileSync(raw, bytes);
  const px = execFileSync('magick', [raw, '-resize', `${size}x${size}!`, '-depth', '8', 'rgba:-'], { maxBuffer: 64 << 20 });
  fs.unlinkSync(raw);
  return { w: size, h: size, px };
}
let skin = J.skins[0];
const ibm = accessor(vrm, skin.inverseBindMatrices).data;
let ibms = skin.joints.map((_, k) => new THREE.Matrix4().fromArray(ibm.subarray(k * 16, k * 16 + 16)));
const texCache = new Map();
let prims = [];
J.meshes.forEach((m, mi) => { const meshNode = J.nodes.findIndex(n => n.mesh === mi); for (const p of m.primitives) {
  const rigid = creaturePath && meshNode >= 0 && J.nodes[meshNode].skin === undefined ? meshNode : -1;
  const mat = J.materials[p.material] || {};
  const pbr = mat.pbrMetallicRoughness || {};
  let tex = null;
  if (pbr.baseColorTexture) {
    const src = J.textures[pbr.baseColorTexture.index].source;
    if (!texCache.has(src)) texCache.set(src, decodeImage(imageBytes(vrm, src), 1024));
    tex = texCache.get(src);
  }
  prims.push({
    pos: accessor(vrm, p.attributes.POSITION).data, nrm: accessor(vrm, p.attributes.NORMAL).data,
    uv: p.attributes.TEXCOORD_0 !== undefined ? accessor(vrm, p.attributes.TEXCOORD_0).data : null,
    joints: rigid < 0 ? accessor(vrm, p.attributes.JOINTS_0, true).data : null, weights: rigid < 0 ? accessor(vrm, p.attributes.WEIGHTS_0).data : null,
    idx: accessor(vrm, p.indices, true).data, tex, factor: pbr.baseColorFactor || [1, 1, 1, 1], rigid,
  });
  if (rigid >= 0 || creaturePath) continue;        // (the parts of the body: for the VRM looks only)
  // each vertex's part of the body (by its strongest bone): 0 keep (head, hands), 1 body, 2 arms, 3 legs, 4 feet
  const pr = prims[prims.length - 1], nv = pr.pos.length / 3;
  pr.part = new Uint8Array(nv);
  for (let i = 0; i < nv; i++) {
    let bk = 0; for (let k = 1; k < 4; k++) if (pr.weights[i * 4 + k] > pr.weights[i * 4 + bk]) bk = k;
    const role = roleOfNode.get(skin.joints[pr.joints[i * 4 + bk]]) || '';
    if (undead) { pr.head = pr.head || new Uint8Array(nv); pr.head[i] = /^head$|Eye|jaw/.test(role) ? 1 : 0; }
    pr.part[i] = /Hand|Thumb|Index|Middle|Ring|Little|head|neck|Eye|jaw/.test(role) ? 0 : /Arm/.test(role) ? 2 : /Foot|Toes/.test(role) ? 4 : /Leg/.test(role) ? 3 : 1;
  }
} });

// ---------------------------------------------------------------- a creature: its size, its clips
let rootBase = new THREE.Matrix4(), rootExtra = new THREE.Matrix4();   // (applied to the whole body, before the turn)
let crR = 0, crH = 0, crFlier = false;
function gltfClip(name) {
  const a = J.animations.find(x => x.name === name);
  const ch = a.channels.map(c => { const sm = a.samplers[c.sampler]; return { node: c.target.node, path: c.target.path, times: accessor(vrm, sm.input).data, vals: accessor(vrm, sm.output).data }; });
  const duration = Math.max(...ch.map(c => c.times[c.times.length - 1]));
  return { duration, worlds: t => {
    const loc = restT.map(r => ({ p: r.p.clone(), q: r.q.clone(), s: r.s.clone() }));
    for (const c of ch) {
      if (c.path === 'rotation') loc[c.node].q.fromArray(sampleTrack(c.times, c.vals, 4, t, true));
      else if (c.path === 'translation') loc[c.node].p.fromArray(sampleTrack(c.times, c.vals, 3, t, false));
      else if (c.path === 'scale') loc[c.node].s.fromArray(sampleTrack(c.times, c.vals, 3, t, false));
    }
    return worlds(loc.map(l => new THREE.Matrix4().compose(l.p, l.q, l.s)));
  } };
}
function creatureClip(name) {
  const has = n => (J.animations || []).some(a => a.name === n);
  const idle = has('Idle') ? 'Idle' : J.animations[0].name;
  if (name === 'Idle') return gltfClip(idle);
  if (name === 'Walk') return gltfClip(has('Walk') ? 'Walk' : idle);
  const base = gltfClip(idle), dur = name === 'Lunge' ? 0.6 : name === 'Recoil' ? 0.3 : 1.2, reach = Math.min(crH, 2.2);
  const ez = k => k * k * (3 - 2 * k);
  return { duration: dur, worlds: t => base.worlds(t % base.duration), extra: t => {
    const k = Math.min(1, t / dur), m = new THREE.Matrix4();
    if (name === 'Lunge') { const a = Math.pow(Math.sin(Math.PI * k), 1.5); m.makeTranslation(0, 0, 0.3 * reach * a).multiply(new THREE.Matrix4().makeRotationX(0.3 * a)); }
    else if (name === 'Recoil') { const a = Math.sin(Math.PI * k); m.makeTranslation(0, 0, -0.1 * reach * a).multiply(new THREE.Matrix4().makeRotationX(-0.25 * a)); }
    else { const e = ez(k), px = crR * 0.7; m.makeTranslation(px, 0, 0).multiply(new THREE.Matrix4().makeRotationZ(-Math.PI / 2 * e)).multiply(new THREE.Matrix4().makeTranslation(-px, 0, 0)); }   // (Fall: onto its side)
    return m;
  } };
}
if (creaturePath) {
  // its size at rest (the skinned vertices where the rest skeleton puts them): scaled to the height, centred, on the ground
  const mn = new THREE.Vector3(Infinity, Infinity, Infinity), mx = new THREE.Vector3(-Infinity, -Infinity, -Infinity), v = new THREE.Vector3(), q = new THREE.Vector3();
  const rm = skin.joints.map((node, k) => restWorld[node].clone().multiply(ibms[k]));
  for (const pr of prims) for (let i = 0; i < pr.pos.length / 3; i++) {
    v.set(0, 0, 0);
    if (pr.rigid >= 0) v.fromArray(pr.pos, i * 3).applyMatrix4(restWorld[pr.rigid]);
    else for (let k = 0; k < 4; k++) { const w = pr.weights[i * 4 + k]; if (w > 0) v.addScaledVector(q.fromArray(pr.pos, i * 3).applyMatrix4(rm[pr.joints[i * 4 + k]]), w); }
    mn.min(v); mx.max(v);
  }
  const S = creatureHeight / (mx.y - mn.y), cx = (mn.x + mx.x) / 2, cz = (mn.z + mx.z) / 2;
  rootBase = new THREE.Matrix4().makeScale(S, S, S).premultiply(new THREE.Matrix4().makeTranslation(-cx * S, -mn.y * S, -cz * S));
  crH = creatureHeight; crR = Math.max(mx.x - mn.x, mx.z - mn.z) * S / 2;
  crFlier = !(J.animations || []).some(a => a.name === 'Walk');
  if (sizeOpt === 'auto') {
    FW = (Math.ceil(2 * Math.max(crR * 1.3, crH * 1.05 + crR * 0.7) * PPM) + 12 + 1) & ~1;   // (room for it lying on its side)
    FH = Math.ceil((crH * 0.75 + crR * 1.9) * PPM) + 22;
    ANCHOR_Y = FH - Math.ceil(crR * 0.9 * PPM) - 8;
  }
}
// ---------------------------------------------------------------- --glb: a converted model instead of the VRM
let G = null;
if (glbPath) {
  const g = readGLB(glbPath), GJ = g.json;
  const gParent = new Array(GJ.nodes.length).fill(-1);
  GJ.nodes.forEach((n, i) => (n.children || []).forEach(c => (gParent[c] = i)));
  const rest = GJ.nodes.map(n => ({ p: new THREE.Vector3(...(n.translation || [0, 0, 0])), q: new THREE.Quaternion(...(n.rotation || [0, 0, 0, 1])), s: new THREE.Vector3(...(n.scale || [1, 1, 1])) }));
  skin = GJ.skins[0];
  const gi = accessor(g, skin.inverseBindMatrices).data;
  ibms = skin.joints.map((_, k) => new THREE.Matrix4().fromArray(gi.subarray(k * 16, k * 16 + 16)));
  prims = GJ.meshes[0].primitives.map(p => ({
    pos: accessor(g, p.attributes.POSITION).data, nrm: accessor(g, p.attributes.NORMAL).data, uv: null, tex: null, factor: [1, 1, 1, 1],
    col: accessor(g, p.attributes.COLOR_0).data, joints: accessor(g, p.attributes.JOINTS_0, true).data, weights: accessor(g, p.attributes.WEIGHTS_0).data,
    idx: accessor(g, p.indices, true).data,
  }));
  G = {
    clip(name) {
      const a = GJ.animations.find(x => x.name === name);
      if (!a) throw new Error(`${glbPath}: no clip ${name}`);
      const ch = a.channels.map(c => { const sm = a.samplers[c.sampler]; return { node: c.target.node, path: c.target.path, times: accessor(g, sm.input).data, vals: accessor(g, sm.output).data }; });
      const duration = Math.max(...ch.map(c => c.times[c.times.length - 1]));
      return { duration, worlds: t => {
        const loc = rest.map(r => ({ p: r.p.clone(), q: r.q.clone(), s: r.s }));
        for (const c of ch) {
          if (c.path === 'rotation') loc[c.node].q.fromArray(sampleTrack(c.times, c.vals, 4, t, true));
          else if (c.path === 'translation') loc[c.node].p.fromArray(sampleTrack(c.times, c.vals, 3, t, false));
        }
        const w = [];
        const get = i => w[i] || (w[i] = (gParent[i] < 0 ? new THREE.Matrix4() : get(gParent[i]).clone()).multiply(new THREE.Matrix4().compose(loc[i].p, loc[i].q, loc[i].s)));
        for (let i = 0; i < GJ.nodes.length; i++) get(i);
        return w;
      } };
    },
  };
}
// a weapon in the right hand (as tools/convert_char.mjs --hand places it)
let weapon = null;
if (weaponName) {
  const wg = readGLB(`assets/${weaponName}.glb`);
  const fam = +(weaponName.match(/^gear_w(\d)_/) || [0, -1])[1];
  const grip = [-0.06, -0.085, -0.43, -0.34, -0.35, -0.41, -0.45, -0.18, 0][fam] ?? 0;   // (src/gear_grip.h)
  const tris = [];
  for (const p of wg.json.meshes[0].primitives) {
    const P = accessor(wg, p.attributes.POSITION).data, N = accessor(wg, p.attributes.NORMAL).data, C = accessor(wg, p.attributes.COLOR_0).data;
    const I = accessor(wg, p.indices, true).data;
    const shine = wg.json.materials[p.material].name === 'gear_shine';
    tris.push({ P: P.map((v, i) => i % 3 === 0 ? v - grip : v), N, C, I, shine });
  }
  const hand = humanBones.rightHand.node, lower = humanBones.rightLowerArm.node;
  const hp = new THREE.Vector3().setFromMatrixPosition(restWorld[hand]), lp = new THREE.Vector3().setFromMatrixPosition(restWorld[lower]);
  const palm = hp.clone().add(hp.clone().sub(lp).normalize().multiplyScalar(0.07)).add(new THREE.Vector3(0, -0.02, 0));
  const handDir = hp.clone().sub(lp).setY(0).normalize();
  const tilt = 68 * Math.PI / 180;
  const blade = new THREE.Vector3(0, 0, 1).multiplyScalar(Math.cos(tilt)).add(handDir.clone().multiplyScalar(Math.sin(tilt))).normalize();
  const edge = new THREE.Vector3(0, 1, 0), flat = new THREE.Vector3().crossVectors(edge, blade);
  let weaponRest = new THREE.Matrix4().makeBasis(blade, flat, edge).setPosition(palm);
  if (fam === 8) {                                      // a bow: across the fist, upright, its belly out along the arm (a staff held so would be a spear)
    const up = new THREE.Vector3(...(process.env.BOWUP || '0,0,1').split(',').map(Number)).normalize(), along = blade.clone();
    weaponRest = new THREE.Matrix4().makeBasis(up, new THREE.Vector3().crossVectors(along, up), along).setPosition(palm);
  }
  // turned about its haft, so an edge faces into the blow (the axe's head was edge-up)
  const roll = process.env.WROLL !== undefined ? +process.env.WROLL : ({ 2: -Math.PI / 2 }[fam] || 0);
  if (roll) weaponRest.multiply(new THREE.Matrix4().makeRotationX(roll));
  weapon = { parts: tris, hand, local: restWorld[hand].clone().invert().multiply(weaponRest) };
  if (G && holdSpec) {                                  // (the converted model's own hold matrix, in model units: x64)
    const [file, name] = holdSpec.split(':'), hs = fs.readFileSync(file, 'utf8');
    const e = hs.match(new RegExp(`${name}\\[16\\] = \\{([^}]*)\\}`))[1].split(',').map(v => parseFloat(v));
    e[12] /= 64; e[13] /= 64; e[14] /= 64;
    weapon.local = new THREE.Matrix4().fromArray(e);
    weapon.hand = +hs.match(/_HAND_BONE (\d+)/)[1];
    for (const pt of weapon.parts) pt.P = pt.P.map((v, i) => i % 3 === 0 ? v + grip : v);   // (the hold matrix includes no grip)
  }
}

// --undead: a skull on the head bone, in place of the head (bone, black sockets and nose, a jaw of teeth)
let skull = null;
if (undead && humanBones.head) {
  const headNode = humanBones.head.node, hp = new THREE.Vector3().setFromMatrixPosition(restWorld[headNode]);
  const le = humanBones.leftEye ? new THREE.Vector3().setFromMatrixPosition(restWorld[humanBones.leftEye.node]) : null;
  const fwd = le && Math.abs(le.z - hp.z) > 0.005 ? Math.sign(le.z - hp.z) : 1;    // (which way the face looks: +Z or -Z)
  const lin = c => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255].map(v => Math.pow(v, 2.2));
  const BONE = lin(0xa0926c), DARK = lin(0x060404), TOOTH = lin(0xc8bc98);   // (old bone, yellowed and dirty)
  const parts = [];
  const K = 1.15;                                       // (a little bigger than the head it replaces: it reads at 48 pixels)
  const blob = (cx, cy, cz, rx, ry, rz, col, segs = 10) => { rx *= K; ry *= K; rz *= K; cx = hp.x + (cx - hp.x) * K; cy = hp.y + (cy - hp.y) * K; cz = hp.z + (cz - hp.z) * K;   // an ellipsoid, as triangles with colours
    const P = [], N = [], C = [], I = [];
    for (let a = 0; a <= segs; a++) for (let b = 0; b <= segs; b++) {
      const th = a / segs * Math.PI, ph = b / segs * Math.PI * 2;
      const nx = Math.sin(th) * Math.cos(ph), ny = Math.cos(th), nz = Math.sin(th) * Math.sin(ph);
      P.push(cx + nx * rx, cy + ny * ry, cz + nz * rz); N.push(nx, ny, nz); C.push(...col, 1);
    }
    for (let a = 0; a < segs; a++) for (let b = 0; b < segs; b++) { const i = a * (segs + 1) + b; I.push(i, i + segs + 1, i + 1, i + 1, i + segs + 1, i + segs + 2); }
    parts.push({ P, N, C, I, shine: false });
  };
  const y0 = hp.y + 0.075, z0 = hp.z + fwd * 0.015;
  blob(hp.x, y0 + 0.01, z0 - fwd * 0.01, 0.082, 0.09, 0.098, BONE, 12);                  // the cranium
  blob(hp.x, y0 - 0.045, z0 + fwd * 0.035, 0.068, 0.05, 0.06, BONE);                       // the cheekbones and the upper jaw
  for (const sx of [-1, 1]) blob(hp.x + sx * 0.032, y0 - 0.008, z0 + fwd * 0.08, 0.028, 0.025, 0.02, DARK, 8);   // the eye sockets
  blob(hp.x, y0 - 0.04, z0 + fwd * 0.09, 0.011, 0.016, 0.01, DARK, 6);                     // the nose
  blob(hp.x, y0 - 0.083, z0 + fwd * 0.05, 0.052, 0.022, 0.042, BONE, 8);                   // the lower jaw, hanging a little open
  blob(hp.x, y0 - 0.064, z0 + fwd * 0.083, 0.036, 0.009, 0.01, TOOTH, 8);                  // the teeth
  blob(hp.x, y0 - 0.072, z0 + fwd * 0.08, 0.03, 0.006, 0.008, DARK, 6);                    // (the gap between them)
  skull = { parts, node: headNode, local: restWorld[headNode].clone().invert() };
}

// ---------------------------------------------------------------- the renderer
// the camera: the game's pitch, looking north (-Z) at the character; the model turned by the direction
const camF = new THREE.Vector3(0, -Math.sin(CAM_PITCH), -Math.cos(CAM_PITCH));
const camR = new THREE.Vector3(1, 0, 0);
const camU = new THREE.Vector3().crossVectors(camR, camF);   // (up the screen)
const LIGHT = new THREE.Vector3(-0.55, 0.85, 0.45).normalize();       // the key light, up and to the left of the screen
const RIM = new THREE.Vector3(0.6, 0.3, -0.75).normalize();
const W = FW * SS, H = FH * SS;
const col = new Float32Array(W * H * 3), dep = new Float32Array(W * H), cov = new Uint8Array(W * H);
// --tint ghoul: dead grey-green skin; mummy: everything wound in old linen, yellowed, darker in its folds
const TINT = tint === 'ghoul' ? c => { const g = (c[0] + c[1] + c[2]) / 3; return [g * 0.5 + c[0] * 0.18, g * 0.66 + c[1] * 0.14, g * 0.5 + c[2] * 0.14]; }   // (grey-green, the life gone out of it)
  : tint === 'mummy' ? c => { const g = Math.pow((c[0] + c[1] + c[2]) / 3, 0.6); return [0.06 + 0.5 * g, 0.05 + 0.42 * g, 0.03 + 0.28 * g]; } : c => c;

function sample(t, u, v) {
  const x = ((Math.floor(u * t.w) % t.w) + t.w) % t.w, y = ((Math.floor(v * t.h) % t.h) + t.h) % t.h, o = (y * t.w + x) * 4;
  return [t.px[o] / 255, t.px[o + 1] / 255, t.px[o + 2] / 255];
}
const srgbToLin = c => Math.pow(c, 2.2), linToSrgb = c => Math.pow(Math.max(0, Math.min(1, c)), 1 / 2.2);
function shade(albedo, n, shine = false) {
  const d = Math.max(0, n.dot(LIGHT)), r = Math.max(0, n.dot(RIM));
  const k = 0.32 + 0.95 * d + (shine ? 0.9 * Math.pow(d, 12) : 0);
  return albedo.map(a => a * k + 0.22 * Math.pow(r, 2) * (0.6 + a));
}
// armor in place of the clothes: the look's colour times the cloth's own light and dark, with its pattern (from the
// rest pose position, so it moves with the body)
const LOOK_COL = [(lookCol >> 16) & 255, (lookCol >> 8) & 255, lookCol & 255].map(v => srgbToLin(v / 255));
const hash3 = (x, y, z) => { let n = (x * 374761393 + y * 668265263 + z * 2147483647) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
function armorShade(alb, n, P, part) {
  const l = (alb[0] * 0.3 + alb[1] * 0.59 + alb[2] * 0.11);
  let k = Math.min(1.4, Math.max(0.45, Math.pow(l / 0.18, 0.5)));
  let pat = 1, shine = false;
  if (look === 'leather') {
    pat = 0.8 + 0.35 * hash3(Math.floor(P[0] * 70), Math.floor(P[1] * 70), Math.floor(P[2] * 70));
    if (part === 1 && Math.abs((P[1] * 6) % 1) < 0.06) pat *= 0.55;                      // the panels' seams
  } else if (look === 'mail') {
    pat = ((Math.floor(P[0] * 45) + Math.floor(P[1] * 45) + Math.floor(P[2] * 45)) & 1) ? 1.12 : 0.8; shine = true;
  } else if (look === 'modern') {
    const c = part === 3 ? [0x34, 0x50, 0x7a] : [0x30, 0x34, 0x3c];                          // jeans; the hoodie
    const cl = c.map(v => srgbToLin(v / 255));
    pat = part === 3 ? 0.85 + 0.25 * hash3(Math.floor(P[0] * 160), Math.floor(P[1] * 40), Math.floor(P[2] * 160)) : 0.92 + 0.12 * hash3(Math.floor(P[0] * 50), Math.floor(P[1] * 50), Math.floor(P[2] * 50));
    return shade(cl.map(v => v * k * pat), n, false);
  } else {                                                                                 // plate
    const band = (P[1] * (part === 2 ? 11 : 8)) % 1;
    pat = band < 0.1 ? 0.4 : band < 0.2 ? 1.2 : 0.9; k = 0.5 + 0.35 * k; shine = true;
  }
  return shade(LOOK_COL.map(c => c * k * pat), n, shine);
}
// one triangle: screen-space vertices {x, y, z} plus per-vertex attributes interpolated linearly (orthographic)
function raster(v, attr, frag) {
  const [a, b, c] = v;
  const area = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  if (Math.abs(area) < 1e-9) return;
  const x0 = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x))), x1 = Math.min(W - 1, Math.ceil(Math.max(a.x, b.x, c.x)));
  const y0 = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y))), y1 = Math.min(H - 1, Math.ceil(Math.max(a.y, b.y, c.y)));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const px = x + 0.5, py = y + 0.5;
    const w0 = ((b.x - px) * (c.y - py) - (b.y - py) * (c.x - px)) / area;
    const w1 = ((c.x - px) * (a.y - py) - (c.y - py) * (a.x - px)) / area;
    const w2 = 1 - w0 - w1;
    if (w0 < 0 || w1 < 0 || w2 < 0) continue;
    const z = a.z * w0 + b.z * w1 + c.z * w2, o = y * W + x;
    if (cov[o] && z >= dep[o]) continue;
    const rgb = frag(w0, w1, w2);
    dep[o] = z; cov[o] = 1; col[o * 3] = rgb[0]; col[o * 3 + 1] = rgb[1]; col[o * 3 + 2] = rgb[2];
  }
}
const toScreen = p => ({ x: FW * SS / 2 + p.dot(camR) * PPM * SS, y: ANCHOR_Y * SS - p.dot(camU) * PPM * SS, z: p.dot(camF) });

function renderFrame(world, yaw, out, ox, oy, outW) {
  col.fill(0); cov.fill(0);
  const turn = new THREE.Matrix4().makeRotationY(yaw);
  const turnN = new THREE.Matrix3().setFromMatrix4(turn);
  const body = turn.clone().multiply(rootExtra);
  const jm = skin.joints.map((node, k) => body.clone().multiply(world[node]).multiply(ibms[k]));
  const jn = jm.map(m => new THREE.Matrix3().setFromMatrix4(m));
  const tp = new THREE.Vector3(), tn = new THREE.Vector3();
  for (const pr of prims) {
    const nv = pr.pos.length / 3, sp = new Array(nv), sn = new Array(nv);
    const rgM = pr.rigid >= 0 ? body.clone().multiply(world[pr.rigid]) : null, rgN = rgM ? new THREE.Matrix3().setFromMatrix4(rgM) : null;
    for (let i = 0; i < nv; i++) {
      const p = new THREE.Vector3(), n = new THREE.Vector3();
      if (rgM) { p.fromArray(pr.pos, i * 3).applyMatrix4(rgM); n.fromArray(pr.nrm, i * 3).applyMatrix3(rgN); sp[i] = toScreen(p); sn[i] = n.normalize(); continue; }
      for (let k = 0; k < 4; k++) {
        const wgt = pr.weights[i * 4 + k]; if (wgt <= 0) continue;
        const j = pr.joints[i * 4 + k];
        tp.fromArray(pr.pos, i * 3).applyMatrix4(jm[j]); p.addScaledVector(tp, wgt);
        tn.fromArray(pr.nrm, i * 3).applyMatrix3(jn[j]); n.addScaledVector(tn, wgt);
      }
      sp[i] = toScreen(p); sn[i] = n.normalize();
    }
    for (let t = 0; t < pr.idx.length; t += 3) {
      const ia = pr.idx[t], ib = pr.idx[t + 1], ic = pr.idx[t + 2];
      if (pr.head && pr.head[ia] + pr.head[ib] + pr.head[ic] >= 2) continue;   // (--undead: the head is the skull's place)
      raster([sp[ia], sp[ib], sp[ic]], null, (w0, w1, w2) => {
        let alb;
        if (pr.col) alb = [0, 1, 2].map(c => pr.col[ia * 4 + c] * w0 + pr.col[ib * 4 + c] * w1 + pr.col[ic * 4 + c] * w2);
        else if (pr.tex && pr.uv) alb = sample(pr.tex, pr.uv[ia * 2] * w0 + pr.uv[ib * 2] * w1 + pr.uv[ic * 2] * w2, pr.uv[ia * 2 + 1] * w0 + pr.uv[ib * 2 + 1] * w1 + pr.uv[ic * 2 + 1] * w2).map(srgbToLin);
        else alb = [1, 1, 1];
        alb = TINT(alb.map((v, c) => v * pr.factor[c]));
        const n = new THREE.Vector3().addScaledVector(sn[ia], w0).addScaledVector(sn[ib], w1).addScaledVector(sn[ic], w2).normalize();
        if (look && pr.part) {
          const part = pr.part[w0 >= w1 && w0 >= w2 ? ia : w1 >= w2 ? ib : ic];
          const sr = linToSrgb(alb[0]), sg = linToSrgb(alb[1]), sb = linToSrgb(alb[2]);
          const skinCol = sr > 0.6 && sr - sg > 0.12 && sg - sb > -0.03 && sg - sb < 0.2;
          if (part >= 1 && part <= 3 && !skinCol) return armorShade(alb, n, [0, 1, 2].map(k => pr.pos[ia * 3 + k] * w0 + pr.pos[ib * 3 + k] * w1 + pr.pos[ic * 3 + k] * w2), part);
          if (part === 4 && look === 'modern') return shade([0.72, 0.71, 0.68], n);   // white sneakers
          if (part === 4) return shade(alb.map(v => v * 0.6), n);          // the boots, a little darker
        }
        return shade(alb, n);
      });
    }
  }
  for (const att of [weapon, skull]) if (att) {
    const m = turn.clone().multiply(rootExtra).multiply(world[att.hand !== undefined ? att.hand : att.node]).multiply(att.local), mn = new THREE.Matrix3().setFromMatrix4(m);
    for (const pt of att.parts) {
      const nv = pt.P.length / 3, sp = [], sn = [];
      for (let i = 0; i < nv; i++) { sp.push(toScreen(new THREE.Vector3().fromArray(pt.P, i * 3).applyMatrix4(m))); sn.push(new THREE.Vector3().fromArray(pt.N, i * 3).applyMatrix3(mn).normalize()); }
      for (let t = 0; t < pt.I.length; t += 3) {
        const ia = pt.I[t], ib = pt.I[t + 1], ic = pt.I[t + 2];
        raster([sp[ia], sp[ib], sp[ic]], null, (w0, w1, w2) => {
          const alb = [0, 1, 2].map(c => (pt.C[ia * 4 + c] * w0 + pt.C[ib * 4 + c] * w1 + pt.C[ic * 4 + c] * w2) * (pt.shine ? 0.75 : 1));
          const n = new THREE.Vector3().addScaledVector(sn[ia], w0).addScaledVector(sn[ib], w1).addScaledVector(sn[ic], w2).normalize();
          return shade(alb, n, pt.shine);
        });
      }
    }
  }
  // down to the frame: covered where at least half the samples are, the average of those samples
  for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
    let n = 0, r = 0, g = 0, b = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) { const o = (y * SS + sy) * W + x * SS + sx; if (cov[o]) { n++; r += col[o * 3]; g += col[o * 3 + 1]; b += col[o * 3 + 2]; } }
    const o = ((oy + y) * outW + ox + x) * 4;
    if (n * 2 >= SS * SS) out.set([linToSrgb(r / n) * 255, linToSrgb(g / n) * 255, linToSrgb(b / n) * 255, 255].map(Math.round), o);
  }
}

// ---------------------------------------------------------------- the sheets
let h = `// Generated by tools/build_sprites.mjs. Do not edit.\n#pragma once\n`;
h += `#define SPR_${outName.toUpperCase()}_W ${FW}\n#define SPR_${outName.toUpperCase()}_H ${FH}\n#define SPR_${outName.toUpperCase()}_ANCHOR_Y ${ANCHOR_Y}\n`;
h += `#define SPR_PPM ${PPM}\n#define SPR_DIRS ${DIRS}\n`;
const meta = [], cells = [], tracks = [];
let bytes = 0;
anims.forEach((a, ai) => {
  const clip = creaturePath ? creatureClip(a.clip) : G ? G.clip(a.clip) : a.clip.startsWith('Atk_') ? poseClip(a.clip.slice(4)) : loadClip(a.clip);
  const loop = /_Loop$/.test(a.clip) || (creaturePath && /^(Idle|Walk)$/.test(a.clip));
  const sw = FW * a.n, shh = FH * DIRS, sheet = new Uint8Array(sw * shh * 4);
  for (let f = 0; f < a.n; f++) {
    const t = loop ? f / a.n * clip.duration : a.n > 1 ? f / (a.n - 1) * clip.duration : 0;
    const world = poseAt(clip, t);
    rootExtra = clip.extra ? clip.extra(t).multiply(rootBase) : rootBase;
    for (let d = 0; d < DIRS; d++) renderFrame(world, d * Math.PI * 2 / DIRS, sheet, f * FW, d * FH, sw);
    if (trackBone) {
      const p = new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().makeRotationY(trackDir * Math.PI * 2 / DIRS).multiply(world[humanBones[trackBone].node]));
      const sp = toScreen(p); tracks.push([ai, f, sp.x / SS - FW / 2, sp.y / SS - ANCHOR_Y]);
    }
  }
  // each direction its own sheet, cropped to the box its frames fit in (most of a frame is empty: memory is short), with
  // a clear texel all round (the game filters the pictures, which reads one texel past the edge); even widths
  const cellsOf = [];
  for (let d = 0; d < DIRS; d++) {
    let x0 = FW, y0 = FH, x1 = -1, y1 = -1;
    for (let f = 0; f < a.n; f++) for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) if (sheet[((d * FH + y) * sw + f * FW + x) * 4 + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if (x1 < 0) { x0 = 0; y0 = 0; x1 = 1; y1 = 1; }
    x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(FW - 1, x1 + 1); y1 = Math.min(FH - 1, y1 + 1);
    x0 &= ~1; const cw = Math.min(FW - x0, (x1 - x0 + 2) & ~1), ch = y1 - y0 + 1;
    const cs = new Uint8Array(cw * a.n * ch * 4);
    for (let f = 0; f < a.n; f++) for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      const so = ((d * FH + y0 + y) * sw + f * FW + x0 + x) * 4, dO = (y * cw * a.n + f * cw + x) * 4;
      cs.set(sheet.subarray(so, so + 4), dO);
    }
    const file = `spr_${outName}_${ai}_${d}.png`;
    const tmp = path.resolve('out', `_spr_${outName}.png`);
    writePNG(tmp, cw * a.n, ch, cs);
    execFileSync('magick', [tmp, '-dither', 'None', '-colors', '255', `PNG8:${path.resolve(outDir || 'assets', file)}`]);
    fs.unlinkSync(tmp);
    cellsOf.push(`{${cw}, ${ch}, ${x0}, ${y0}}`);
    bytes += cw * a.n * ch;
  }
  if (!outDir) fs.rmSync(path.resolve('assets', `spr_${outName}_${ai}.png`), { force: true });   // (the old one-sheet layout)
  meta.push(`{${a.n}, ${clip.duration.toFixed(3)}f, ${loop ? 1 : 0}}`);
  cells.push(`{${cellsOf.join(', ')}}`);
  console.log(`  spr_${outName}_${ai}_*.png: ${a.clip}, ${a.n} frames x ${DIRS} directions, ${clip.duration.toFixed(2)} s`);
});
h += `// per animation: frames, seconds, loops\nstatic const struct { int frames; float secs; int loop; } spr_${outName}_anim[${anims.length}] = {${meta.join(', ')}};\n`;
h += `// per animation and direction: the cell's size and where it sits in the full frame (sheet spr_${outName}_<anim>_<dir>)\nstatic const struct { int cw, ch, x0, y0; } spr_${outName}_cell[${anims.length}][${DIRS}] = {${cells.join(', ')}};\n`;
h += `#define SPR_${outName.toUpperCase()}_ANIMS ${anims.length}\n`;
if (trackBone) {
  const maxF = Math.max(...anims.map(a => a.n));
  const rows = anims.map((a, ai) => `{${tracks.filter(q => q[0] === ai).map(q => `{${q[2].toFixed(1)}f, ${q[3].toFixed(1)}f}`).join(', ')}}`);
  h += `// ${trackBone} per animation and frame, facing direction ${trackDir}: sprite pixels from the anchor (the feet)\nstatic const float spr_${outName}_track[${anims.length}][${maxF}][2] = {${rows.join(', ')}};\n`;
}
fs.writeFileSync(outDir ? path.join(outDir, `spr_${outName}.h`) : `src/spr_${outName}.h`, h);
console.log(`wrote ${outDir ? path.join(outDir, `spr_${outName}.h`) : `src/spr_${outName}.h`}; about ${Math.round(bytes / 1024)} KB of pixels`);
