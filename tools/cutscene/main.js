// The cutscene studio: stages the game's cutscenes with its own maps (the baked-light .glb of each place), its characters
// (the medieval VRMs and their clips, the ghoul and the hero) and a few made-up things (a gate of light, a bell), shot by
// shot, each shot a camera path. ?play=<name> plays it in real time; ?render=<name> steps it at FPS and saves every
// frame (out/cs_<name>/), then tools/cutscene/encode.sh makes the N64's video of it (with its subtitles, its music).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { VRMAnimationLoaderPlugin, createVRMAnimationClip } from '@pixiv/three-vrm-animation';
import { CUTSCENES } from './scenes.js';

const N64 = '/@fs/G:/GitHub/Anaroch_N64_Sprite/assets/', MODELS = '/@fs/G:/GitHub/Anaroch_Engine/Models/';
export const W = 320, H = 240, FPS = 15;
const canvas = document.getElementById('c'), status = document.getElementById('s');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.outputEncoding = THREE.sRGBEncoding;
const loader = () => { const l = new GLTFLoader(); l.register(p => new VRMLoaderPlugin(p)); l.register(p => new VRMAnimationLoaderPlugin(p)); return l; };

// ---- loading
const texCache = new Map();
export function tex(file, { srgb = true, repeat = true } = {}) {
  if (texCache.has(file)) return texCache.get(file);
  const t = new THREE.TextureLoader().load(N64 + file);
  t.flipY = false; if (srgb) t.encoding = THREE.sRGBEncoding;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  texCache.set(file, t); return t;
}
const CARDS = new Set(['leaves', 'pine']);
// a place of the game: its light is baked into its vertex colours; its grey detail textures over them (as on the N64)
export async function loadPlace(file) {
  const g = await loader().loadAsync(N64 + file);
  g.scene.traverse(o => {
    if (!o.isMesh) return;
    const name = o.material.name || '', k = name.includes('_') ? name.slice(name.lastIndexOf('_') + 1) : '';
    const hasTex = !!o.geometry.attributes.uv && k && /^[a-z]+$/.test(k);
    o.material = new THREE.MeshBasicMaterial({ vertexColors: true, map: hasTex ? tex(`tex_${k}.png`, { srgb: false }) : null, alphaTest: CARDS.has(k) ? 0.5 : 0,
      side: CARDS.has(k) ? THREE.DoubleSide : THREE.FrontSide, fog: true });
  });
  return g.scene;
}
// a skinned model of the game (the ghoul, the hero): its texture named in its material's N64 settings; lit
export async function loadSkinned(file) {
  const g = await loader().loadAsync(N64 + file);
  const mats = g.parser.json.materials || [];
  g.scene.traverse(o => {
    if (!o.isMesh) return;
    const idx = mats.findIndex(m => m.name === o.material.name), f3d = idx >= 0 && mats[idx].extras && mats[idx].extras.f3d_mat;
    const tn = f3d && f3d.tex0 && f3d.tex0.tex && f3d.tex0.tex.name;
    o.material = new THREE.MeshLambertMaterial({ map: tn ? tex(tn, { repeat: false }) : null, vertexColors: !!o.geometry.attributes.color, fog: true });
    o.frustumCulled = false;
  });
  const mixer = new THREE.AnimationMixer(g.scene);
  const clips = Object.fromEntries(g.animations.map(a => [a.name, a]));
  return { obj: g.scene, mixer, clips, update: dt => mixer.update(dt) };
}
// a medieval character (VRM): its clips by name from Models/animations
const vrmaCache = new Map();
async function vrma(name) { if (!vrmaCache.has(name)) vrmaCache.set(name, loader().loadAsync(`${MODELS}animations/${name}.vrma`).then(g => g.userData.vrmAnimations[0])); return vrmaCache.get(name); }
export async function loadPerson(file, clipNames = []) {
  const g = await loader().loadAsync(`${MODELS}VRM/${file}.vrm`);
  const vrm = g.userData.vrm;
  try { VRMUtils.removeUnnecessaryVertices(vrm.scene); } catch (e) { /* as it is */ }
  vrm.scene.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  const mixer = new THREE.AnimationMixer(vrm.scene), clips = {};
  for (const n of clipNames) clips[n] = createVRMAnimationClip(await vrma(n), vrm);
  return { obj: vrm.scene, vrm, mixer, clips, update: dt => { mixer.update(dt); vrm.update(dt); } };
}
// play a clip on a character from time `t0` of the shot (`speed` < 0: backwards, from its end)
export function pose(actor, clip, t, { loop = true, speed = 1, t0 = 0 } = {}) {
  const c = actor.clips[clip]; if (!c) return;
  actor.mixer.stopAllAction();
  const a = actor.mixer.clipAction(c); a.play();
  let tt = Math.max(0, (t - t0)) * Math.abs(speed);
  if (!loop) tt = Math.min(tt, c.duration - 1e-3);
  else tt = tt % c.duration;
  a.time = speed < 0 ? c.duration - 1e-3 - tt : tt;
  actor.mixer.update(0);
  if (actor.vrm) actor.vrm.update(1 / FPS);
}
// made-up things
export function glowSprite(color, size, opacity = 1) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  s.scale.set(size, size, 1); return s;
}
export const ease = k => k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k);
export const lerp = (a, b, k) => a + (b - a) * k;
export const v3 = (a, b, k) => new THREE.Vector3(lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k));

