// Minimal GLB reader / writer used by the asset converters.
import fs from 'node:fs';

const COMP = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const NCOMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const NORM = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };

export function readGLB(path) {
  const b = fs.readFileSync(path);
  if (b.readUInt32LE(0) !== 0x46546c67) throw new Error(`${path}: not a GLB`);
  let off = 12, json = null, bin = null;
  while (off < b.length) {
    const len = b.readUInt32LE(off), type = b.readUInt32LE(off + 4);
    const chunk = b.subarray(off + 8, off + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(chunk.toString('utf8'));
    else if (type === 0x004e4942) bin = chunk;
    off += 8 + len;
  }
  return { json, bin };
}

/** Reads an accessor into a flat Float32Array (or Uint32Array for indices), plus its component count. */
export function accessor(glb, idx, asInt = false) {
  const { json, bin } = glb;
  const a = json.accessors[idx];
  const bv = json.bufferViews[a.bufferView];
  const T = COMP[a.componentType];
  const n = NCOMP[a.type];
  const stride = bv.byteStride || T.BYTES_PER_ELEMENT * n;
  const base = (bv.byteOffset || 0) + (a.byteOffset || 0);
  const out = asInt ? new Uint32Array(a.count * n) : new Float32Array(a.count * n);
  const dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  const rd = {
    5120: o => dv.getInt8(o), 5121: o => dv.getUint8(o), 5122: o => dv.getInt16(o, true),
    5123: o => dv.getUint16(o, true), 5125: o => dv.getUint32(o, true), 5126: o => dv.getFloat32(o, true),
  }[a.componentType];
  const norm = a.normalized && NORM[a.componentType];
  for (let i = 0; i < a.count; i++) {
    for (let c = 0; c < n; c++) {
      let v = rd(base + i * stride + c * T.BYTES_PER_ELEMENT);
      if (norm) v /= norm;
      out[i * n + c] = v;
    }
  }
  return { data: out, n, count: a.count };
}

export function imageBytes(glb, imageIdx) {
  const img = glb.json.images[imageIdx];
  const bv = glb.json.bufferViews[img.bufferView];
  return Buffer.from(glb.bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength));
}

/** Builds a GLB from a JSON skeleton plus typed arrays attached with addAccessor(). */
export class GLBWriter {
  constructor() {
    this.json = { asset: { version: '2.0', generator: 'anaroch-n64' }, buffers: [{ byteLength: 0 }], bufferViews: [], accessors: [] };
    this.chunks = [];
    this.size = 0;
  }
  addAccessor(arr, type, { componentType, min, max, target } = {}) {
    const ct = componentType ?? (arr instanceof Float32Array ? 5126 : arr instanceof Uint16Array ? 5123 : arr instanceof Uint8Array ? 5121 : 5125);
    const buf = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
    const pad = (4 - (this.size % 4)) % 4;
    if (pad) { this.chunks.push(Buffer.alloc(pad)); this.size += pad; }
    const bv = { buffer: 0, byteOffset: this.size, byteLength: buf.length };
    if (target) bv.target = target;
    this.json.bufferViews.push(bv);
    this.chunks.push(buf); this.size += buf.length;
    const acc = { bufferView: this.json.bufferViews.length - 1, componentType: ct, count: arr.length / NCOMP[type], type };
    if (min) acc.min = min;
    if (max) acc.max = max;
    this.json.accessors.push(acc);
    return this.json.accessors.length - 1;
  }
  write(path) {
    let bin = Buffer.concat(this.chunks);
    bin = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4)]);
    this.json.buffers[0].byteLength = bin.length;
    let js = Buffer.from(JSON.stringify(this.json), 'utf8');
    js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
    const head = Buffer.alloc(12);
    head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + bin.length, 8);
    const jh = Buffer.alloc(8); jh.writeUInt32LE(js.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
    const bh = Buffer.alloc(8); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
    fs.writeFileSync(path, Buffer.concat([head, jh, js, bh, bin]));
  }
}

