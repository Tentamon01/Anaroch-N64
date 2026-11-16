// Converts one of the engine's VRM characters into an N64-sized skinned GLB for tiny3d's gltf_to_t3d.
//   - simplifies the mesh to a few hundred / thousand triangles (meshoptimizer)
//   - drops finger and toe bones (their weights go to the hand / foot): ~20 bones
//   - one bone per vertex (tiny3d skins rigidly)
//   - shrinks the texture to a 16-colour CI4 image
//   - retargets .vrma clips (VRM humanoid space) onto the skeleton, the same way three-vrm does
//
// usage: node tools/convert_char.mjs <name> [--model squire] [--tris 1400] [--tex 64] [--clips Idle_Loop,Walk_Loop,...]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';
import { readGLB, accessor, imageBytes, GLBWriter, f3dMaterial } from './glb.mjs';
import { bakeParts } from './charbake.mjs';
import { writePNG } from './iconlib.mjs';

const ENGINE = 'G:/GitHub/Anaroch_Engine/Models';
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const outName = args[0];
if (!outName) { console.error('usage: convert_char.mjs <name> [--model squire] [--tris 1400] [--tex 64] [--clips a,b]'); process.exit(1); }
const modelName = opt('model', outName);
const targetTris = +opt('tris', 1400);
const texSize = +opt('tex', 64);
const clips = opt('clips', 'Idle_Loop,Walk_Loop,Jog_Fwd_Loop,Sword_Attack,Hit_Chest,Death01').split(',');
const FPS = 30;
const OUT = path.resolve('assets');

const vrm = readGLB(`${ENGINE}/VRM/${modelName}.vrm`);
const J = vrm.json;
const humanBones = J.extensions.VRMC_vrm.humanoid.humanBones; // role -> {node}
const roleOfNode = new Map(Object.entries(humanBones).map(([r, b]) => [b.node, r]));

// ---------- node hierarchy (rest) ----------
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
  const get = i => {
    if (w[i]) return w[i];
    w[i] = parentOf[i] < 0 ? locals[i].clone() : get(parentOf[i]).clone().multiply(locals[i]);
    return w[i];
  };
  for (let i = 0; i < J.nodes.length; i++) get(i);
  return w;
}
const restWorld = worlds(restLocal);
const rotOf = m => { const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); m.decompose(p, q, s); return q; };

// ---------- which bones survive ----------
const DROP = /Thumb|Index|Middle|Ring|Little|Toes/;
const keptRoles = Object.keys(humanBones).filter(r => !DROP.test(r));
const keptNodes = new Set(keptRoles.map(r => humanBones[r].node));
const nearestKept = i => { while (i >= 0 && !keptNodes.has(i)) i = parentOf[i]; return i; };
// order bones parent-first (tiny3d wants parents before children)
const order = [];
const visit = i => { if (keptNodes.has(i) && !order.includes(i)) order.push(i); (J.nodes[i].children || []).forEach(visit); };
J.scenes[0].nodes.forEach(visit);
const boneIdx = new Map(order.map((n, i) => [n, i]));
const hipsNode = humanBones.hips.node;
console.log(`${modelName}: ${order.length} bones kept of ${J.skins[0].joints.length}`);

// ---------- mesh ----------
await MeshoptSimplifier.ready;
const skin = J.skins[0];
const ibm = accessor(vrm, skin.inverseBindMatrices).data;
const jointMats = skin.joints.map((node, k) => restWorld[node].clone().multiply(new THREE.Matrix4().fromArray(ibm.subarray(k * 16, k * 16 + 16))));
const jointToBone = skin.joints.map(node => { const k = nearestKept(node); return boneIdx.get(k < 0 ? hipsNode : k); });

// Source textures are baked atlases of many tiny UV islands: useless at N64 sizes. Instead every output vertex gets
// the area-weighted average colour of the source triangles nearest to it (same bone), i.e. Gouraud vertex colours.
const SRGB2LIN = c => Math.pow(c, 2.2);
function texPixels(imageIdx, size = 512) {
  const raw = path.join(OUT, `_tex${imageIdx}.png`);
  fs.writeFileSync(raw, imageBytes(vrm, imageIdx));
  const px = execFileSync('magick', [raw, '-resize', `${size}x${size}!`, '-depth', '8', 'rgb:-'], { maxBuffer: 64 << 20 });
  fs.unlinkSync(raw);
  return { size, px };
}
function sampleTex(t, u, v) {
  const x = Math.min(t.size - 1, Math.max(0, Math.floor(u * t.size)));
  const y = Math.min(t.size - 1, Math.max(0, Math.floor(v * t.size)));
  const o = (y * t.size + x) * 3;
  return [t.px[o] / 255, t.px[o + 1] / 255, t.px[o + 2] / 255];
}

