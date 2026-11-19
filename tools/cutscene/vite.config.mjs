// The cutscene studio (tools/cutscene): a page that stages the game's cutscenes with its own maps and characters
// (three.js, the medieval VRMs and their clips) and renders them frame by frame; each frame is saved by the server
// below into out/cs_<name>/ for tools/cutscene/encode.sh. It borrows Vite and the VRM loaders from the web engine
// (G:/GitHub/Anaroch_Engine/node_modules), so nothing more is installed here.
//   node G:/GitHub/Anaroch_Engine/node_modules/vite/bin/vite.js --config tools/cutscene/vite.config.mjs
// then http://localhost:5199/?play=intro (to watch) or ?render=intro (to render and save every frame)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), REPO = path.resolve(HERE, '../..');

const ENG = 'G:/GitHub/Anaroch_Engine/node_modules';
const OUT = path.join(REPO, 'out');
export default {
  root: HERE,
  server: { port: 5199, strictPort: true, fs: { allow: ['G:/GitHub'] } },
  optimizeDeps: { noDiscovery: true, include: [] },
  resolve: {
    alias: [
      { find: /^three$/, replacement: `${ENG}/three/build/three.module.js` },
      { find: /^three\/(.*)$/, replacement: `${ENG}/three/$1` },
      { find: /^@pixiv\/three-vrm-animation$/, replacement: `${ENG}/@pixiv/three-vrm-animation/lib/three-vrm-animation.module.js` },
      { find: /^@pixiv\/three-vrm$/, replacement: `${ENG}/@pixiv/three-vrm/lib/three-vrm.module.js` },
    ],
  },
  plugins: [{
    name: 'cutscene-frames',
    configureServer(server) {
      // POST /save?name=intro&i=12 (a PNG): out/cs_intro/f0012.png; POST /clear?name=intro: empties the folder first
      server.middlewares.use((req, res, next) => {
        const u = new URL(req.url, 'http://x');
        if (req.method !== 'POST' || (u.pathname !== '/save' && u.pathname !== '/clear')) { next(); return; }
        const name = (u.searchParams.get('name') || 'cs').replace(/[^a-z0-9_]/gi, ''), dir = path.join(OUT, `cs_${name}`);
        if (u.pathname === '/clear') { fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); res.end('ok'); return; }
        const chunks = []; req.on('data', c => chunks.push(c)); req.on('end', () => {
          fs.mkdirSync(dir, { recursive: true });
          fs.writeFileSync(path.join(dir, `f${String(+u.searchParams.get('i')).padStart(4, '0')}.png`), Buffer.concat(chunks));
          res.end('ok');
        });
      });
    },
  }],
};
