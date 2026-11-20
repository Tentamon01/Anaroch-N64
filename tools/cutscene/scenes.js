// The cutscenes, shot by shot: each shot has its length (s), build (once: its scene, its actors) and frame (its state at
// time t of the shot: actors posed, camera placed; may return { flash, black } for the whole screen). Their subtitles and
// music are in subs.js (tools/cutscene/encode.sh puts them in the video).
import * as THREE from 'three';
import { loadPlace, loadSkinned, loadPerson, pose, glowSprite, tex, ease, lerp, v3 } from './main.js';

function night(scene, fogColor, near = 14, far = 46) {
  scene.background = new THREE.Color(fogColor); scene.fog = new THREE.Fog(fogColor, near, far);
  scene.add(new THREE.HemisphereLight(0x8090c0, 0x201814, 0.9));
  const moon = new THREE.DirectionalLight(0xa8b8ff, 0.8); moon.position.set(-6, 10, 5); scene.add(moon);
}
const lightning = (t, at) => at.reduce((m, a) => Math.max(m, t > a && t < a + 0.35 ? (1 - (t - a) / 0.35) * (Math.sin((t - a) * 60) > -0.3 ? 0.8 : 0.3) : 0), 0);
// a bell of bronze (a lathe) as bells hang: bolted by iron straps under a timber headstock, whose axle's ends (the
// gudgeons) turn in bearings on the frame; its clapper inside. The group's origin is the axle (along z, `axle` long);
// children[0] swings about it
function bell(axle = 2.0) {
  const g = new THREE.Group(), s = new THREE.Group(); g.add(s);
  const bronze = new THREE.MeshLambertMaterial({ color: 0x8a6a34, side: THREE.DoubleSide }), wood = new THREE.MeshLambertMaterial({ color: 0x4a3626 }), iron = new THREE.MeshLambertMaterial({ color: 0x2c2a2e });
  const prof = [[0, 0.9], [0.18, 0.88], [0.3, 0.7], [0.36, 0.35], [0.48, 0.05], [0.55, 0], [0.5, -0.02]].map(([x, y]) => new THREE.Vector2(x, y));
  const m = new THREE.Mesh(new THREE.LatheGeometry(prof, 20), bronze); m.scale.set(1.38, 1.55, 1.38); m.position.y = -1.9; s.add(m);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.3, axle - 0.2), wood); s.add(head);
  for (const z of [-1, 1]) {
    const gud = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.2, 8), iron); gud.rotation.x = Math.PI / 2; gud.position.z = z * (axle / 2 - 0.05); s.add(gud);
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 0.05), iron); strap.position.set(0, -0.38, z * 0.22); s.add(strap);
  }
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 6), iron); rod.position.y = -1.1; s.add(rod);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), iron); ball.position.y = -1.68; s.add(ball);
  return g;
}
// the Storm Bell's tower (the town's highest point is its lightning rod): the bell built into it is hidden, so this one
// can swing in its place
function stormBell(town, top) {
  town.traverse(o => { if (!o.isMesh) return; const p = o.geometry.attributes.position, ix = o.geometry.index, v = new THREE.Vector3(), c = new THREE.Vector3();
    const n = ix ? ix.count : p.count, at = j => ix ? ix.getX(j) : j;
    for (let i = 0; i + 2 < n; i += 3) {
      c.set(0, 0, 0); for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(p, at(i + k)).applyMatrix4(o.matrixWorld)); c.multiplyScalar(1 / 3);
      const dx = Math.abs(c.x - top.x), dz = Math.abs(c.z - top.z), y = c.y - top.y;
      if (!(dx < 0.8 && y > -6.9 && y < -4.75 && (dz < 0.75 || y > -5.08))) continue;
      if (ix) { const a0 = ix.getX(i); ix.setX(i + 1, a0); ix.setX(i + 2, a0); } else for (let k = 0; k < 3; k++) p.setXYZ(i + k, 0, -50, 0);   // (the triangle made nothing)
    }
    p.needsUpdate = true; if (ix) ix.needsUpdate = true; });
  const b = bell(2.0); b.position.set(top.x, top.y - 4.95, top.z); return b;
}
// a ghoul: the beggar, as the game's ghouls are made (tools/build_sprites.mjs --tint ghoul: dead grey-green skin), his
// walk and death; the mixer also updates the VRM, so its bones follow (the old low-poly ghoul.glb had lost its head)
async function loadGhoul() {
  const g = await loadPerson('beggar', ['Walk_Loop', 'Death01']);
  g.obj.traverse(o => { if (!o.isMesh) return; for (const m of [].concat(o.material)) { if (m.color) m.color.multiply(new THREE.Color(0.62, 0.74, 0.58)); if (m.uniforms && m.uniforms.litFactor) m.uniforms.litFactor.value.multiply(new THREE.Color(0.62, 0.74, 0.58)); } });
  // the head off (its bone shrunk to nothing: the face, the hair, the beard), a skull in its place, as the game's ghouls
  const head = g.vrm.humanoid.getRawBoneNode('head'), neck = g.vrm.humanoid.getRawBoneNode('neck'), S = 0.001, NK = 0.35;   // (the neck drawn in too: the beard hangs from it)
  const sk = new THREE.Group(), boneM = new THREE.MeshLambertMaterial({ color: 0x8a7c5a }), darkM = new THREE.MeshBasicMaterial({ color: 0x060404 }), toothM = new THREE.MeshLambertMaterial({ color: 0xc8bc98 });
  const blob = (x, y, z, rx, ry, rz, m) => { const b = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), m); b.position.set(x, y, z); b.scale.set(rx, ry, rz); sk.add(b); };
  blob(0, 0.085, -0.01, 0.082, 0.09, 0.098, boneM);              // the cranium
  blob(0, 0.03, 0.035, 0.068, 0.05, 0.06, boneM);                // the cheekbones, the upper jaw
  for (const sx of [-1, 1]) blob(sx * 0.032, 0.067, 0.08, 0.028, 0.025, 0.02, darkM);   // the eye sockets
  blob(0, 0.035, 0.09, 0.011, 0.016, 0.01, darkM);               // the nose
  blob(0, -0.008, 0.05, 0.052, 0.022, 0.042, boneM);             // the lower jaw
  blob(0, 0.011, 0.083, 0.036, 0.009, 0.01, toothM);             // the teeth
  sk.scale.setScalar(1.15 / (S * NK));
  const fwd = new THREE.Vector3(0, 0, 1);                        // (the VRMs face +Z: the skull's face with them)
  sk.lookAt(fwd);
  head.add(sk);
  const up = g.mixer.update.bind(g.mixer);
  g.mixer.update = dt => { up(dt); g.vrm.update(dt || 1 / 30); head.scale.setScalar(S); neck.scale.setScalar(NK); return g.mixer; };
  head.scale.setScalar(S); neck.scale.setScalar(NK);
  return g;
}
// a crown: a gold ring of points
function crown() {
  const g = new THREE.Group(), gold = new THREE.MeshLambertMaterial({ color: 0xd8a830, emissive: 0x3a2808 });
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.12, 0.07, 14, 1, true), gold));
  for (let k = 0; k < 6; k++) { const s = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.09, 4), gold); const a = k / 6 * Math.PI * 2; s.position.set(Math.cos(a) * 0.125, 0.07, Math.sin(a) * 0.125); g.add(s); }
  return g;
}
// the gate of light: a ring of stone, a swirling violet inside it, its glow
function gate() {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.2, 10, 32), new THREE.MeshLambertMaterial({ color: 0x4a4440, map: tex('tex_stonewall.png', { srgb: false }) }));
  ring.position.y = 1.55; g.add(ring);
  const swirl = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, k: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec2 vUv; uniform float t, k;
      void main(){ vec2 p = vUv * 2.0 - 1.0; float r = length(p), a = atan(p.y, p.x);
        float s = sin(a * 5.0 + r * 9.0 - t * 4.0) * 0.5 + 0.5, core = smoothstep(1.0, 0.0, r);
        vec3 c = mix(vec3(0.25, 0.05, 0.45), vec3(0.85, 0.5, 1.0), s * core);
        gl_FragColor = vec4(c * k, smoothstep(1.0, 0.85, r) * (0.55 + 0.45 * s) * k); }` });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.25, 40), swirl); disc.position.y = 1.55; g.add(disc);
  const glow = glowSprite(0xb060ff, 6, 0.7); glow.position.y = 1.55; g.add(glow);
  const light = new THREE.PointLight(0xa050ff, 3, 12); light.position.set(0, 1.6, 0.6); g.add(light);
  g.userData = { swirl, glow, light };
  return g;
}
// the crypt where the rite was done: flagstones, a ring of pillars, braziers
function crypt(scene) {
  const stone = tex('tex_darkstone.png', { srgb: false }), wall = tex('tex_stonewall.png', { srgb: false });
  stone.repeat.set(6, 6);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(9, 32), new THREE.MeshLambertMaterial({ color: 0x5a5248, map: stone })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
  for (let k = 0; k < 10; k++) {
    const a = k / 10 * Math.PI * 2, p = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 5, 10), new THREE.MeshLambertMaterial({ color: 0x5a5248, map: wall }));
    p.position.set(Math.cos(a) * 7, 2.5, Math.sin(a) * 7); scene.add(p);
  }
  for (const [x, z] of [[-3.5, 1.5], [3.5, 1.5]]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.2, 1.1, 8), new THREE.MeshLambertMaterial({ color: 0x2a2624 })); b.position.set(x, 0.55, z); scene.add(b);
    const f = glowSprite(0xffa040, 1.4, 0.9); f.position.set(x, 1.3, z); scene.add(f);
    const l = new THREE.PointLight(0xff9040, 1.6, 9); l.position.set(x, 1.5, z); scene.add(l);
  }
}

export const CUTSCENES = {
  // ---- a new game: the tale until now (docs/STORY.md, "Before the game")
  intro: [
    { dur: 6.5,                                              // Stormreach at night, the storm, the silent bell on the keep's spire
      async build() {
        const scene = new THREE.Scene(); night(scene, 0x0e1018, 18, 60);
        const town = await loadPlace('town.glb'); scene.add(town);
        let top = null; town.updateMatrixWorld(true);
        town.traverse(o => { if (!o.isMesh) return; const p = o.geometry.attributes.position, v = new THREE.Vector3();
          for (let i = 0; i < p.count; i += 3) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); if (!top || v.y > top.y) top = v.clone(); } });
        const b = stormBell(town, top); scene.add(b);
        return { scene, top, b };
      },
      frame({ top, b }, t, cam) {
        const k = ease(t / 6.5), a = 0.9 + k * 0.7, r = lerp(26, 13, k);
        cam.position.set(top.x + Math.cos(a) * r, lerp(16, top.y - 5, k), top.z + Math.sin(a) * r);
        cam.lookAt(top.x, top.y - 5.6 - 2 * (1 - k), top.z);
        b.rotation.z = 0.02 * Math.sin(t * 1.3);           // (it hangs still: silent)
        return { flash: lightning(t, [1.2, 4.4]) };
      } },
    { dur: 8,                                                // the rite: the Order's priests, the gate, the king before it
      async build() {
        const scene = new THREE.Scene(); scene.background = new THREE.Color(0x050406); scene.fog = new THREE.Fog(0x050406, 8, 22);
        scene.add(new THREE.HemisphereLight(0x504860, 0x100c0c, 0.6));
        crypt(scene);
        const gt = gate(); gt.position.set(0, 0, -3); scene.add(gt);
        const king = await loadPerson('knight', ['Idle_Loop', 'Hit_Chest', 'Death01']);
        king.obj.position.set(0, 0, -1.3); king.obj.rotation.y = Math.PI; scene.add(king.obj);
        const cr = crown(); king.vrm.humanoid.getNormalizedBoneNode('head').add(cr); cr.position.set(0, 0.17, 0);
        const priests = [];
        for (const [i, [file, x, z]] of [['monk_1', -2.4, 0.6], ['priest', -1.1, 1.6], ['monk_2', 1.1, 1.6], ['monk_1', 2.4, 0.6]].entries()) {
          const p = await loadPerson(file, ['Idle_Talking_Loop', 'Interact', 'Hit_Chest', 'Death01']);
          p.obj.position.set(x, 0, z); p.obj.rotation.y = Math.atan2(-x, -3 - z) ; scene.add(p.obj); p.i = i; priests.push(p);
        }
        return { scene, gt, king, priests };
      },
      frame({ gt, king, priests }, t, cam) {
        const k = ease(t / 8);
        cam.position.copy(v3([5.5, 2.6, 5.5], [2.2, 1.9, 3.4], k)); cam.lookAt(0, 1.4, -1.8);
        const flare = t > 6.2 ? Math.max(0, 1 - (t - 6.2) / 1.2) : 0;
        gt.userData.swirl.uniforms.t.value = t; gt.userData.swirl.uniforms.k.value = 0.8 + 0.6 * flare + 0.1 * Math.sin(t * 7);
        gt.userData.glow.material.opacity = 0.5 + flare; gt.userData.light.intensity = 2.5 + 6 * flare;
        if (t < 6.2) pose(king, 'Idle_Loop', t); else pose(king, 'Hit_Chest', t, { loop: false, t0: 6.2 });
        for (const p of priests) pose(p, p.i % 2 ? 'Interact' : 'Idle_Talking_Loop', t + p.i * 0.7);
        return { flash: flare * 0.6, flashColor: 0xc080ff };
      } },
    { dur: 6.5,                                              // something answers: the king falls, the priests fall, the king rises
      async build() { return null; },                       // (the same crypt: shared with the shot before)
      frame(_, t, cam) { return null; } },
    { dur: 6.5,                                              // the Graveyard: the dead claw up out of the ground
      async build() {
        const scene = new THREE.Scene(); night(scene, 0x0a0c12, 10, 34);
        scene.add(await loadPlace('graveyard.glb'));
        const dead = [];
        for (const [x, z, d] of [[28.5, -2.5, 0], [30.5, 1.5, 0.6], [26.5, 1.0, 1.1], [31.0, -3.5, 1.6], [27.5, -5.0, 2.1]]) {
          const g = await loadGhoul(); g.obj.position.set(x, 0, z); g.obj.rotation.y = Math.atan2(36 - x, 4 - z); g.d = d; scene.add(g.obj); dead.push(g);
        }
        return { scene, dead };
      },
      frame({ dead }, t, cam) {
        const k = ease(t / 6.5);
        cam.position.copy(v3([32.5, 2.0, 5.5], [31.5, 2.8, 3.2], k)); cam.lookAt(28.5, 0.9, -2.0);
        for (const g of dead) {                           // up out of the earth, then the death played backwards: lying to standing
          const u = Math.max(0, t - g.d);
          g.obj.position.y = -1.4 + Math.min(1, u / 1.2) * 1.4;
          if (u < 1.2) { g.mixer.stopAllAction(); const a = g.mixer.clipAction(g.clips.Death01); a.play(); a.time = g.clips.Death01.duration - 0.01; g.mixer.update(0); }
          else if (u < 3.6) { g.mixer.stopAllAction(); const a = g.mixer.clipAction(g.clips.Death01); a.play(); a.time = Math.max(0, g.clips.Death01.duration - (u - 1.2) * 1.0 - 0.01); g.mixer.update(0); }
          else { g.mixer.stopAllAction(); const a = g.mixer.clipAction(g.clips.Walk_Loop); a.play(); a.time = (u - 3.6) % g.clips.Walk_Loop.duration; g.mixer.update(0); g.obj.position.x += 0; }
        }
        return { flash: lightning(t, [0.6, 3.9]) };
      } },
    { dur: 7,                                                // a stranger on the road from the south: the hero, walking toward the keep
      async build() {
        const scene = new THREE.Scene(); night(scene, 0x10141c, 12, 40);
        scene.add(await loadPlace('a1_fields.glb'));
        const hero = await loadSkinned('hero.glb'); scene.add(hero.obj);
        return { scene, hero };
      },
      frame({ hero }, t, cam) {
        const x = 40 - t * 1.6, z = 0.5;                    // (the Fields' road runs east to the town: he walks it, east)
        hero.obj.position.set(x - 6, 0, z); hero.obj.rotation.y = Math.PI / 2;
        hero.mixer.stopAllAction(); const a = hero.mixer.clipAction(hero.clips.Walk_Loop); a.play(); a.time = t % hero.clips.Walk_Loop.duration; hero.mixer.update(0);
        hero.obj.position.x = 28 + t * 1.6;
        cam.position.set(hero.obj.position.x + 4.2, 3.4, z + 4.6); cam.lookAt(hero.obj.position.x - 0.6, 1.0, z);
        return { black: Math.max(0, (t - 5.6) / 1.4) };
      } },
  ],

  // ---- Act I done, Act II begins: the Storm Bell rings; east with the Traveler, over the dunes to Sunscar Post
  act2: [
    { dur: 6,                                                // the Storm Bell swings and rings over Stormreach
      async build() {
        const scene = new THREE.Scene(); night(scene, 0x121420, 18, 60);
        const town = await loadPlace('town.glb'); scene.add(town);
        const top = highest(town);
        town.updateMatrixWorld(true); const b = stormBell(town, top); scene.add(b);
        const g = glowSprite(0xffd890, 3, 0); g.position.set(top.x, top.y - 5.6, top.z + 0.3); scene.add(g);
        return { scene, top, b, g };
      },
      frame({ top, b, g }, t, cam) {
        const k = ease(t / 6), a = 2.2 - k * 0.5, r = lerp(9, 15, k);
        cam.position.set(top.x + Math.cos(a) * r, top.y - 5.6 + lerp(-1, 3, k), top.z + Math.sin(a) * r); cam.lookAt(top.x, top.y - 5.6, top.z);
        return ring(b, g, t, 2.6);
      } },
    { dur: 6,                                                // the dead of the Fields lie down where they stand
      async build() {
        const scene = new THREE.Scene(); night(scene, 0x10141c, 12, 40);
        scene.add(await loadPlace('a1_fields.glb'));
        const dead = [];
        for (const [x, z, d] of [[38, -2, 0.4], [40, 1.5, 1.0], [36.5, 2.5, 1.6], [41.5, -3, 2.2]]) { const g = await loadGhoul(); g.obj.position.set(x, 0, z); g.obj.rotation.y = -Math.PI / 2 + (d - 1); g.d = d; scene.add(g.obj); dead.push(g); }
        return { scene, dead };
      },
      frame({ dead }, t, cam) {
        cam.position.copy(v3([46, 3.2, 6], [44, 2.4, 4], ease(t / 6))); cam.lookAt(38.5, 0.8, 0);
        for (const g of dead) { g.mixer.stopAllAction(); const dying = t > g.d, c = dying ? g.clips.Death01 : g.clips.Walk_Loop, a = g.mixer.clipAction(c); a.play(); a.time = dying ? Math.min(c.duration - 0.01, (t - g.d) * 0.9) : t % c.duration; g.mixer.update(0); }
        return {};
      } },
    walking('a2_dunes.glb', 0x2a1a14, 7, 96, 80),                   // east, over the Golden Dunes, the Traveler leading
    overTown('a2_post.glb', 0x2a1a14, [16, 4, 14], [9, 9, 9], [2.5, 1, -4]),   // Sunscar Post, its walls and its well
  ],

  // ---- Act II done, Act III begins: the Sand Bell rings, the obelisks crack; south into the Rotmire, to Mirewatch
  act3: [
    { dur: 6,                                                // the Sand Bell, dug out of the Post's well, rings
      async build() {
        const scene = new THREE.Scene(); night(scene, 0x2a1a14, 14, 46);
        scene.add(await loadPlace('a2_post.glb'));
        // the Sand Bell, dug out of the well beside it, hung from a frame of timbers on the square, ropes and all
        const f = new THREE.Group(), wood = new THREE.MeshLambertMaterial({ color: 0x5a3e26 });
        for (const x of [-1.25, 1.25]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.3, 0.22), wood); p.position.set(x, 1.65, 0); f.add(p);
          const brace = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.2, 0.14), wood); brace.position.set(x * 0.8, 2.85, 0); brace.rotation.z = x > 0 ? 0.6 : -0.6; f.add(brace); }
        const b = bell(2.5 / 0.72); b.position.set(0, 3.0, 0); b.rotation.y = Math.PI / 2; b.scale.setScalar(0.72); f.add(b);   // (its axle in the posts' tops)
        const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.4, 5), new THREE.MeshLambertMaterial({ color: 0x8a7a5a })); rope.position.set(0.15, 1.5, 0.1); f.add(rope);
        f.position.set(2.5, 0, -8.4); scene.add(f);
        const g = glowSprite(0xffd890, 1.6, 0); g.position.set(2.5, 2.8, -8.0); scene.add(g);
        return { scene, b, g };
      },
      frame({ b, g }, t, cam) {
        cam.position.copy(v3([8, 2.4, 0], [6.5, 2.0, -3], ease(t / 6))); cam.lookAt(2.5, 1.8, -7.6);
        return ring(b, g, t, 2.8, 0);
      } },
    { dur: 6,                                                // the obelisks crack, one by one, down the Vale (the ground shakes)
      async build() {
        const scene = new THREE.Scene(); night(scene, 0x2a1a14, 14, 50);
        scene.add(await loadPlace('a2_obelisk.glb'));
        return { scene };
      },
      frame(_, t, cam) {
        const shake = Math.max(0, Math.sin(t * 3.1)) * 0.08;
        cam.position.copy(v3([34, 2.2, 6], [26, 3.2, 3], ease(t / 6)));
        cam.position.x += Math.sin(t * 71) * shake; cam.position.y += Math.sin(t * 53) * shake;
        cam.lookAt(18, 2.5, -8);
        return { flash: Math.max(0, Math.sin(t * 3.1) - 0.85) * 3, flashColor: 0xffc070 };
      } },
    walking('a3_blackmire.glb', 0x283a2a, 7, 96, 80),               // south, into Blackwater Mire, the Traveler leading
    overTown('a3_mire.glb', 0x283a2a, [14, 3, 12], [6, 8, 7], [-1.5, 1.5, -4]),   // Mirewatch on its stilts
  ],

  // ---- Act III done, Act IV begins: the Reed Bell rings over Mirewatch; north over the Rimefields; the Glacier, where
  // the Hoarfrost Jarl wakes; Rimehold and its frozen bell
  act4: [
    { dur: 6,                                                // the Reed Bell rings, the mire's mist lit at each stroke
      async build() {
        const scene = new THREE.Scene(); night(scene, 0x283a2a, 14, 46);
        scene.add(await loadPlace('a3_mire.glb'));
        const g = glowSprite(0xd8ffb0, 2.4, 0); g.position.set(-1.5, 2.4, -4); scene.add(g);
        return { scene, g };
      },
      frame({ g }, t, cam) {
        cam.position.copy(v3([5, 2.4, 3], [2.5, 4.5, 4.5], ease(t / 6))); cam.lookAt(-1.5, 2.0, -4);
        const hit = Math.max(0, Math.cos(t * 4.2) - 0.9) * 10;
        g.material.opacity = 0.3 + hit * 0.5;
        return { flash: hit * 0.12, flashColor: 0xe0ffc0 };
      } },
    walking('a4_rimefields.glb', 0x1a2232, 6, 96, 80),             // north, over the Rimefields, the Traveler leading
    { dur: 7,                                                // the Glacier: the ice groans, the Jarl wakes below
      async build() { const scene = new THREE.Scene(); night(scene, 0x1a2232, 16, 56); scene.add(await loadPlace('a4_glacier.glb')); return { scene }; },
      frame(_, t, cam) {
        const shake = Math.max(0, Math.sin(t * 2.3)) * 0.06;
        cam.position.copy(v3([28, 9, 22], [14, 6, 12], ease(t / 7)));
        cam.position.x += Math.sin(t * 67) * shake; cam.position.y += Math.sin(t * 49) * shake;
        cam.lookAt(0, 1.5, 0);
        return { flash: Math.max(0, Math.sin(t * 2.3) - 0.9) * 2.5, flashColor: 0xb0d8ff };
      } },
    overTown('a4_rime.glb', 0x1a2232, [14, 3, 12], [6, 8, 7], [-1.5, 1.5, -4]),   // Rimehold, its fires and its frozen bell
  ],

  // ---- Act IV done, Act V begins: the ice under the throne splits; over the Cinder Flats; the Ashen Peak and the Forge
  // of Ash; Cinderforge and its Iron Bell
  act5: [
    quake('a4_glacier.glb', 0x1a2232, 6, [24, 8, 18], [10, 4, 8], [0, 1, 0], 0xd0e8ff),   // the Glacier: the ice splits
    walking('a5_cinders.glb', 0x2a1410, 6, 96, 80),                // over the Cinder Flats, the Traveler leading
    quake('a5_ashpeak.glb', 0x2a1410, 7, [28, 9, 22], [14, 6, 12], [0, 1.5, 0], 0xffa060),   // the Ashen Peak, the Forge of Ash under it
    overTown('a5_forge.glb', 0x2a1410, [14, 3, 12], [6, 8, 7], [-1.5, 1.5, -4]),   // Cinderforge, its chimneys aglow
  ],

  // ---- Act V done, Act VI begins: the Iron Bell rings; the Crystalmere Shallows; the Wrecking Coast in a storm;
  // Drowned Harbor and its Tide Bell
  act6: [
    bellShot('a5_forge.glb', 0x2a1410, 0xffc080, 0xffd0a0),        // the Iron Bell rings over Cinderforge
    walking('a6_shallows.glb', 0x0e1a24, 6, 96, 80),               // down to the sea, through the Shallows
    quake('a6_wreckcoast.glb', 0x0e1a24, 7, [26, 10, 20], [12, 6, 10], [0, 0.5, 4], 0xc0d8ff, true),   // the Wrecking Coast in a storm
    overTown('a6_harbor.glb', 0x0e1a24, [14, 3, 12], [6, 8, 7], [-1.5, 1.5, -4]),   // Drowned Harbor and its Tide Bell
  ],

  // ---- Act VI done, Act VII begins: the Tide Bell rings; six bells over Stormreach and the gate open under it; the
  // Ashen Strand; the Last Camp
  act7: [
    bellShot('a6_harbor.glb', 0x0e1a24, 0x80ffe0, 0xc0fff0),       // the Tide Bell rings
    quake('town.glb', 0x121420, 6, [30, 20, 26], [16, 12, 14], [0, 2, 0], 0xd0a0ff),   // Stormreach shakes: the gate is open below
    walking('a7_strand.glb', 0x1a1820, 6, 96, 80),                 // the Ashen Strand, beyond the gate
    overTown('a7_camp.glb', 0x1a1820, [14, 3, 12], [6, 8, 7], [-1.5, 1.5, -4]),   // the Last Camp, round its fire
  ],
};
// the highest point of a place (the keep's spire)
function highest(place) {
  let top = null; place.updateMatrixWorld(true);
  place.traverse(o => { if (!o.isMesh) return; const p = o.geometry.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i += 3) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); if (!top || v.y > top.y) top = v.clone(); } });
  return top;
}
// a bell swinging, a glow at each stroke
function ring(b, g, t, rate, glow = 0.3) {
  b.children[0].rotation.z = 0.45 * Math.sin(t * rate) * Math.min(1, t / 0.8);
  const hit = Math.max(0, Math.cos(t * rate * 2) - 0.9) * 10;
  g.material.opacity = glow + hit * 0.5;
  return { flash: hit * 0.15, flashColor: 0xffe0a0 };
}
// the hero and the Traveler walking east along a place's road (from its east side), the camera ahead of them
function walking(file, fog, dur, W, H) {
  return {
    dur,
    async build() {
      const scene = new THREE.Scene(); night(scene, fog, 12, 42); scene.background.set(fog);
      scene.add(await loadPlace(file));
      const hero = await loadSkinned('hero.glb'); scene.add(hero.obj);
      const trav = await loadPerson('hunter', ['Walk_Loop']); scene.add(trav.obj);
      // their line: the nearest to the middle where nothing stands for either of them, all the way (the place's grid)
      const grid = new Uint8Array(await (await fetch(`/@fs/G:/GitHub/Anaroch_N64_Sprite/filesystem/${file.replace('.glb', '.grid')}`)).arrayBuffer());
      const blocked = (x, z) => { const cx = Math.floor(x + W / 2), cz = Math.floor(z + H / 2); return cx < 0 || cz < 0 || cx >= W || cz >= H || grid[cz * W + cx] >= 2; };   // (tall things only: a pool, a reed bed, a low wall hide nothing and may be waded)
      let x0 = 26, x1 = 30 + dur * 1.5 + 4, start = 30;
      // (first a line whose band toward the camera is clear too, so nothing stands before them; else their own way only)
      const wide = (x, z) => { for (const ox of [-2, 0, 2]) for (const oz of [-2, 0, 2]) if (blocked(x + ox, z + oz)) return true; return false; };   // (a crown spreads 2 m round its trunk)
      const clear = (z, dzs, xe, test) => { for (let x = x0; x <= xe; x += 0.5) for (const dz of dzs) if (test(x, z + dz)) return false; return true; };
      const own = [-1.3, -0.6, 0.1, 0.6, 1.3], toward = [2.0, 2.8, 3.6, 4.4, 5.2];
      let line = null, side = 1;
      // (the camera on whichever side of them is clear; where along the road they start; their crowns first kept off)
      const tries = [];
      for (const test of [wide, blocked]) for (const sd of [1, -1]) tries.push([own.concat(toward.map(d => d * sd)), test, sd]);
      tries.push([own, blocked, 1]);
      for (const [dzs, test, sd] of tries) {
        for (const st of [30, 28, 26, 24, 22, 20, 18]) {
          x0 = st - 4; x1 = st + dur * 1.5 + 4;
          for (let k = 0; k <= 60 && line === null; k++) {
            const z = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.5;
            if (clear(z, dzs, x1 + 4, test)) { line = z; start = st; side = sd; }
          }
          if (line !== null) break;
        }
        if (line !== null) break;
      }
      if (line === null) line = 0;
      console.log(`walk ${file}: line ${line}, start ${start}, side ${side}`);
      return { scene, hero, trav, line, start, side };
    },
    frame({ hero, trav, line, start, side }, t, cam) {
      const x = start + t * 1.5;
      trav.obj.position.set(x + 1.6, 0, line - 0.6); trav.obj.rotation.y = Math.PI / 2; pose(trav, 'Walk_Loop', t);
      hero.obj.position.set(x, 0, line + 0.6); hero.obj.rotation.y = Math.PI / 2;
      hero.mixer.stopAllAction(); const a = hero.mixer.clipAction(hero.clips.Walk_Loop); a.play(); a.time = t % hero.clips.Walk_Loop.duration; hero.mixer.update(0);
      cam.position.set(x + 4.2, 5.6, line + 6.0 * side); cam.lookAt(x + 0.8, 1.0, line);
      return {};
    },
  };
}
// a town seen from above as the camera rises, then the black
// a town's bell rings (the bell built into the town; a glow and a flash at each stroke)
function bellShot(file, fog, glowCol, flashCol) {
  return {
    dur: 6,
    async build() { const scene = new THREE.Scene(); night(scene, fog, 14, 46); scene.add(await loadPlace(file)); const g = glowSprite(glowCol, 2.4, 0); g.position.set(-1.5, 2.4, -4); scene.add(g); return { scene, g }; },
    frame({ g }, t, cam) {
      cam.position.copy(v3([5, 2.4, 3], [2.5, 4.5, 4.5], ease(t / 6))); cam.lookAt(-1.5, 2.0, -4);
      const hit = Math.max(0, Math.cos(t * 4.2) - 0.9) * 10; g.material.opacity = 0.3 + hit * 0.5;
      return { flash: hit * 0.12, flashColor: flashCol };
    },
  };
}
// a place seen from high up as the ground shakes, flashes of light (fire, lightning; `storm`: sudden strokes)
function quake(file, fog, dur, from, to, at, flashCol, storm = false) {
  return {
    dur,
    async build() { const scene = new THREE.Scene(); night(scene, fog, 16, 56); scene.add(await loadPlace(file)); return { scene }; },
    frame(_, t, cam) {
      const shake = storm ? 0 : Math.max(0, Math.sin(t * 2.3)) * 0.06;
      cam.position.copy(v3(from, to, ease(t / dur))); cam.position.x += Math.sin(t * 67) * shake; cam.position.y += Math.sin(t * 49) * shake;
      cam.lookAt(...at);
      return { flash: storm ? lightning(t, [1.2, 3.6, 5.1]) * 0.8 : Math.max(0, Math.sin(t * 2.3) - 0.9) * 2.5, flashColor: flashCol };
    },
  };
}
function overTown(file, fog, from, to, at) {
  return {
    dur: 6,
    async build() { const scene = new THREE.Scene(); night(scene, fog, 16, 50); scene.background.set(fog); scene.add(await loadPlace(file)); return { scene }; },
    frame(_, t, cam) { cam.position.copy(v3(from, to, ease(t / 6))); cam.lookAt(...at); return { black: Math.max(0, (t - 4.8) / 1.2) }; },
  };
}
// shot 3 shares shot 2's crypt: its build and frame point at the same state
{
  const s2 = CUTSCENES.intro[1], s3 = CUTSCENES.intro[2];
  let shared = null;
  const b2 = s2.build; s2.build = async T => (shared = await b2(T));
  s3.build = async () => shared;
  s3.frame = ({ gt, king, priests }, t, cam) => {
    cam.position.copy(v3([3.4, 1.8, 3.4], [2.8, 1.0, 1.0], ease(t / 6.5))); cam.lookAt(0, 0.9 - 0.4 * ease(t / 3), -1.3);
    gt.userData.swirl.uniforms.t.value = 8 + t; gt.userData.swirl.uniforms.k.value = Math.max(0.15, 1 - t / 3); gt.userData.light.intensity = 2.5 * Math.max(0.2, 1 - t / 3);
    if (t < 3.4) pose(king, 'Death01', t, { loop: false, speed: 1.1 });          // he falls
    else pose(king, 'Death01', t, { loop: false, speed: -0.9, t0: 3.4 });        // he rises: his death played backwards
    king.obj.traverse(o => { if (o.isMesh && o.material && o.material.color) { const p = t > 3.4 ? Math.min(1, (t - 3.4) / 2) : 0; o.material.color.setRGB(1 - 0.25 * p, 1 - 0.1 * p, 1 + 0.2 * p); } });   // (pale)
    for (const p of priests) pose(p, 'Death01', t, { loop: false, t0: 0.6 + p.i * 0.35 });
    return { flash: t < 0.4 ? 0.7 * (1 - t / 0.4) : 0, flashColor: 0xd0a0ff };
  };
}

// ---- the end: the Pale King falls; the Storm Bell rings with the others; the dead lie down; Stormreach in the quiet
CUTSCENES.ending = [
  quake('a7_pale4.glb', 0x101018, 6, [10, 14, 12], [5, 8, 6], [0, 0, 0], 0xffffff),
  CUTSCENES.act2[0],
  CUTSCENES.act2[1],
  overTown('town.glb', 0x2a2830, [24, 14, 22], [10, 6, 9], [0, 2, 0]),
];