function convertPrim(prim, tris, tex) {
  const P = accessor(vrm, prim.attributes.POSITION).data;
  const N = accessor(vrm, prim.attributes.NORMAL).data;
  const UV = accessor(vrm, prim.attributes.TEXCOORD_0).data;
  const JN = accessor(vrm, prim.attributes.JOINTS_0, true).data;
  const W = accessor(vrm, prim.attributes.WEIGHTS_0).data;
  const I = accessor(vrm, prim.indices, true).data;
  const vc = P.length / 3;
  // bind-pose world positions and one bone per vertex
  const pos = new Float32Array(vc * 3), nrm = new Float32Array(vc * 3), bone = new Uint32Array(vc);
  const v = new THREE.Vector3(), nv = new THREE.Vector3();
  for (let i = 0; i < vc; i++) {
    const acc = new Map();
    const m = new THREE.Matrix4().set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
    for (let c = 0; c < 4; c++) {
      const w = W[i * 4 + c]; if (w <= 0) continue;
      const jm = jointMats[JN[i * 4 + c]].elements;
      for (let e = 0; e < 16; e++) m.elements[e] += jm[e] * w;
      const b = jointToBone[JN[i * 4 + c]];
      acc.set(b, (acc.get(b) || 0) + w);
    }
    v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).applyMatrix4(m);
    nv.set(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]).transformDirection(m);
    pos.set([v.x, v.y, v.z], i * 3); nrm.set([nv.x, nv.y, nv.z], i * 3);
    const ranked = [...acc.entries()].sort((a, b) => b[1] - a[1]);
    bone[i] = ranked[0][0];
    const LIMB_ROOT = /UpperArm|Shoulder|UpperLeg/, BODY = /^(hips|spine|chest|upperChest|neck)$/;
    if (LIMB_ROOT.test(roleOfNode.get(order[bone[i]]) || '') && ranked[0][1] < 0.62) {
      const body = ranked.find(([b]) => BODY.test(roleOfNode.get(order[b]) || ''));
      if (body && body[1] > 0.25) bone[i] = body[0];
    }
  }
  // simplify. The original is cut at every seam of its scattered texture pieces (the same point several times over), which
  // walls the reducer in: those copies are welded first (the textures are baked by position, so their own coordinates do
  // not matter). Each vertex then carries its bone as a strong attribute (one value per bone), so a merge across two
  // bones costs much and happens last: a triangle that follows two bones tears when they move.
  const wkey = new Map(), weldTo = new Uint32Array(vc);
  for (let i = 0; i < vc; i++) {
    const k = `${pos[i * 3].toFixed(5)},${pos[i * 3 + 1].toFixed(5)},${pos[i * 3 + 2].toFixed(5)}|${bone[i]}`;
    if (!wkey.has(k)) wkey.set(k, i);
    weldTo[i] = wkey.get(k);
  }
  const IW = new Uint32Array(I.length);
  for (let k = 0; k < I.length; k++) IW[k] = weldTo[I[k]];
  const NB = order.length, STRIDE = 3 + NB, BONE_W = 2.0;
  const attrs = new Float32Array(vc * STRIDE);
  for (let i = 0; i < vc; i++) {
    attrs.set([nrm[i * 3] * 0.3, nrm[i * 3 + 1] * 0.3, nrm[i * 3 + 2] * 0.3], i * STRIDE);
    attrs[i * STRIDE + 3 + bone[i]] = 1;
  }
  const weights = [1, 1, 1, ...Array(NB).fill(BONE_W)];
  let idx = IW, err = 0;
  for (const e of [0.01, 0.03, 0.08, 0.2, 0.5, 1]) {
    [idx, err] = MeshoptSimplifier.simplifyWithAttributes(IW, pos, 3, attrs, STRIDE, weights, null, Math.min(IW.length, tris * 3), e, ['Prune', 'Permissive']);   // (tiny detached bits may go; merges across seams allowed)
    if (idx.length <= tris * 3 * 1.05) break;
  }
  // (no "sloppy" fallback when the target is not reached: it drops whole small parts, a head or a hand; better a few
  // more triangles than a ghoul with a limb missing)
  // compact
  const remap = new Map(); const keep = [];
  const outIdx = new Uint16Array(idx.length);
  for (let k = 0; k < idx.length; k++) {
    let r = remap.get(idx[k]);
    if (r === undefined) { r = keep.length; remap.set(idx[k], r); keep.push(idx[k]); }
    outIdx[k] = r;
  }
  const n = keep.length;
  const o = { pos: new Float32Array(n * 3), nrm: new Float32Array(n * 3), uv: new Float32Array(n * 2), col: new Float32Array(n * 4), joints: new Uint8Array(n * 4), weights: new Float32Array(n * 4), idx: outIdx };
  keep.forEach((s, d) => {
    o.pos.set(pos.subarray(s * 3, s * 3 + 3), d * 3);
    const nn = new THREE.Vector3(...nrm.subarray(s * 3, s * 3 + 3)).normalize();
    o.nrm.set([nn.x, nn.y, nn.z], d * 3);
    o.uv.set([UV[s * 2], UV[s * 2 + 1]], d * 2);
    o.joints[d * 4] = bone[s]; o.weights[d * 4] = 1;
  });
  // bake colours: each source triangle votes for its nearest output vertex on the same bone
  const acc = new Float64Array(n * 4);
  const cell = 0.04, grid = new Map();
  const key = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
  for (let d = 0; d < n; d++) {
    const k = key(o.pos[d * 3], o.pos[d * 3 + 1], o.pos[d * 3 + 2]);
    (grid.get(k) || grid.set(k, []).get(k)).push(d);
  }
  const nearest = (x, y, z, b) => {
    let best = -1, bd = Infinity, bestAny = -1, bdAny = Infinity;
    for (let r = 1; r <= 8 && best < 0; r *= 2) {
      const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell);
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) {
        for (const d of grid.get(`${cx + i},${cy + j},${cz + k}`) || []) {
          const dx = o.pos[d * 3] - x, dy = o.pos[d * 3 + 1] - y, dz = o.pos[d * 3 + 2] - z, dd = dx * dx + dy * dy + dz * dz;
          if (dd < bdAny) { bdAny = dd; bestAny = d; }
          if (o.joints[d * 4] === b && dd < bd) { bd = dd; best = d; }
        }
      }
    }
    return best >= 0 ? best : bestAny;
  };
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2];
    const area = new THREE.Vector3(pos[b * 3] - pos[a * 3], pos[b * 3 + 1] - pos[a * 3 + 1], pos[b * 3 + 2] - pos[a * 3 + 2])
      .cross(new THREE.Vector3(pos[c * 3] - pos[a * 3], pos[c * 3 + 1] - pos[a * 3 + 1], pos[c * 3 + 2] - pos[a * 3 + 2])).length() * 0.5 + 1e-9;
    const col = [0, 0, 0];
    const us = [[UV[a * 2], UV[a * 2 + 1]], [UV[b * 2], UV[b * 2 + 1]], [UV[c * 2], UV[c * 2 + 1]]];
    us.push([(us[0][0] + us[1][0] + us[2][0]) / 3, (us[0][1] + us[1][1] + us[2][1]) / 3]);
    for (const [u, v] of us) { const s = sampleTex(tex, u, v); col[0] += SRGB2LIN(s[0]) / 4; col[1] += SRGB2LIN(s[1]) / 4; col[2] += SRGB2LIN(s[2]) / 4; }
    // vote for the nearest output vertex of each corner (spreads colour over the triangle's neighbourhood)
    for (const vi of [a, b, c]) {
      const d = nearest(pos[vi * 3], pos[vi * 3 + 1], pos[vi * 3 + 2], bone[vi]);
      if (d < 0) continue;
      acc[d * 4] += col[0] * area; acc[d * 4 + 1] += col[1] * area; acc[d * 4 + 2] += col[2] * area; acc[d * 4 + 3] += area;
    }
  }
  for (let d = 0; d < n; d++) {
    let c = acc[d * 4 + 3] > 0 ? [acc[d * 4] / acc[d * 4 + 3], acc[d * 4 + 1] / acc[d * 4 + 3], acc[d * 4 + 2] / acc[d * 4 + 3]]
      : sampleTex(tex, o.uv[d * 2], o.uv[d * 2 + 1]).map(SRGB2LIN);
    // a touch more saturation and brightness: the N64 image is soft and vertex lighting darkens
    const l = (c[0] + c[1] + c[2]) / 3;
    c = c.map(x => Math.min(1, (l + (x - l) * 1.25) * 1.15));
    o.col.set([c[0], c[1], c[2], 1], d * 4);
  }
  console.log(`  prim: ${I.length / 3} -> ${outIdx.length / 3} tris, ${n} verts`);
  o.src = { pos, UV, I, tex, sample: sampleTex };
  return o;
}