/** fast64-style material extras understood by tiny3d's gltf_to_t3d. Texture * shade, 1-cycle. */
export function f3dMaterial(name, texFile, texW, texH, { cull = true, filter = 2, cutout = false, fog = true, oneCycle = false, texGen = false } = {}) {
  const log2 = v => Math.round(Math.log2(v));
  if (!texFile) {
    // Vertex colours only: SHADE * PRIM in one cycle (prim colour tints the model at runtime).
    return {
      name,
      extras: {
        f3d_mat: {
          combiner1: { A: 4, B: 8, C: 3, D: 7, A_alpha: 7, B_alpha: 7, C_alpha: 7, D_alpha: 6 },
          combiner2: { A: 4, B: 8, C: 3, D: 7, A_alpha: 7, B_alpha: 7, C_alpha: 7, D_alpha: 6 },
          tex0: { tex_set: 1, tex: {} }, tex1: { tex_set: 1, tex: {} },
          set_prim: 0, prim_color: [1, 1, 1, 1], set_env: 0, env_color: [1, 1, 1, 1], set_blend: 0, blend_color: [0, 0, 0, 1],
          rdp_settings: { g_mdsft_cycletype: 0, g_cull_back: cull ? 1 : 0, g_cull_front: 0, g_fog: fog ? 1 : 0, g_mdsft_text_filt: filter, g_tex_gen: 0, set_rendermode: 0 },
          draw_layer: { sm64: 1, oot: 0 },
        },
      },
    };
  }
  if (oneCycle) {
    // one cycle, TEX0 * SHADE: the areas (no tint needed; twice the fill rate of two cycles); a cut-out one takes its
    // alpha from the texture (tested at half: draw layer 4)
    const cc = { A: 1, B: 8, C: 4, D: 7, A_alpha: 7, B_alpha: 7, C_alpha: 7, D_alpha: cutout ? 1 : 6 };
    return { name, extras: { f3d_mat: {
      combiner1: cc, combiner2: cc,
      tex0: { tex_set: 1, tex: { name: texFile, type: 'Image' }, S: { mask: log2(texW), shift: 0, low: 0, high: texW - 1 }, T: { mask: log2(texH), shift: 0, low: 0, high: texH - 1 } },
      tex1: { tex_set: 1, tex: {} },
      set_prim: 0, prim_color: [1, 1, 1, 1], set_env: 0, env_color: [1, 1, 1, 1], set_blend: 0, blend_color: [0, 0, 0, 1],
      rdp_settings: { g_mdsft_cycletype: 0, g_cull_back: cull ? 1 : 0, g_cull_front: 0, g_fog: fog ? 1 : 0, g_mdsft_text_filt: filter, g_tex_gen: 0, set_rendermode: 0 },
      draw_layer: { sm64: cutout ? 4 : 1, oot: 0 },
    } } };
  }
  return {
    name,
    extras: {
      f3d_mat: {
        // 2-cycle: (TEX0 * SHADE) then (COMBINED * PRIM), so the game can tint a model with the prim colour.
        combiner1: { A: 1, B: 8, C: 4, D: 7, A_alpha: 7, B_alpha: 7, C_alpha: 7, D_alpha: 6 },
        combiner2: { A: 0, B: 8, C: 3, D: 7, A_alpha: 7, B_alpha: 7, C_alpha: 7, D_alpha: 0 },
        tex0: {
          tex_set: 1, tex: { name: texFile, type: 'Image' },
          S: { mask: log2(texW), shift: 0, low: 0, high: texW - 1 },
          T: { mask: log2(texH), shift: 0, low: 0, high: texH - 1 },
        },
        tex1: { tex_set: 1, tex: {} },
        set_prim: 0, prim_color: [1, 1, 1, 1],
        set_env: 0, env_color: [1, 1, 1, 1],
        set_blend: 0, blend_color: [0, 0, 0, 1],
        rdp_settings: {
          g_mdsft_cycletype: 1, g_cull_back: cull ? 1 : 0, g_cull_front: 0, g_fog: fog ? 1 : 0,
          g_mdsft_text_filt: filter, g_tex_gen: texGen ? 1 : 0, set_rendermode: 0,   // texGen: reflection (sphere) mapping
        },
        draw_layer: { sm64: cutout ? 4 : 1, oot: 0 },
      },
    },
  };
}
