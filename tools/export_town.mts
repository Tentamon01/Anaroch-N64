// Runs the ORIGINAL game's own generator for a town and writes the map as JSON (out/town_<zone>.json).
// Run it with the engine's tsx:  node G:/GitHub/Anaroch_Engine/node_modules/tsx/dist/cli.mjs tools/export_town.mts stormreach
import fs from 'node:fs';
import * as NZ from 'file:///G:/GitHub/Anaroch_Engine/src/game/data/zones.ts';
import * as W from 'file:///G:/GitHub/Anaroch_Engine/src/game/world/gen/worldData.legacy.ts';

const id = process.argv[2] || 'stormreach';
const zone = (NZ as any).byId[id];
if (!zone) throw new Error(`no zone ${id}`);
const map: any = (W as any).buildTown(zone);

const arr = (a: any) => (a ? Array.from(a) : null);
const out: any = {
  id: map.id, name: map.name, kind: map.kind, zone: map.zone, biome: map.biome, W: map.W, H: map.H, seed: map.seed,
  terrain: arr(map.terrain), blocked: arr(map.blocked), owner: arr(map.owner),
  buildings: map.buildings, gates: map.gates, props: map.props, npcs: map.npcSpots, fieldDoors: map.fieldDoors, seaSide: map.seaSide, plaza: map.plaza, nodes: map.nodes, landmarks: map.landmarks,
  furniture: map.furniture, spawn: map.spawn, hills: map.hills, waterKind: map.waterKind,
  keys: Object.keys(map),
};
fs.mkdirSync('out', { recursive: true });
fs.writeFileSync(`out/town_${id}.json`, JSON.stringify(out));
const hist: Record<number, number> = {};
for (const t of out.terrain) hist[t] = (hist[t] || 0) + 1;
console.log(`${id}: ${map.W}x${map.H}, ${out.buildings?.length} buildings, ${out.gates?.length} gates, ${out.props?.length} props, ${out.npcs?.length} npcs`);
console.log('tile histogram', hist);
console.log('keys', out.keys.join(' '));
console.log('gates', JSON.stringify(out.gates));
console.log('spawn', JSON.stringify(out.spawn));