// ---------- textures ----------
function makeTexture(imageIdx, file, size, colors) {
  const raw = path.join(OUT, `_${file}.src.png`);
  fs.writeFileSync(raw, imageBytes(vrm, imageIdx));
  const dst = path.join(OUT, file);
  execFileSync('magick', [raw, '-filter', 'Box', '-resize', `${size}x${size}!`, '-modulate', '105,115', '-dither', 'None', '-colors', String(colors), `PNG8:${dst}`]);
  fs.unlinkSync(raw);
  return file;
}
const texOfPrim = p => J.textures[J.materials[p.material].pbrMetallicRoughness.baseColorTexture.index].source;

const prims = J.meshes[0].primitives;
const geos = [convertPrim(prims[0], targetTris, texPixels(texOfPrim(prims[0]), 1024))];
if (prims[1]) geos.push(convertPrim(prims[1], 24, texPixels(texOfPrim(prims[1]), 256)));
// merge into one primitive / one material
const merged = { pos: [], nrm: [], uv: [], col: [], joints: [], weights: [], idx: [] };
for (const gm of geos) {
  const base = merged.pos.length / 3;
  for (const k of ['pos', 'nrm', 'uv', 'col', 'joints', 'weights']) merged[k].push(...gm[k]);
  merged.idx.push(...Array.from(gm.idx, i => i + base));
}
const parts = [{ geo: {
  pos: new Float32Array(merged.pos), nrm: new Float32Array(merged.nrm), uv: new Float32Array(merged.uv), col: new Float32Array(merged.col),
  joints: new Uint8Array(merged.joints), weights: new Float32Array(merged.weights), idx: new Uint16Array(merged.idx),
}, tex: null, size: 0 }];
void makeTexture; void texSize;
// textures (the default; --vertex-colours keeps the old look): six parts, each with its own small texture baked from the
// original model (tools/charbake.mjs), lit live by the game; written as assets/ch_<name>_<part>.png (RGBA16 sprites)
if (!args.includes('--vertex-colours')) {
  const roleOfJoint = b => roleOfNode.get(order[b]);
  const jointPos = r => humanBones[r] ? new THREE.Vector3().setFromMatrixPosition(restWorld[humanBones[r].node]) : null;
  const baked = bakeParts(parts[0].geo, geos.map(gm => gm.src), roleOfJoint, jointPos);
  parts.length = 0;
  if (args.includes('--atlas')) {
    // one texture for the whole character (a single skinned draw: the many monsters on screen at once need it): the six
    // parts' textures resampled into the cells of a 64x32 atlas, 256 colours (CI8 fits the N64's texture memory with its
    // palette). A cell spans 1.5 turns round its part, so the triangles that cross a part's seam stay inside it.
    const AW = 64, AH = 32, SPAN = 1.5;
    const CELL = { head: [0, 0, 32, 16], torso: [32, 0, 32, 16], arml: [0, 16, 16, 16], armr: [16, 16, 16, 16], legl: [32, 16, 16, 16], legr: [48, 16, 16, 16] };
    const atlas = new Uint8Array(AW * AH * 4);
    const geo = { pos: [], nrm: [], uv: [], col: [], joints: [], weights: [], idx: [] };
    for (const b of baked) {
      const [cx, cy, cw, ch] = CELL[b.name];
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {        // bilinear from the part's own texture
        const u = ((x + 0.5) / cw * SPAN) % 1 * b.w - 0.5, v = (y + 0.5) / ch * b.h - 0.5;
        const x0 = Math.floor(u), y0 = Math.max(0, Math.min(b.h - 1, Math.floor(v))), fx = u - x0, fy = v - Math.floor(v);
        const y1 = Math.min(b.h - 1, y0 + 1);
        const px = (xx, yy) => ((yy * b.w) + ((xx % b.w) + b.w) % b.w) * 4;
        for (let c = 0; c < 3; c++) {
          const v00 = b.rgba[px(x0, y0) + c], v10 = b.rgba[px(x0 + 1, y0) + c], v01 = b.rgba[px(x0, y1) + c], v11 = b.rgba[px(x0 + 1, y1) + c];
          atlas[((cy + y) * AW + cx + x) * 4 + c] = Math.round((v00 * (1 - fx) + v10 * fx) * (1 - fy) + (v01 * (1 - fx) + v11 * fx) * fy);
        }
        atlas[((cy + y) * AW + cx + x) * 4 + 3] = 255;
      }
      if (!b.geo.idx.length) continue;
      const base = geo.pos.length / 3;
      for (let i = 0; i < b.geo.pos.length / 3; i++) {
        geo.pos.push(b.geo.pos[i * 3], b.geo.pos[i * 3 + 1], b.geo.pos[i * 3 + 2]);
        geo.nrm.push(b.geo.nrm[i * 3], b.geo.nrm[i * 3 + 1], b.geo.nrm[i * 3 + 2]);
        geo.uv.push((cx + b.geo.uv[i * 2] / SPAN * cw) / AW, (cy + Math.min(0.999, b.geo.uv[i * 2 + 1]) * ch) / AH);
        geo.col.push(1, 1, 1, 1);
        for (let q = 0; q < 4; q++) { geo.joints.push(b.geo.joints[i * 4 + q]); geo.weights.push(b.geo.weights[i * 4 + q]); }
      }
      for (const k of b.geo.idx) geo.idx.push(k + base);
    }
    const file = `cha_${outName}.png`;     // (cha_: an atlas, CI8 in the Makefile)
    writePNG(path.join(OUT, '_atlas_rgba.png'), AW, AH, atlas);
    execFileSync('magick', [path.join(OUT, '_atlas_rgba.png'), '-dither', 'None', '-colors', '256', `PNG8:${path.join(OUT, file)}`]);
    fs.unlinkSync(path.join(OUT, '_atlas_rgba.png'));
    for (const n of ['head', 'torso', 'arml', 'armr', 'legl', 'legr']) fs.rmSync(path.join(OUT, `ch_${outName}_${n}.png`), { force: true });
    parts.push({ geo: { pos: new Float32Array(geo.pos), nrm: new Float32Array(geo.nrm), uv: new Float32Array(geo.uv), col: new Float32Array(geo.col),
      joints: new Uint8Array(geo.joints), weights: new Float32Array(geo.weights), idx: new Uint16Array(geo.idx) }, tex: file, w: AW, h: AH });
    console.log(`  texture ${file}: ${AW}x${AH} atlas (CI8), ${geo.idx.length / 3} tris in one draw`);
  }
  else for (const b of baked) {
    if (!b.geo.idx.length) continue;
    const file = `ch_${outName}_${b.name}.png`;
    writePNG(path.join(OUT, file), b.w, b.h, b.rgba);
    parts.push({ geo: b.geo, tex: file, w: b.w, h: b.h });
    console.log(`  texture ${file}: ${b.w}x${b.h}, ${b.geo.idx.length / 3} tris`);
  }
}


