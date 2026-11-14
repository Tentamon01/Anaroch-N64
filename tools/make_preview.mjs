// Writes out/preview_<name>.html: the converted GLB in three.js, to check mesh, skin and clips before the N64 build.
import fs from 'node:fs';
const name = process.argv[2] || 'hero';
const glb = fs.readFileSync(`assets/${name}.glb`).toString('base64');
fs.mkdirSync('out', { recursive: true });
fs.writeFileSync(`out/preview_${name}.html`, `<!doctype html><html><head><meta charset="utf-8"><title>Preview ${name}</title>
<style>body{margin:0;background:#222;color:#ddd;font:13px sans-serif}#ui{position:fixed;top:8px;left:8px}</style></head><body><div id="ui"></div>
<script type="importmap">{"imports":{"three":"https://unpkg.com/three@0.150.1/build/three.module.js","three/addons/":"https://unpkg.com/three@0.150.1/examples/jsm/"}}</script>
<script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const r = new THREE.WebGLRenderer({antialias:false}); r.setSize(640, 480); document.body.appendChild(r.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x303038);
const cam = new THREE.PerspectiveCamera(40, 640/480, 0.1, 100); cam.position.set(2.2, 2.4, 3.2); cam.lookAt(0, 0.85, 0);
scene.add(new THREE.AmbientLight(0xffffff, 0.6)); const dl = new THREE.DirectionalLight(0xffffff, 0.9); dl.position.set(1,2,1); scene.add(dl);
scene.add(new THREE.GridHelper(4, 8));
const bin = Uint8Array.from(atob('${glb}'), c => c.charCodeAt(0)).buffer;
r.outputEncoding = THREE.sRGBEncoding;
new GLTFLoader().parse(bin, '', g => {
  g.scene.traverse(o => { if (o.isMesh) o.material = new THREE.MeshLambertMaterial({ vertexColors: true }); });
  scene.add(g.scene); window.g = g; window.THREE = THREE;
  const mixer = new THREE.AnimationMixer(g.scene);
  const ui = document.getElementById('ui'); let act;
  const play = c => { if (act) act.stop(); act = mixer.clipAction(c); act.play(); window.current = c.name; };
  g.animations.forEach(c => { const b = document.createElement('button'); b.textContent = c.name; b.onclick = () => play(c); ui.appendChild(b); });
  play(g.animations[0]);
  window.playClip = n => play(g.animations.find(c => c.name === n));
  window.seek = t => { act.time = t; mixer.update(0); };
  const clock = new THREE.Clock();
  r.setAnimationLoop(() => { mixer.update(clock.getDelta()); r.render(scene, cam); });
});
</script></body></html>`);
console.log(`wrote out/preview_${name}.html`);