// ---- playing and rendering a cutscene: its shots one after another, each built once, then drawn at its own time
const params = new URLSearchParams(location.search);
const name = params.get('render') || params.get('play') || 'intro', rendering = params.has('render');
const shots = CUTSCENES[name];
const camera = new THREE.PerspectiveCamera(45, W / H, 0.1, 200);
let flash = 0;                                               // (a shot may light the whole screen: lightning, a flare)
const overlay = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
const ovScene = new THREE.Scene(), ovCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); ovScene.add(overlay);
async function main() {
  status.textContent = `building ${name}...`;
  const built = [];
  for (const s of shots) built.push({ s, st: await s.build(THREE) });
  const total = shots.reduce((a, s) => a + s.dur, 0), frames = Math.round(total * FPS);
  status.textContent = `${name}: ${total.toFixed(1)} s, ${frames} frames`;
  if (rendering) await fetch(`/clear?name=${name}`, { method: 'POST' });
  const drawAt = (T) => {
    let t = T, k = 0; while (k < built.length - 1 && t >= built[k].s.dur) { t -= built[k].s.dur; k++; }
    const { s, st } = built[k];
    const r = s.frame(st, t, camera) || {};
    camera.aspect = W / H; camera.updateProjectionMatrix();
    renderer.autoClear = true; renderer.render(st.scene, camera);
    const white = r.flash || 0, black = r.black || 0;
    if (white > 0 || black > 0) {
      overlay.material.color.set(black > white ? 0x000000 : (r.flashColor ?? 0xffffff)); overlay.material.opacity = Math.max(white, black);
      renderer.autoClear = false; renderer.render(ovScene, ovCam);
    }
  };
  if (rendering) {
    for (let i = 0; i < frames; i++) {
      drawAt(i / FPS);
      const blob = await new Promise(res => canvas.toBlob(res, 'image/png'));
      await fetch(`/save?name=${name}&i=${i}`, { method: 'POST', body: blob });
      if (i % 15 === 0) status.textContent = `${name}: frame ${i} / ${frames}`;
    }
    status.textContent = `${name}: rendered ${frames} frames (out/cs_${name})`; document.title = 'DONE ' + name;
  } else {
    const t0 = performance.now();
    const at = +(params.get('at') || 0), still = params.has('still');   // (?at=12: from 12 s; &still: held there)
    const tick = () => { const T = still ? at : (at + (performance.now() - t0) / 1000) % total; drawAt(T); status.textContent = `${name}: ${T.toFixed(1)} / ${total.toFixed(1)} s`; requestAnimationFrame(tick); };
    tick();
  }
}
main().catch(e => { status.textContent = 'error: ' + e.message; console.error(e); });