// ---------- --skeleton: not the model's skin but a skeleton built on its bones ----------
// The engine has no skeleton character; this one is made on the rig itself, so every clip plays on it as on the others:
// a shaft along every limb bone, a ribcage (a barrel striped bone and shadow), a pelvis, the spine, a skull with dark eye
// sockets and a jaw. Vertex colours only (bone white, lit live); each piece moves rigidly with its bone.
if (args.includes('--skeleton')) {
  const G = { pos: [], nrm: [], col: [], uv: [], joints: [], weights: [], idx: [] };
  const BONE = [0.86, 0.82, 0.70], DARK = [0.10, 0.08, 0.07], ROT = [0.62, 0.58, 0.48];
  const J3 = r => new THREE.Vector3().setFromMatrixPosition(restWorld[humanBones[r].node]);
  const B = r => boneIdx.get(nearestKept(humanBones[r].node));
  const vert = (p, n, c, b) => { G.pos.push(p.x, p.y, p.z); G.nrm.push(n.x, n.y, n.z); G.col.push(c[0], c[1], c[2], 1); G.uv.push(0, 0); G.joints.push(b, 0, 0, 0); G.weights.push(1, 0, 0, 0); return G.pos.length / 3 - 1; };
  const frame = d => { const u = Math.abs(d.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0); const a = new THREE.Vector3().crossVectors(d, u).normalize(); return [a, new THREE.Vector3().crossVectors(d, a).normalize()]; };
  // a tube from a to b, radii ra and rb, n sides, closed ends; colours per ring (cols: one per ring along it)
  function tube(pts, radii, n, b, cols) {
    const rings = [];
    for (let k = 0; k < pts.length; k++) {
      const d = pts[Math.min(k + 1, pts.length - 1)].clone().sub(pts[Math.max(k - 1, 0)]).normalize();
      const [a, c] = frame(d), ring = [];
      for (let s = 0; s < n; s++) {
        const ang = s / n * Math.PI * 2, nn = a.clone().multiplyScalar(Math.cos(ang)).add(c.clone().multiplyScalar(Math.sin(ang)));
        ring.push(vert(pts[k].clone().add(nn.clone().multiplyScalar(radii[k])), nn, cols[k] || BONE, b));
      }
      rings.push(ring);
    }
    for (let k = 0; k + 1 < rings.length; k++) for (let s = 0; s < n; s++) {
      const a0 = rings[k][s], a1 = rings[k][(s + 1) % n], b0 = rings[k + 1][s], b1 = rings[k + 1][(s + 1) % n];
      G.idx.push(a0, b0, a1, a1, b0, b1);
    }
    for (const [ring, flip] of [[rings[0], true], [rings[rings.length - 1], false]]) for (let s = 1; s + 1 < n; s++) G.idx.push(...(flip ? [ring[0], ring[s + 1], ring[s]] : [ring[0], ring[s], ring[s + 1]]));
  }
  const limb = (r0, r1, rad, b = B(r0), ext = 0) => { const a = J3(r0), c = J3(r1), d = c.clone().sub(a); tube([a, c.clone().add(d.multiplyScalar(ext))], [rad, rad * 0.8], 5, b, [BONE, BONE]); };
  // arms and legs
  for (const s of ['left', 'right']) {
    limb(`${s}UpperArm`, `${s}LowerArm`, 0.022); limb(`${s}LowerArm`, `${s}Hand`, 0.018);
    limb(`${s}UpperLeg`, `${s}LowerLeg`, 0.03); limb(`${s}LowerLeg`, `${s}Foot`, 0.024);
    const h = J3(`${s}Hand`), la = J3(`${s}LowerArm`), hd = h.clone().sub(la).normalize();
    tube([h, h.clone().add(hd.multiplyScalar(0.09))], [0.03, 0.022], 4, B(`${s}Hand`), [BONE, BONE]);            // the hand
    const f = J3(`${s}Foot`);
    tube([f, f.clone().add(new THREE.Vector3(0, -0.06, 0.15))], [0.03, 0.025], 4, B(`${s}Foot`), [BONE, BONE]);  // the foot
    limb(`${s}Shoulder`, `${s}UpperArm`, 0.015, B('upperChest'));                                                   // the collarbone
  }
  // the spine, the pelvis, the ribcage
  const hips = J3('hips'), spine = J3('spine'), chest = J3('chest'), upper = humanBones.upperChest ? J3('upperChest') : chest.clone().add(new THREE.Vector3(0, 0.1, 0)), neck = J3('neck'), head = J3('head');
  tube([hips, spine, chest, neck], [0.02, 0.02, 0.02, 0.018], 4, B('spine'), [ROT, ROT, ROT, ROT]);
  tube([hips.clone().add(new THREE.Vector3(0, -0.06, 0)), hips.clone().add(new THREE.Vector3(0, 0.05, 0))], [0.12, 0.09], 6, B('hips'), [BONE, ROT]);
  const rc = [0, 1, 2, 3, 4].map(k => chest.clone().lerp(upper, k / 4).add(new THREE.Vector3(0, 0.03 + k * 0.03, 0.01)));
  tube(rc, [0.1, 0.125, 0.135, 0.125, 0.085], 7, B('chest'), [DARK, BONE, DARK, BONE, BONE]);
  // the skull: a squashed ball, the jaw below, eye sockets in front
  const sc = head.clone().add(new THREE.Vector3(0, 0.1, 0.01)), hb = B('head');
  const ball = [-0.9, -0.55, -0.15, 0.25, 0.6, 0.9].map(t => sc.clone().add(new THREE.Vector3(0, t * 0.11, 0)));
  tube(ball, [0.03, 0.085, 0.1, 0.1, 0.08, 0.035], 7, hb, [BONE, BONE, BONE, BONE, BONE, BONE]);
  tube([sc.clone().add(new THREE.Vector3(0, -0.08, 0.02)), sc.clone().add(new THREE.Vector3(0, -0.07, 0.1))], [0.05, 0.035], 5, hb, [ROT, ROT]);
  for (const ex of [-0.038, 0.038]) tube([sc.clone().add(new THREE.Vector3(ex, 0.005, 0.07)), sc.clone().add(new THREE.Vector3(ex, 0.005, 0.105))], [0.026, 0.024], 5, hb, [DARK, DARK]);
  parts.length = 0;
  parts.push({ geo: { pos: new Float32Array(G.pos), nrm: new Float32Array(G.nrm), uv: new Float32Array(G.uv), col: new Float32Array(G.col),
    joints: new Uint8Array(G.joints), weights: new Float32Array(G.weights), idx: new Uint16Array(G.idx) }, tex: null, w: 0, h: 0 });
  console.log(`  skeleton: ${G.idx.length / 3} tris, vertex colours`);
}

