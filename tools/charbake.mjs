// Textures for the N64 characters, baked from the original high-detail model.
//
// The source textures are atlases of many tiny islands, which turn to noise when simply shrunk. So the simplified model is
// cut into six parts (head, torso, each arm, each leg); each part is unwrapped round its own axis like a sleeve (front in
// the middle, the seam at the back), and every texel of its new small texture (64x32 or 32x64, RGBA16: the N64's 4 KB) is
// painted with the colour the ORIGINAL model has at that point: the texel's 3D point is found on the simplified surface,
// the nearest original triangle facing the same way is found, and its own texture is read there.
import * as THREE from 'three';

export const PARTS = [
  { name: 'head',  w: 64, h: 32, roles: /^(neck|head|jaw|leftEye|rightEye)$/ },
  { name: 'torso', w: 64, h: 32, roles: /^(hips|spine|chest|upperChest|leftShoulder|rightShoulder)$/ },
  { name: 'arml',  w: 32, h: 64, roles: /^left(UpperArm|LowerArm|Hand)$/ },
  { name: 'armr',  w: 32, h: 64, roles: /^right(UpperArm|LowerArm|Hand)$/ },
  { name: 'legl',  w: 32, h: 64, roles: /^left(UpperLeg|LowerLeg|Foot)$/ },
  { name: 'legr',  w: 32, h: 64, roles: /^right(UpperLeg|LowerLeg|Foot)$/ },
];

const V = (a, i) => new THREE.Vector3(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]);

// closest point on triangle abc to p (Ericson); returns barycentric [u, v, w] for a, b, c
function closestBary(p, a, b, c) {
  const ab = b.clone().sub(a), ac = c.clone().sub(a), ap = p.clone().sub(a);
  const d1 = ab.dot(ap), d2 = ac.dot(ap);
  if (d1 <= 0 && d2 <= 0) return [1, 0, 0];
  const bp = p.clone().sub(b), d3 = ab.dot(bp), d4 = ac.dot(bp);
  if (d3 >= 0 && d4 <= d3) return [0, 1, 0];
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return [1 - v, v, 0]; }
  const cp = p.clone().sub(c), d5 = ab.dot(cp), d6 = ac.dot(cp);
  if (d6 >= 0 && d5 <= d6) return [0, 0, 1];
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return [1 - w, 0, w]; }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return [0, 1 - w, w]; }
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
  return [1 - v - w, v, w];
}