// ---------- animations ----------
const VRM_PARENT = { // humanoid parent map (subset needed for kept + spine chain)
  hips: null, spine: 'hips', chest: 'spine', upperChest: 'chest', neck: 'upperChest', head: 'neck',
  leftUpperLeg: 'hips', leftLowerLeg: 'leftUpperLeg', leftFoot: 'leftLowerLeg', leftToes: 'leftFoot',
  rightUpperLeg: 'hips', rightLowerLeg: 'rightUpperLeg', rightFoot: 'rightLowerLeg', rightToes: 'rightFoot',
  leftShoulder: 'upperChest', leftUpperArm: 'leftShoulder', leftLowerArm: 'leftUpperArm', leftHand: 'leftLowerArm',
  rightShoulder: 'upperChest', rightUpperArm: 'rightShoulder', rightLowerArm: 'rightUpperArm', rightHand: 'rightLowerArm',
  leftEye: 'head', rightEye: 'head', jaw: 'head',
};
const modelHipsY = new THREE.Vector3().setFromMatrixPosition(restWorld[hipsNode]).y;

function sampleTrack(times, values, n, t, quat) {
  if (t <= times[0]) return values.slice(0, n);
  const last = times.length - 1;
  if (t >= times[last]) return values.slice(last * n, last * n + n);
  let k = 0; while (times[k + 1] < t) k++;
  const f = (t - times[k]) / (times[k + 1] - times[k]);
  if (quat) {
    const a = new THREE.Quaternion().fromArray(values, k * 4), b = new THREE.Quaternion().fromArray(values, (k + 1) * 4);
    return a.slerp(b, f).toArray();
  }
  return Array.from({ length: n }, (_, c) => values[k * n + c] * (1 - f) + values[(k + 1) * n + c] * f);
}

// a clip of the engine's library, read as rotations in VRM normalized space (every bone's rest is identity there)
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
      for (let k = 0; k < vals.length / 4; k++) {
        const q = new THREE.Quaternion().fromArray(vals, k * 4).premultiply(pw).multiply(invW);
        out.set(q.toArray(), k * 4);
      }
      tracks.rot.set(role, { times, vals: out });
    } else if (ch.target.path === 'translation' && role === 'hips') {
      const out = new Float32Array(vals.length);
      const sc = modelHipsY / vHipsY;
      for (let k = 0; k < vals.length / 3; k++) {
        const p = new THREE.Vector3().fromArray(vals, k * 3).applyMatrix4(vHipsParentWorld).multiplyScalar(sc);
        out.set([p.x, p.y, p.z], k * 3);
      }
      tracks.pos = { times, vals: out };
    }
  }
  return {
    duration,
    rotAt: (role, t) => { const tr = tracks.rot.get(role); return tr ? new THREE.Quaternion().fromArray(sampleTrack(tr.times, tr.vals, 4, t, true)) : null; },
    hipsAt: t => tracks.pos ? new THREE.Vector3().fromArray(sampleTrack(tracks.pos.times, tracks.pos.vals, 3, t, false)) : null,
  };
}

function retarget(clipName) {
  const c = loadClip(clipName);
  return bake(clipName, c.duration, c.rotAt, c.hipsAt);
}

// ---------- attacks of each weapon kind, made from the ORIGINAL game's attack poses (src/game/legacy/AnarochAnim.ts):
// keyframes [time 0..1, {rx, rz: right arm; lx, lz: left arm; cx, cy: the body leaning / turning; dy: up/down; lg: legs}]
// laid over the first frame of a ready stance. The arms turn in their parent's frame, as the original's arm groups do.
const PERSON = {
  sword: { ms: 540, kf: [[0, {}], [0.28, { rx: -2.5, rz: -0.35, lx: -0.6, cx: -0.12, cy: 0.38 }], [0.44, { rx: 0.45, rz: 0.35, lx: -0.3, cx: 0.28, cy: -0.42 }], [0.62, { rx: 0.9, rz: 0.25, cx: 0.2, cy: -0.3 }], [1, {}]] },
  dagger: { ms: 400, kf: [[0, {}], [0.2, { rx: -1.5, rz: -0.2, cx: -0.06, cy: 0.25 }], [0.4, { rx: -0.25, rz: 0.1, cx: 0.2, cy: -0.2 }], [0.6, { rx: -0.5, cx: 0.1, cy: -0.1 }], [1, {}]] },
  axe: { ms: 720, kf: [[0, {}], [0.38, { rx: -3.0, lx: -2.7, rz: -0.1, cx: -0.3 }], [0.52, { rx: 0.6, lx: 0.5, cx: 0.5 }], [0.72, { rx: 0.7, lx: 0.6, cx: 0.42 }], [1, {}]] },
  mace: { ms: 700, kf: [[0, {}], [0.36, { rx: -2.9, lx: -2.4, cx: -0.28, cy: 0.3 }], [0.5, { rx: 0.4, lx: 0.3, cx: 0.45, cy: -0.3 }], [0.7, { rx: 0.5, lx: 0.3, cx: 0.35, cy: -0.2 }], [1, {}]] },
  // the spear: the weapon arm drives the thrust, the free arm stays low as a brace (the original's both-arms thrust read as a punch)
  spear: { ms: 620, kf: [[0, {}], [0.25, { rx: -0.5, rz: -0.25, lx: -0.2, cy: 0.35, cx: -0.1 }], [0.45, { rx: -1.6, rz: 0.1, lx: -0.35, cy: -0.25, cx: 0.2, lg: 0.25 }], [0.62, { rx: -1.5, lx: -0.3, cy: -0.15, cx: 0.14, lg: 0.2 }], [1, {}]] },
  hammer: { ms: 800, kf: [[0, {}], [0.38, { rx: -3.1, lx: -3.0, cx: -0.42, dy: 0.05 }], [0.56, { rx: 0.5, lx: 0.4, cx: 0.7, dy: -0.15, lg: 0.6 }], [0.82, { rx: 0.65, lx: 0.5, cx: 0.5, dy: -0.1, lg: 0.4 }], [1, {}]] },   // slamDown
  whip: { ms: 520, kf: [[0, {}], [0.3, { rx: -2.9, cx: -0.25, cy: -0.4, lx: -0.5 }], [0.5, { rx: -0.4, cx: 0.4, cy: 0.5, dy: -0.04 }], [0.75, { rx: -0.6, cx: 0.25, cy: 0.3 }], [1, {}]] },   // whipCrack
  bow: { ms: 700, kf: [[0, {}], [0.3, { rx: -1.45, rz: 0.1, cy: 0.35, cx: -0.05 }], [0.5, { rx: -1.5, cy: 0.35, cx: -0.12 }], [0.6, { rx: -1.62, cy: 0.32, cx: -0.16 }], [1, {}]] },
  fist: { ms: 380, kf: [[0, {}], [0.2, { rx: -0.5, rz: -0.3, cy: 0.3 }], [0.4, { rx: -1.35, rz: 0.1, cy: -0.35, cx: 0.12 }], [1, {}]] },
};
const SWINGS = new Set(['sword', 'axe', 'mace', 'hammer', 'whip']);
const ease = k => k * k * (3 - 2 * k);
function samplePose(kf, k) {
  let i = 0; while (i < kf.length - 2 && k > kf[i + 1][0]) i++;
  const a = kf[i], b = kf[i + 1], t = ease(Math.min(1, Math.max(0, (k - a[0]) / Math.max(1e-6, b[0] - a[0]))));
  const o = {}; for (const key of ['rx', 'rz', 'lx', 'lz', 'cx', 'cy', 'dy', 'lg']) o[key] = (a[1][key] || 0) * (1 - t) + (b[1][key] || 0) * t;
  return o;
}
const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1);
const qa = (axis, a) => new THREE.Quaternion().setFromAxisAngle(axis, a);
function poseClip(kind, stance) {
  const def = PERSON[kind], dur = def.ms / 1000;
  const rotAt = (role, t) => {
    const P = samplePose(def.kf, t / dur);
    const base = stance.rotAt(role, 0) || new THREE.Quaternion();
    // (the original's body twist turns the other way round in VRM space: flipped, so a slash ends in front, not to the right)
    if (role === 'spine') return qa(AX, P.cx).multiply(qa(AY, -P.cy)).multiply(base);
    // the overhead swings were keyed for a figure facing the other way: their arms turn the other way round here, so the
    // blow winds up over the shoulder and lands in front (the thrusts keep their sign: forward is forward)
    const sw = SWINGS.has(kind) ? -1 : 1;
    if (role === 'rightUpperArm') return qa(AX, P.rx * sw).multiply(qa(AZ, P.rz)).multiply(base);
    if (role === 'leftUpperArm') return qa(AX, P.lx * sw).multiply(qa(AZ, P.lz)).multiply(base);
    if (role === 'leftUpperLeg') return qa(AX, -P.lg).multiply(base);
    if (role === 'rightUpperLeg') return qa(AX, P.lg * 0.8).multiply(base);
    if (role === 'leftLowerLeg' || role === 'rightLowerLeg') return qa(AX, P.lg * 0.6).multiply(base);
    return base;
  };
  const hipsAt = t => { const p = stance.hipsAt(0); if (p) p.y += samplePose(def.kf, t / dur).dy * modelHipsY; return p; };
  return bake(`Atk_${kind}`, dur, rotAt, hipsAt);
}