// geo: the simplified, merged model { pos, nrm, col, joints, weights, idx } (bind pose, metres)
// sources: [{ pos, UV, I, tex, sample(tex, u, v) -> [r, g, b] 0..1 }] the original primitives (bind pose)
// roleOfJoint(j) -> humanoid role name; jointPos(role) -> THREE.Vector3 of that bone in bind pose (or null)
// returns { parts: [{ name, w, h, rgba (Uint8Array), geo }] }
export function bakeParts(geo, sources, roleOfJoint, jointPos) {
  // ---- which part each triangle belongs to
  const partOfVertex = i => { const r = roleOfJoint(geo.joints[i * 4]) || ''; const k = PARTS.findIndex(p => p.roles.test(r)); return k < 0 ? 1 : k; };
  const triPart = [];
  for (let t = 0; t < geo.idx.length; t += 3) {
    const ps = [partOfVertex(geo.idx[t]), partOfVertex(geo.idx[t + 1]), partOfVertex(geo.idx[t + 2])];
    triPart.push(ps[0] === ps[1] || ps[0] === ps[2] ? ps[0] : ps[1] === ps[2] ? ps[1] : ps[0]);
  }
  // ---- each part's axis: a sleeve round it
  const J = r => jointPos(r);
  const frames = PARTS.map(p => {
    let o, e;
    switch (p.name) {
      case 'head': o = J('neck') || J('head'); e = (J('head') || o).clone().add(new THREE.Vector3(0, 0.25, 0)); break;
      case 'torso': o = J('hips'); e = J('neck') || J('upperChest'); break;
      case 'arml': o = J('leftUpperArm'); e = J('leftHand'); break;
      case 'armr': o = J('rightUpperArm'); e = J('rightHand'); break;
      case 'legl': o = J('leftUpperLeg'); e = J('leftFoot'); break;
      case 'legr': o = J('rightUpperLeg'); e = J('rightFoot'); break;
    }
    const a = e.clone().sub(o).normalize();
    let r1 = new THREE.Vector3(0, 0, 1); r1.sub(a.clone().multiplyScalar(r1.dot(a)));
    if (r1.lengthSq() < 1e-4) r1 = new THREE.Vector3(1, 0, 0).sub(a.clone().multiplyScalar(a.x));
    r1.normalize();
    const r2 = a.clone().cross(r1);
    return { o, a, r1, r2, tmin: Infinity, tmax: -Infinity };
  });
  const along = (f, p) => p.clone().sub(f.o).dot(f.a);
  for (let t = 0; t < geo.idx.length; t++) {
    const f = frames[triPart[Math.floor(t / 3)]], s = along(f, V(geo.pos, geo.idx[t]));
    f.tmin = Math.min(f.tmin, s); f.tmax = Math.max(f.tmax, s);
  }
  const uvOf = (k, p) => {
    const f = frames[k], d = p.clone().sub(f.o);
    const u = 0.5 + Math.atan2(d.dot(f.r2), d.dot(f.r1)) / (2 * Math.PI);
    const v = 0.02 + 0.96 * (d.dot(f.a) - f.tmin) / Math.max(1e-6, f.tmax - f.tmin);
    return [u, PARTS[k].name === 'head' || PARTS[k].name === 'torso' ? 1 - v : v];   // head and torso: up is the top
  };

  // ---- the new geometry, one per part (vertices duplicated where parts meet or the sleeve's seam is crossed)
  const out = PARTS.map(() => ({ pos: [], nrm: [], uv: [], col: [], joints: [], weights: [], idx: [], tris: [] }));
  const vmap = PARTS.map(() => new Map());
  for (let t = 0; t < geo.idx.length; t += 3) {
    const k = triPart[t / 3], o = out[k];
    const vs = [geo.idx[t], geo.idx[t + 1], geo.idx[t + 2]];
    const uvs = vs.map(i => uvOf(k, V(geo.pos, i)));
    const umax = Math.max(...uvs.map(x => x[0])), umin = Math.min(...uvs.map(x => x[0]));
    if (umax - umin > 0.5) uvs.forEach(x => { if (x[0] < 0.5) x[0] += 1; });   // across the seam: continue past 1 (it repeats)
    const tri = [];
    vs.forEach((i, c) => {
      const key = `${i}:${uvs[c][0] >= 1 ? 1 : 0}`;
      let d = vmap[k].get(key);
      if (d === undefined) {
        d = o.pos.length / 3; vmap[k].set(key, d);
        o.pos.push(geo.pos[i * 3], geo.pos[i * 3 + 1], geo.pos[i * 3 + 2]);
        o.nrm.push(geo.nrm[i * 3], geo.nrm[i * 3 + 1], geo.nrm[i * 3 + 2]);
        o.uv.push(uvs[c][0], uvs[c][1]);
        o.col.push(1, 1, 1, 1);
        for (let q = 0; q < 4; q++) { o.joints.push(geo.joints[i * 4 + q]); o.weights.push(geo.weights[i * 4 + q]); }
      }
      o.idx.push(d); tri.push(d);
    });
    o.tris.push(tri);
  }

  // ---- the original surface, in a grid for the nearest-triangle search
  const cell = 0.03, grid = new Map();
  const src = [];
  sources.forEach((s, si) => {
    for (let t = 0; t < s.I.length; t += 3) {
      const a = s.I[t], b = s.I[t + 1], c = s.I[t + 2];
      const A = V(s.pos, a), B = V(s.pos, b), C = V(s.pos, c);
      const n = B.clone().sub(A).cross(C.clone().sub(A)); if (n.lengthSq() < 1e-14) continue;
      const id = src.length;
      src.push({ si, a, b, c, A, B, C, n: n.normalize() });
      const mn = A.clone().min(B).min(C), mx = A.clone().max(B).max(C);
      for (let x = Math.floor(mn.x / cell); x <= Math.floor(mx.x / cell); x++)
        for (let y = Math.floor(mn.y / cell); y <= Math.floor(mx.y / cell); y++)
          for (let z = Math.floor(mn.z / cell); z <= Math.floor(mx.z / cell); z++) {
            const k = `${x},${y},${z}`; (grid.get(k) || grid.set(k, []).get(k)).push(id);
          }
    }
  });
  const colourAt = (p, n) => {
    let best = null, bd = Infinity;
    for (let r = 1; r <= 4 && !best; r *= 2) {
      const cx = Math.floor(p.x / cell), cy = Math.floor(p.y / cell), cz = Math.floor(p.z / cell), seen = new Set();
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) {
        for (const id of grid.get(`${cx + i},${cy + j},${cz + k}`) || []) {
          if (seen.has(id)) continue; seen.add(id);
          const T = src[id];
          const facing = T.n.dot(n);
          if (facing < -0.2) continue;                       // the other side of a thin part
          const bc = closestBary(p, T.A, T.B, T.C);
          const q = T.A.clone().multiplyScalar(bc[0]).add(T.B.clone().multiplyScalar(bc[1])).add(T.C.clone().multiplyScalar(bc[2]));
          const dd = q.distanceToSquared(p) * (facing < 0.4 ? 4 : 1);
          if (dd < bd) { bd = dd; best = { T, bc }; }
        }
      }
    }
    if (!best) return null;
    const { T } = best, s = sources[T.si];
    // read a little inside the original triangle: its piece of the atlas has an empty (blue) background round it
    const at = k => { const bc = best.bc.map(x => x * (1 - k) + k / 3);
      return s.sample(s.tex, s.UV[T.a * 2] * bc[0] + s.UV[T.b * 2] * bc[1] + s.UV[T.c * 2] * bc[2], s.UV[T.a * 2 + 1] * bc[0] + s.UV[T.b * 2 + 1] * bc[1] + s.UV[T.c * 2 + 1] * bc[2]); };
    const empty = c => c[2] > 0.6 && c[0] < 0.3 && c[1] < 0.3;
    let c = at(0.2);
    if (empty(c)) c = at(0.7);
    if (empty(c)) c = at(1);
    return empty(c) ? null : c;
  };

  // ---- paint each part's texture: rasterise its triangles in texture space
  const result = [];
  PARTS.forEach((P, k) => {
    const o = out[k], W = P.w, H = P.h;
    const rgba = new Uint8Array(W * H * 4), have = new Uint8Array(W * H);
    for (const [a, b, c] of o.tris) {
      const ua = [o.uv[a * 2] * W, o.uv[a * 2 + 1] * H], ub = [o.uv[b * 2] * W, o.uv[b * 2 + 1] * H], uc = [o.uv[c * 2] * W, o.uv[c * 2 + 1] * H];
      const area = (ub[0] - ua[0]) * (uc[1] - ua[1]) - (ub[1] - ua[1]) * (uc[0] - ua[0]);
      if (Math.abs(area) < 1e-9) continue;
      const A = V(o.pos, a), B = V(o.pos, b), C = V(o.pos, c);
      const n = B.clone().sub(A).cross(C.clone().sub(A)).normalize();
      const x0 = Math.floor(Math.min(ua[0], ub[0], uc[0])), x1 = Math.ceil(Math.max(ua[0], ub[0], uc[0]));
      const y0 = Math.max(0, Math.floor(Math.min(ua[1], ub[1], uc[1]))), y1 = Math.min(H - 1, Math.ceil(Math.max(ua[1], ub[1], uc[1])));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5;
        // a little outside the triangle too (half a texel), so edges have no gaps
        const w0 = ((ub[0] - px) * (uc[1] - py) - (ub[1] - py) * (uc[0] - px)) / area;
        const w1 = ((uc[0] - px) * (ua[1] - py) - (uc[1] - py) * (ua[0] - px)) / area;
        const w2 = 1 - w0 - w1, m = -0.08;
        if (w0 < m || w1 < m || w2 < m) continue;
        const tx = ((x % W) + W) % W, i = y * W + tx;
        if (have[i] === 2) continue;
        const inside = w0 >= 0 && w1 >= 0 && w2 >= 0;
        if (have[i] === 1 && !inside) continue;
        const p = A.clone().multiplyScalar(w0).add(B.clone().multiplyScalar(w1)).add(C.clone().multiplyScalar(w2));
        const col = colourAt(p, n);
        if (!col) continue;
        // a touch more saturation and light: the N64 picture is soft and the lighting darkens
        const l = (col[0] + col[1] + col[2]) / 3;
        const c2 = col.map(v => Math.max(0, Math.min(1, (l + (v - l) * 1.2) * 1.1)));
        rgba.set([Math.round(c2[0] * 255), Math.round(c2[1] * 255), Math.round(c2[2] * 255), 255], i * 4);
        have[i] = inside ? 2 : 1;
      }
    }
    // fill the texels no triangle covered from their neighbours (bilinear filtering reads them at the edges)
    for (let pass = 0; pass < 8; pass++) {
      const next = have.slice();
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x; if (have[i]) continue;
        let r = 0, g = 0, b = 0, n = 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const xx = (x + dx + W) % W, yy = y + dy; if (yy < 0 || yy >= H) continue;
          const j = yy * W + xx; if (!have[j]) continue;
          r += rgba[j * 4]; g += rgba[j * 4 + 1]; b += rgba[j * 4 + 2]; n++;
        }
        if (n) { rgba.set([r / n, g / n, b / n, 255], i * 4); next[i] = 1; }
      }
      have.set(next);
    }
    for (let i = 0; i < W * H; i++) if (!have[i]) rgba.set([90, 80, 70, 255], i * 4);
    result.push({ name: P.name, w: W, h: H, rgba, geo: {
      pos: new Float32Array(o.pos), nrm: new Float32Array(o.nrm), uv: new Float32Array(o.uv), col: new Float32Array(o.col),
      joints: new Uint8Array(o.joints), weights: new Float32Array(o.weights), idx: new Uint16Array(o.idx),
    } });
  });
  return result;
}