let bowWorld = null;
function bake(clipName, duration, rotAt, hipsAt) {
  const frames = Math.max(2, Math.round(duration * FPS) + 1);
  const times = new Float32Array(frames);
  const rot = order.map(() => new Float32Array(frames * 4));
  const hipsPos = new Float32Array(frames * 3);
  const restHipsWorld = new THREE.Vector3().setFromMatrixPosition(restWorld[hipsNode]);
  for (let f = 0; f < frames; f++) {
    const t = Math.min(duration, f / FPS); times[f] = t;
    const locals = restLocal.map(m => m.clone());
    for (const [role, b] of Object.entries(humanBones)) {
      const node = b.node;
      const qn = rotAt(role, t) || new THREE.Quaternion();
      const pw = parentOf[node] < 0 ? new THREE.Quaternion() : rotOf(restWorld[parentOf[node]]);
      const q = qn.clone().multiply(pw).premultiply(pw.clone().invert()).multiply(restT[node].q);
      let p = restT[node].p;
      const hp = role === 'hips' ? hipsAt(t) : null;
      if (hp) {
        const wp = hp;
        wp.x = restHipsWorld.x; wp.z = restHipsWorld.z; // keep clips in place; the game moves the character
        p = parentOf[node] < 0 ? wp : wp.applyMatrix4(restWorld[parentOf[node]].clone().invert());
      }
      locals[node] = new THREE.Matrix4().compose(p, q, restT[node].s);
    }
    const w = worlds(locals);
    if (clipName === 'Atk_bow' && f === Math.round((frames - 1) * 0.5)) bowWorld = w;   // (the bow hold is made at the release)
    order.forEach((node, bi) => {
      const kp = nearestKept(parentOf[node]);
      const local = kp < 0 ? w[node] : w[kp].clone().invert().multiply(w[node]);
      const q = rotOf(local);
      rot[bi].set(q.toArray(), f * 4);
      if (node === hipsNode) hipsPos.set(new THREE.Vector3().setFromMatrixPosition(local).toArray(), f * 3);
    });
  }
  console.log(`  clip ${clipName}: ${frames} frames, ${duration.toFixed(2)} s`);
  return { name: clipName, times, rot, hipsPos };
}

// ---------- write GLB ----------
const g = new GLBWriter();
const j = g.json;
j.scene = 0;
j.nodes = [];
// bone nodes, rest local relative to the nearest kept parent
order.forEach(node => {
  const kp = nearestKept(parentOf[node]);
  const local = kp < 0 ? restWorld[node] : restWorld[kp].clone().invert().multiply(restWorld[node]);
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); local.decompose(p, q, s);
  j.nodes.push({ name: J.nodes[node].name.replace(/[^A-Za-z0-9_]/g, '_'), translation: p.toArray(), rotation: q.toArray() });
});
order.forEach((node, bi) => {
  const kp = nearestKept(parentOf[node]);
  if (kp >= 0) (j.nodes[boneIdx.get(kp)].children ||= []).push(bi);
});
const ibmOut = new Float32Array(order.length * 16);
order.forEach((node, bi) => ibmOut.set(restWorld[node].clone().invert().toArray(), bi * 16));
const meshNode = j.nodes.length;
j.nodes.push({ name: outName, mesh: 0, skin: 0 });
j.nodes.push({ name: 'Armature', children: [boneIdx.get(hipsNode)] });
j.scenes = [{ nodes: [j.nodes.length - 1, meshNode] }];
j.skins = [{ joints: order.map((_, i) => i), skeleton: boneIdx.get(hipsNode), inverseBindMatrices: g.addAccessor(ibmOut, 'MAT4') }];
// every triangle turned to face the way its surface points (its vertex normals): a fifth of them came out of the
// simplification wound backwards, and back-face culling then skipped them, leaving holes to see through the body
for (const pt of parts) {
  const o = pt.geo, P = o.pos, N = o.nrm, I = o.idx;
  let turned = 0;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2];
    const e1 = [0, 1, 2].map(k => P[b * 3 + k] - P[a * 3 + k]), e2 = [0, 1, 2].map(k => P[c * 3 + k] - P[a * 3 + k]);
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const vn = [0, 1, 2].map(k => N[a * 3 + k] + N[b * 3 + k] + N[c * 3 + k]);
    if (n[0] * vn[0] + n[1] * vn[1] + n[2] * vn[2] < 0) { I[t + 1] = c; I[t + 2] = b; turned++; }
  }
  if (turned) console.log(`  ${turned} of ${I.length / 3} triangles turned to face out`);
}
j.materials = parts.map((pt, i) => f3dMaterial(`${outName}_m${i}`, pt.tex, pt.w || pt.size, pt.h || pt.size));
j.meshes = [{ name: outName, primitives: parts.map((pt, i) => {
  const o = pt.geo;
  const mn = [0, 1, 2].map(c => Math.min(...o.pos.filter((_, k) => k % 3 === c)));
  const mx = [0, 1, 2].map(c => Math.max(...o.pos.filter((_, k) => k % 3 === c)));
  return {
    attributes: {
      POSITION: g.addAccessor(o.pos, 'VEC3', { min: mn, max: mx }),
      NORMAL: g.addAccessor(o.nrm, 'VEC3'),
      COLOR_0: g.addAccessor(o.col, 'VEC4'),
      JOINTS_0: g.addAccessor(o.joints, 'VEC4'),
      WEIGHTS_0: g.addAccessor(o.weights, 'VEC4'),
      ...(pt.tex ? { TEXCOORD_0: g.addAccessor(o.uv, 'VEC2') } : {}),
    },
    indices: g.addAccessor(o.idx, 'SCALAR'),
    material: i,
  };
}) }];
// --poses sword,axe,...: attack clips of those weapon kinds (Atk_<kind>), over the first frame of Sword_Idle
const poseKinds = opt('poses', '') ? opt('poses', '').split(',') : [];
const stance = poseKinds.length ? loadClip('Sword_Idle') : null;
const baked = [...clips.map(c => retarget(c)), ...poseKinds.map(k => poseClip(k, stance))];

// --hand: where a weapon sits in the right hand, written to src/<name>_rig.h: the bone, and a matrix from the weapon
// model's frame (blade along +X, grip at the origin, flat face along Y) to the hand bone's frame, in model units (x64).
// At rest (T-pose) the blade points forward (+Z), its flat faces sideways, from the palm.
if (args.includes('--hand')) {
  const hand = humanBones.rightHand.node, lower = humanBones.rightLowerArm.node;
  const hp = new THREE.Vector3().setFromMatrixPosition(restWorld[hand]), lp = new THREE.Vector3().setFromMatrixPosition(restWorld[lower]);
  const palm = hp.clone().add(hp.clone().sub(lp).normalize().multiplyScalar(0.07)).add(new THREE.Vector3(0, -0.02, 0));
  // the blade leaves the fist forward and tilted 68 degrees down along the hand (a relaxed grip): with the elbow bent
  // (running, the ready stance) it then points ahead, not up and back through the head
  const handDir = hp.clone().sub(lp).setY(0).normalize();
  const tilt = 68 * Math.PI / 180;
  const blade = new THREE.Vector3(0, 0, 1).multiplyScalar(Math.cos(tilt)).add(handDir.clone().multiplyScalar(Math.sin(tilt))).normalize();
  const edge = new THREE.Vector3(0, 1, 0), flat = new THREE.Vector3().crossVectors(edge, blade);
  const weaponRest = new THREE.Matrix4().makeBasis(blade, flat, edge).setPosition(palm);
  const local = restWorld[hand].clone().invert().multiply(weaponRest);
  const e = local.elements.slice(); e[12] *= 64; e[13] *= 64; e[14] *= 64;
  const NLc = String.fromCharCode(10);
  fs.writeFileSync(`src/${outName}_rig.h`, `// Generated by tools/convert_char.mjs --hand. Do not edit.${NLc}#pragma once${NLc}` +
    `#define ${outName.toUpperCase()}_HAND_BONE ${boneIdx.get(hand)}${NLc}` +
    `// weapon model frame -> hand bone frame (column-major 4x4, model units)${NLc}` +
    `static const float ${outName}_hand_weapon[16] = {${e.map(v => v.toFixed(5) + 'f').join(', ')}};${NLc}`);
  // a bow held as a bow: at the release of the bow attack it stands upright in the hand, its string toward the body.
  // (The bow model: limbs along +X, grip at the origin, the string on its +Z side.)
  if (bowWorld) {
    const H = bowWorld[hand], hp2 = new THREE.Vector3().setFromMatrixPosition(H);
    const chest = new THREE.Vector3().setFromMatrixPosition(bowWorld[humanBones.chest.node]);
    const fwd = hp2.clone().sub(chest).setY(0).normalize();             // from the body out to the bow hand
    const X = new THREE.Vector3(0, 1, 0), Z = fwd.clone().negate(), Y = new THREE.Vector3().crossVectors(Z, X);
    const Wb = new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(hp2.clone().add(fwd.clone().multiplyScalar(0.05)));
    const lb = H.clone().invert().multiply(Wb), eb = lb.elements.slice(); eb[12] *= 64; eb[13] *= 64; eb[14] *= 64;
    fs.appendFileSync(`src/${outName}_rig.h`, `// a bow's model frame -> hand bone frame: upright at the release, string toward the body${NLc}` +
      `static const float ${outName}_bow_hold[16] = {${eb.map(v => v.toFixed(5) + 'f').join(', ')}};${NLc}`);
  }
  console.log(`wrote src/${outName}_rig.h (hand bone ${boneIdx.get(hand)})`);
}

j.animations = baked.map(a => {
  const tIn = g.addAccessor(a.times, 'SCALAR', { min: [a.times[0]], max: [a.times[a.times.length - 1]] });
  const samplers = [], channels = [];
  order.forEach((node, bi) => {
    samplers.push({ input: tIn, output: g.addAccessor(a.rot[bi], 'VEC4'), interpolation: 'LINEAR' });
    channels.push({ sampler: samplers.length - 1, target: { node: bi, path: 'rotation' } });
  });
  samplers.push({ input: tIn, output: g.addAccessor(a.hipsPos, 'VEC3'), interpolation: 'LINEAR' });
  channels.push({ sampler: samplers.length - 1, target: { node: boneIdx.get(hipsNode), path: 'translation' } });
  return { name: a.name, samplers, channels };
});
g.write(path.join(OUT, `${outName}.glb`));
console.log(`wrote assets/${outName}.glb`);
