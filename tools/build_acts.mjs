// Acts I and II: every place of the two acts but Stormreach's town and Graveyard, generated.
// Act I: The town and the Graveyard have their own builders
// (build_town.mjs, build_area.mjs); this makes the rest and links them all:
//
//                              The Graveyard (walled; its open crypt: Forgotten Crypt 1-2)
//                                    | north
//   Stormreach Keep -west- Stormreach Fields -west- The Gloomwood -west- Stormreach Highlands -west- The Ruined Abbey
//                           | cave: The Wolf Den    | Hollow Cave 1-2      | The Old Mine 1-2            | The Catacombs 1-6
//
// Like Diablo II, the act opens on a field outside the town with several ways out. Every way out leaves by one side
// of a map and enters the next by the opposite side, facing on (west -> east side facing west, north -> south side
// facing north).
// (No snow in Act 1: the frozen lands come in a later act.)
//
// Act II, the Sunscar Wastes (desert), reached by the Traveler:
//
//                                     The Scorched Canyon (its cave: Scorpion Hollow 1-2)
//                                           | north
//   The Vale of Kings -east- The Dry Oasis -east- The Golden Dunes -east- Sunscar Post (the town)
//   | the Great Pyramid 1-3     (a waypoint, its pool)   | the Sand Tombs 1-2
//   | west
//   The Obelisk Field (a waypoint): the Obelisk Vaults 1-5, the Nameless Pharaoh at the bottom
//
// Outdoor places: winding roads from each gate to a crossing, the dungeon's entrance off it, a theme (forest,
// mountain, ruins). Dungeons: rooms and corridors (crypt, catacomb) or a cave grown by cellular automata; stairs up near
// the start, stairs down in the farthest room. Walls are tall behind the floor and low in front of it (the camera looks
// north-north-west): the cutaway of Diablo's dungeons.
//
// Writes assets/a<act>_<id>.glb (textured, light baked), src/act1.h and src/act2.h (grids, lights, spawns, gates, monster
// levels).
// usage: node tools/build_acts.mjs
import fs from 'node:fs';
import { makeScene, hex, mix, mul, fbm, vnoise } from './meshlib.mjs';

// ---------------------------------------------------------------- the places
// lvl: the monsters' levels (the field next to the town is 0-2: the original's first zone)
const AREAS = [
  { id: 'fields', name: 'STORMREACH FIELDS', song: 'ost_39', kind: 'outdoor', theme: 'field', W: 96, H: 80, lvl: [0, 2], exits: { east: 'TOWN', west: 'gloom', north: 'GRAVEYARD', south: 'downs' }, entrance: 'den1', mouth: 'cave' },
  { id: 'den1', name: 'THE WOLF DEN', song: 'ost_19', kind: 'cave', W: 60, H: 60, lvl: [1, 3], up: 'fields', down: null },
  { id: 'gloom', name: 'THE GLOOMWOOD', song: 'ost_30', kind: 'outdoor', theme: 'forest', W: 88, H: 64, lvl: [3, 5], exits: { east: 'fields', west: 'foot', south: 'watch' }, entrance: 'hollow1', mouth: 'cave', wp: true },
  { id: 'foot', name: 'STORMREACH HIGHLANDS', song: 'ost_38', kind: 'outdoor', theme: 'mountain', W: 88, H: 72, lvl: [6, 8], exits: { east: 'gloom', west: 'abbey', north: 'peak', south: 'quarry' }, entrance: 'frost1', mouth: 'mountain' },
  { id: 'abbey', name: 'THE RUINED ABBEY', song: 'ost_05', kind: 'outdoor', theme: 'ruins', W: 76, H: 72, lvl: [9, 11], exits: { east: 'foot' }, entrance: 'cata1', mouth: 'stairs', wp: true },
  { id: 'crypt1', name: 'FORGOTTEN CRYPT LEVEL 1', song: 'ost_24', kind: 'crypt', W: 64, H: 64, lvl: [2, 4], up: 'GRAVEYARD', down: 'crypt2' },
  { id: 'crypt2', name: 'FORGOTTEN CRYPT LEVEL 2', song: 'ost_24', kind: 'crypt', W: 64, H: 64, lvl: [3, 5], up: 'crypt1', down: null },
  { id: 'hollow1', name: 'HOLLOW CAVE LEVEL 1', song: 'ost_19', kind: 'cave', W: 72, H: 72, lvl: [4, 6], up: 'gloom', down: 'hollow2' },
  { id: 'hollow2', name: 'HOLLOW CAVE LEVEL 2', song: 'ost_19', kind: 'cave', W: 72, H: 72, lvl: [5, 7], up: 'hollow1', down: null },
  { id: 'frost1', name: 'THE OLD MINE LEVEL 1', song: 'ost_18', kind: 'mine', W: 72, H: 72, lvl: [7, 9], up: 'foot', down: 'frost2' },
  { id: 'frost2', name: 'THE OLD MINE LEVEL 2', song: 'ost_18', kind: 'mine', W: 72, H: 72, lvl: [8, 10], up: 'frost1', down: null },
  ...[1, 2, 3, 4, 5, 6].map(k => ({ id: `cata${k}`, name: `THE CATACOMBS LEVEL ${k}`, song: 'ost_17', kind: 'catacomb', W: 72 + k * 2, H: 72 + k * 2,
    lvl: [9 + k, 11 + k], up: k === 1 ? 'abbey' : `cata${k - 1}`, down: k < 6 ? `cata${k + 1}` : null, wp: k % 2 === 1, boss: k === 6 })),
];
// no waypoint on a dungeon's last level or a boss's level (it would make them too easy); a dungeon's waypoint stands by
// its stairs up, the far end from the way down
// Act II: the desert. Its monsters' levels go on from Act I's (its last, the Catacombs' bottom, is 17)
const AREAS2 = [
  { id: 'post', name: 'SUNSCAR POST', song: 'ost_42', kind: 'outdoor', theme: 'post', town: true, W: 64, H: 56, lvl: [0, 0], exits: { west: 'dunes' }, wp: true },
  { id: 'dunes', name: 'THE GOLDEN DUNES', song: 'ost_43', kind: 'outdoor', theme: 'dunes', W: 96, H: 80, lvl: [16, 18], exits: { east: 'post', west: 'oasis', north: 'canyon', south: 'flats' }, entrance: 'tomb1', mouth: 'stairs' },
  { id: 'tomb1', name: 'THE SAND TOMBS LEVEL 1', song: 'ost_25', kind: 'tomb', W: 64, H: 64, lvl: [17, 19], up: 'dunes', down: 'tomb2' },
  { id: 'tomb2', name: 'THE SAND TOMBS LEVEL 2', song: 'ost_25', kind: 'tomb', W: 66, H: 66, lvl: [18, 20], up: 'tomb1', down: null },
  { id: 'canyon', name: 'THE SCORCHED CANYON', song: 'ost_44', kind: 'outdoor', theme: 'canyon', W: 80, H: 80, lvl: [18, 20], exits: { south: 'dunes' }, entrance: 'nest1', mouth: 'mountain' },
  { id: 'nest1', name: 'SCORPION HOLLOW LEVEL 1', song: 'ost_18', kind: 'sandcave', W: 72, H: 72, lvl: [19, 21], up: 'canyon', down: 'nest2' },
  { id: 'nest2', name: 'SCORPION HOLLOW LEVEL 2', song: 'ost_18', kind: 'sandcave', W: 72, H: 72, lvl: [20, 22], up: 'nest1', down: null },
  { id: 'oasis', name: 'THE DRY OASIS', song: 'ost_43', kind: 'outdoor', theme: 'oasis', W: 88, H: 72, lvl: [19, 21], exits: { east: 'dunes', west: 'valley' }, entrance: 'well1', mouth: 'stairs', wp: true },
  { id: 'valley', name: 'THE VALE OF KINGS', song: 'ost_44', kind: 'outdoor', theme: 'valley', W: 88, H: 72, lvl: [21, 23], exits: { east: 'oasis', west: 'obelisk' }, entrance: 'pyr1', mouth: 'pyramid' },
  ...[1, 2, 3].map(k => ({ id: `pyr${k}`, name: `THE GREAT PYRAMID LEVEL ${k}`, song: 'ost_20', kind: 'pyramid', W: 68 + k * 2, H: 68 + k * 2,
    lvl: [21 + k, 23 + k], up: k === 1 ? 'valley' : `pyr${k - 1}`, down: k < 3 ? `pyr${k + 1}` : null })),
  { id: 'obelisk', name: 'THE OBELISK FIELD', song: 'ost_43', kind: 'outdoor', theme: 'obelisk', W: 80, H: 72, lvl: [24, 26], exits: { east: 'valley' }, entrance: 'vault1', mouth: 'obelisk', wp: true },
  ...[1, 2, 3, 4, 5].map(k => ({ id: `vault${k}`, name: `THE OBELISK VAULTS LEVEL ${k}`, song: 'ost_25', kind: 'vault', W: 72 + k * 2, H: 72 + k * 2,
    lvl: [24 + k, 26 + k], up: k === 1 ? 'obelisk' : `vault${k - 1}`, down: k < 5 ? `vault${k + 1}` : null, wp: k === 1 || k === 3, boss: k === 5 })),
];
// The side places (numbered after Act II's, so the waypoints of saved games keep their bits): forks off the acts' roads
// that nothing needs walked (each holds an optional quest's foe), and the houses one can go into in the two towns.
//   the Barrow Downs (south of the Fields) and the Old Barrow: Hrothgar the Unquiet (Marta's quest, the Storm Lantern)
//   the Windshear Peak (north of the Highlands) and the Drowned Shrine: Sister Vexa (Brother Ansel's quest)
//   the Salt Flats (south of the Dunes) and the Buried Caravan: Khepri the Grave-Robber (Zahra's quest)
//   the Bitter Well 1-2 (under the Dry Oasis): the Mother of Scorpions (Amun the water-carrier's quest)
//   the Old Watch Road (south of the Gloomwood) and the Watchtower Cellars: Orsik the Forsworn (Sergeant Bram's quest)
//   the Broken Quarry (south of the Highlands) and the Deep Pit: Grul the Stone-Eater (Oda the farmer's quest)
// A house's door in the town leads in (walking north, one comes in by its south wall facing north); its own door back
// out (walking south, out of the town's door facing south).
const SIDES = [
  { id: 'downs', act: 1, name: 'THE BARROW DOWNS', song: 'ost_39', kind: 'outdoor', theme: 'field', W: 80, H: 64, lvl: [2, 4], exits: { north: 'fields' }, entrance: 'barrow', mouth: 'stairs', stones: true },
  { id: 'barrow', act: 1, name: 'THE OLD BARROW', song: 'ost_24', kind: 'crypt', W: 56, H: 56, lvl: [3, 5], up: 'downs', down: null, quest: 0 },
  { id: 'peak', act: 1, name: 'THE WINDSHEAR PEAK', song: 'ost_38', kind: 'outdoor', theme: 'mountain', W: 80, H: 64, lvl: [7, 9], exits: { south: 'foot' }, entrance: 'shrine', mouth: 'cave' },
  { id: 'shrine', act: 1, name: 'THE DROWNED SHRINE', song: 'ost_19', kind: 'cave', W: 60, H: 60, lvl: [8, 10], up: 'peak', down: null, quest: 1 },
  { id: 'flats', act: 2, name: 'THE SALT FLATS', song: 'ost_43', kind: 'outdoor', theme: 'dunes', W: 88, H: 64, lvl: [17, 19], exits: { north: 'dunes' }, entrance: 'caravan', mouth: 'stairs' },
  { id: 'caravan', act: 2, name: 'THE BURIED CARAVAN', song: 'ost_25', kind: 'tomb', W: 58, H: 58, lvl: [18, 20], up: 'flats', down: null, quest: 2 },
  { id: 'well1', act: 2, name: 'THE BITTER WELL LEVEL 1', song: 'ost_18', kind: 'sandcave', W: 60, H: 60, lvl: [20, 22], up: 'oasis', down: 'well2' },
  { id: 'well2', act: 2, name: 'THE BITTER WELL LEVEL 2', song: 'ost_18', kind: 'sandcave', W: 62, H: 62, lvl: [21, 23], up: 'well1', down: null, quest: 3 },
  { id: 'i_trade', act: 1, name: "GIDEON'S TRADING HOUSE", song: 'town', kind: 'interior', style: 'shop', W: 16, H: 14, town: 'TOWN', door: 'market' },
  { id: 'i_scrip', act: 1, name: 'THE SCRIPTORIUM', song: 'town', kind: 'interior', style: 'chapel', W: 16, H: 14, town: 'TOWN', door: 'library' },
  { id: 'i_inn', act: 1, name: 'THE STORM LANTERN', song: 'town', kind: 'interior', style: 'tavern', W: 18, H: 14, town: 'TOWN', door: 'tavern' },
  { id: 'i_bazaar', act: 2, name: "ZAHRA'S BAZAAR", song: 'ost_42', kind: 'interior', style: 'bazaar', W: 16, H: 14, town: 'post', door: 0 },
  { id: 'i_nefer', act: 2, name: 'THE HOUSE OF NEFER', song: 'ost_42', kind: 'interior', style: 'scrolls', W: 14, H: 12, town: 'post', door: 1 },
  { id: 'i_cistern', act: 2, name: 'THE CISTERN HOUSE', song: 'ost_42', kind: 'interior', style: 'cistern', W: 18, H: 14, town: 'post', door: 2 },
  // (more of Act I's: Sergeant Bram's and Oda's quests)
  { id: 'watch', act: 1, name: 'THE OLD WATCH ROAD', song: 'ost_30', kind: 'outdoor', theme: 'ruins', W: 80, H: 64, lvl: [4, 6], exits: { north: 'gloom' }, entrance: 'tower', mouth: 'stairs' },
  { id: 'tower', act: 1, name: 'THE WATCHTOWER CELLARS', song: 'ost_24', kind: 'crypt', W: 58, H: 58, lvl: [5, 7], up: 'watch', down: null, quest: 4 },
  { id: 'quarry', act: 1, name: 'THE BROKEN QUARRY', song: 'ost_38', kind: 'outdoor', theme: 'mountain', W: 80, H: 64, lvl: [8, 10], exits: { north: 'foot' }, entrance: 'pit', mouth: 'mountain' },
  { id: 'pit', act: 1, name: 'THE DEEP PIT', song: 'ost_18', kind: 'mine', W: 60, H: 60, lvl: [9, 11], up: 'quarry', down: null, quest: 5 },
];
// Act III, the Rotmire (a jungle swamp gone rotten; docs/STORY.md), reached by the Traveler from Sunscar Post:
//
//                     The Witch's Bower (its cave: the Hollow Rot 1-2)
//                           | north
//   The Heartwood -east- The Sunken Causeway -east- Blackwater Mire -east- Mirewatch (the town, on stilts)
//   | the Heartrot 1-4        | south                  | the Root Crypt 1-2
//   (the Bramble Mother)      The Leech Pools: the Drowned Lodge
//
// Numbered after the side places (the waypoints of saved games keep their bits; Act III's own waypoints borrow the bits
// of side places that have none). Its optional quests: the Drowned Choir (the Root Crypt 2), the Stilt Fever (the Hollow
// Rot 2), the Leech-Fisher's Net (the Drowned Lodge).
const AREAS3 = [
  { id: 'mire', name: 'MIREWATCH', song: 'ost_29', kind: 'outdoor', theme: 'stilts', town: true, W: 64, H: 56, lvl: [0, 0], exits: { west: 'blackmire' }, wp: true },
  { id: 'blackmire', name: 'BLACKWATER MIRE', song: 'ost_05', kind: 'outdoor', theme: 'swamp', W: 96, H: 80, lvl: [28, 30], exits: { east: 'mire', west: 'causeway', north: 'bower' }, entrance: 'rcrypt1', mouth: 'stairs' },
  { id: 'rcrypt1', name: 'THE ROOT CRYPT LEVEL 1', song: 'ost_24', kind: 'crypt', swamp: true, W: 64, H: 64, lvl: [29, 31], up: 'blackmire', down: 'rcrypt2' },
  { id: 'rcrypt2', name: 'THE ROOT CRYPT LEVEL 2', song: 'ost_24', kind: 'crypt', swamp: true, W: 66, H: 66, lvl: [30, 32], up: 'rcrypt1', down: null, quest: 6 },
  { id: 'bower', name: "THE WITCH'S BOWER", song: 'ost_06', kind: 'outdoor', theme: 'swamp', W: 80, H: 72, lvl: [30, 32], exits: { south: 'blackmire' }, entrance: 'rot1', mouth: 'cave' },
  { id: 'rot1', name: 'THE HOLLOW ROT LEVEL 1', song: 'ost_19', kind: 'cave', swamp: true, W: 70, H: 70, lvl: [31, 33], up: 'bower', down: 'rot2' },
  { id: 'rot2', name: 'THE HOLLOW ROT LEVEL 2', song: 'ost_19', kind: 'cave', swamp: true, W: 70, H: 70, lvl: [32, 34], up: 'rot1', down: null, quest: 7 },
  { id: 'causeway', name: 'THE SUNKEN CAUSEWAY', song: 'ost_05', kind: 'outdoor', theme: 'causeway', W: 88, H: 64, lvl: [32, 34], exits: { east: 'blackmire', west: 'heartwood', south: 'pools' }, wp: true },
  { id: 'pools', name: 'THE LEECH POOLS', song: 'ost_05', kind: 'outdoor', theme: 'swamp', W: 80, H: 64, lvl: [33, 35], exits: { north: 'causeway' }, entrance: 'lodge', mouth: 'stairs' },
  { id: 'lodge', name: 'THE DROWNED LODGE', song: 'ost_24', kind: 'crypt', swamp: true, W: 58, H: 58, lvl: [34, 36], up: 'pools', down: null, quest: 8 },
  { id: 'heartwood', name: 'THE HEARTWOOD', song: 'ost_06', kind: 'outdoor', theme: 'swamp', giant: true, W: 88, H: 72, lvl: [34, 36], exits: { east: 'causeway' }, entrance: 'heart1', mouth: 'cave', wp: true },
  ...[1, 2, 3, 4].map(k => ({ id: `heart${k}`, name: `THE HEARTROT LEVEL ${k}`, song: 'ost_19', kind: 'temple', swamp: true, W: 70 + k * 2, H: 70 + k * 2,
    lvl: [34 + k, 36 + k], up: k === 1 ? 'heartwood' : `heart${k - 1}`, down: k < 4 ? `heart${k + 1}` : null, wp: k === 1 || k === 3, boss: k === 4 })),
  { id: 'i_rowan', name: "ROWAN'S TRADING HUT", song: 'ost_29', kind: 'interior', style: 'mshop', W: 16, H: 14, town: 'mire', door: 0 },
  { id: 'i_sallow', name: 'THE CHAPEL ON STILTS', song: 'ost_29', kind: 'interior', style: 'mherbs', W: 14, H: 12, town: 'mire', door: 1 },
  { id: 'i_leech', name: 'THE LEECH AND LANTERN', song: 'ost_29', kind: 'interior', style: 'mtavern', W: 18, H: 14, town: 'mire', door: 2 },
  // the Golden Revel: behind the rift a slain Gildling opens (in any act); sunlit, bright, happy, strewn with gold. Reached
  // only by the rift, left by the rift at its start: no gates
  { id: 'revel', name: 'THE GOLDEN REVEL', song: 'ost_32', kind: 'outdoor', theme: 'revel', realm: true, W: 72, H: 64, lvl: [0, 0], exits: {} },
];
AREAS3.forEach(a => { a.act = 3; });
// Act IV, Rimehold (a glacier land; docs/STORY.md), reached by the Traveler from Mirewatch:
//
//   The Glacier -east- Frostpine Reach -east- The Rimefields -east- Rimehold (the town)
//   | the Frozen Throne Hall 1-4   | the Seers' Barrow   | the Ice Caverns 1-2
//   (the Hoarfrost Jarl)
//
// Its optional quests: the White Wolf (the Ice Caverns 2), the Four Winds (the Seers' Barrow: the Scroll of the Four
// Winds, +10 % to all resistances). The Jarl fallen, a portal opens to Act V.
const AREAS4 = [
  { id: 'rime', name: 'RIMEHOLD', song: 'ost_38', kind: 'outdoor', theme: 'rimetown', town: true, W: 64, H: 56, lvl: [0, 0], exits: { west: 'rimefields' }, wp: true },
  { id: 'rimefields', name: 'THE RIMEFIELDS', song: 'ost_30', kind: 'outdoor', theme: 'snow', W: 96, H: 80, lvl: [40, 42], exits: { east: 'rime', west: 'frostpine' }, entrance: 'icecave1', mouth: 'cave' },
  { id: 'icecave1', name: 'THE ICE CAVERNS LEVEL 1', song: 'ost_18', kind: 'cave', ice: true, W: 70, H: 70, lvl: [41, 43], up: 'rimefields', down: 'icecave2' },
  { id: 'icecave2', name: 'THE ICE CAVERNS LEVEL 2', song: 'ost_18', kind: 'cave', ice: true, W: 70, H: 70, lvl: [42, 44], up: 'icecave1', down: null, quest: 9 },
  { id: 'frostpine', name: 'FROSTPINE REACH', song: 'ost_30', kind: 'outdoor', theme: 'snowforest', W: 88, H: 72, lvl: [43, 45], exits: { east: 'rimefields', west: 'glacier' }, entrance: 'seers', mouth: 'stairs', wp: true },
  { id: 'seers', name: "THE SEERS' BARROW", song: 'ost_24', kind: 'crypt', ice: true, W: 58, H: 58, lvl: [44, 46], up: 'frostpine', down: null, quest: 10 },
  { id: 'glacier', name: 'THE GLACIER', song: 'ost_06', kind: 'outdoor', theme: 'glacier', W: 88, H: 72, lvl: [45, 47], exits: { east: 'frostpine' }, entrance: 'throne1', mouth: 'cave', wp: true },
  ...[1, 2, 3, 4].map(k => ({ id: `throne${k}`, name: `THE FROZEN THRONE HALL LEVEL ${k}`, song: 'ost_19', kind: 'temple', ice: true, W: 70 + k * 2, H: 70 + k * 2,
    lvl: [46 + k, 48 + k], up: k === 1 ? 'glacier' : `throne${k - 1}`, down: k < 4 ? `throne${k + 1}` : null, wp: k === 1 || k === 3, boss: k === 4 })),
  { id: 'i_sigrun', name: "SIGRUN'S TRADING HALL", song: 'ost_38', kind: 'interior', style: 'rshop', W: 16, H: 14, town: 'rime', door: 0 },
  { id: 'i_halvard', name: "HALVARD'S HOUSE", song: 'ost_38', kind: 'interior', style: 'rherbs', W: 14, H: 12, town: 'rime', door: 1 },
  { id: 'i_mead', name: 'THE MEAD HALL', song: 'ost_38', kind: 'interior', style: 'rtavern', W: 18, H: 14, town: 'rime', door: 2 },
];
AREAS4.forEach(a => { a.act = 4; });
// Act V, Cinderforge (the mountains of fire; docs/STORY.md), reached by the Traveler from Rimehold:
//   the Ashen Peak -east- the Burning Fields -east- the Cinder Flats -east- Cinderforge (the town)
//   | the Forge of Ash 1-4 (the Cinder Smith)   | the Slag Pits   | the Molten Cave 1-2
const AREAS5 = [
  { id: 'forge', name: 'CINDERFORGE', song: 'ost_42', kind: 'outdoor', theme: 'ashtown', town: true, W: 64, H: 56, lvl: [0, 0], exits: { west: 'cinders' }, wp: true },
  { id: 'cinders', name: 'THE CINDER FLATS', song: 'ost_44', kind: 'outdoor', theme: 'ash', W: 96, H: 80, lvl: [52, 54], exits: { east: 'forge', west: 'burning' }, entrance: 'molten1', mouth: 'cave' },
  { id: 'molten1', name: 'THE MOLTEN CAVE LEVEL 1', song: 'ost_25', kind: 'cave', ember: true, W: 70, H: 70, lvl: [53, 55], up: 'cinders', down: 'molten2' },
  { id: 'molten2', name: 'THE MOLTEN CAVE LEVEL 2', song: 'ost_25', kind: 'cave', ember: true, W: 70, H: 70, lvl: [54, 56], up: 'molten1', down: null, quest: 11 },
  { id: 'burning', name: 'THE BURNING FIELDS', song: 'ost_43', kind: 'outdoor', theme: 'lavafield', W: 88, H: 72, lvl: [55, 57], exits: { east: 'cinders', west: 'ashpeak' }, entrance: 'slag', mouth: 'stairs', wp: true },
  { id: 'slag', name: 'THE SLAG PITS', song: 'ost_24', kind: 'crypt', ember: true, W: 58, H: 58, lvl: [56, 58], up: 'burning', down: null, quest: 12 },
  { id: 'ashpeak', name: 'THE ASHEN PEAK', song: 'ost_44', kind: 'outdoor', theme: 'cinderpeak', W: 88, H: 72, lvl: [57, 59], exits: { east: 'burning' }, entrance: 'ash1', mouth: 'cave', wp: true },
  ...[1, 2, 3, 4].map(k => ({ id: `ash${k}`, name: `THE FORGE OF ASH LEVEL ${k}`, song: 'ost_19', kind: 'temple', ember: true, W: 70 + k * 2, H: 70 + k * 2,
    lvl: [58 + k, 60 + k], up: k === 1 ? 'ashpeak' : `ash${k - 1}`, down: k < 4 ? `ash${k + 1}` : null, wp: k === 1 || k === 3, boss: k === 4 })),
  { id: 'i_brann', name: "BRANN'S FORGE-SHOP", song: 'ost_42', kind: 'interior', style: 'fshop', W: 16, H: 14, town: 'forge', door: 0 },
  { id: 'i_ulla', name: "ULLA'S HOUSE", song: 'ost_42', kind: 'interior', style: 'fherbs', W: 14, H: 12, town: 'forge', door: 1 },
  { id: 'i_gorm', name: 'THE QUENCHING TUB', song: 'ost_42', kind: 'interior', style: 'ftavern', W: 18, H: 14, town: 'forge', door: 2 },
];
AREAS5.forEach(a => { a.act = 5; });
// Act VI, the Drowned Coast (the sea), reached by the Traveler from Cinderforge:
//   the Salt Cliffs -east- the Wrecking Coast -east- the Crystalmere Shallows -east- Drowned Harbor (the town)
//   | the Sunken Cathedral 1-4 (the Bellringer)   | the Wreck of the Heron   | the Sea Caves 1-2
const AREAS6 = [
  { id: 'harbor', name: 'DROWNED HARBOR', song: 'ost_29', kind: 'outdoor', theme: 'harbor', town: true, W: 64, H: 56, lvl: [0, 0], exits: { west: 'shallows' }, wp: true },
  { id: 'shallows', name: 'THE CRYSTALMERE SHALLOWS', song: 'ost_05', kind: 'outdoor', theme: 'shallows', W: 96, H: 80, lvl: [64, 66], exits: { east: 'harbor', west: 'wreckcoast' }, entrance: 'seacave1', mouth: 'cave' },
  { id: 'seacave1', name: 'THE SEA CAVES LEVEL 1', song: 'ost_18', kind: 'cave', sea: true, W: 70, H: 70, lvl: [65, 67], up: 'shallows', down: 'seacave2' },
  { id: 'seacave2', name: 'THE SEA CAVES LEVEL 2', song: 'ost_18', kind: 'cave', sea: true, W: 70, H: 70, lvl: [66, 68], up: 'seacave1', down: null, quest: 13 },
  { id: 'wreckcoast', name: 'THE WRECKING COAST', song: 'ost_39', kind: 'outdoor', theme: 'coast', W: 88, H: 72, lvl: [67, 69], exits: { east: 'shallows', west: 'saltcliffs' }, entrance: 'heron', mouth: 'stairs', wp: true },
  { id: 'heron', name: 'THE WRECK OF THE HERON', song: 'ost_24', kind: 'crypt', sea: true, W: 58, H: 58, lvl: [68, 70], up: 'wreckcoast', down: null, quest: 14 },
  { id: 'saltcliffs', name: 'THE SALT CLIFFS', song: 'ost_38', kind: 'outdoor', theme: 'coast', rocky: true, W: 88, H: 72, lvl: [69, 71], exits: { east: 'wreckcoast' }, entrance: 'cath1', mouth: 'stairs', wp: true },
  ...[1, 2, 3, 4].map(k => ({ id: `cath${k}`, name: `THE SUNKEN CATHEDRAL LEVEL ${k}`, song: 'ost_24', kind: 'temple', sea: true, W: 70 + k * 2, H: 70 + k * 2,
    lvl: [70 + k, 72 + k], up: k === 1 ? 'saltcliffs' : `cath${k - 1}`, down: k < 4 ? `cath${k + 1}` : null, wp: k === 1 || k === 3, boss: k === 4 })),
  { id: 'i_marin', name: "MARIN'S CHANDLERY", song: 'ost_29', kind: 'interior', style: 'hshop', W: 16, H: 14, town: 'harbor', door: 0 },
  { id: 'i_osric', name: "OSRIC'S HOUSE", song: 'ost_29', kind: 'interior', style: 'hherbs', W: 14, H: 12, town: 'harbor', door: 1 },
  { id: 'i_bess', name: 'THE SALT AND ANCHOR', song: 'ost_29', kind: 'interior', style: 'htavern', W: 18, H: 14, town: 'harbor', door: 2 },
];
AREAS6.forEach(a => { a.act = 6; });
// Act VII, the Pale Throne (beyond the gate; docs/STORY.md), reached by the Bellringer's rift or the Traveler:
//   the Gate of Bone -east- the Pallid Waste -east- the Ashen Strand -east- the Last Camp (the town)
//   | the Pale Throne 1-4 (the Pale King)   | the Bone Cathedral 1-2   | the Bleeding Mines 1-2
const AREAS7 = [
  { id: 'camp', name: 'THE LAST CAMP', song: 'ost_38', kind: 'outdoor', theme: 'palecamp', town: true, W: 64, H: 56, lvl: [0, 0], exits: { west: 'strand' }, wp: true },
  { id: 'strand', name: 'THE ASHEN STRAND', song: 'ost_30', kind: 'outdoor', theme: 'strand', W: 96, H: 80, lvl: [76, 78], exits: { east: 'camp', west: 'pallid' }, entrance: 'mines1', mouth: 'cave' },
  { id: 'mines1', name: 'THE BLEEDING MINES LEVEL 1', song: 'ost_19', kind: 'mine', pale: true, W: 70, H: 70, lvl: [77, 79], up: 'strand', down: 'mines2' },
  { id: 'mines2', name: 'THE BLEEDING MINES LEVEL 2', song: 'ost_19', kind: 'mine', pale: true, W: 70, H: 70, lvl: [78, 80], up: 'mines1', down: null, quest: 15 },
  { id: 'pallid', name: 'THE PALLID WASTE', song: 'ost_06', kind: 'outdoor', theme: 'pallid', W: 88, H: 72, lvl: [79, 81], exits: { east: 'strand', west: 'bonegate' }, entrance: 'bone1', mouth: 'stairs', wp: true },
  { id: 'bone1', name: 'THE BONE CATHEDRAL LEVEL 1', song: 'ost_24', kind: 'catacomb', pale: true, W: 64, H: 64, lvl: [80, 82], up: 'pallid', down: 'bone2' },
  { id: 'bone2', name: 'THE BONE CATHEDRAL LEVEL 2', song: 'ost_24', kind: 'catacomb', pale: true, W: 66, H: 66, lvl: [81, 83], up: 'bone1', down: null },
  { id: 'bonegate', name: 'THE GATE OF BONE', song: 'ost_06', kind: 'outdoor', theme: 'pallid', rocky: true, W: 88, H: 72, lvl: [82, 84], exits: { east: 'pallid' }, entrance: 'pale1', mouth: 'stairs', wp: true },
  ...[1, 2, 3, 4].map(k => ({ id: `pale${k}`, name: `THE PALE THRONE LEVEL ${k}`, song: 'ost_19', kind: 'temple', pale: true, W: 70 + k * 2, H: 70 + k * 2,
    lvl: [84 + k, 86 + k], up: k === 1 ? 'bonegate' : `pale${k - 1}`, down: k < 4 ? `pale${k + 1}` : null, wp: k === 1 || k === 3, boss: k === 4 })),
];
AREAS7.forEach(a => { a.act = 7; });
AREAS.forEach(a => { a.act = 1; }); AREAS2.forEach(a => { a.act = 2; });
for (const a of [...AREAS, ...AREAS2, ...AREAS3, ...AREAS4, ...AREAS5, ...AREAS6, ...AREAS7]) if (a.wp && (a.boss || (a.kind !== 'outdoor' && !a.down))) throw new Error(`${a.id}: no waypoint on a last or boss level`);
// the desert's places and dungeons: sandstone, sand, palms
const MIRE = new Set(['swamp', 'causeway', 'stilts', 'mshop', 'mherbs', 'mtavern']);   // (and the places marked swamp)
const RIME = new Set(['snow', 'snowforest', 'glacier', 'rimetown', 'rshop', 'rherbs', 'rtavern']);   // (and the places marked ice)
const CINDER = new Set(['ash', 'lavafield', 'cinderpeak', 'ashtown', 'fshop', 'fherbs', 'ftavern']);   // (and the places marked ember)
const COAST = new Set(['harbor', 'coast', 'shallows', 'hshop', 'hherbs', 'htavern']);                   // (and the places marked sea)
const PALELAND = new Set(['palecamp', 'strand', 'pallid']);                                                // (and the places marked pale)
const DESERT = new Set(['post', 'dunes', 'canyon', 'oasis', 'valley', 'obelisk', 'tomb', 'pyramid', 'vault', 'sandcave', 'bazaar', 'scrolls', 'cistern']);
const FIRST = 2;                                       // AREA_TOWN 0, AREA_GRAVEYARD 1, then these
const enumName = id => id === 'GRAVEYARD' || id === 'TOWN' ? `AREA_${id}` : `AREA_${id.toUpperCase()}`;
const byId = Object.fromEntries([...AREAS, ...AREAS2, ...SIDES, ...AREAS3, ...AREAS4, ...AREAS5, ...AREAS6, ...AREAS7].map(a => [a.id, a]));
const isSide = id => SIDES.some(a => a.id === id);

// ---------------------------------------------------------------- colours
const GRASS_A = hex(0x3c4a2a), GRASS_B = hex(0x4f5a32), DIRT_G = hex(0x6b5638), DIRT_DARK_G = hex(0x4a3c2a), MOSS_G = hex(0x4a5a34);
const FOREST_A = hex(0x2c3a24), FOREST_B = hex(0x3a4428), PALE_B = hex(0x6e7470);
const STONE_G = hex(0x77736c), STONE_DARK_G = hex(0x55524e), STONE_PALE_G = hex(0x9a958a), ROCK_G = hex(0x8e877c), ROCK_DARK_G = hex(0x6a645a);
const SAND_A = hex(0xa8844e), SAND_B = hex(0xc29a5e), ADOBE = hex(0xc8a474), ADOBE_D = hex(0x9a7a52), PALM = hex(0x5a6a2c), GOLD = hex(0xd8b048);
const CLOTHS = [hex(0x8a2a22), hex(0x2a3a6a), hex(0xb08a3a), hex(0x5a2a5a)];
const BARK = hex(0x3b3129), LEAF = hex(0x415a30), LEAF_DARK = hex(0x2e4224), PINE = hex(0x34503c), IRON = hex(0x2c2a2a), FIRE = hex(0xffb040);
const BONE = hex(0xd8d0bc), BLACK = hex(0x050404);

// ---------------------------------------------------------------- per place
function build(def, seed) {
  let s = seed >>> 0;
  const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const { W, H } = def;
  const under = def.kind !== 'outdoor';
  const SAND = DESERT.has(def.theme) || DESERT.has(def.kind) || DESERT.has(def.style);
  const SWAMP = !!def.swamp || MIRE.has(def.theme) || MIRE.has(def.style);   // the Rotmire: green-grey stone, black water, mud
  const ICE = !!def.ice || RIME.has(def.theme) || RIME.has(def.style);        // Rimehold: pale blue stone, snow, ice
  const EMBER = !!def.ember || CINDER.has(def.theme) || CINDER.has(def.style);  // Cinderforge: black basalt, ash, lava
  const SEA = !!def.sea || COAST.has(def.theme) || COAST.has(def.style);        // the Drowned Coast: grey-green stone, sand, the sea
  const PALE = !!def.pale || PALELAND.has(def.theme);                           // beyond the gate: bone-white stone, grey ash, ghostly pools
  let STONE = SAND ? hex(0xa88c62) : SWAMP ? hex(0x5e6656) : STONE_G, STONE_DARK = SAND ? hex(0x7c6446) : SWAMP ? hex(0x3e4438) : STONE_DARK_G, STONE_PALE = SAND ? hex(0xcdb489) : SWAMP ? hex(0x7e8672) : STONE_PALE_G;
  let ROCK = SAND ? hex(0xa0764e) : SWAMP ? hex(0x4e5444) : ROCK_G, ROCK_DARK = SAND ? hex(0x74523a) : SWAMP ? hex(0x343a2e) : ROCK_DARK_G, MOSS = SAND ? hex(0xb89466) : SWAMP ? hex(0x4a5a2a) : MOSS_G;
  let DIRT = SAND ? hex(0x8e6e46) : SWAMP ? hex(0x4a3e2a) : DIRT_G, DIRT_DARK = SAND ? hex(0x6e5236) : SWAMP ? hex(0x34291c) : DIRT_DARK_G;
  if (ICE) { STONE = hex(0x8a96a6); STONE_DARK = hex(0x5a6474); STONE_PALE = hex(0xc8d4e0); ROCK = hex(0x7a8494); ROCK_DARK = hex(0x4e5664); MOSS = hex(0xe4ecf4); DIRT = hex(0x8a8478); DIRT_DARK = hex(0x6a6458); }
  if (EMBER) { STONE = hex(0x4e4846); STONE_DARK = hex(0x302c2a); STONE_PALE = hex(0x7a706a); ROCK = hex(0x3e3836); ROCK_DARK = hex(0x221e1e); MOSS = hex(0x5a5048); DIRT = hex(0x4a3a30); DIRT_DARK = hex(0x2e241e); }
  if (SEA) { STONE = hex(0x6e7a78); STONE_DARK = hex(0x4a5654); STONE_PALE = hex(0x9aa8a4); ROCK = hex(0x5e6a68); ROCK_DARK = hex(0x3a4442); MOSS = hex(0x3e5a3a); DIRT = hex(0x9a8a6a); DIRT_DARK = hex(0x7a6a4e); }
  if (PALE) { STONE = hex(0xa8a498); STONE_DARK = hex(0x6e6a62); STONE_PALE = hex(0xd0ccc0); ROCK = hex(0x8e8a82); ROCK_DARK = hex(0x5a5650); MOSS = hex(0xb8b4ac); DIRT = hex(0x6a6660); DIRT_DARK = hex(0x4a4642); }
  const GHOST_A = hex(0x5a6a7a), GHOST_B = hex(0x8a9aae);
  const LAVA_A = hex(0xff5a10), LAVA_B = hex(0xffb030), ASH_A = hex(0x4a4848), ASH_B = hex(0x66605c);
  const SEA_A = hex(0x1e4a5a), SEA_B = hex(0x2e6a78), BEACH_A = hex(0xbcaa82), BEACH_B = hex(0xd4c296);
  const SNOW_A = hex(0xd0dae6), SNOW_B = hex(0xe8eef6), ICEC = hex(0x9ac8e8);
  const MUD_A = hex(0x3a3a24), MUD_B = hex(0x4a4a2c), BOG = hex(0x141c16), WILLOW = hex(0x4a5a2c), WILLOW_D = hex(0x34401e);
  // (the desert's night: a warm dusk light, the moon low and amber)
  const inside = def.kind === 'interior';
  const S = makeScene(W, H, 8, PALE ? (under ? { ambient: [96 / 255, 90 / 255, 108 / 255], moon: [0, 0, 0] } : { ambient: [66 / 255, 62 / 255, 80 / 255], moon: [176 / 255, 168 / 255, 200 / 255] }) : EMBER && !inside ? (under ? { ambient: [104 / 255, 82 / 255, 74 / 255], moon: [0, 0, 0] } : { ambient: [70 / 255, 58 / 255, 58 / 255], moon: [170 / 255, 126 / 255, 104 / 255] })
    : SEA && !inside ? (under ? { ambient: [82 / 255, 100 / 255, 106 / 255], moon: [0, 0, 0] } : { ambient: [56 / 255, 70 / 255, 88 / 255], moon: [130 / 255, 160 / 255, 192 / 255] }) : ICE && !inside && !under ? { ambient: [70 / 255, 80 / 255, 100 / 255], moon: [150 / 255, 165 / 255, 200 / 255] } : ICE && under && !inside ? { ambient: [96 / 255, 108 / 255, 126 / 255], moon: [0, 0, 0] } : def.realm ? { ambient: [0.46, 0.44, 0.48], moon: [0.32, 0.29, 0.22] } : SWAMP && !inside ? (under ? { ambient: [80 / 255, 92 / 255, 74 / 255], moon: [0, 0, 0] } : { ambient: [48 / 255, 60 / 255, 50 / 255], moon: [100 / 255, 128 / 255, 108 / 255] }) : inside ? { ambient: SAND ? [118 / 255, 96 / 255, 74 / 255] : [104 / 255, 88 / 255, 76 / 255], moon: [0, 0, 0] } : under ? { ambient: SAND ? [110 / 255, 92 / 255, 72 / 255] : [96 / 255, 86 / 255, 80 / 255], moon: [0, 0, 0] }
    : SAND ? { ambient: [74 / 255, 58 / 255, 54 / 255], moon: [175 / 255, 140 / 255, 108 / 255] } : {});
  const { box, prism, poly, card, chunkAt, state, lights } = S;
  const grid = new Uint8Array(W * H);                  // 0 open; 1 blocked but low (one sees over it); 2 blocked and tall (sight stops)
  const block = (cx, cz, v = 2) => { if (cx >= 0 && cz >= 0 && cx < W && cz < H) grid[cz * W + cx] = v; };
  const blocked = (cx, cz) => cx < 0 || cz < 0 || cx >= W || cz >= H || grid[cz * W + cx] !== 0;
  const wx = cx => cx - W / 2, wz = cz => cz - H / 2;
  const cxOf = x => Math.floor(x + W / 2), czOf = z => Math.floor(z + H / 2);
  const out = { gates: [], spawns: [], props: [], doors: [], spots: [] };   // props: { type: 0 door, 1 chest, 2 locked chest, 3 crate, 4 barrel, cx, cz, axis }
  const MAT = m => { state.mat = m; };
  function fire(x, y, z, big = 1) {
    state.emit = true;
    prism(x, y, z, 0.28 * big, 0.0, 0.5 * big, 5, FIRE, { ao: 1.5, cap: false });
    prism(x + 0.05, y, z - 0.03, 0.16 * big, 0.0, 0.75 * big, 4, hex(0xffe080), { ao: 1.3, cap: false });
    state.emit = false;
    lights.push([x, y + 0.6, z]);
  }
  function brazier(x, z) { MAT('plain'); prism(x, 0, z, 0.28, 0.2, 0.25, 6, STONE_DARK); prism(x, 0.25, z, 0.09, 0.09, 0.7, 6, IRON); prism(x, 0.95, z, 0.17, 0.36, 0.2, 8, IRON, { ao: 1.4 }); fire(x, 1.13, z); }

  const taken = new Set();
  const free1 = (cx, cz) => !blocked(cx, cz) && !taken.has(cz * W + cx);
  function prop(type, cx, cz, axis = 0) { out.props.push({ type, cx, cz, axis }); taken.add(cz * W + cx); if (type === 0) taken.add(axis ? (cz + 1) * W + cx : cz * W + cx + 1); }
  function chestAt(cx, cz) { prop(rnd() < 0.25 ? 2 : 1, cx, cz); }
  function cluster(cx, cz) { for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (rnd() < 0.7 && free1(cx + dx, cz + dz)) prop(rnd() < 0.5 ? 3 : 4, cx + dx, cz + dz); }
  if (inside) interior(); else if (!under) outdoor(); else dungeon();
  for (const q of out.props) { block(q.cx, q.cz, q.type === 0 ? 2 : 1); if (q.type === 0) block(q.cx + (q.axis ? 0 : 1), q.cz + (q.axis ? 1 : 0)); }   // (closed doors stop sight; chests, crates and barrels do not)
  const propCell = new Set(out.props.flatMap(q => q.type === 0 ? [q.cz * W + q.cx, (q.cz + (q.axis ? 1 : 0)) * W + q.cx + (q.axis ? 0 : 1)] : [q.cz * W + q.cx]));
  out.spawns = out.spawns.filter(([x, z]) => !propCell.has(czOf(z) * W + cxOf(x)));

  // ---------------------------------------------------------------- a house's inside
  // One room, the rest of the map solid black. The north and west walls stand tall (the camera looks north-north-west),
  // the south and east ones are low, so the room is seen into; the door is in the middle of the south wall.
  function interior() {
    const x0 = 2, z0 = 2, x1 = W - 3, z1 = H - 3, st = { mshop: 'shop', mherbs: 'scrolls', mtavern: 'tavern', rshop: 'shop', rherbs: 'scrolls', rtavern: 'tavern', fshop: 'shop', fherbs: 'scrolls', ftavern: 'tavern', hshop: 'shop', hherbs: 'scrolls', htavern: 'tavern' }[def.style] || def.style;
    for (let cz = 0; cz < H; cz++) for (let cx = 0; cx < W; cx++) if (cx < x0 || cx > x1 || cz < z0 || cz > z1) block(cx, cz);
    const dc = Math.floor(W / 2);                                                          // the door: cells dc-1 and dc
    for (const cx of [dc - 1, dc]) for (let cz = z1 + 1; cz < H; cz++) grid[cz * W + cx] = 0;
    const WALL = SAND ? ADOBE : hex(0x8a7a62), TIMBER = hex(0x3e2c1e), WOODF = SAND ? hex(0x9a7a52) : hex(0x6a4a30);
    // the floor: boards (sandstone flags in the desert)
    for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) {
      const x = wx(cx), z = wz(cz), q = [[x, 0, z], [x, 0, z + 1], [x + 1, 0, z + 1], [x + 1, 0, z]];
      MAT(SAND ? 'cobble' : 'planks');
      poly(chunkAt(x + 0.5, z + 0.5), q, q.map(([px, , pz]) => mul(WOODF, 0.82 + vnoise(px * 1.7, pz * 0.6) * 0.3)), [0, 1, 0], true);
    }
    for (const cx of [dc - 1, dc]) { const x = wx(cx), z = wz(z1 + 1), q = [[x, 0, z], [x, 0, z + 1], [x + 1, 0, z + 1], [x + 1, 0, z]]; MAT(SAND ? 'cobble' : 'planks'); poly(chunkAt(x + 0.5, z + 0.5), q, mul(WOODF, 0.7), [0, 1, 0], true); }
    // the walls
    MAT('plaster');
    const xa = wx(x0), xb = wx(x1 + 1), za = wz(z0), zb = wz(z1 + 1);
    box((xa + xb) / 2, 0, za - 0.3, xb - xa + 1.2, 3.2, 0.6, WALL, { top: mul(WALL, 0.5) });                       // north, tall
    box(xa - 0.3, 0, (za + zb) / 2, 0.6, 3.2, zb - za, WALL, { top: mul(WALL, 0.5) });                                  // west, tall
    box(xb + 0.3, 0, (za + zb) / 2, 0.6, 0.7, zb - za + 1.2, mul(WALL, 0.9), { top: TIMBER });                          // east, low
    const dl = wx(dc - 1), dr = wx(dc + 1);
    box((xa - 0.6 + dl) / 2, 0, zb + 0.3, dl - xa + 0.6, 0.7, 0.6, mul(WALL, 0.9), { top: TIMBER });                    // south, low, the door between
    box((dr + xb + 0.6) / 2, 0, zb + 0.3, xb + 0.6 - dr, 0.7, 0.6, mul(WALL, 0.9), { top: TIMBER });
    MAT('planks');
    for (let x = xa + 1.5; x < xb - 0.5; x += 3) box(x, 0, za - 0.02, 0.28, 3.2, 0.2, TIMBER);                         // the timbers of the tall walls
    for (let z = za + 1.5; z < zb - 0.5; z += 3) box(xa - 0.02, 0, z, 0.2, 3.2, 0.28, TIMBER);
    box((xa + xb) / 2, 2.9, za + 0.05, xb - xa, 0.22, 0.2, TIMBER); box(xa + 0.05, 2.9, (za + zb) / 2, 0.2, 0.22, zb - za, TIMBER);
    for (const x of [dl - 0.15, dr + 0.15]) box(x, 0, zb + 0.3, 0.3, 1.2, 0.7, TIMBER);                                // the door posts
    MAT('plain'); state.emit = true;                                                                                     // windows in the tall walls, the night outside
    for (let x = xa + 3; x < xb - 1.5; x += 4) poly(chunkAt(x, za), [[x - 0.4, 1.4, za + 0.01], [x + 0.4, 1.4, za + 0.01], [x + 0.4, 2.3, za + 0.01], [x - 0.4, 2.3, za + 0.01]], hex(0x1a2234), [0, 0, 1]);
    state.emit = false;
    const C = (cx, cz) => [wx(cx) + 0.5, wz(cz) + 0.5];
    const solid = (cxa, cza, cxb, czb, v = 1) => { for (let cz = cza; cz <= czb; cz++) for (let cx = cxa; cx <= cxb; cx++) block(cx, cz, v); };
    const candle = (x, y, z) => { MAT('plain'); prism(x, y, z, 0.05, 0.05, 0.22, 5, hex(0xe8dcc0)); fire(x, y + 0.22, z, 0.18); };
    const shelf = (cxa, cxb, goods) => {                                                  // against the north wall
      solid(cxa, z0, cxb, z0, 2);
      const xs = wx(cxa), xe = wx(cxb + 1), z = wz(z0) + 0.32;
      MAT('planks'); box((xs + xe) / 2, 0, z, xe - xs, 2.4, 0.6, mul(TIMBER, 1.2));
      for (let y = 0.5; y < 2.3; y += 0.6) { box((xs + xe) / 2, y, z + 0.05, xe - xs - 0.1, 0.06, 0.55, mul(WOODF, 1.1)); MAT('plain'); for (let x = xs + 0.25; x < xe - 0.2; x += 0.32) if (rnd() < 0.8) box(x, y + 0.06, z + 0.1, 0.22, 0.18 + rnd() * 0.22, 0.3, goods[Math.floor(rnd() * goods.length)]); MAT('planks'); }
    };
    const table = (cx, cz) => { solid(cx, cz, cx + 1, cz); const [x, z] = C(cx, cz); MAT('planks'); box(x + 0.5, 0.72, z, 1.8, 0.08, 0.9, WOODF); for (const [ox, oz] of [[-0.75, -0.35], [1.75, -0.35], [-0.75, 0.35], [1.75, 0.35]]) box(x + ox, 0, z + oz, 0.1, 0.72, 0.1, TIMBER); for (const ox of [-0.2, 1.2]) { box(x + ox, 0, z + 0.8, 0.35, 0.45, 0.35, TIMBER); box(x + ox, 0, z - 0.8, 0.35, 0.45, 0.35, TIMBER); } candle(x + 0.5, 0.8, z); };
    const barrel = (cx, cz) => { block(cx, cz); const [x, z] = C(cx, cz); MAT('planks'); prism(x, 0, z, 0.38, 0.33, 0.95, 8, mul(WOODF, 0.9), { ao: 0.7 }); };
    const crate = (cx, cz) => { block(cx, cz); const [x, z] = C(cx, cz); MAT('planks'); box(x, 0, z, 0.8, 0.8, 0.8, mul(WOODF, 0.95), { ry: rnd() * 0.5 }); };
    const rug = (x, z, w, h, c) => { MAT('plain'); box(x, 0, z, w, 0.02, h, c); box(x, 0.01, z, w - 0.4, 0.02, h - 0.4, mul(c, 1.3)); };
    const hearth = (cx) => { solid(cx - 1, z0, cx + 1, z0, 2); const x = wx(cx) + 0.5, z = wz(z0) + 0.35; MAT('stonewall'); box(x, 0, z, 2.4, 1.3, 0.8, STONE_DARK, { top: STONE }); box(x, 1.3, z - 0.1, 1.8, 1.9, 0.6, STONE); MAT('plain'); state.emit = true; box(x, 0.05, z + 0.2, 1.3, 0.8, 0.3, hex(0x140a06)); state.emit = false; fire(x, 0.1, z + 0.25, 0.8); };
    const lamp = (x, z) => { MAT('plain'); box(x, 2.6, z, 0.05, 0.5, 0.05, IRON); box(x, 2.3, z, 0.3, 0.3, 0.3, IRON); fire(x, 2.25, z, 0.3); };
    const GOODS = [hex(0x8a4a2a), hex(0x4a6a3a), hex(0xb08a4a), hex(0x6a3a5a), hex(0x8a8a8a), hex(0x3a4a7a)];
    const mid = Math.floor((x0 + x1) / 2);
    if (st === 'shop' || st === 'bazaar') {
      // goods on shelves behind, a counter across the room, the keeper between them
      shelf(x0 + 1, x1 - 1, SAND ? [hex(0xb06a2a), hex(0xd8b048), hex(0x8a2a22), hex(0x2a3a6a)] : GOODS);
      const cz = z0 + 3;
      solid(x0 + 2, cz, x1 - 2, cz);
      MAT('planks'); box((wx(x0 + 2) + wx(x1 - 1)) / 2, 0, wz(cz) + 0.5, wx(x1 - 1) - wx(x0 + 2), 1.0, 0.8, mul(WOODF, 0.85), { top: mul(WOODF, 1.15) });
      MAT('plain'); for (let x = wx(x0 + 2) + 0.4; x < wx(x1 - 1) - 0.3; x += 0.9) if (rnd() < 0.6) box(x, 1.0, wz(cz) + 0.5, 0.3, 0.2, 0.3, GOODS[Math.floor(rnd() * GOODS.length)]);
      if (st === 'bazaar') { for (const [x, c] of [[wx(x0) + 1.2, CLOTHS[0]], [wx(x1) - 0.2, CLOTHS[1]]]) { MAT('plain'); box(x, 0, wz(z0) + 2, 0.08, 2.8, 2.0, c); } rug(wx(mid) + 0.5, wz(z1) - 1.5, 4.5, 2.6, CLOTHS[2]); for (let k = 0; k < 5; k++) { const cx = x0 + 1 + k * 2, cz2 = z1 - (k % 2); if (k !== 2 && cx < dc - 2 || cx > dc + 1) { block(cx, cz2); const [x, z] = C(cx, cz2); MAT('plain'); prism(x, 0, z, 0.32, 0.2, 0.7, 7, mix(hex(0xa0603a), hex(0xc08a4a), rnd())); } } }
      else { barrel(x0, z1); barrel(x0 + 1, z1); crate(x1, z1); crate(x1, z1 - 1); rug(wx(mid) + 0.5, wz(cz + 3) + 0.5, 4, 2.4, hex(0x6a2a22)); }
      lamp(wx(mid) + 0.5, wz(z0 + 2)); lamp(wx(mid) + 0.5, wz(z1 - 1));
      out.spots.push(C(mid, z0 + 2), C(x0 + 2, z1 - 2));
    } else if (st === 'chapel' || st === 'scrolls') {
      // shelves of books (jars and scroll racks), a reading desk, candles, benches
      shelf(x0, x0 + 3, SAND ? [hex(0xd8c8a0), hex(0xb89a6a), hex(0x8a6a4a)] : [hex(0x5a2a1a), hex(0x2a3a5a), hex(0x4a4a2a), hex(0x6a2a3a)]);
      shelf(x1 - 3, x1, SAND ? [hex(0xd8c8a0), hex(0xa0603a)] : [hex(0x5a2a1a), hex(0x2a3a5a), hex(0x6a5a2a)]);
      const dx = mid, dz = z0 + 2;
      solid(dx - 1, dz, dx + 1, dz);
      MAT('planks'); box(wx(dx) + 0.5, 0, wz(dz) + 0.5, 2.6, 0.85, 0.9, mul(WOODF, 0.8), { top: mul(WOODF, 1.1) });
      MAT('plain'); box(wx(dx) + 0.1, 0.85, wz(dz) + 0.5, 0.7, 0.06, 0.5, hex(0xe8dcc0)); candle(wx(dx) + 1.2, 0.85, wz(dz) + 0.4); candle(wx(dx) - 0.6, 0.85, wz(dz) + 0.3);
      if (st === 'chapel') {
        for (const cz of [z1 - 3, z1 - 1]) for (const [a, b] of [[x0 + 1, dc - 3], [dc + 2, x1 - 1]]) { solid(a, cz, b, cz); MAT('planks'); box((wx(a) + wx(b + 1)) / 2, 0, wz(cz) + 0.5, wx(b + 1) - wx(a) - 0.2, 0.5, 0.45, TIMBER); }
        for (const cx of [x0, x1]) { block(cx, z0 + 4); const [x, z] = C(cx, z0 + 4); MAT('stonewall'); prism(x, 0, z, 0.2, 0.16, 1.2, 6, STONE); candle(x, 1.2, z); }
        lamp(wx(mid) + 0.5, wz(z0 + 5));
      } else {
        rug(wx(mid) + 0.5, wz(z1) - 2, 4, 2.6, CLOTHS[3]);
        for (const [cx, cz] of [[x0, z1], [x0 + 1, z1], [x1, z1 - 1], [x1, z1]]) { block(cx, cz); const [x, z] = C(cx, cz); MAT('plain'); prism(x, 0, z, 0.3, 0.18, 0.8, 7, mix(hex(0xa0603a), hex(0xc8a474), rnd())); }
        brazier(wx(x0 + 1) + 0.5, wz(z0 + 4) + 0.5); block(x0 + 1, z0 + 4);
      }
      out.spots.push(C(dx, dz + 1), C(x1 - 1, z1 - 2));
    } else {
      // the tavern (the cistern house): a hearth (a pool), the bar down one side, tables
      if (st === 'cistern') {
        const pcx = mid, pcz = Math.floor((z0 + z1) / 2) + 1;
        solid(pcx - 1, pcz - 1, pcx + 1, pcz + 1);
        const [px, pz] = C(pcx, pcz);
        MAT('stonewall'); prism(px, 0, pz, 1.7, 1.7, 0.55, 10, STONE); MAT('plain'); prism(px, 0.56, pz, 1.4, 1.4, 0.02, 10, hex(0x2a4a5a));
        brazier(wx(x0) + 0.5, wz(z0) + 0.5); block(x0, z0); brazier(wx(x1) + 0.5, wz(z0) + 0.5); block(x1, z0);
      } else hearth(mid);
      const bx = x1 - 2;
      solid(bx, z0 + 1, bx, z0 + 5);
      MAT('planks'); box(wx(bx) + 0.5, 0, (wz(z0 + 1) + wz(z0 + 6)) / 2, 0.8, 1.05, 5, mul(WOODF, 0.85), { top: mul(WOODF, 1.15) });
      for (let k = 0; k < 4; k++) barrel(x1, z0 + k);
      table(x0 + 1, z1 - 2); table(x0 + 1, z0 + 3);
      if (st !== 'cistern') table(mid + 1, z1 - 2);
      lamp(wx(mid) + 0.5, wz(z0 + 3)); if (st === 'cistern') lamp(wx(x0 + 2), wz(z1 - 1));
      out.spots.push(C(x1 - 1, z0 + 3), C(x0 + 3, z1 - 1));
    }
    out.exit = { box: [dl, zb + 0.25, dr, zb + 3] };                                   // (walking out through the door)
    out.start = [wx(dc), zb - 0.6];
  }

  // ---------------------------------------------------------------- outdoor
  function outdoor() {
    const MID = Math.floor(H / 2), GATE = [MID - 2, MID - 1, MID, MID + 1];
    const theme = def.theme;
    // the road: from the east gate to the west one (or to the entrance, in the last place), winding
    const road = new Uint8Array(W * H);
    const isRoad = (cx, cz) => cx >= 0 && cz >= 0 && cx < W && cz < H && road[cz * W + cx] === 1;
    const paint = (cx, cz, r = 1) => { for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { const x = cx + dx, z = cz + dz; if (x >= 0 && z >= 0 && x < W && z < H) road[z * W + x] = 1; } };
    // a winding road between two cells: along its longer way, wandering sideways
    function walk(x0, z0, x1, z1) {
      const alongX = Math.abs(x1 - x0) >= Math.abs(z1 - z0), len = alongX ? Math.abs(x1 - x0) : Math.abs(z1 - z0);
      const pts = [[x0, z0]]; const n = Math.max(2, Math.round(len / 12));
      for (let i = 1; i < n; i++) {
        const j = (rnd() - 0.5) * 14;
        pts.push(alongX ? [x0 + (x1 - x0) * i / n, Math.max(6, Math.min(H - 7, z0 + (z1 - z0) * i / n + j))] : [Math.max(6, Math.min(W - 7, x0 + (x1 - x0) * i / n + j)), z0 + (z1 - z0) * i / n]);
      }
      pts.push([x1, z1]);
      for (let i = 0; i + 1 < pts.length; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], st = Math.ceil(Math.hypot(bx - ax, bz - az) * 2); for (let k = 0; k <= st; k++) paint(Math.round(ax + (bx - ax) * k / st), Math.round(az + (bz - az) * k / st)); }
    }
    const MIDX = Math.floor(W / 2), GX = [MIDX - 2, MIDX - 1, MIDX, MIDX + 1];
    function obelisk(x, z, h) {                                                             // a needle of sandstone, its tip gilt
      MAT('stonewall'); box(x, 0, z, 1.2, 0.4, 1.2, STONE_DARK);
      prism(x, 0.4, z, 0.5, 0.32, h, 4, mix(STONE, STONE_PALE, 0.5)); MAT('plain'); prism(x, 0.4 + h, z, 0.32, 0, 0.55, 4, GOLD);
    }
    const ex_ = def.exits;
    const sideCell = { east: [W - 1, MID], west: [0, MID], north: [MIDX, 0], south: [MIDX, H - 1] };
    // the dungeon's entrance: north of the middle, off to the side the exits leave free
    const ex = Math.round(W * (ex_.north ? 0.68 : 0.3 + rnd() * 0.15)), ez = Math.round(H * 0.22 + rnd() * 4);
    // the roads: every gate to a crossing near the middle, and a path to the entrance
    const hub = [Math.round(W * (0.45 + rnd() * 0.1)), Math.round(H * (0.5 + (rnd() - 0.5) * 0.15))];
    for (const side of Object.keys(ex_)) walk(...sideCell[side], ...hub);
    if (def.entrance) walk(...hub, ex, ez + 4);
    if (def.realm) for (let k = 0; k < 5; k++) { const a = k / 5 * 6.283 + rnd(); walk(...hub, Math.round(W / 2 + Math.cos(a) * W * 0.36), Math.round(H / 2 + Math.sin(a) * H * 0.36)); }
    // the border: trees, cliffs or ruined walls all round, open at the gates
    for (let i = 0; i < W; i++) {
      if (!ex_.north || !GX.includes(i)) { block(i, 0); block(i, 1); }
      if (!ex_.south || !GX.includes(i)) { block(i, H - 1); block(i, H - 2); }
    }
    for (let i = 0; i < H; i++) {
      if (!ex_.east || !GATE.includes(i)) { block(W - 1, i); block(W - 2, i); }
      if (!ex_.west || !GATE.includes(i)) { block(0, i); block(1, i); }
    }
    // ---- the entrance
    const exX = wx(ex) + 0.5, exZ = wz(ez) + 0.5;
    if (def.entrance) {
    for (let dz = -3; dz <= 0; dz++) for (let dx = -3; dx <= 3; dx++) block(ex + dx, ez + dz);     // the rock / building behind
    if (def.mouth === 'cave' || def.mouth === 'mountain') {
      MAT('rock');
      const big = def.mouth === 'mountain' ? 1.6 : 1;
      for (let k = 0; k < 9; k++) { const a = (k / 8) * Math.PI, r = 2.4 + rnd() * 0.8; const px = exX + Math.cos(a) * r, pz = exZ - 1.4 - Math.sin(a) * r * 0.7; box(px, 0, pz, 1.8 + rnd(), (2.2 + rnd() * 1.6) * big, 1.8 + rnd(), mix(ROCK_DARK, ROCK, rnd()), { ry: rnd() * 3, top: mix(ROCK, MOSS, 0.3) }); }
      box(exX, 0, exZ - 2.2, 4.4, 3.4 * big, 2.6, ROCK_DARK, { top: MOSS });
      MAT('plain'); state.emit = true;                                                   // the dark mouth
      poly(chunkAt(exX, exZ - 0.85), [[exX - 1.1, 0.02, exZ - 0.85], [exX + 1.1, 0.02, exZ - 0.85], [exX + 0.8, 2.0, exZ - 0.85], [exX - 0.8, 2.0, exZ - 0.85]], BLACK, [0, 0, 1]);
      state.emit = false;
      brazier(exX - 2.0, exZ + 1.2); brazier(exX + 2.0, exZ + 1.2);
    } else {                                                                              // stairs down in a ruined chapel
      MAT('stonewall');
      for (const [x0, z0, x1, z1] of [[-3.5, -3.5, 3.5, -3.5], [-3.5, -3.5, -3.5, 1], [3.5, -3.5, 3.5, 1]]) {
        const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 1.2);
        for (let i = 0; i <= n; i++) { const px = exX + x0 + (x1 - x0) * i / n, pz = exZ - 1 + z0 + (z1 - z0) * i / n; box(px, 0, pz, 1.25, 1.2 + rnd() * 2.2, 0.7, mix(STONE_DARK, STONE, rnd()), { top: MOSS }); }
      }
      MAT('plain'); state.emit = true;
      poly(chunkAt(exX, exZ), [[exX - 1.0, 0.03, exZ - 1.6], [exX + 1.0, 0.03, exZ - 1.6], [exX + 1.0, 0.03, exZ - 0.2], [exX - 1.0, 0.03, exZ - 0.2]], BLACK, [0, 1, 0]);
      state.emit = false;
      MAT('stonewall'); for (let k = 0; k < 3; k++) box(exX, 0, exZ - 0.2 - k * 0.42, 2.0, 0.04, 0.4, mul(STONE, 0.8 - k * 0.2));
      brazier(exX - 2.4, exZ + 1.0); brazier(exX + 2.4, exZ + 1.0);
      for (let dx = -1; dx <= 1; dx++) grid[(ez) * W + ex + dx] = 0;                     // (the stairwell itself is walkable)
    }
    out.entrance = { box: [exX - 1.1, exZ - 0.6, exX + 1.1, exZ + 0.5], arrive: [exX, exZ + 2.2], to: def.entrance };
    if (def.mouth === 'stairs') out.entrance.box = [exX - 1.0, exZ - 1.6, exX + 1.0, exZ - 0.3];
    for (let dz = 1; dz <= 3; dz++) for (let dx = -2; dx <= 2; dx++) paint(ex + dx, ez + dz, 0);      // clear ground before it
    if (def.mouth === 'pyramid') {                                                          // the Great Pyramid behind it, stepped
      MAT('stonewall');
      for (let k = 0; k < 7; k++) box(exX, k * 0.9, exZ - 8.5, 16 - k * 2.2, 0.9, 11 - k * 1.5, mix(STONE, STONE_PALE, k / 7), { top: STONE_PALE });
      MAT('plain'); box(exX, 6.3, exZ - 8.5, 0.9, 0.7, 0.9, GOLD);                          // its capstone, gilded
      for (let dz = -14; dz <= -3; dz++) for (let dx = -8; dx <= 8; dx++) block(ex + dx, ez + dz);
    }
    if (def.mouth === 'obelisk') { obelisk(exX - 3.3, exZ - 0.4, 6.5); obelisk(exX + 3.3, exZ - 0.4, 6.5); block(ex - 3, ez); block(ex + 3, ez); }
    }
    // ---- the gates (boxes past the edge) and where one arrives
    out.sides = {
      east: { box: [W / 2 - 0.9, wz(GATE[0]), W / 2 + 2, wz(GATE[3] + 1)], arrive: [W / 2 - 2.2, wz(MID)] },
      west: { box: [-W / 2 - 2, wz(GATE[0]), -W / 2 + 0.9, wz(GATE[3] + 1)], arrive: [-W / 2 + 2.2, wz(MID)] },
      north: { box: [wx(GX[0]), -H / 2 - 2, wx(GX[3] + 1), -H / 2 + 0.9], arrive: [wx(MIDX), -H / 2 + 2.2] },
      south: { box: [wx(GX[0]), H / 2 - 0.9, wx(GX[3] + 1), H / 2 + 2], arrive: [wx(MIDX), H / 2 - 2.2] },
    };
    const nearGate = (cx, cz) => (ex_.east && cx > W - 8 && Math.abs(cz - MID) < 5) || (ex_.west && cx < 8 && Math.abs(cz - MID) < 5) || (ex_.north && cz < 8 && Math.abs(cx - MIDX) < 5) || (ex_.south && cz > H - 8 && Math.abs(cx - MIDX) < 5);
    const keepClear = (cx, cz) => isRoad(cx, cz) || nearGate(cx, cz) || (def.entrance && Math.abs(cx - ex) < 6 && cz > ez - 4 && cz < ez + 6) || (def.town && Math.hypot(cx - hub[0], (cz - hub[1]) * 1.2) < 8);
    // ---- the town (Sunscar Post): a well on the square, houses of mud brick, market stalls, palms, lamps by the doors
    function town() {
      const square = (cx, cz) => Math.hypot(cx - hub[0], (cz - hub[1]) * 1.2) < 8;
      const wcx = hub[0], wcz = hub[1] - 3, wX = wx(wcx) + 0.5, wZ = wz(wcz) + 0.5;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) block(wcx + dx, wcz + dz, 1);
      if (theme === 'palecamp') {                          // no bell here: a great fire in a ring of stones, the six clappers on stakes round it
        MAT('stonewall'); for (let k = 0; k < 10; k++) { const a = k / 10 * 6.283; box(wX + Math.cos(a) * 1.2, 0, wZ + Math.sin(a) * 1.2, 0.45, 0.4, 0.45, STONE_DARK, { ry: a, top: STONE }); }
        fire(wX, 0.1, wZ, 1.8);
        MAT('plain'); for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283 + 0.3; box(wX + Math.cos(a) * 2.4, 0, wZ + Math.sin(a) * 2.4, 0.1, 1.6, 0.1, hex(0x4a3a2a)); prism(wX + Math.cos(a) * 2.4, 1.2, wZ + Math.sin(a) * 2.4, 0.06, 0.12, 0.5, 6, hex(0x8a6a34)); }   // (the clappers, bronze)
      } else if (theme === 'ashtown' || theme === 'harbor') {     // the Iron Bell (black, cast here), the Tide Bell (green with the sea): stone frames
        const P_ = theme === 'ashtown' ? STONE_DARK : hex(0x6a7672), B_ = theme === 'ashtown' ? hex(0x2a2826) : hex(0x4a8a72);
        MAT('stonewall'); for (const s of [-1, 1]) box(wX + s * 1.25, 0, wZ, 0.42, 3.3, 0.42, P_, { top: STONE_PALE }); box(wX, 3.1, wZ, 3.0, 0.32, 0.46, P_, { top: STONE_PALE });
        MAT('plain'); prism(wX, 1.5, wZ, 0.75, 0.38, 1.3, 10, B_); prism(wX, 2.8, wZ, 0.38, 0.2, 0.12, 10, mul(B_, 0.85));
        MAT('planks'); box(wX, 2.92, wZ, 0.34, 0.18, 0.8, hex(0x3a2a1c)); MAT('plain'); for (const s of [-1, 1]) box(wX, 2.62, wZ + s * 0.14, 0.52, 0.32, 0.04, hex(0x2c2a2e));   // (its headstock, bolted under the beam; the straps)
        if (theme === 'ashtown') { MAT('stonewall'); box(wX + 3.2, 0, wZ, 1.6, 0.9, 1.2, STONE_DARK, { top: STONE }); fire(wX + 3.2, 0.9, wZ, 0.9); }   // the open forge beside it
        else { MAT('plain'); for (let k = 0; k < 6; k++) { const a = k * 1.1; prism(wX + Math.cos(a) * 0.62, 1.15, wZ + Math.sin(a) * 0.62, 0.05, 0.02, 0.4, 4, hex(0x2e5a2e)); } }   // (weed hanging from its lip)
      } else if (theme === 'rimetown') {                   // the Ice Bell under its frame, frosted, icicles at its lip
        MAT('planks'); for (const s of [-1, 1]) box(wX + s * 1.2, 0, wZ, 0.24, 3.3, 0.24, hex(0x3a2a1c), { top: SNOW_B }); box(wX, 3.1, wZ, 2.9, 0.24, 0.34, hex(0x4a3424), { top: SNOW_B });
        MAT('plain'); prism(wX, 1.5, wZ, 0.75, 0.38, 1.3, 10, mix(hex(0x6a7a8a), ICEC, 0.45)); prism(wX, 2.8, wZ, 0.38, 0.2, 0.12, 10, mix(hex(0x5a6a7a), ICEC, 0.45));
        MAT('planks'); box(wX, 2.92, wZ, 0.34, 0.18, 0.8, hex(0x3a2a1c)); MAT('plain'); for (const s of [-1, 1]) box(wX, 2.62, wZ + s * 0.14, 0.52, 0.32, 0.04, hex(0x2c2a2e));   // (its headstock, bolted under the beam; the straps)
        for (let k = 0; k < 7; k++) { const a = k * 0.9, r = 0.6; prism(wX + Math.cos(a) * r, 1.5 - 0.35 - k % 3 * 0.12, wZ + Math.sin(a) * r, 0.01, 0.06, 0.35 + k % 3 * 0.12, 4, hex(0xd8ecff)); }   // (icicles off its lip: frozen silent)
      } else if (theme === 'stilts') {                     // the Reed Bell, silent, under its frame
        MAT('planks'); for (const s of [-1, 1]) box(wX + s * 1.2, 0, wZ, 0.2, 3.2, 0.2, hex(0x4a3420)); box(wX, 3.1, wZ, 2.8, 0.2, 0.3, hex(0x5a4028));
        MAT('plain'); prism(wX, 1.5, wZ, 0.75, 0.38, 1.3, 10, hex(0x5a6a4a)); prism(wX, 2.8, wZ, 0.38, 0.2, 0.12, 10, hex(0x4a5a3a));
        MAT('planks'); box(wX, 2.92, wZ, 0.34, 0.18, 0.8, hex(0x3a2a1c)); MAT('plain'); for (const s of [-1, 1]) box(wX, 2.62, wZ + s * 0.14, 0.52, 0.32, 0.04, hex(0x2c2a2e));   // (its headstock, bolted under the beam; the straps)
      } else {
      MAT('stonewall'); prism(wX, 0, wZ, 1.2, 1.2, 0.85, 10, STONE);
      MAT('plain'); prism(wX, 0.86, wZ, 0.95, 0.95, 0.01, 10, hex(0x0a0c10));
      MAT('planks'); for (const s of [-1, 1]) box(wX + s * 1.05, 0, wZ, 0.14, 2.3, 0.14, hex(0x5a4028)); box(wX, 2.3, wZ, 2.6, 0.14, 0.9, hex(0x6a4a2e));
      }
      const houses = [];
      for (let t = 0; t < 900 && houses.length < 11; t++) {
        const w = 5 + Math.floor(rnd() * 4), h = 4 + Math.floor(rnd() * 3), x0 = 3 + Math.floor(rnd() * (W - w - 6)), z0 = 3 + Math.floor(rnd() * (H - h - 6));
        let ok = true;
        for (let cz = z0 - 1; cz <= z0 + h && ok; cz++) for (let cx = x0 - 1; cx <= x0 + w && ok; cx++) if (blocked(cx, cz) || isRoad(cx, cz) || square(cx, cz) || nearGate(cx, cz)) ok = false;
        if (!ok || houses.some(q => x0 < q.x0 + q.w + 2 && x0 + w + 2 > q.x0 && z0 < q.z0 + q.h + 2 && z0 + h + 2 > q.z0)) continue;
        houses.push({ x0, z0, w, h });
        for (let cz = z0; cz < z0 + h; cz++) for (let cx = x0; cx < x0 + w; cx++) block(cx, cz);
        const hx = wx(x0) + w / 2, hz = wz(z0) + h / 2, ht = 2.6 + rnd() * 1.3, c = theme === 'palecamp' ? mix(hex(0x8a8478), hex(0xa8a294), rnd()) : theme === 'ashtown' ? mix(hex(0x3a3432), hex(0x5a504a), rnd()) : theme === 'harbor' ? mix(hex(0x5a5a52), hex(0x7a7464), rnd()) : theme === 'rimetown' ? mix(hex(0x3a2a1c), hex(0x5a4430), rnd()) : theme === 'stilts' ? mix(hex(0x4a3824), hex(0x6a5034), 0.3 + rnd() * 0.5) : mix(ADOBE_D, ADOBE, 0.45 + rnd() * 0.45);
        if (theme === 'palecamp') {                        // a tent: grey canvas pitched over a ridge pole
          MAT('plain'); const m_ = chunkAt(hx, hz), y1 = 2.6 + Math.min(w, h) * 0.15;
          poly(m_, [[hx - w / 2, 0, hz - h / 2], [hx + w / 2, 0, hz - h / 2], [hx + w / 2, y1, hz], [hx - w / 2, y1, hz]], [mul(c, 0.8), mul(c, 0.8), c, c], [0, 1, -1]);
          poly(m_, [[hx - w / 2, 0, hz + h / 2], [hx + w / 2, 0, hz + h / 2], [hx + w / 2, y1, hz], [hx - w / 2, y1, hz]], [mul(c, 0.8), mul(c, 0.8), c, c], [0, 1, 1]);
          for (const sx of [-1, 1]) poly(m_, [[hx + sx * w / 2, 0, hz - h / 2], [hx + sx * w / 2, 0, hz + h / 2], [hx + sx * w / 2, y1, hz]], mul(c, 0.9), [sx, 0, 0]);
          MAT('planks'); box(hx, y1 - 0.05, hz, w + 0.3, 0.1, 0.1, hex(0x4a3a2a));
        } else if (theme === 'rimetown') {                 // a longhouse: dark timber, a steep roof under snow
          MAT('planks'); box(hx, 0, hz, w - 0.1, ht, h - 0.1, c, { top: mul(c, 0.8) });
          MAT('roof'); const m_ = chunkAt(hx, hz), rc = hex(0xe4ecf4), y0 = ht, y1 = ht + 1.8 + Math.min(w, h) * 0.35;
          poly(m_, [[hx - w / 2 - 0.4, y0, hz - h / 2 - 0.4], [hx + w / 2 + 0.4, y0, hz - h / 2 - 0.4], [hx + w / 2 + 0.4, y1, hz], [hx - w / 2 - 0.4, y1, hz]], [mul(rc, 0.85), mul(rc, 0.85), rc, rc], [0, 1, -1]);
          poly(m_, [[hx - w / 2 - 0.4, y0, hz + h / 2 + 0.4], [hx + w / 2 + 0.4, y0, hz + h / 2 + 0.4], [hx + w / 2 + 0.4, y1, hz], [hx - w / 2 - 0.4, y1, hz]], [mul(rc, 0.85), mul(rc, 0.85), rc, rc], [0, 1, 1]);
          MAT('planks'); for (const sx of [-1, 1]) poly(m_, [[hx + sx * w / 2, ht, hz - h / 2], [hx + sx * w / 2, ht, hz + h / 2], [hx + sx * w / 2, y1 - 0.1, hz]], c, [sx, 0, 0]);
        } else if (theme === 'stilts' || theme === 'harbor') {   // wood, on stilts over the water, a roof of reeds (the harbor's: slate)
          MAT('planks'); for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(hx + ox * (w / 2 - 0.3), 0, hz + oz * (h / 2 - 0.3), 0.3, 0.7, 0.3, mul(BARK, 0.8));
          box(hx, 0.6, hz, w - 0.1, ht - 0.6, h - 0.1, c, { top: mul(c, 0.8) });
          MAT('roof'); const m_ = chunkAt(hx, hz), rc = theme === 'harbor' ? hex(0x4a5258) : hex(0x6a6a3a), y0 = ht, y1 = ht + 1.2 + Math.min(w, h) * 0.2;
          poly(m_, [[hx - w / 2 - 0.3, y0, hz - h / 2 - 0.3], [hx + w / 2 + 0.3, y0, hz - h / 2 - 0.3], [hx + w / 2 + 0.3, y1, hz], [hx - w / 2 - 0.3, y1, hz]], [mul(rc, 0.8), mul(rc, 0.8), rc, rc], [0, 1, -1]);
          poly(m_, [[hx - w / 2 - 0.3, y0, hz + h / 2 + 0.3], [hx + w / 2 + 0.3, y0, hz + h / 2 + 0.3], [hx + w / 2 + 0.3, y1, hz], [hx - w / 2 - 0.3, y1, hz]], [mul(rc, 0.8), mul(rc, 0.8), rc, rc], [0, 1, 1]);
          MAT('planks'); for (const sx of [-1, 1]) poly(m_, [[hx + sx * w / 2, ht, hz - h / 2], [hx + sx * w / 2, ht, hz + h / 2], [hx + sx * w / 2, y1 - 0.1, hz]], c, [sx, 0, 0]);
        } else {
        MAT('plaster'); box(hx, 0, hz, w - 0.1, ht, h - 0.1, c, { top: mul(c, 0.8) });
        if (theme === 'ashtown') { const cx_ = hx + (w / 2 - 0.8) * (rnd() < 0.5 ? -1 : 1); box(cx_, ht, hz, 0.7, 1.4, 0.7, STONE_DARK); state.emit = true; box(cx_, ht + 1.4, hz, 0.5, 0.06, 0.5, hex(0xff7a30)); state.emit = false; }   // its chimney, embers in its mouth (no light of its own)
        for (const [ox, oz, sx, sz] of [[0, -h / 2 + 0.12, w - 0.1, 0.24], [0, h / 2 - 0.12, w - 0.1, 0.24], [-w / 2 + 0.12, 0, 0.24, h - 0.1], [w / 2 - 0.12, 0, 0.24, h - 0.1]]) box(hx + ox, ht, hz + oz, sx, 0.32, sz, mul(c, 1.05));   // the roof's low wall
        }
        const dX = hx + (rnd() - 0.5) * (w - 3), fz = hz + h / 2 + 0.01;
        out.doors.push({ x: dX, z: fz - 0.01, d: Math.hypot(wx(x0) + w / 2 - wx(hub[0]), wz(z0) + h / 2 - wz(hub[1])) });
        MAT('plain');
        poly(chunkAt(dX, fz), [[dX - 0.5, 0.02, fz], [dX + 0.5, 0.02, fz], [dX + 0.5, 1.75, fz], [dX - 0.5, 1.75, fz]], hex(0x0a0806), [0, 0, 1]);   // its door, dark
        for (const wxo of [-1.6, 1.6]) if (Math.abs(dX + wxo - hx) < w / 2 - 0.6) poly(chunkAt(dX + wxo, fz), [[dX + wxo - 0.25, 1.3, fz], [dX + wxo + 0.25, 1.3, fz], [dX + wxo + 0.25, 1.8, fz], [dX + wxo - 0.25, 1.8, fz]], hex(0x140c08), [0, 0, 1]);
        if (rnd() < 0.65) box(dX, 2.05, fz + 0.5, 2.0, 0.06, 1.0, CLOTHS[Math.floor(rnd() * CLOTHS.length)]);   // an awning over it
        fire(dX + 0.75, 1.55, fz + 0.15, 0.35);                                               // a lamp by the door
      }
      const stalls = [];
      for (let k = 0, made = 0; theme === 'post' && k < 80 && made < 4; k++) {   // market stalls round the square (Sunscar Post only: the others had no use)
        const a = rnd() * 6.283, cx = Math.round(hub[0] + Math.cos(a) * 6.5), cz = Math.round(hub[1] + Math.sin(a) * 5.4);
        if (blocked(cx, cz) || blocked(cx + 1, cz) || isRoad(cx, cz) || isRoad(cx + 1, cz)) continue;
        if (stalls.some(([sx, sz]) => Math.hypot(sx - cx, sz - cz) < 5)) continue;   // (room between them, and round the bell or the well)
        if (Math.hypot(cx + 0.5 - wcx, cz - wcz) < 4) continue;
        stalls.push([cx, cz]); block(cx, cz, 1); block(cx + 1, cz, 1); made++;
        const x = wx(cx) + 1, z = wz(cz) + 0.5, cl = CLOTHS[Math.floor(rnd() * CLOTHS.length)];
        MAT('planks'); box(x, 0, z, 1.8, 0.8, 0.8, hex(0x6a4a2e)); for (const s of [-1, 1]) box(x + s * 0.85, 0, z + 0.35, 0.08, 1.9, 0.08, hex(0x5a4028));
        MAT('plain'); box(x, 1.9, z + 0.1, 2.1, 0.06, 1.2, cl);
        for (let g = 0; g < 4; g++) prism(x - 0.6 + g * 0.4, 0.8, z, 0.13, 0.1, 0.2, 6, mix(hex(0xb06a2a), hex(0xd8b048), rnd()));   // its wares
      }
      for (let k = 0, made = 0; k < 400 && made < 16; k++) {                                 // palms in the corners of the town
        const cx = 3 + Math.floor(rnd() * (W - 6)), cz = 3 + Math.floor(rnd() * (H - 6));
        if (blocked(cx, cz) || isRoad(cx, cz) || square(cx, cz) || nearGate(cx, cz) || blocked(cx, cz + 1)) continue;
        block(cx, cz); if (theme === 'stilts' || theme === 'rimetown' || EMBER || SEA || PALE) tree(wx(cx) + 0.5, wz(cz) + 0.5, 0.9 + rnd() * 0.3); else palm(wx(cx) + 0.5, wz(cz) + 0.5, 1 + rnd() * 0.3); made++;
      }
      for (const q of houses) if (rnd() < 0.6) { const cx = q.x0 + (rnd() < 0.5 ? -1 : q.w), cz = q.z0 + q.h - 1; if (free1(cx, cz) && !isRoad(cx, cz)) cluster(cx, cz); }
    }
    // ---- the border's look
    function palm(x, z, sc = 1, dead = false) {                                            // (cheap: the deserts have many)
      MAT('bark');
      const la = rnd() * 6.283, lean = 0.2 + rnd() * 0.25; let px = x, pz = z;
      for (let k = 0; k < 3; k++) { prism(px, k * 1.25 * sc, pz, (0.2 - k * 0.03) * sc, (0.17 - k * 0.03) * sc, 1.28 * sc, 5, mix(hex(0x5a4430), hex(0x806040), rnd()), { cap: false }); px += Math.cos(la) * lean * sc; pz += Math.sin(la) * lean * sc; }
      if (dead) return;
      MAT('plain');
      const top = 3.75 * sc;
      prism(px, top - 0.55 * sc, pz, 1.7 * sc, 0.2 * sc, 0.6 * sc, 7, mix(PALM, hex(0x7a8a3a), rnd()), { cap: false });   // its crown of fronds, drooping
    }
    function bones(x, z) {
      MAT('plain'); const B = hex(0xd8d0bc), a = rnd() * 3;
      box(x, 0, z, 1.1, 0.1, 0.12, B, { ry: a });
      for (let k = -2; k <= 2; k++) box(x + Math.cos(a) * k * 0.2, 0, z - Math.sin(a) * k * 0.2, 0.07, 0.32 - Math.abs(k) * 0.05, 0.5, B, { ry: a });
      prism(x + Math.cos(a) * 0.7, 0, z - Math.sin(a) * 0.7, 0.16, 0.1, 0.22, 6, B);
    }
    function reeds(x, z) { MAT('plain'); for (let k = 0; k < 6; k++) prism(x + (rnd() - 0.5) * 0.7, 0, z + (rnd() - 0.5) * 0.7, 0.05, 0.01, 0.6 + rnd() * 0.7, 4, mix(hex(0x4a5a22), hex(0x8a8a3a), rnd())); }
    function statue(x, z) {
      MAT('stonewall'); const c = mix(STONE, STONE_PALE, rnd());
      box(x, 0, z, 1.3, 0.6, 1.3, mul(c, 0.8)); box(x, 0.6, z, 0.75, 1.7, 0.6, c); box(x, 2.3, z, 0.45, 0.5, 0.45, c);
      prism(x, 2.75, z, 0.32, 0.1, 0.4, 4, GOLD);                                          // a king's headdress, gilt worn thin
    }
    function tree(x, z, sc = 1) {
      if (ICE) {                                           // the snow: firs, their boughs heavy with it; the Glacier: spikes of ice
        if (theme === 'glacier') { MAT('plain'); prism(x, 0, z, (0.4 + rnd() * 0.3) * sc, 0.03, (2.2 + rnd() * 2.6) * sc, 5, mix(ICEC, hex(0xe0f0ff), rnd()), { ao: 1.1 }); return; }
        const ang = rnd() * Math.PI, k = sc * (0.9 + rnd() * 0.3);
        MAT('bark'); prism(x, 0, z, 0.2 * k, 0.1 * k, 1.3 * k, 5, BARK, { cap: false });
        const stand = (a, w, y0, y1, col) => { const dx = Math.cos(a) * w / 2, dz = Math.sin(a) * w / 2; card([x - dx, y0, z - dz], [x + dx, y0, z + dz], [x + dx, y1, z + dz], [x - dx, y1, z - dz], col, [-Math.sin(a) * 0.5, 0.8, Math.cos(a) * 0.5]); };
        const lie = (a, size, y, col) => { const r = size / Math.SQRT2, P = q => [x + Math.cos(a + q * Math.PI / 2) * r, y, z + Math.sin(a + q * Math.PI / 2) * r]; card(P(0), P(1), P(2), P(3), col, [0, 1, 0]); };
        MAT('pine'); for (let q = 0; q < 3; q++) stand(ang + q * Math.PI / 3, 2.7 * k, 0.45 * k, 4.6 * k, mix(mul(PINE, 1.6), SNOW_B, 0.35));
        MAT('leaves'); lie(ang, 2.3 * k, 1.9 * k, SNOW_B); lie(ang + 0.8, 1.5 * k, 3.1 * k, SNOW_A);   // (snow on its boughs)
        return;
      }
      if (PALE) {                                          // beyond the gate: dead trees white as bone, now and then a spur of bone
        const a = rnd() * Math.PI, k = sc * (0.9 + rnd() * 0.5), C = mix(hex(0xb8b2a4), hex(0xe0dccc), rnd());
        if (rnd() < 0.25) { MAT('plain'); prism(x, 0, z, 0.3 * k, 0.03, 2.6 * k, 5, C, { ao: 1.1, tilt: [(rnd() - 0.5) * 0.6, (rnd() - 0.5) * 0.6] }); return; }
        MAT('bark'); prism(x, 0, z, 0.22 * k, 0.06 * k, 3.2 * k, 5, C, { cap: false, tilt: [(rnd() - 0.5) * 0.4, (rnd() - 0.5) * 0.4] });
        box(x, 1.7 * k, z, 1.5 * k, 0.1, 0.1, C, { ry: a }); box(x, 2.4 * k, z, 1.0 * k, 0.08, 0.08, C, { ry: a + 1.4 }); box(x, 1.1 * k, z, 0.8 * k, 0.08, 0.08, C, { ry: a + 2.3 });
        return;
      }
      if (EMBER) {                                         // the fire's land: charred snags; on the Peak, spikes of obsidian
        if (theme === 'cinderpeak' && rnd() < 0.6) { MAT('plain'); prism(x, 0, z, (0.4 + rnd() * 0.3) * sc, 0.03, (2.0 + rnd() * 2.4) * sc, 5, mix(hex(0x141016), hex(0x2a2430), rnd()), { ao: 1.1 }); return; }
        const a = rnd() * Math.PI, k = sc * (0.9 + rnd() * 0.4), C = mix(hex(0x1a1412), hex(0x2e2420), rnd());
        MAT('bark'); prism(x, 0, z, 0.24 * k, 0.07 * k, 3.0 * k, 5, C, { cap: false, tilt: [(rnd() - 0.5) * 0.4, (rnd() - 0.5) * 0.4] });
        box(x, 1.6 * k, z, 1.3 * k, 0.11, 0.11, C, { ry: a }); box(x, 2.2 * k, z, 0.9 * k, 0.09, 0.09, C, { ry: a + 1.6 });
        return;
      }
      if (SWAMP) {                                         // the swamp: willows bowed over the water, their moss hanging; dead snags
        const a = rnd() * Math.PI, k = sc * (def.giant ? 1.7 : 1);
        if (rnd() < 0.25) { MAT('bark'); prism(x, 0, z, 0.24 * k, 0.08 * k, 3.4 * k, 5, mul(BARK, 0.8), { cap: false, tilt: [(rnd() - 0.5) * 0.6, (rnd() - 0.5) * 0.6] }); box(x, 1.8 * k, z, 1.4 * k, 0.12, 0.12, mul(BARK, 0.8), { ry: a }); return; }
        MAT('bark'); prism(x, 0, z, 0.32 * k, 0.16 * k, 2.4 * k, 6, mul(BARK, 0.85), { cap: false, tilt: [(rnd() - 0.5) * 0.4, (rnd() - 0.5) * 0.4] });
        const stand = (b, w, y0, y1, col) => { const dx = Math.cos(b) * w / 2, dz = Math.sin(b) * w / 2;
          card([x - dx, y0, z - dz], [x + dx, y0, z + dz], [x + dx, y1, z + dz], [x - dx, y1, z - dz], col, [-Math.sin(b) * 0.5, 0.8, Math.cos(b) * 0.5]); };
        const lie = (b, size, y, col) => { const r = size / Math.SQRT2, P = q => [x + Math.cos(b + q * Math.PI / 2) * r, y, z + Math.sin(b + q * Math.PI / 2) * r]; card(P(0), P(1), P(2), P(3), col, [0, 1, 0]); };
        const c = mix(WILLOW_D, WILLOW, rnd());
        MAT('leaves');
        for (let q = 0; q < 3; q++) stand(a + q * Math.PI / 3, 3.6 * k, 0.6 * k, 3.4 * k, mul(c, 1.2));   // (its hanging moss)
        lie(a, 3.8 * k, 2.6 * k, mul(c, 1.3)); lie(a + 0.7, 2.6 * k, 3.2 * k, mul(c, 1.5));
        return;
      }
      if (SAND) {                                          // the desert: palms only where there is water (the Oasis, the Post)
        if (theme === 'oasis' || theme === 'post') { palm(x, z, sc); return; }
        if (rnd() < 0.15) { palm(x, z, sc * 0.8, true); return; }   // the open sand: now and then a dead palm's trunk, else a boulder
        MAT('rock'); box(x, 0, z, (1.3 + rnd() * 0.8) * sc, (0.7 + rnd() * 1.5) * sc, (1.3 + rnd() * 0.8) * sc, mix(ROCK_DARK, ROCK, rnd()), { ry: rnd() * 3, top: SAND_B });
        return;
      }
      // like the N64's own trees: a trunk and a few crossed cards of leaves (a fir: of its outline), about 20 triangles
      // (the solid ones took 46). Turned by where it stands (the random numbers stay as they were: the places keep their
      // layouts)
      const ang = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1 * Math.PI;
      const stand = (a, w, y0, y1, col) => { const dx = Math.cos(a) * w / 2, dz = Math.sin(a) * w / 2;
        card([x - dx, y0, z - dz], [x + dx, y0, z + dz], [x + dx, y1, z + dz], [x - dx, y1, z - dz], col, [-Math.sin(a) * 0.5, 0.8, Math.cos(a) * 0.5]); };
      const lie = (a, size, y, col) => { const r = size / Math.SQRT2, P = k => [x + Math.cos(a + k * Math.PI / 2) * r, y, z + Math.sin(a + k * Math.PI / 2) * r];
        card(P(0), P(1), P(2), P(3), col, [0, 1, 0]); };
      MAT('bark'); prism(x, 0, z, 0.2 * sc, 0.1 * sc, (theme === 'mountain' ? 1.3 : 2.0) * sc, 5, BARK, { cap: false });
      if (theme === 'mountain') {
        MAT('pine'); for (let k = 0; k < 3; k++) stand(ang + k * Math.PI / 3, 2.7 * sc, 0.45 * sc, 4.6 * sc, mul(PINE, 1.75));
        MAT('leaves'); lie(ang, 2.3 * sc, 1.9 * sc, mul(PINE, 1.6)); lie(ang + 0.8, 1.5 * sc, 3.1 * sc, mul(PINE, 1.8));   // (seen from above: its boughs)
      } else {
        const c1 = mix(LEAF_DARK, LEAF, rnd()), c2 = mix(LEAF, MOSS, rnd() * 0.5);
        MAT('leaves');
        for (let k = 0; k < 3; k++) stand(ang + k * Math.PI / 3, 2.9 * sc, 1.25 * sc, 4.0 * sc, mul(c1, 1.25));
        lie(ang, 2.7 * sc, 2.9 * sc, mul(c2, 1.3)); lie(ang + 0.7, 2.0 * sc, 3.55 * sc, mul(c2, 1.45));
      }
    }
    function rockPile(x, z, sc = 1) { MAT('rock'); for (let k = 0; k < 3; k++) box(x + (rnd() - 0.5) * 1.2 * sc, 0, z + (rnd() - 0.5) * 1.2 * sc, (0.8 + rnd()) * sc, (0.6 + rnd() * 1.4) * sc, (0.8 + rnd()) * sc, mix(ROCK_DARK, ROCK, rnd()), { ry: rnd() * 3, top: mix(ROCK, MOSS, 0.4) }); }
    function ruinWall(x, z, len, along) { MAT('stonewall'); const n = Math.ceil(len / 1.2); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n - 0.5; box(along === 'x' ? x + t * len : x, 0, along === 'z' ? z + t * len : z, along === 'x' ? 1.25 : 0.7, 0.6 + rnd() * 2.4, along === 'z' ? 1.25 : 0.7, mix(STONE_DARK, STONE, rnd()), { top: MOSS }); } }
    // the edge: two cells deep all round
    for (let cz = 0; cz < H; cz++) for (let cx = 0; cx < W; cx++) {
      if (!blocked(cx, cz) || (cx >= 2 && cz >= 2 && cx < W - 2 && cz < H - 2)) continue;
      if (theme !== 'post' && theme !== 'stilts' && theme !== 'rimetown' && theme !== 'ashtown' && theme !== 'harbor' && theme !== 'palecamp' && (cx + cz * 3) % 2) continue;
      const x = wx(cx) + 0.5, z = wz(cz) + 0.5;
      if (theme === 'forest' || theme === 'field') tree(x, z, 1.1 + rnd() * 0.4);
      else if (theme === 'mountain') { if (cz < 3) { MAT('rock'); box(x, 0, z, 2.2, 4 + rnd() * 3, 2.2, mix(ROCK_DARK, ROCK, rnd()), { top: MOSS }); } else if (rnd() < 0.5) tree(x, z, 1.2); else rockPile(x, z, 1.3); }
      else if (theme === 'snow' || theme === 'snowforest') { if (rnd() < 0.65) tree(x, z, 1.1 + rnd() * 0.3); else { MAT('rock'); box(x, 0, z, 2.0, 1.4 + rnd() * 2, 2.0, mix(ROCK_DARK, ROCK, rnd()), { ry: rnd() * 3, top: SNOW_B }); } }
      else if (theme === 'glacier') { MAT('rock'); box(x, 0, z, 2.2, 3.5 + rnd() * 4, 2.2, mix(ICEC, hex(0xc8e4f4), rnd()), { ry: rnd() * 0.5, top: SNOW_B }); }
      else if (theme === 'rimetown') { MAT('planks'); box(x, 0, z, 0.42, 2.6 + ((cx * 7 + cz * 13) % 3) * 0.3, 0.42, hex(0x7a5c40), { top: SNOW_B }); }
      else if (theme === 'strand' || theme === 'pallid') { if (rnd() < 0.4) tree(x, z, 1.1 + rnd() * 0.3); else { MAT('rock'); box(x, 0, z, 2.2, (def.rocky ? 4 : 2.2) + rnd() * 3, 2.2, mix(ROCK_DARK, ROCK, rnd()), { ry: rnd() * 0.6, top: STONE_PALE }); } }
      else if (theme === 'palecamp') { MAT('planks'); box(x, 0, z, 0.4, 2.4 + ((cx * 7 + cz * 13) % 3) * 0.3, 0.4, hex(0x5a5048)); }
      else if (theme === 'ash' || theme === 'lavafield' || theme === 'cinderpeak') { MAT('rock'); box(x, 0, z, 2.2, (theme === 'cinderpeak' ? 4 : 2.5) + rnd() * 3.5, 2.2, mix(ROCK_DARK, ROCK, rnd()), { ry: rnd() * 0.6, top: ASH_B }); }
      else if (theme === 'ashtown') { MAT('stonewall'); box(x, 0, z, 1.02, 2.8 + ((cx * 7 + cz * 13) % 3) * 0.12, 1.02, mix(STONE_DARK, STONE, 0.3 + rnd() * 0.4), { top: STONE_DARK }); }
      else if (theme === 'harbor') { MAT('planks'); box(x, 0, z, 0.34, 2.3 + ((cx * 7 + cz * 13) % 3) * 0.25, 0.34, hex(0x5a5248)); }
      else if (theme === 'coast' || theme === 'shallows') { if (rnd() < (def.rocky ? 0.25 : 0.55)) tree(x, z, 1.1 + rnd() * 0.3); else { MAT('rock'); box(x, 0, z, 2.1, (def.rocky ? 3.5 : 1.4) + rnd() * 2.5, 2.1, mix(ROCK_DARK, ROCK, rnd()), { ry: rnd() * 3, top: MOSS }); } }
      else if (theme === 'revel') { if (rnd() < 0.7) { MAT('leaves'); const a = rnd() * 3, r = 1.2, c = [hex(0x7ae860), hex(0xff9ad0), hex(0xffe060)][Math.floor(rnd() * 3)]; card(...[0, 1, 2, 3].map(q => [x + Math.cos(a + q * Math.PI / 2) * r, 1.0 + rnd() * 0.5, z + Math.sin(a + q * Math.PI / 2) * r]), mul(c, 1.2), [0, 1, 0]); MAT('plain'); prism(x, 0, z, 0.9, 0.7, 1.0, 6, mul(c, 0.8)); } else { MAT('plain'); prism(x, 0, z, 0.35, 0.05, 2.5 + rnd() * 2, 5, [hex(0xa0e8ff), hex(0xffb0f0), hex(0xfff0a0)][Math.floor(rnd() * 3)], { ao: 1.2 }); } }
      else if (theme === 'swamp' || theme === 'causeway') { if (rnd() < 0.6) tree(x, z, 1.0 + rnd() * 0.3); else { MAT('rock'); box(x, 0, z, 1.8, 0.8 + rnd() * 1.6, 1.8, mix(ROCK_DARK, ROCK, rnd()), { ry: rnd() * 3, top: MOSS }); } }
      else if (theme === 'stilts') { MAT('planks'); box(x, 0, z, 0.3, 2.2 + ((cx * 7 + cz * 13) % 3) * 0.25, 0.3, mul(BARK, 0.9)); }
      else if (theme === 'post') { MAT('plaster'); box(x, 0, z, 1.02, 2.6 + ((cx * 7 + cz * 13) % 3) * 0.1, 1.02, mix(ADOBE_D, ADOBE, 0.35 + rnd() * 0.3), { top: ADOBE_D }); }
      else if (theme === 'canyon') { MAT('rock'); box(x, 0, z, 2.2, 3.5 + rnd() * 4, 2.2, mix(ROCK_DARK, ROCK, rnd()), { ry: rnd() * 0.6, top: SAND_B }); }
      else if (theme === 'dunes' || theme === 'oasis') { if (rnd() < 0.78) { MAT('rock'); box(x, 0, z, 2.0, 1.4 + rnd() * 2.4, 2.0, mix(ROCK_DARK, ROCK, rnd()), { ry: rnd() * 3, top: SAND_B }); } else tree(x, z, 1.0 + rnd() * 0.3); }
      else if (rnd() < 0.6) { MAT('stonewall'); box(x, 0, z, 1.25, 1.0 + rnd() * 1.6, 1.25, mix(STONE_DARK, STONE, rnd()), { top: MOSS }); } else tree(x, z, 1.0);
    }
    // ---- the inside: things to walk round, by theme
    const count = { strand: 80, pallid: def.rocky ? 100 : 90, palecamp: 0, ash: 80, lavafield: 70, cinderpeak: 80, ashtown: 0, coast: def.rocky ? 110 : 70, shallows: 60, harbor: 0, snow: 90, snowforest: 150, glacier: 80, rimetown: 0, revel: 0, forest: 150, mountain: 90, ruins: 70, field: 70, dunes: 60, canyon: 80, oasis: 60, valley: 70, obelisk: 60, post: 0, swamp: def.giant ? 90 : 110, causeway: 0, stilts: 0 }[theme];
    // the oasis: a pool beside the crossing, reeds round it
    const pool = new Set();
    if (theme === 'oasis') {
      const pcx = Math.min(W - 12, hub[0] + 11), pcz = Math.max(10, hub[1] - 7);
      for (let cz = pcz - 6; cz <= pcz + 6; cz++) for (let cx = pcx - 9; cx <= pcx + 9; cx++)
        if (Math.hypot((cx - pcx) / 8, (cz - pcz) / 5.5) < 1 + (vnoise(cx * 0.4, cz * 0.4) - 0.5) * 0.3 && !isRoad(cx, cz) && cx > 2 && cz > 2 && cx < W - 3 && cz < H - 3) { pool.add(cz * W + cx); block(cx, cz, 1); }
      for (const i of pool) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const cx = i % W + dx * 2, cz = Math.floor(i / W) + dz * 2; if (!blocked(cx, cz) && !isRoad(cx, cz) && rnd() < 0.12) { block(cx, cz, 1); reeds(wx(cx) + 0.5, wz(cz) + 0.5); } }
    }
    if (theme === 'ash' || theme === 'lavafield' || theme === 'shallows' || theme === 'strand') {   // lava (the fire's land), the sea's clear pools (the Shallows): ragged blobs
      for (let k = 0; k < Math.round(W * H / (theme === 'lavafield' ? 480 : theme === 'ash' ? 900 : theme === 'strand' ? 640 : 560)); k++) {
        const pcx = 6 + Math.floor(rnd() * (W - 12)), pcz = 6 + Math.floor(rnd() * (H - 12)), rx = 2 + rnd() * 3.5, rz = 1.5 + rnd() * 2.5;
        for (let cz = pcz - 7; cz <= pcz + 7; cz++) for (let cx = pcx - 8; cx <= pcx + 8; cx++)
          if (Math.hypot((cx - pcx) / rx, (cz - pcz) / rz) < 1 + (vnoise(cx * 0.5, cz * 0.5) - 0.5) * 0.5 && !keepClear(cx, cz) && cx > 2 && cz > 2 && cx < W - 3 && cz < H - 3 && !blocked(cx, cz)) { pool.add(cz * W + cx); block(cx, cz, 1); }
      }
    }
    if (theme === 'coast' || theme === 'harbor') {           // the sea along the south: the beach, then the water
      for (let cz = 2; cz < H - 2; cz++) for (let cx = 2; cx < W - 2; cx++) {
        const shore = H - (theme === 'harbor' ? 9 : 13) + (vnoise(cx * 0.12, 3.3) - 0.5) * 6;
        if (cz < shore || blocked(cx, cz) || keepClear(cx, cz) || (def.town && Math.hypot(cx - hub[0], (cz - hub[1]) * 1.2) < 9)) continue;
        pool.add(cz * W + cx); block(cx, cz, 1);
      }
    }
    if (SWAMP && theme === 'swamp') {                      // pools of black water, each a ragged blob
      for (let k = 0; k < Math.round(W * H / 700); k++) {
        const pcx = 6 + Math.floor(rnd() * (W - 12)), pcz = 6 + Math.floor(rnd() * (H - 12)), rx = 2.5 + rnd() * 4, rz = 2 + rnd() * 3;
        for (let cz = pcz - 7; cz <= pcz + 7; cz++) for (let cx = pcx - 8; cx <= pcx + 8; cx++)
          if (Math.hypot((cx - pcx) / rx, (cz - pcz) / rz) < 1 + (vnoise(cx * 0.5, cz * 0.5) - 0.5) * 0.5 && !keepClear(cx, cz) && cx > 2 && cz > 2 && cx < W - 3 && cz < H - 3 && !blocked(cx, cz)) { pool.add(cz * W + cx); block(cx, cz, 1); }
      }
    }
    if (theme === 'causeway') {                            // the old king's road over the water: everything off it is drowned
      for (let cz = 2; cz < H - 2; cz++) for (let cx = 2; cx < W - 2; cx++) {
        if (blocked(cx, cz) || keepClear(cx, cz) || Math.hypot(cx - hub[0], cz - hub[1]) < 4.5) continue;   // (dry ground at the crossing: its waypoint)
        let nearRoad = false; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (isRoad(cx + dx, cz + dz)) nearRoad = true;
        if (!nearRoad) { pool.add(cz * W + cx); block(cx, cz, 1); }
      }
      for (let cz = 3; cz < H - 3; cz += 5) for (let cx = 3; cx < W - 3; cx += 4) if (isRoad(cx, cz) && pool.has(cz * W + cx + 2) && rnd() < 0.5) { block(cx + 2, cz); MAT('stonewall'); prism(wx(cx + 2) + 0.5, 0, wz(cz) + 0.5, 0.36, 0.3, 1.2 + rnd() * 2.2, 8, mix(STONE_DARK, STONE, rnd())); }   // its broken pillars
    }
    if (def.realm) {
      const PAST = [hex(0xff8ac8), hex(0xffd84a), hex(0x8affc0), hex(0x9ac8ff), hex(0xd8a0ff), hex(0xffa860)];
      const candy = (x, z, k) => {                       // a candy-coloured tree: a striped trunk, a round crown of bright cards
        const a = rnd() * Math.PI, c = PAST[Math.floor(rnd() * PAST.length)];
        MAT('plain'); prism(x, 0, z, 0.22 * k, 0.16 * k, 1.8 * k, 6, hex(0xf8f0e0), { cap: false }); for (const y of [0.4, 1.0, 1.5]) prism(x, y * k, z, 0.24 * k, 0.24 * k, 0.16 * k, 6, hex(0xff5aa0), { cap: false });
        MAT('leaves');
        for (let q = 0; q < 2; q++) { const b = a + q * Math.PI / 2, dx = Math.cos(b) * 1.1 * k, dz = Math.sin(b) * 1.1 * k; card([x - dx, 1.5 * k, z - dz], [x + dx, 1.5 * k, z + dz], [x + dx, 3.6 * k, z + dz], [x - dx, 3.6 * k, z - dz], mul(c, 1.1), [-Math.sin(b) * 0.5, 0.8, Math.cos(b) * 0.5]); }
        const r = 1.4 * k; card(...[0, 1, 2, 3].map(q => [x + Math.cos(a + q * Math.PI / 2) * r, 3.1 * k, z + Math.sin(a + q * Math.PI / 2) * r]), mul(c, 1.25), [0, 1, 0]);
      };
      const flower = (x, z) => { const c = PAST[Math.floor(rnd() * PAST.length)]; MAT('plain'); prism(x, 0, z, 0.03, 0.03, 0.35, 4, hex(0x4ab040), { cap: false }); prism(x, 0.32, z, 0.13, 0.05, 0.08, 6, c); };
      const shroom = (x, z) => { MAT('plain'); prism(x, 0, z, 0.3, 0.24, 1.1, 8, hex(0xfff4e0)); prism(x, 1.05, z, 1.1, 0.25, 0.6, 10, hex(0xff3a5a)); for (let q = 0; q < 5; q++) { const a = rnd() * 6.283, r = 0.3 + rnd() * 0.5; box(x + Math.cos(a) * r, 1.45 - r * 0.35, z + Math.sin(a) * r, 0.16, 0.06, 0.16, hex(0xffffff)); } };
      const heap = (x, z) => { MAT('plain'); for (let q = 0; q < 6; q++) prism(x + (rnd() - 0.5) * 0.9, 0, z + (rnd() - 0.5) * 0.9, 0.3 + rnd() * 0.25, 0.05, 0.25 + rnd() * 0.35, 8, mix(hex(0xd8a020), hex(0xfff070), rnd())); };
      for (let i = 0, made = 0; made < 90 && i < 6000; i++) {
        const cx = 3 + Math.floor(rnd() * (W - 6)), cz = 3 + Math.floor(rnd() * (H - 6));
        if (blocked(cx, cz) || isRoad(cx, cz) || Math.hypot(cx - hub[0], cz - hub[1]) < 6) continue;
        made++;
        const x = wx(cx) + 0.5, z = wz(cz) + 0.5, r = rnd();
        if (r < 0.45) { block(cx, cz); candy(x, z, 0.9 + rnd() * 0.5); }
        else if (r < 0.6) { block(cx, cz); shroom(x, z); }
        else if (r < 0.75) { block(cx, cz, 1); heap(x, z); }
        else for (let q = 0; q < 6; q++) flower(x + (rnd() - 0.5) * 1.6, z + (rnd() - 0.5) * 1.6);   // (flowers: walked through)
      }
      out.piles = [];                                    // the gold stacks, everywhere there is room
      for (let i = 0; out.piles.length < 150 && i < 9000; i++) {
        const cx = 3 + Math.floor(rnd() * (W - 6)), cz = 3 + Math.floor(rnd() * (H - 6));
        if (blocked(cx, cz) || Math.hypot(cx - hub[0], cz - hub[1]) < 3 || out.piles.some(([px, pz]) => Math.hypot(px - wx(cx), pz - wz(cz)) < 1.6)) continue;
        out.piles.push([wx(cx) + 0.2 + rnd() * 0.6, wz(cz) + 0.2 + rnd() * 0.6]);
      }
    }
    if (def.town) town();
    if (def.stones) for (let i = 0, made = 0; made < 14 && i < 3000; i++) {             // the downs: barrow mounds, standing stones
      const cx = 5 + Math.floor(rnd() * (W - 10)), cz = 5 + Math.floor(rnd() * (H - 10));
      let ok = true; for (let dz = -2; dz <= 2 && ok; dz++) for (let dx = -2; dx <= 2 && ok; dx++) if (blocked(cx + dx, cz + dz) || keepClear(cx + dx, cz + dz)) ok = false;
      if (!ok) continue;
      made++;
      const x = wx(cx) + 0.5, z = wz(cz) + 0.5;
      if (made % 2) { MAT('moss'); prism(x, 0, z, 2.3, 1.2, 1.3, 9, mix(GRASS_A, MOSS, rnd()), { ao: 0.8 }); for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) block(cx + dx, cz + dz); }
      else { MAT('stonewall'); for (let k = 0; k < 3; k++) { const a = rnd() * 6.283; box(x + Math.cos(a) * 1.2, 0, z + Math.sin(a) * 1.2, 0.6, 1.6 + rnd() * 1.4, 0.45, mix(STONE_DARK, STONE_PALE, rnd()), { ry: a, top: MOSS }); } for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) block(cx + dx, cz + dz, 1); }
    }
    for (let i = 0, made = 0; made < count && i < 8000; i++) {
      const cx = 3 + Math.floor(rnd() * (W - 6)), cz = 3 + Math.floor(rnd() * (H - 6));
      if (blocked(cx, cz) || keepClear(cx, cz)) continue;
      made++;
      const x = wx(cx) + 0.5 + (rnd() - 0.5) * 0.4, z = wz(cz) + 0.5 + (rnd() - 0.5) * 0.4, r = rnd();
      if (theme === 'field') { block(cx, cz, r < 0.4 ? 2 : 1); if (r < 0.4) tree(x, z, 0.9 + rnd() * 0.5); else if (r < 0.65) rockPile(x, z, 0.6); else { MAT('planks'); const along = rnd() < 0.5; for (let k = -1; k <= 1; k++) { const px = x + (along ? k : 0), pz = z + (along ? 0 : k); box(px, 0, pz, 0.12, 0.9, 0.12, BARK); if (k < 1) box(px + (along ? 0.5 : 0), 0.55, pz + (along ? 0 : 0.5), along ? 1.0 : 0.08, 0.08, along ? 0.08 : 1.0, hex(0x6a4e32)); } block(cx + (along ? 1 : 0), cz + (along ? 0 : 1), 1); block(cx - (along ? 1 : 0), cz - (along ? 0 : 1), 1); } }   // trees, stones, old fences (only trees stop sight)
      else if (theme === 'forest') { block(cx, cz, r < 0.7 ? 2 : 1); if (r < 0.7) tree(x, z, 0.9 + rnd() * 0.6); else if (r < 0.85) rockPile(x, z, 0.7); else { MAT('bark'); box(x, 0, z, 2.4, 0.4, 0.45, BARK, { ry: rnd() * 3 }); block(cx + 1, cz, 1); } }
      else if (theme === 'mountain') { block(cx, cz); if (r < 0.45) { rockPile(x, z, 1 + rnd()); block(cx + 1, cz); block(cx, cz + 1); } else tree(x, z, 1 + rnd() * 0.5); }
      else if (theme === 'dunes') {
        if (r < 0.3) { block(cx, cz); MAT('rock'); box(x, 0, z, 1.6 + rnd(), 1.2 + rnd() * 2.2, 1.6 + rnd(), mix(ROCK_DARK, ROCK, rnd()), { ry: rnd() * 3, top: SAND_B }); }
        else if (r < 0.5) { block(cx, cz); tree(x, z, 0.9 + rnd() * 0.4); }
        else if (r < 0.72) { block(cx, cz, 1); bones(x, z); }
        else { block(cx, cz, 1); MAT('sand'); prism(x, 0, z, 1.1 + rnd() * 0.5, 0.2, 0.45 + rnd() * 0.3, 7, mix(SAND_A, SAND_B, rnd())); }   // a drift of sand
      }
      else if (theme === 'canyon') { block(cx, cz); if (r < 0.6) { rockPile(x, z, 1 + rnd()); block(cx + 1, cz); block(cx, cz + 1); } else { MAT('rock'); prism(x, 0, z, 0.6 + rnd() * 0.3, 0.15, 3 + rnd() * 3, 6, mix(ROCK_DARK, ROCK, rnd())); } }
      else if (theme === 'snow' || theme === 'snowforest') {
        if (r < (theme === 'snowforest' ? 0.75 : 0.4)) { block(cx, cz); tree(x, z, 0.9 + rnd() * 0.5); }
        else if (r < 0.8) { block(cx, cz); MAT('rock'); box(x, 0, z, 1.3 + rnd(), 0.8 + rnd() * 1.6, 1.3 + rnd(), mix(ROCK_DARK, ROCK, rnd()), { ry: rnd() * 3, top: SNOW_B }); }
        else { block(cx, cz, 1); MAT('sand'); prism(x, 0, z, 1.0 + rnd() * 0.5, 0.2, 0.4 + rnd() * 0.3, 7, mix(SNOW_A, SNOW_B, rnd())); }   // a drift
      }
      else if (theme === 'glacier') {
        block(cx, cz);
        if (r < 0.5) tree(x, z, 1 + rnd() * 0.6);
        else { MAT('rock'); box(x, 0, z, 1.4 + rnd() * 1.2, 1.0 + rnd() * 2.6, 1.4 + rnd() * 1.2, mix(ICEC, hex(0xb8dcf0), rnd()), { ry: rnd() * 3, top: SNOW_B }); }
      }
      else if (theme === 'strand' || theme === 'pallid') {
        block(cx, cz);
        if (r < (theme === 'strand' ? 0.4 : 0.3)) tree(x, z, 0.9 + rnd() * 0.5);
        else if (r < 0.7) { MAT('rock'); box(x, 0, z, 1.2 + rnd(), (def.rocky ? 1.6 : 0.7) + rnd() * 1.8, 1.2 + rnd(), mix(ROCK_DARK, ROCK, rnd()), { ry: rnd() * 3, top: STONE_PALE }); }
        else if (r < 0.85) bones(x, z);
        else { MAT('stonewall'); for (let k = 0; k < 2; k++) box(x + (rnd() - 0.5), 0, z + (rnd() - 0.5), 0.5, 1.4 + rnd() * 1.8, 0.4, mix(STONE_DARK, STONE_PALE, rnd()), { ry: rnd() * 3 }); }   // grave markers, leaning
      }
      else if (theme === 'ash') { block(cx, cz); if (r < 0.35) tree(x, z, 0.9 + rnd() * 0.4); else if (r < 0.75) { MAT('rock'); box(x, 0, z, 1.2 + rnd(), 0.7 + rnd() * 1.6, 1.2 + rnd(), mix(ROCK_DARK, ROCK, rnd()), { ry: rnd() * 3, top: ASH_B }); } else rockPile(x, z, 0.8); }
      else if (theme === 'lavafield') { block(cx, cz); if (r < 0.6) { MAT('rock'); box(x, 0, z, 1.4 + rnd(), 1.0 + rnd() * 2.2, 1.4 + rnd(), mix(ROCK_DARK, ROCK, rnd()), { ry: rnd() * 3, top: mix(ROCK, LAVA_A, 0.15) }); } else tree(x, z, 1 + rnd() * 0.3); }
      else if (theme === 'cinderpeak') { block(cx, cz); if (r < 0.5) { rockPile(x, z, 1 + rnd()); block(cx + 1, cz); block(cx, cz + 1); } else tree(x, z, 1 + rnd() * 0.5); }
      else if (theme === 'coast') {
        if (r < (def.rocky ? 0.25 : 0.4)) { block(cx, cz); tree(x, z, 0.9 + rnd() * 0.4); }
        else if (r < (def.rocky ? 0.8 : 0.6)) { block(cx, cz); rockPile(x, z, def.rocky ? 1 + rnd() : 0.8); }
        else if (r < 0.93) { block(cx, cz, 1); MAT('bark'); box(x, 0, z, 2.4, 0.35, 0.4, mix(hex(0x8a7a62), hex(0x6a5a46), rnd()), { ry: rnd() * 3 }); }   // driftwood
        else { block(cx, cz); block(cx + 1, cz); block(cx - 1, cz); MAT('planks'); const a = rnd() * 3, C = hex(0x4a3a2a);   // a wreck's ribs, half buried
          for (let k = -2; k <= 2; k++) for (const sd of [-1, 1]) prism(x + Math.cos(a) * k * 0.7 + Math.sin(a) * sd * 0.9, 0, z - Math.sin(a) * k * 0.7 + Math.cos(a) * sd * 0.9, 0.12, 0.05, 1.6 + (2 - Math.abs(k)) * 0.4, 4, C, { cap: false, tilt: [Math.sin(a) * sd * -0.35, Math.cos(a) * sd * -0.35] });
          box(x, 0, z, 3.6, 0.3, 0.35, C, { ry: a }); }
      }
      else if (theme === 'shallows') { if (r < 0.4) { block(cx, cz); MAT('plain'); for (let k = 0; k < 3; k++) prism(x + (rnd() - 0.5) * 0.8, 0, z + (rnd() - 0.5) * 0.8, 0.22 + rnd() * 0.15, 0.02, 1.2 + rnd() * 1.8, 5, mix(hex(0x7ad8e0), hex(0xc8f4ff), rnd()), { ao: 1.2, tilt: [(rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.5] }); }   // crystals
        else if (r < 0.7) { block(cx, cz); rockPile(x, z, 0.8); } else { block(cx, cz); tree(x, z, 0.9 + rnd() * 0.3); } }
      else if (theme === 'swamp') { if (r < 0.5) { block(cx, cz); tree(x, z, 0.9 + rnd() * 0.4); } else if (r < 0.75) { block(cx, cz, 1); reeds(x, z); } else if (r < 0.88) { MAT('bark'); box(x, 0, z, 2.6, 0.45, 0.5, mul(BARK, 0.7), { ry: rnd() * 3, top: MOSS }); block(cx, cz, 1); block(cx + 1, cz, 1); } else { block(cx, cz); rockPile(x, z, 0.7); } }
      else if (theme === 'oasis') { if (r < 0.55) { block(cx, cz); tree(x, z, 1 + rnd() * 0.4); } else if (r < 0.8) { block(cx, cz, 1); reeds(x, z); } else { block(cx, cz); rockPile(x, z, 0.8); } }
      else if (theme === 'obelisk' && r < 0.3) { block(cx, cz); obelisk(x, z, 3 + rnd() * 3); }
      else if (theme === 'valley' && r < 0.18) { block(cx, cz); statue(x, z); }
      else { block(cx, cz, r >= 0.55 && r < 0.75 ? 1 : 2); if (r < 0.35) { const along = rnd() < 0.5 ? 'x' : 'z', len = 3 + Math.floor(rnd() * 5); ruinWall(x, z, len, along); for (let k = -Math.floor(len / 2); k <= Math.floor(len / 2); k++) block(along === 'x' ? cx + k : cx, along === 'z' ? cz + k : cz); }
        else if (r < 0.55) { MAT('stonewall'); prism(x, 0, z, 0.38, 0.32, 1.5 + rnd() * 2.5, 8, mix(STONE, STONE_PALE, rnd())); }
        else if (r < 0.75) { MAT('stonewall'); box(x, 0, z, 0.62, 0.75, 0.16, mix(STONE_DARK, STONE_PALE, rnd()), { ry: (rnd() - 0.5) * 0.4 }); }
        else tree(x, z, 0.9); }
    }
    // braziers along the road
    for (let cx = 8; cx < W - 8; cx += 14) for (let cz = 3; cz < H - 3; cz++) if (isRoad(cx, cz) && !isRoad(cx, cz - 2) && !blocked(cx, cz - 2)) { block(cx, cz - 2, 1); brazier(wx(cx) + 0.5, wz(cz - 2) + 0.5); break; }
    // ---- the ground
    const colour = (x, z, cx, cz) => {
      if (PALE) {
        if (pool.has(cz * W + cx)) return mix(GHOST_A, GHOST_B, vnoise(x * 0.8, z * 0.8));
        if (def.town && Math.hypot(cx - hub[0], (cz - hub[1]) * 1.2) < 7) return mix(STONE_DARK, STONE, vnoise(x * 1.3, z * 1.3) * 0.6);
        if (isRoad(cx, cz)) return mix(DIRT, DIRT_DARK, vnoise(x * 0.9, z * 0.9) * 0.6);
        let c = mix(hex(0x7e7a74), hex(0x9e9a92), fbm(x * 0.22, z * 0.22));
        if (theme === 'pallid') c = mix(c, ROCK_DARK, Math.max(0, fbm(x * 0.15 + 5, z * 0.15) - 0.5) * 1.4);
        return c;
      }
      if (EMBER) {
        if (pool.has(cz * W + cx)) return mix(LAVA_A, LAVA_B, vnoise(x * 0.9, z * 0.9));
        if (def.town && Math.hypot(cx - hub[0], (cz - hub[1]) * 1.2) < 7) return mix(STONE_DARK, STONE, vnoise(x * 1.3, z * 1.3) * 0.6);
        if (isRoad(cx, cz)) return mix(DIRT, DIRT_DARK, vnoise(x * 0.9, z * 0.9) * 0.6);
        let c = mix(ASH_A, ASH_B, fbm(x * 0.22, z * 0.22));
        if (theme === 'cinderpeak') c = mix(c, ROCK_DARK, Math.max(0, fbm(x * 0.15 + 5, z * 0.15) - 0.45) * 1.6);
        return c;
      }
      if (SEA) {
        if (pool.has(cz * W + cx)) return theme === 'shallows' ? mix(hex(0x2e7a80), hex(0x4aa0a0), vnoise(x * 0.8, z * 0.8)) : mix(SEA_A, SEA_B, vnoise(x * 0.6, z * 0.6));
        if (def.town && Math.hypot(cx - hub[0], (cz - hub[1]) * 1.2) < 7) return mix(STONE_DARK, STONE, vnoise(x * 1.3, z * 1.3) * 0.6);
        if (isRoad(cx, cz)) return mix(DIRT, DIRT_DARK, vnoise(x * 0.9, z * 0.9) * 0.6);
        if (theme === 'shallows') return mix(BEACH_A, hex(0x9a9a7a), fbm(x * 0.2, z * 0.2));
        const shore = H - 13 + (vnoise(cx * 0.12, 3.3) - 0.5) * 6;
        if (theme === 'harbor' || cz > shore - 6) return mix(BEACH_A, BEACH_B, fbm(x * 0.2, z * 0.2));
        return mix(mix(GRASS_A, PALE_B, 0.3), GRASS_B, fbm(x * 0.22, z * 0.22));
      }
      if (ICE) {
        if (def.town && Math.hypot(cx - hub[0], (cz - hub[1]) * 1.2) < 7) return mix(STONE_DARK, STONE, vnoise(x * 1.3, z * 1.3) * 0.6);
        if (isRoad(cx, cz)) return mix(DIRT, DIRT_DARK, vnoise(x * 0.9, z * 0.9) * 0.6);
        return theme === 'glacier' ? mix(hex(0xbcd4e8), SNOW_B, fbm(x * 0.2, z * 0.2)) : mix(SNOW_A, SNOW_B, fbm(x * 0.22, z * 0.22));
      }
      if (def.realm) return isRoad(cx, cz) ? mix(hex(0xf0c850), hex(0xffe088), vnoise(x * 0.9, z * 0.9)) : mix(hex(0x5ad048), hex(0x8ae860), fbm(x * 0.25, z * 0.25));
      if (SWAMP) {
        if (pool.has(cz * W + cx)) return mix(BOG, hex(0x1e2a20), vnoise(x * 0.7, z * 0.7));
        if (theme === 'stilts') return mix(hex(0x5a4630), hex(0x6e5838), vnoise(x * 2.1, z * 0.7) * 0.7);   // (the boardwalk)
        if (isRoad(cx, cz)) return theme === 'causeway' ? mix(STONE_DARK, STONE, vnoise(x * 1.3, z * 1.3) * 0.6) : mix(DIRT, DIRT_DARK, vnoise(x * 0.9, z * 0.9) * 0.6);
        return mix(MUD_A, MUD_B, fbm(x * 0.22, z * 0.22));
      }
      if (SAND) {
        let c = mix(SAND_A, SAND_B, fbm(x * 0.18, z * 0.18));
        if (theme === 'canyon' || theme === 'valley') c = mix(c, ROCK, Math.max(0, fbm(x * 0.15 + 5, z * 0.15) - 0.5) * 1.4);
        if (pool.has(cz * W + cx)) return mix(hex(0x24403c), hex(0x2e5048), vnoise(x * 0.8, z * 0.8));
        if (def.town && Math.hypot(cx - hub[0], (cz - hub[1]) * 1.2) < 7) return mix(STONE, STONE_PALE, vnoise(x * 1.3, z * 1.3) * 0.5);
        if (isRoad(cx, cz)) c = mix(DIRT, DIRT_DARK, vnoise(x * 0.9, z * 0.9) * 0.6);
        return c;
      }
      let c = theme === 'forest' ? mix(FOREST_A, FOREST_B, fbm(x * 0.25, z * 0.25)) : theme === 'mountain' ? mix(mix(GRASS_A, PALE_B, 0.35), GRASS_B, fbm(x * 0.2, z * 0.2)) : mix(GRASS_A, GRASS_B, fbm(x * 0.25, z * 0.25));
      if (theme === 'mountain') c = mix(c, ROCK, Math.max(0, fbm(x * 0.15 + 5, z * 0.15) - 0.5) * 1.6);   // bare rock showing through
      if (isRoad(cx, cz)) c = mix(DIRT, DIRT_DARK, vnoise(x * 0.9, z * 0.9) * 0.6);
      return c;
    };
    for (let cz = 0; cz < H; cz++) for (let cx = 0; cx < W; cx++) {
      const x = wx(cx), z = wz(cz);
      const q = [[x, z], [x, z + 1], [x + 1, z + 1], [x + 1, z]].map(([px, pz]) => [px, (vnoise(px * 1.7, pz * 1.7) - 0.5) * 0.06, pz]);
      if (PALE) MAT(pool.has(cz * W + cx) ? 'water' : def.town && Math.hypot(cx - hub[0], (cz - hub[1]) * 1.2) < 7 ? 'cobble' : isRoad(cx, cz) ? 'dirt' : 'sand');
      else if (EMBER) MAT(pool.has(cz * W + cx) ? 'plain' : def.town && Math.hypot(cx - hub[0], (cz - hub[1]) * 1.2) < 7 ? 'cobble' : isRoad(cx, cz) ? 'dirt' : 'sand');
      else if (SEA) MAT(pool.has(cz * W + cx) ? 'water' : def.town && Math.hypot(cx - hub[0], (cz - hub[1]) * 1.2) < 7 ? 'cobble' : isRoad(cx, cz) ? 'dirt' : theme === 'coast' && cz < H - 19 ? 'grass' : 'sand');
      else if (ICE) MAT(def.town && Math.hypot(cx - hub[0], (cz - hub[1]) * 1.2) < 7 ? 'cobble' : isRoad(cx, cz) ? 'dirt' : 'sand');
      else if (SWAMP) MAT(pool.has(cz * W + cx) ? 'water' : theme === 'stilts' ? 'planks' : isRoad(cx, cz) ? (theme === 'causeway' ? 'cobble' : 'dirt') : fbm(x * 0.3, z * 0.3) > 0.55 ? 'moss' : 'mud');
      else if (SAND) MAT(pool.has(cz * W + cx) ? 'water' : def.town && Math.hypot(cx - hub[0], (cz - hub[1]) * 1.2) < 7 ? 'cobble' : isRoad(cx, cz) ? 'dirt' : 'sand');
      else MAT(isRoad(cx, cz) ? 'dirt' : theme === 'mountain' ? 'grass' : theme === 'forest' && fbm(x * 0.3, z * 0.3) > 0.6 ? 'moss' : 'grass');
      const c = colour(x + 0.5, z + 0.5, cx, cz);
      state.emit = EMBER && pool.has(cz * W + cx);         // (lava: its own light)
      poly(chunkAt(x + 0.5, z + 0.5), q, q.map(([px, , pz]) => mul(mix(c, colour(px, pz, cx, cz), 0.5), 0.92 + vnoise(px * 2, pz * 2) * 0.16)), [0, 1, 0], true);
      state.emit = false;
    }
    MAT('plain');
    for (let i = 0, made = 0; !def.town && made < 3 + Math.floor(rnd() * 2) && i < 3000; i++) {   // chests, by trees and stones
      const cx = 4 + Math.floor(rnd() * (W - 8)), cz = 4 + Math.floor(rnd() * (H - 8));
      if (!free1(cx, cz) || keepClear(cx, cz) || !(blocked(cx - 1, cz) || blocked(cx + 1, cz) || blocked(cx, cz - 1))) continue;
      chestAt(cx, cz); made++;
    }
    for (let i = 0, made = 0; made < 5 && i < 3000; i++) {                       // crates and barrels by the road
      const cx = 4 + Math.floor(rnd() * (W - 8)), cz = 4 + Math.floor(rnd() * (H - 8));
      if (!free1(cx, cz) || keepClear(cx, cz) || !(isRoad(cx + 2, cz) || isRoad(cx - 2, cz) || isRoad(cx, cz + 2))) continue;
      cluster(cx, cz); made++;
    }
    out.start = def.realm ? [wx(hub[0]) + 0.5, wz(hub[1]) + 0.5] : out.sides[ex_.east ? 'east' : Object.keys(ex_)[0]].arrive;
    if (def.town) out.start = [wx(hub[0]) + 0.5, wz(hub[1]) + 2.5];                    // (the town: on its square)
    // the waypoint: a town's by its square; elsewhere anywhere by the roads, away from the ways in and the dungeon's mouth
    // (open ground round it; the road itself will do), else near the crossing
    if (def.wp && !def.town) {
      const cand = [];
      for (let cz = 4; cz < H - 4; cz++) for (let cx = 4; cx < W - 4; cx++) {
        if (nearGate(cx, cz) || (def.entrance && Math.hypot(cx - ex, cz - ez) < 10)) continue;
        let near = false; for (let dz = -3; dz <= 3 && !near; dz++) for (let dx = -3; dx <= 3 && !near; dx++) if (isRoad(cx + dx, cz + dz)) near = true;
        if (!near) continue;
        let ok = true; for (let dz = -2; dz <= 2 && ok; dz++) for (let dx = -2; dx <= 2 && ok; dx++) if (blocked(cx + dx, cz + dz) || taken.has((cz + dz) * W + cx + dx)) ok = false;   // (nor on a prop: they block only later)
        if (ok && Math.min(cx, cz, W - cx, H - cz) > 10) cand.push([cx, cz]);
      }
      if (cand.length) { const [cx, cz] = cand[Math.floor(rnd() * cand.length)]; out.wp = [wx(cx) + 0.5, wz(cz) + 0.5]; }
    }
    if (def.wp) for (let r = 2; r < 12 && !out.wp; r++) for (let k = 0; k < 16 && !out.wp; k++) {
      const cx = hub[0] + Math.round(Math.cos(k / 16 * 6.283) * r), cz = hub[1] + Math.round(Math.sin(k / 16 * 6.283) * r);
      let ok = true; for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) if (blocked(cx + dx, cz + dz) || (isRoad(cx + dx, cz + dz) && theme !== 'causeway')) ok = false;
      if (ok) out.wp = [wx(cx) + 0.5, wz(cz) + 0.5];
    }
    for (let i = 0; !def.town && out.spawns.length < 64 && i < 6000; i++) {
      const cx = 3 + Math.floor(rnd() * (W - 6)), cz = 3 + Math.floor(rnd() * (H - 6));
      if (blocked(cx, cz) || nearGate(cx, cz) || (def.id === 'fields' && cx > W - 16) || (def.id === 'dunes' && cx > W - 16) || (def.id === 'blackmire' && cx > W - 16)) continue;
      out.spawns.push([wx(cx) + 0.5, wz(cz) + 0.5]);
    }
  }

  // ---------------------------------------------------------------- dungeons
  function dungeon() {
    grid.fill(2);
    const open = (cx, cz) => !blocked(cx, cz);
    const carve = (cx, cz) => { if (cx > 1 && cz > 1 && cx < W - 2 && cz < H - 2) grid[cz * W + cx] = 0; };
    const rooms = [];
    const wide = (cx, cz) => { carve(cx, cz); carve(cx + 1, cz); carve(cx, cz + 1); carve(cx + 1, cz + 1); };
    // a corridor two wide that wanders on its way (a third of its steps go sideways)
    function meander(x0, z0, x1, z1) {
      let x = x0, z = z0;
      for (let k = 0; k < 600 && (x !== x1 || z !== z1); k++) {
        wide(x, z);
        const dx = Math.sign(x1 - x), dz = Math.sign(z1 - z), side = rnd() < 0.33;
        if (side) { if (rnd() < 0.5) z += rnd() < 0.5 ? 1 : -1; else x += rnd() < 0.5 ? 1 : -1; x = Math.max(3, Math.min(W - 5, x)); z = Math.max(3, Math.min(H - 5, z)); }
        else if (dx && (!dz || rnd() < 0.5)) x += dx; else z += dz;
      }
      wide(x1, z1);
    }
    // dead ends: corridors that wander off and stop
    function deadEnd(x, z) { let d = Math.floor(rnd() * 4); for (let k = 0, len = 8 + Math.floor(rnd() * 14); k < len; k++) { if (rnd() < 0.25) d = (d + (rnd() < 0.5 ? 1 : 3)) % 4; x = Math.max(3, Math.min(W - 5, x + [1, 0, -1, 0][d])); z = Math.max(3, Math.min(H - 5, z + [0, 1, 0, -1][d])); wide(x, z); } }
    if (def.kind === 'cave' || def.kind === 'mine' || def.kind === 'sandcave') {
      // cellular automata: noise, smoothed five times; the largest open region is kept
      for (let cz = 2; cz < H - 2; cz++) for (let cx = 2; cx < W - 2; cx++) grid[cz * W + cx] = rnd() < 0.44 ? 2 : 0;
      for (let it = 0; it < 5; it++) {
        const g2 = grid.slice();
        for (let cz = 2; cz < H - 2; cz++) for (let cx = 2; cx < W - 2; cx++) { let n = 0; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (blocked(cx + dx, cz + dz)) n++; g2[cz * W + cx] = n >= 5 ? 2 : 0; }
        grid.set(g2);
      }
    } else {
      // rooms (5 to 10 cells) and corridors two wide between each room and the nearest one already placed
      const want = Math.round(W * H / (def.kind === 'catacomb' || def.kind === 'vault' || def.kind === 'temple' ? 260 : def.kind === 'pyramid' ? 300 : 330));   // (bigger places, more rooms: a maze)
      for (let t = 0; t < 1500 && rooms.length < want; t++) {
        const w = 5 + Math.floor(rnd() * 6), h = 5 + Math.floor(rnd() * 5), x = 3 + Math.floor(rnd() * (W - w - 6)), z = 3 + Math.floor(rnd() * (H - h - 6));
        if (rooms.some(r => x < r.x + r.w + 2 && x + w + 2 > r.x && z < r.z + r.h + 2 && z + h + 2 > r.z)) continue;
        const r = { x, z, w, h, cx: x + Math.floor(w / 2), cz: z + Math.floor(h / 2) };
        for (let cz = z; cz < z + h; cz++) for (let cx = x; cx < x + w; cx++) carve(cx, cz);
        if (rooms.length) {
          const o = rooms.reduce((b, q) => Math.hypot(q.cx - r.cx, q.cz - r.cz) < Math.hypot(b.cx - r.cx, b.cz - r.cz) ? q : b);
          meander(r.cx, r.cz, o.cx, o.cz);
          if (rooms.length > 3 && rnd() < 0.3) { const q = rooms[Math.floor(rnd() * rooms.length)]; if (q !== o) meander(r.cx, r.cz, q.cx, q.cz); }   // a loop now and then
        }
        rooms.push(r);
      }
      for (let k = 0; k < rooms.length; k++) if (rnd() < 0.5) { const r = rooms[k]; deadEnd(r.x + Math.floor(rnd() * r.w), r.z + Math.floor(rnd() * r.h)); }
    }
    // keep the largest connected open region
    const reg = new Int32Array(W * H).fill(-1); let best = -1, bestN = 0;
    for (let i = 0, id = 0; i < W * H; i++) {
      if (grid[i] || reg[i] >= 0) continue;
      const q = [i]; reg[i] = id; let n = 0;
      while (q.length) { const c = q.pop(); n++; const cx = c % W, cz = (c / W) | 0; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (cz + dz) * W + cx + dx; if (!blocked(cx + dx, cz + dz) && reg[k] < 0) { reg[k] = id; q.push(k); } } }
      if (n > bestN) { bestN = n; best = id; } id++;
    }
    for (let i = 0; i < W * H; i++) if (!grid[i] && reg[i] !== best) grid[i] = 2;
    // stairs: up near the east, down at the far end (walking distance)
    let up = -1; for (let i = 0; i < W * H; i++) if (!grid[i] && (up < 0 || (i % W) - ((i / W) | 0) * 0.2 > (up % W) - ((up / W) | 0) * 0.2)) up = i;
    // a 3x3 open patch is wanted for each stair: move inward to one
    const roomy = i => { const cx = i % W, cz = (i / W) | 0; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (blocked(cx + dx, cz + dz)) return false; return true; };
    const dist = new Int32Array(W * H).fill(-1);
    { const q = [up]; dist[up] = 0; for (let h = 0; h < q.length; h++) { const c = q[h], cx = c % W, cz = (c / W) | 0; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (cz + dz) * W + cx + dx; if (!blocked(cx + dx, cz + dz) && dist[k] < 0) { dist[k] = dist[c] + 1; q.push(k); } } } }
    let upR = up; for (let i = 0; i < W * H; i++) if (dist[i] >= 0 && roomy(i) && (!roomy(upR) || dist[i] < dist[upR])) upR = i;
    let down = upR; for (let i = 0; i < W * H; i++) if (dist[i] > dist[down] && roomy(i)) down = i;
    const cell = i => [i % W, (i / W) | 0], ctr = i => [wx(i % W) + 0.5, wz((i / W) | 0) + 0.5];
    // ---- walls: every blocked cell next to the floor; tall behind the floor, low in front of it
    const cave = def.kind === 'cave' || def.kind === 'mine' || def.kind === 'sandcave';
    const TEMPLE = def.kind === 'temple';                 // the Heartrot: a drowned temple, dark carved stone, pools of rot
    const WALL = PALE ? (def.kind === 'mine' ? mix(ROCK, hex(0x6a2a24), 0.35) : def.kind === 'catacomb' ? hex(0xb0aa9c) : hex(0x8e8a96)) : EMBER ? (cave ? mix(ROCK, hex(0x5a2a1a), 0.25) : hex(0x4a3e38)) : SEA ? (cave ? mix(ROCK, hex(0x3e6a6a), 0.35) : hex(0x6a7a74)) : ICE ? (cave ? mix(ICEC, ROCK, 0.5) : hex(0x7a8696)) : TEMPLE ? hex(0x4a4234) : SWAMP ? (cave ? ROCK : hex(0x4c5444)) : cave ? (def.kind === 'mine' ? mix(ROCK, hex(0x7a5a3a), 0.3) : ROCK) : def.kind === 'vault' ? hex(0x6a5640) : def.kind === 'pyramid' ? hex(0xb89a6a) : def.kind === 'catacomb' ? hex(0x5c564c) : STONE;
    for (let cz = 0; cz < H; cz++) for (let cx = 0; cx < W; cx++) {
      if (!blocked(cx, cz)) continue;
      let near = false; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (!blocked(cx + dx, cz + dz)) near = true;
      if (!near) continue;
      const front = open(cx, cz - 1) || open(cx - 1, cz) || open(cx - 1, cz - 1);   // the floor lies north / west: the wall stands before it
      const behind = open(cx, cz + 1) || open(cx + 1, cz) || open(cx + 1, cz + 1);
      const tall = behind && !front;
      const x = wx(cx) + 0.5, z = wz(cz) + 0.5;
      const ht = tall ? (cave ? 2.4 + rnd() * 1.2 : 2.8) : (cave ? 0.5 + rnd() * 0.4 : 0.55);
      MAT(cave ? 'rock' : 'stonewall');
      const tone = mul(WALL, 0.75 + rnd() * 0.35);
      if (cave) box(x + (rnd() - 0.5) * 0.25, 0, z + (rnd() - 0.5) * 0.25, 1.2, ht, 1.2, tone, { ry: (rnd() - 0.5) * 0.4, top: mul(tone, 0.6) });
      else box(x, 0, z, 1.0, ht, 1.0, tone, { top: mul(tone, 0.45) });
      if (TEMPLE && tall && open(cx, cz + 1)) {          // its carving: bands across the wall, a pilaster every third cell
        box(x, 0.5, z + 0.52, 1.0, 0.16, 0.06, mul(tone, 1.35)); box(x, 2.2, z + 0.52, 1.0, 0.2, 0.06, mul(tone, 1.4));
        if ((cx + cz) % 3 === 0) { box(x, 0, z + 0.45, 0.62, 3.3, 0.3, mul(tone, 1.15), { top: mul(tone, 0.5) }); for (const yb of [0.9, 1.6, 2.5]) box(x, yb, z + 0.6, 0.7, 0.14, 0.08, hex(0x8a6a3a)); }
      }
      if (!cave && tall && (cx * 7 + cz * 3) % 5 === 0 && open(cx, cz + 1)) { fire(x, 1.7, z + 0.6, 0.55); }   // a torch on the wall
    }
    // ---- floor
    for (let cz = 0; cz < H; cz++) for (let cx = 0; cx < W; cx++) {
      if (blocked(cx, cz)) continue;
      const x = wx(cx), z = wz(cz);
      const base = PALE ? (def.kind === 'mine' ? mix(hex(0x3a2622), hex(0x5a3a32), fbm(x * 0.3, z * 0.3)) : mix(hex(0x5e5a62), hex(0x7a7680), fbm(x * 0.4, z * 0.4))) : EMBER ? (cave ? mix(hex(0x2a2422), hex(0x3e3430), fbm(x * 0.3, z * 0.3)) : mix(hex(0x2e2826), hex(0x423a36), fbm(x * 0.4, z * 0.4))) : SEA ? (cave ? mix(hex(0x6a6a5a), hex(0x8a8a72), fbm(x * 0.3, z * 0.3)) : mix(hex(0x56645e), hex(0x6e7e76), fbm(x * 0.4, z * 0.4))) : ICE ? (cave ? mix(hex(0xb8cce0), hex(0xdce8f4), fbm(x * 0.3, z * 0.3)) : mix(hex(0x6a7684), hex(0x8a96a4), fbm(x * 0.4, z * 0.4))) : TEMPLE ? mix(hex(0x2e2a22), hex(0x403a2e), fbm(x * 0.4, z * 0.4)) : SWAMP ? (cave ? mix(MUD_A, hex(0x2c2c1c), fbm(x * 0.3, z * 0.3)) : mix(hex(0x3c4436), hex(0x4c5444), fbm(x * 0.4, z * 0.4))) : def.kind === 'sandcave' ? mix(hex(0xa07c52), hex(0x7a5a3c), fbm(x * 0.3, z * 0.3)) : cave ? (def.kind === 'mine' ? mix(hex(0x6a5a44), DIRT_DARK, fbm(x * 0.3, z * 0.3)) : mix(ROCK_DARK, hex(0x5a4a38), fbm(x * 0.3, z * 0.3))) : mix(STONE_DARK, STONE, fbm(x * 0.4, z * 0.4) * 0.6);
      MAT(PALE ? (def.kind === 'mine' ? 'dirt' : 'darkstone') : EMBER ? (cave ? 'mud' : 'darkstone') : SEA ? (cave ? 'sand' : 'cobble') : ICE ? (cave ? 'sand' : 'darkstone') : TEMPLE ? 'darkstone' : SWAMP ? (cave ? 'mud' : 'moss') : def.kind === 'sandcave' ? 'sand' : cave ? (def.kind === 'mine' ? 'dirt' : 'mud') : def.kind === 'catacomb' || def.kind === 'vault' ? 'darkstone' : 'cobble');
      const q = [[x, z], [x, z + 1], [x + 1, z + 1], [x + 1, z]].map(([px, pz]) => [px, 0, pz]);
      poly(chunkAt(x + 0.5, z + 0.5), q, q.map(([px, , pz]) => mul(base, 0.85 + vnoise(px * 1.5, pz * 1.5) * 0.3)), [0, 1, 0], true);
    }
    // ---- things in the rooms
    const decor = (cx, cz) => !blocked(cx, cz) && roomy(cz * W + cx) && Math.hypot(cx - cell(upR)[0], cz - cell(upR)[1]) > 3 && Math.hypot(cx - cell(down)[0], cz - cell(down)[1]) > 3;
    const bowl = (x, z) => { MAT('stonewall'); box(x, 0, z, 0.55, 0.25, 0.55, hex(0x3a3428)); prism(x, 0.25, z, 0.16, 0.13, 0.75, 6, hex(0x5a4a34)); MAT('plain'); prism(x, 1.0, z, 0.24, 0.48, 0.24, 8, hex(0x8a6a3a), { ao: 1.2 }); fire(x, 1.2, z, 0.75); };   // a fire bowl on its pedestal
    const skull = (x, y, z) => { MAT('plain'); box(x, y, z, 0.42, 0.36, 0.38, hex(0x9a8a6a)); box(x - 0.1, y + 0.16, z + 0.2, 0.1, 0.08, 0.02, hex(0x100a06)); box(x + 0.1, y + 0.16, z + 0.2, 0.1, 0.08, 0.02, hex(0x100a06)); };
    if (TEMPLE) for (const r of rooms) {
      // a big room: its middle sunk into a pool of rot behind a low carved rim, skulls at the corners, steps down on the
      // south; a smaller one: thick banded pillars at its corners. Fire bowls, roots creeping from the walls, stains
      const px0 = r.x + 2, pz0 = r.z + 2, px1 = r.x + r.w - 3, pz1 = r.z + r.h - 3;
      let ok = r.w >= 7 && r.h >= 7 && rnd() < 0.75;
      for (let cz = pz0 - 1; ok && cz <= pz1 + 1; cz++) for (let cx = px0 - 1; ok && cx <= px1 + 1; cx++) if (!decor(cx, cz)) ok = false;
      if (ok) {
        for (let cz = pz0; cz <= pz1; cz++) for (let cx = px0; cx <= px1; cx++) block(cx, cz, 1);
        const xa = wx(px0), xb = wx(px1 + 1), za = wz(pz0), zb = wz(pz1 + 1);
        const liq = PALE ? [GHOST_A, GHOST_B, GHOST_A, hex(0xa8b8d0)] : EMBER ? [LAVA_A, LAVA_B, LAVA_A, hex(0xff8020)] : SEA ? [SEA_A, SEA_B, SEA_A, hex(0x2a5a66)] : ICE ? [hex(0x9ac8e8), hex(0xb8dcf0), hex(0x9ac8e8), hex(0xc8e4f4)] : [hex(0x1c0604), hex(0x120403), hex(0x1a0604), hex(0x140504)];   // (the Throne Hall: frozen)
        MAT('plain'); state.emit = EMBER || PALE; poly(chunkAt((xa + xb) / 2, (za + zb) / 2), [[xa, 0.02, za], [xa, 0.02, zb], [xb, 0.02, zb], [xb, 0.02, za]], liq, [0, 1, 0], true); state.emit = false;   // (the Forge's lava glows)
        MAT('stonewall');
        const rim = PALE ? hex(0x8e8a82) : EMBER ? hex(0x3a3230) : SEA ? hex(0x5e6e68) : ICE ? hex(0x7a8696) : hex(0x4a4234), rimT = PALE ? hex(0xd0ccc0) : EMBER ? hex(0x5a4e48) : SEA ? hex(0x8a9a92) : ICE ? hex(0xc8d4e0) : hex(0x6a5a40);
        box((xa + xb) / 2, 0, za, xb - xa + 0.3, 0.38, 0.3, rim, { top: rimT }); box((xa + xb) / 2, 0, zb, xb - xa + 0.3, 0.38, 0.3, rim, { top: rimT });
        box(xa, 0, (za + zb) / 2, 0.3, 0.38, zb - za, rim, { top: rimT }); box(xb, 0, (za + zb) / 2, 0.3, 0.38, zb - za, rim, { top: rimT });
        for (const [x, z] of [[xa, za], [xb, za], [xa, zb], [xb, zb]]) skull(x, 0.38, z);
        const sx = (xa + xb) / 2; for (let k = 0; k < 2; k++) box(sx, 0, zb - 0.35 - k * 0.35, 1.6, 0.26 - k * 0.12, 0.34, hex(0x3e382c), { top: hex(0x5a4e3a) });   // steps down into it
        for (let k = 0; k < 3; k++) box(xa + 0.5 + rnd() * (xb - xa - 1), 0.03, za + 0.5 + rnd() * (zb - za - 1), 0.5, 0.06, 0.3, BONE, { ry: rnd() * 3 });   // what floats in it
      } else if (r.w >= 6 && r.h >= 6) for (const [px, pz] of [[r.x + 1, r.z + 1], [r.x + r.w - 2, r.z + 1], [r.x + 1, r.z + r.h - 2], [r.x + r.w - 2, r.z + r.h - 2]]) {
        if (!decor(px, pz)) continue;
        block(px, pz); const x = wx(px) + 0.5, z = wz(pz) + 0.5;
        MAT('stonewall'); box(x, 0, z, 0.95, 3.4, 0.95, PALE ? hex(0x8e8a82) : EMBER ? hex(0x3a3230) : SEA ? hex(0x5e6e68) : ICE ? hex(0x7a8696) : hex(0x4a4234), { top: PALE ? hex(0xd0ccc0) : EMBER ? hex(0x5a4e48) : SEA ? hex(0x8a9a92) : ICE ? hex(0xc8d4e0) : hex(0x2a2620) });
        for (const yb of [0.4, 1.3, 2.2, 3.0]) box(x, yb, z, 1.05, 0.16, 1.05, hex(0x7a5e36));   // its bands, bronze gone dark
      }
      for (const [px, pz] of [[r.x, r.z + r.h - 1], [r.x + r.w - 1, r.z + r.h - 1], [r.x + r.w - 1, r.z]]) if (rnd() < 0.6 && decor(px, pz)) { block(px, pz, 1); bowl(wx(px) + 0.5, wz(pz) + 0.5); }
      MAT('bark'); for (let k = 0; k < 3; k++) { const px = r.x + Math.floor(rnd() * r.w); if (!blocked(px, r.z)) { const x = wx(px) + 0.5, z = wz(r.z) + 0.15; prism(x, 0, z, 0.12, 0.05, 2.6, 4, hex(0x3a2a1a), { cap: false, tilt: [(rnd() - 0.5) * 0.8, 0.6] }); } }   // roots
      MAT('plain'); for (let k = 0; k < 5; k++) { const px = r.x + Math.floor(rnd() * r.w), pz = r.z + Math.floor(rnd() * r.h); if (!blocked(px, pz)) { const x = wx(px) + rnd(), z = wz(pz) + rnd(); box(x, 0, z, 0.35 + rnd() * 0.4, 0.012, 0.25 + rnd() * 0.3, hex(0x1e0a06), { ry: rnd() * 3 }); } }   // stains
    }
    if (!cave && !TEMPLE) for (const r of rooms) {
      if (r.w >= 8 && r.h >= 7 && rnd() < 0.7) for (const [px, pz] of [[r.x + 1, r.z + 1], [r.x + r.w - 2, r.z + 1], [r.x + 1, r.z + r.h - 2], [r.x + r.w - 2, r.z + r.h - 2]]) {
        if (!decor(px, pz)) continue; block(px, pz); MAT('stonewall'); prism(wx(px) + 0.5, 0, wz(pz) + 0.5, 0.36, 0.3, 2.6, 8, mix(STONE, STONE_PALE, rnd() * 0.5));
      }
      const n = 1 + Math.floor(rnd() * 3);
      for (let k = 0; k < n; k++) {
        const px = r.x + 2 + Math.floor(rnd() * Math.max(1, r.w - 4)), pz = r.z + 2 + Math.floor(rnd() * Math.max(1, r.h - 4));
        if (!decor(px, pz) || !decor(px + 1, pz)) continue;
        block(px, pz, 1); block(px + 1, pz, 1);
        const x = wx(px) + 1, z = wz(pz) + 0.5;
        MAT('stonewall'); box(x, 0, z, 2.0, 0.7, 0.9, mix(STONE_DARK, STONE, rnd()), { top: STONE_PALE }); box(x, 0.7, z, 2.1, 0.12, 1.0, STONE_PALE);   // a sarcophagus
      }
      if (rnd() < 0.6) { const px = r.cx, pz = r.cz; if (decor(px, pz)) { block(px, pz, 1); brazier(wx(px) + 0.5, wz(pz) + 0.5); } }
      MAT('plain');
      for (let k = 0; k < 4; k++) { const px = r.x + Math.floor(rnd() * r.w), pz = r.z + Math.floor(rnd() * r.h); if (!blocked(px, pz)) { const x = wx(px) + rnd(), z = wz(pz) + rnd(); box(x, 0, z, 0.32, 0.08, 0.08, BONE, { ry: rnd() * 3 }); box(x + 0.1, 0, z + 0.06, 0.13, 0.12, 0.13, BONE); } }
    } else {
      for (let k = 0; k < (W * H) / 40; k++) {                                    // stalagmites, ice spikes
        const cx = 2 + Math.floor(rnd() * (W - 4)), cz = 2 + Math.floor(rnd() * (H - 4));
        if (!decor(cx, cz)) continue;
        block(cx, cz, def.kind === 'mine' ? 1 : 2);   // (a stalagmite stops sight; a mine's timbers do not)
        const x = wx(cx) + 0.5, z = wz(cz) + 0.5;
        if (def.kind === 'mine') { MAT('planks'); box(x - 0.45, 0, z, 0.22, 2.4, 0.22, hex(0x5a3e26)); box(x + 0.45, 0, z, 0.22, 2.4, 0.22, hex(0x5a3e26)); box(x, 2.4, z, 1.3, 0.22, 0.26, hex(0x6a4a2e)); if (rnd() < 0.3) fire(x, 1.6, z + 0.2, 0.4); }   // timber supports, a lantern
        else { MAT('rock'); prism(x, 0, z, 0.35 + rnd() * 0.2, 0.05, 1.0 + rnd() * 1.6, 6, mix(ROCK_DARK, ROCK, rnd())); }
      }
      for (let k = 0; k < (W * H) / 260; k++) { const cx = 2 + Math.floor(rnd() * (W - 4)), cz = 2 + Math.floor(rnd() * (H - 4)); if (decor(cx, cz)) { block(cx, cz, 1); brazier(wx(cx) + 0.5, wz(cz) + 0.5); } }
    }
    // ---- props (their cells are blocked once everything is built: the floor runs under them)
    const nearStairs = (cx, cz) => Math.hypot(cx - cell(upR)[0], cz - cell(upR)[1]) < 4 || Math.hypot(cx - cell(down)[0], cz - cell(down)[1]) < 4;
    if (!cave) for (const r of rooms) {
      // the openings of each side: a run of exactly two open cells between walls, the corridor going on beyond
      const sides = [[r.x, r.z - 1, 1, 0, 0, -1], [r.x, r.z + r.h, 1, 0, 0, 1], [r.x - 1, r.z, 0, 1, -1, 0], [r.x + r.w, r.z, 0, 1, 1, 0]];
      for (const [sx, sz, dx, dz, ox, oz] of sides) {
        const len = dx ? r.w : r.h;
        for (let k = 0; k < len - 1; k++) {
          const ax = sx + dx * k, az = sz + dz * k, bx = ax + dx, bz = az + dz;
          if (!free1(ax, az) || !free1(bx, bz) || !blocked(ax - dx, az - dz) || !blocked(bx + dx, bz + dz)) continue;
          if (blocked(ax + ox, az + oz) || blocked(bx + ox, bz + oz) || nearStairs(ax, az) || rnd() > 0.6) continue;
          prop(0, ax, az, dx ? 0 : 1); k++;
        }
      }
      if (rnd() < 0.45) {                                                        // a chest against the north wall
        const cx = r.x + 1 + Math.floor(rnd() * Math.max(1, r.w - 2)), cz = r.z;
        if (free1(cx, cz) && blocked(cx, cz - 1) && !nearStairs(cx, cz)) chestAt(cx, cz);
      }
      if (rnd() < 0.5) { const [cx, cz] = rnd() < 0.5 ? [r.x, r.z + r.h - 2] : [r.x + r.w - 2, r.z + r.h - 2]; if (!nearStairs(cx, cz)) cluster(cx, cz); }
    } else {
      for (let k = 0; k < (W * H) / 650; k++) { const cx = 3 + Math.floor(rnd() * (W - 6)), cz = 3 + Math.floor(rnd() * (H - 6)); if (free1(cx, cz) && roomy(cz * W + cx) && !nearStairs(cx, cz)) chestAt(cx, cz); }
      for (let k = 0; k < (W * H) / (def.kind === 'mine' ? 220 : 500); k++) { const cx = 3 + Math.floor(rnd() * (W - 6)), cz = 3 + Math.floor(rnd() * (H - 6)); if (free1(cx, cz) && roomy(cz * W + cx) && !nearStairs(cx, cz)) cluster(cx, cz); }
    }
    // ---- the stairs: up (steps rising to the north) and down (a dark well with steps)
    const [ux, uz] = ctr(upR), [dx, dz] = ctr(down);
    MAT(cave ? 'rock' : 'stonewall');
    for (let k = 0; k < 4; k++) box(ux, 0, uz - 0.3 - k * 0.3, 1.8, 0.2 + k * 0.25, 0.3, mul(STONE_PALE, 1 - k * 0.1));
    fire(ux - 1.2, 1.0, uz - 0.8, 0.5);
    MAT('plain'); state.emit = true;
    poly(chunkAt(dx, dz), [[dx - 0.9, 0.02, dz - 0.9], [dx + 0.9, 0.02, dz - 0.9], [dx + 0.9, 0.02, dz + 0.9], [dx - 0.9, 0.02, dz + 0.9]], BLACK, [0, 1, 0]);
    state.emit = false;
    if (def.down) { MAT('stonewall'); for (const [ox, oz, sx, sz] of [[0, -1.0, 2.2, 0.25], [-1.0, 0, 0.25, 2.2], [1.0, 0, 0.25, 2.2]]) box(dx + ox, 0, dz + oz, sx, 0.3, sz, STONE_PALE); fire(dx + 1.3, 1.0, dz - 1.0, 0.5); }
    out.up = { box: [ux - 0.9, uz - 1.3, ux + 0.9, uz - 0.2], arrive: [ux, uz + 1.2] };
    if (def.down) out.down = { box: [dx - 0.7, dz - 0.7, dx + 0.7, dz + 0.7], arrive: [dx, dz + 1.8] };
    // the stairs' own cells stay open (they are walked into); a step behind the up stairs is solid
    out.start = out.up.arrive;
    if (def.wp) {                                          // somewhere in the middle third of the way down (by walking), in a room
      let maxD = 0; for (let i = 0; i < W * H; i++) maxD = Math.max(maxD, dist[i]);
      const cand = [];
      for (let cz = 3; cz < H - 3; cz++) for (let cx = 3; cx < W - 3; cx++) {
        const d = dist[cz * W + cx]; if (d < maxD * 0.33 || d > maxD * 0.66) continue;
        let ok = true; for (let dz = -2; dz <= 2 && ok; dz++) for (let dx = -2; dx <= 2 && ok; dx++) if (blocked(cx + dx, cz + dz) || taken.has((cz + dz) * W + cx + dx)) ok = false;   // (nor on a prop: they block only later)
        if (ok) cand.push([cx, cz]);
      }
      if (cand.length) { const [cx, cz] = cand[Math.floor(rnd() * cand.length)]; out.wp = [wx(cx) + 0.5, wz(cz) + 0.5]; }
    }
    if (def.wp && !out.wp) {
      const [ucx, ucz] = cell(upR);
      for (let r = 3; r < 14 && !out.wp; r++) for (let k = 0; k < 20 && !out.wp; k++) {
        const cx = ucx + Math.round(Math.cos(k / 20 * 6.283) * r), cz = ucz + Math.round(Math.sin(k / 20 * 6.283) * r);
        let ok = true; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (blocked(cx + dx, cz + dz)) ok = false;
        if (ok) out.wp = [wx(cx) + 0.5, wz(cz) + 0.5];
      }
    }
    if (def.boss || def.quest !== undefined) out.boss = [dx, dz];
    for (let i = 0; out.spawns.length < 64 && i < 9000; i++) {
      const cx = 2 + Math.floor(rnd() * (W - 4)), cz = 2 + Math.floor(rnd() * (H - 4));
      if (blocked(cx, cz) || dist[cz * W + cx] < 8) continue;
      out.spawns.push([wx(cx) + 0.5, wz(cz) + 0.5]);
    }
  }

  const stem = def.kind === 'interior' ? `sd_${def.id}` : `a${def.act}_${def.id}`;   // (Act III's: a3_*)
  const stats = S.writeTextured(`assets/${stem}.glb`, stem.replace(/_/g, ''), stem.replace(/_/g, ''));
  console.log(`${def.id}: ${stats.chunks} chunks, ${stats.tris} tris, ${lights.length} lights, ${out.spawns.length} spawns, ${out.props.filter(q => !q.type).length} doors, ${out.props.filter(q => q.type === 1 || q.type === 2).length} chests, ${out.props.filter(q => q.type > 2).length} crates and barrels`);
  return { ...out, grid, lights };
}

// ---------------------------------------------------------------- build all, link, write the header
const built = {};
AREAS.forEach((a, i) => { built[a.id] = build(a, 1234 + i * 977); });
AREAS2.forEach((a, i) => { built[a.id] = build(a, 4321 + i * 977); });
SIDES.forEach((a, i) => { built[a.id] = build(a, 7777 + i * 977); });
AREAS3.forEach((a, i) => { built[a.id] = build(a, 9191 + i * 977); });
AREAS4.forEach((a, i) => { built[a.id] = build(a, 6161 + i * 977); });
AREAS5.forEach((a, i) => { built[a.id] = build(a, 5151 + i * 977); });
AREAS6.forEach((a, i) => { built[a.id] = build(a, 4141 + i * 977); });
AREAS7.forEach((a, i) => { built[a.id] = build(a, 3131 + i * 977); });
// the doors one can go in by: Stormreach's houses (its map: tools/export_town.mts), Sunscar Post's (the three nearest its
// square)
const TOWNMAP = JSON.parse(fs.readFileSync('out/town_stormreach.json', 'utf8'));
const DOORS = { TOWN: {}, post: built.post.doors.slice().sort((p, q) => p.d - q.d), mire: built.mire.doors.slice().sort((p, q) => p.d - q.d), rime: built.rime.doors.slice().sort((p, q) => p.d - q.d), forge: built.forge.doors.slice().sort((p, q) => p.d - q.d), harbor: built.harbor.doors.slice().sort((p, q) => p.d - q.d) };
for (const b of TOWNMAP.buildings) {
  if (b.face !== 's') continue;
  const x = b.doorX - TOWNMAP.W / 2 + 0.5, z = b.y + b.h - TOWNMAP.H / 2;                // (the door's middle, on the house's front)
  DOORS.TOWN[b.id] = { x, z };
}
const doorOf = d => DOORS[d.town][d.door];
const gy = fs.readFileSync('src/area_graveyard.h', 'utf8');
const gyVal = n => gy.match(new RegExp(`${n}\\[\\d\\] = \\{([^}]*)\\}`))[1].split(',').map(v => parseFloat(v));
const GY = { southArrive: gyVal('gy_south_arrive'), cryptArrive: gyVal('gy_crypt_arrive') };
const tn = fs.readFileSync('src/area_town.h', 'utf8');
const TN_ARRIVE = tn.match(/tn_arrive\[2\] = \{([^}]*)\}/)[1].split(',').map(v => parseFloat(v));
const OPP = { east: 'west', west: 'east', north: 'south', south: 'north' };
const FACE = { east: Math.PI / 2, west: -Math.PI / 2, north: Math.PI, south: 0 };   // heading when walking that way
const R = { W: -Math.PI / 2, E: Math.PI / 2, S: 0, N: Math.PI };
const f = v => `${v.toFixed(2)}f`;
fs.mkdirSync('filesystem', { recursive: true });
const gate = (box, dest, at, rot) => `{${box.map(f).join(', ')}, ${enumName(dest)}, ${f(at[0])}, ${f(at[1])}, ${f(rot)}}`;
// where one arrives in `to` coming from `from`, and facing which way
function arrival(to, from) {
  if (byId[from] && byId[from].kind === 'interior') { const o = doorOf(byId[from]); return [[o.x, o.z + 1.15], R.S]; }   // out of a house: before its door, walking on
  if (to === 'TOWN') return [TN_ARRIVE, FACE.east];
  if (byId[to] && byId[to].kind === 'interior') return [built[to].start, R.N];
  if (to === 'GRAVEYARD') return from === 'crypt1' ? [GY.cryptArrive, R.S] : [GY.southArrive, FACE.north];
  const b = built[to], d = byId[to];
  if (d.kind === 'outdoor') {
    const side = Object.keys(d.exits).find(k => d.exits[k] === from);
    if (side) return [b.sides[side].arrive, FACE[OPP[side]]];          // came in by that side: walking on, away from it
    return [b.entrance.arrive, R.S];
  }
  if (d.up === from) return [b.up.arrive, R.S];
  return [b.down.arrive, R.S];
}
let h = '// Generated by tools/build_acts.mjs. Do not edit.\n#pragma once\n#include <stdint.h>\n\n';
h += `enum { ${AREAS.map((a, i) => `${enumName(a.id)} = ${FIRST + i}`).join(', ')}, AREA_A1_END };   // (Act II's places follow: act2.h)\n\n`;
for (const a of AREAS) {
  const b = built[a.id], P = `a1_${a.id}`;
  fs.writeFileSync(`filesystem/${P}.grid`, Buffer.from(b.grid));   // (its collision grid: read when the hero comes, not kept in memory)
  h += `static const float ${P}_lights[${Math.max(1, b.lights.length)}][3] = {${b.lights.map(l => `{${l.map(f).join(', ')}}`).join(', ') || '{0, 0, 0}'}};\n`;
  h += `static const float ${P}_spawns[${b.spawns.length}][2] = {${b.spawns.map(s => `{${s.map(f).join(', ')}}`).join(', ')}};\n`;
  h += `static const PropDef ${P}_props[${Math.max(1, b.props.length)}] = {${b.props.map(q => `{${q.type}, ${q.axis}, ${q.cx}, ${q.cz}}`).join(', ') || '{0}'}};\n`;
}
h += '\n// the places of Act 1 (the town and the Graveyard are made in areas_init)\nstatic void act1_init(Area *areas) {\n';
for (const a of AREAS) {
  const b = built[a.id], gates = [];
  if (a.kind === 'outdoor') {
    for (const [side, to] of Object.entries(a.exits)) if (!isSide(to)) gates.push(gate(b.sides[side].box, to, ...arrival(to, a.id)));
    gates.push(gate(b.entrance.box, a.entrance, ...arrival(a.entrance, a.id)));
  } else {
    gates.push(gate(b.up.box, a.up, ...arrival(a.up, a.id)));
    if (a.down) gates.push(gate(b.down.box, a.down, ...arrival(a.down, a.id)));
  }
  h += `  areas[${enumName(a.id)}] = (Area){ .name = "${a.name}", .song = "${a.song}", .file = "rom:/a1_${a.id}.t3dm", .w = ${a.W}, .h = ${a.H}, .gridFile = "rom:/a1_${a.id}.grid",\n`;
  h += `    .nLights = ${b.lights.length}, .lights = a1_${a.id}_lights, .nSpawns = ${b.spawns.length}, .spawns = a1_${a.id}_spawns, .start = {${b.start.map(f).join(', ')}},\n`;
  h += `    .nProps = ${b.props.length}, .props = a1_${a.id}_props,\n`;
  h += `    .lvl0 = ${a.lvl[0]}, .lvl1 = ${a.lvl[1]}, .dark = ${a.kind === 'outdoor' ? 0 : 1},${b.wp ? ` .hasWp = 1, .wp = {${b.wp.map(f).join(', ')}},` : ''}${b.boss ? ` .hasBoss = 1, .boss = {${b.boss.map(f).join(', ')}},` : ''} .nGates = ${gates.length}, .gates = {${gates.join(', ')}} };\n`;
}
// the Graveyard's ways out to Act 1
h += `}\n// the Graveyard's south gate (to the Fields) and its open crypt; the town's west gate (to the Fields)\nstatic const Gate a1_graveyard_gates[2] = {${gate([...gyVal('gy_south_gate')], 'fields', ...arrival('fields', 'GRAVEYARD'))}, ${gate([...gyVal('gy_crypt_gate')], 'crypt1', ...arrival('crypt1', 'GRAVEYARD'))}};\n`;
{ const [p, r] = arrival('fields', 'TOWN'); h += `static const float a1_town_west_arrive[3] = {${f(p[0])}, ${f(p[1])}, ${f(r)}};\n`; }
fs.writeFileSync('src/act1.h', h);
console.log(`wrote src/act1.h: ${AREAS.length} places`);

// Act II: its places numbered on from Act I's; its town is one of them (AREA_POST)
h = '// Generated by tools/build_acts.mjs. Do not edit.\n#pragma once\n#include <stdint.h>\n\n';
h += `enum { ${AREAS2.map((a, i) => `${enumName(a.id)} = AREA_A1_END + ${i}`).join(', ')}, AREA_A2_END };   // (the side places follow: sides.h)\n\n`;
for (const a of AREAS2) {
  const b = built[a.id], P = `a2_${a.id}`;
  fs.writeFileSync(`filesystem/${P}.grid`, Buffer.from(b.grid));   // (its collision grid: read when the hero comes, not kept in memory)
  h += `static const float ${P}_lights[${Math.max(1, b.lights.length)}][3] = {${b.lights.map(l => `{${l.map(f).join(', ')}}`).join(', ') || '{0, 0, 0}'}};\n`;
  h += `static const float ${P}_spawns[${Math.max(1, b.spawns.length)}][2] = {${b.spawns.map(s => `{${s.map(f).join(', ')}}`).join(', ') || '{0, 0}'}};\n`;
  h += `static const PropDef ${P}_props[${Math.max(1, b.props.length)}] = {${b.props.map(q => `{${q.type}, ${q.axis}, ${q.cx}, ${q.cz}}`).join(', ') || '{0}'}};\n`;
}
h += '\n// the places of Act II\nstatic void act2_init(Area *areas) {\n';
for (const a of AREAS2) {
  const b = built[a.id], gates = [];
  if (a.kind === 'outdoor') {
    for (const [side, to] of Object.entries(a.exits)) if (!isSide(to)) gates.push(gate(b.sides[side].box, to, ...arrival(to, a.id)));
    if (a.entrance && !isSide(a.entrance)) gates.push(gate(b.entrance.box, a.entrance, ...arrival(a.entrance, a.id)));
  } else {
    gates.push(gate(b.up.box, a.up, ...arrival(a.up, a.id)));
    if (a.down) gates.push(gate(b.down.box, a.down, ...arrival(a.down, a.id)));
  }
  h += `  areas[${enumName(a.id)}] = (Area){ .name = "${a.name}", .song = "${a.song}", .file = "rom:/a2_${a.id}.t3dm", .w = ${a.W}, .h = ${a.H}, .gridFile = "rom:/a2_${a.id}.grid",\n`;
  h += `    .nLights = ${b.lights.length}, .lights = a2_${a.id}_lights, .nSpawns = ${b.spawns.length}, .spawns = a2_${a.id}_spawns, .start = {${b.start.map(f).join(', ')}},\n`;
  h += `    .nProps = ${b.props.length}, .props = a2_${a.id}_props,\n`;
  h += `    .act = 1, .lvl0 = ${a.lvl[0]}, .lvl1 = ${a.lvl[1]}, .dark = ${a.kind === 'outdoor' ? 0 : 1},${b.wp ? ` .hasWp = 1, .wp = {${b.wp.map(f).join(', ')}},` : ''}${b.boss ? ` .hasBoss = 1, .boss = {${b.boss.map(f).join(', ')}},` : ''} .nGates = ${gates.length}, .gates = {${gates.join(', ')}} };\n`;
}
h += '}\n';
fs.writeFileSync('src/act2.h', h);

// the side places: numbered after Act II's; the ways to them from the acts' places are added here
h = '// Generated by tools/build_acts.mjs. Do not edit.\n#pragma once\n#include <stdint.h>\n\n';
h += `enum { ${SIDES.map((a, i) => `${enumName(a.id)} = AREA_A2_END + ${i}`).join(', ')}, AREA_COUNT };\n\n`;
for (const a of SIDES) {
  const b = built[a.id], P = `sd_${a.id}`;
  fs.writeFileSync(`filesystem/${P}.grid`, Buffer.from(b.grid));   // (its collision grid: read when the hero comes, not kept in memory)
  h += `static const float ${P}_lights[${Math.max(1, b.lights.length)}][3] = {${b.lights.map(l => `{${l.map(f).join(', ')}}`).join(', ') || '{0, 0, 0}'}};\n`;
  h += `static const float ${P}_spawns[${Math.max(1, b.spawns.length)}][2] = {${b.spawns.map(s => `{${s.map(f).join(', ')}}`).join(', ') || '{0, 0}'}};\n`;
  h += `static const PropDef ${P}_props[${Math.max(1, b.props.length)}] = {${b.props.map(q => `{${q.type}, ${q.axis}, ${q.cx}, ${q.cz}}`).join(', ') || '{0}'}};\n`;
}
const addGate = (id, g) => `  areas[${enumName(id)}].gates[areas[${enumName(id)}].nGates++] = (Gate)${g};\n`;
h += '\n// the side places, and the ways to them\nstatic void sides_init(Area *areas) {\n';
for (const a of SIDES) {
  const b = built[a.id], gates = [];
  if (a.kind === 'interior') gates.push(gate(b.exit.box, a.town, ...arrival(a.town, a.id)));
  else if (a.kind === 'outdoor') {
    for (const [side, to] of Object.entries(a.exits)) gates.push(gate(b.sides[side].box, to, ...arrival(to, a.id)));
    if (a.entrance) gates.push(gate(b.entrance.box, a.entrance, ...arrival(a.entrance, a.id)));
  } else {
    gates.push(gate(b.up.box, a.up, ...arrival(a.up, a.id)));
    if (a.down) gates.push(gate(b.down.box, a.down, ...arrival(a.down, a.id)));
  }
  const file = a.kind === 'interior' ? `sd_${a.id}` : `a${a.act}_${a.id}`;
  h += `  areas[${enumName(a.id)}] = (Area){ .name = "${a.name}", .song = "${a.song}", .file = "rom:/${file}.t3dm", .w = ${a.W}, .h = ${a.H}, .gridFile = "rom:/sd_${a.id}.grid",\n`;
  h += `    .nLights = ${b.lights.length}, .lights = sd_${a.id}_lights, .nSpawns = ${a.kind === 'interior' ? 0 : b.spawns.length}, .spawns = sd_${a.id}_spawns, .start = {${b.start.map(f).join(', ')}},\n`;
  h += `    .nProps = ${b.props.length}, .props = sd_${a.id}_props,${a.kind === 'interior' ? ` .inside = 1, .nSpots = ${b.spots.length}, .spots = {${b.spots.map(q => `{${q.map(f).join(', ')}}`).join(', ')}},` : ''}\n`;
  h += `    .act = ${a.act - 1}, .lvl0 = ${a.lvl ? a.lvl[0] : 0}, .lvl1 = ${a.lvl ? a.lvl[1] : 0}, .dark = ${a.kind === 'outdoor' ? 0 : 1},${a.quest !== undefined ? ` .quest = ${a.quest + 1}, .boss = {${b.boss.map(f).join(', ')}},` : ''} .nGates = ${gates.length}, .gates = {${gates.join(', ')}} };\n`;
}
// the ways in: the acts' places' exits and entrances to side places, the towns' doors
for (const a of [...AREAS, ...AREAS2]) {
  if (a.kind !== 'outdoor') continue;
  const b = built[a.id];
  for (const [side, to] of Object.entries(a.exits)) if (isSide(to)) h += addGate(a.id, gate(b.sides[side].box, to, ...arrival(to, a.id)));
  if (a.entrance && isSide(a.entrance)) h += addGate(a.id, gate(b.entrance.box, a.entrance, ...arrival(a.entrance, a.id)));
}
for (const a of SIDES) if (a.kind === 'interior') {
  const o = doorOf(a);
  h += addGate(a.town, gate([o.x - 0.55, o.z - 0.5, o.x + 0.55, o.z + 0.4], a.id, ...arrival(a.id, a.town)));
}
h += '}\n';
fs.writeFileSync('src/sides.h', h.replace('AREA_COUNT };', 'AREA_S_END };   // (Act III follows: act3.h)'));

// Acts III and IV (and those after): numbered on after the side places; their waypoints (and their towns') borrow the
// bits of side places that have none (one list of them, shared by the acts in turn)
const borrow = [...SIDES.filter(a => a.kind !== 'interior'), ...SIDES.filter(a => a.kind === 'interior'), ...[...AREAS, ...AREAS2].filter(a => !a.wp && !a.town)].map(a => enumName(a.id));
let nb = 0;
function writeAct(list, n, first, last, roman) {
  const pre = `a${n}_`;
  h = '// Generated by tools/build_acts.mjs. Do not edit.\n#pragma once\n#include <stdint.h>\n\n';
  h += `enum { ${list.map((a, i) => `${enumName(a.id)} = ${first} + ${i}`).join(', ')}, ${last} };\n\n`;
  for (const a of list) {
    const b = built[a.id], P = pre + a.id;
    fs.writeFileSync(`filesystem/${P}.grid`, Buffer.from(b.grid));   // (its collision grid: read when the hero comes, not kept in memory)
    h += `static const float ${P}_lights[${Math.max(1, b.lights.length)}][3] = {${b.lights.map(l => `{${l.map(f).join(', ')}}`).join(', ') || '{0, 0, 0}'}};\n`;
    h += `static const float ${P}_spawns[${Math.max(1, b.spawns.length)}][2] = {${b.spawns.map(s => `{${s.map(f).join(', ')}}`).join(', ') || '{0, 0}'}};\n`;
    h += `static const PropDef ${P}_props[${Math.max(1, b.props.length)}] = {${b.props.map(q => `{${q.type}, ${q.axis}, ${q.cx}, ${q.cz}}`).join(', ') || '{0}'}};\n`;
    if (b.piles) h += `static const float ${P}_piles[${b.piles.length}][2] = {${b.piles.map(q => `{${q.map(f).join(', ')}}`).join(', ')}};\n`;
  }
  h += `\n// the places of Act ${roman}, and the doors of its town\nstatic void act${n}_init(Area *areas) {\n`;
  for (const a of list) {
    const b = built[a.id], gates = [];
    if (a.kind === 'interior') gates.push(gate(b.exit.box, a.town, ...arrival(a.town, a.id)));
    else if (a.kind === 'outdoor') {
      for (const [side, to] of Object.entries(a.exits)) gates.push(gate(b.sides[side].box, to, ...arrival(to, a.id)));
      if (a.entrance) gates.push(gate(b.entrance.box, a.entrance, ...arrival(a.entrance, a.id)));
    } else {
      gates.push(gate(b.up.box, a.up, ...arrival(a.up, a.id)));
      if (a.down) gates.push(gate(b.down.box, a.down, ...arrival(a.down, a.id)));
    }
    const file = a.kind === 'interior' ? `sd_${a.id}` : pre + a.id;
    const wpBit = (b.wp || a.town === true) ? ` .wpBit = ${borrow[nb++]} + 1,` : '';
    h += `  areas[${enumName(a.id)}] = (Area){ .name = "${a.name}", .song = "${a.song}", .file = "rom:/${file}.t3dm", .w = ${a.W}, .h = ${a.H}, .gridFile = "rom:/${pre}${a.id}.grid",\n`;
    h += `    .nLights = ${b.lights.length}, .lights = ${pre}${a.id}_lights, .nSpawns = ${a.kind === 'interior' || a.town ? 0 : b.spawns.length}, .spawns = ${pre}${a.id}_spawns, .start = {${b.start.map(f).join(', ')}},\n`;
    h += `    .nProps = ${b.props.length}, .props = ${pre}${a.id}_props,${a.kind === 'interior' ? ` .inside = 1, .nSpots = ${b.spots.length}, .spots = {${b.spots.map(q => `{${q.map(f).join(', ')}}`).join(', ')}},` : ''}${wpBit}\n`;
    if (b.piles) h += `    .nPiles = ${b.piles.length}, .piles = ${pre}${a.id}_piles,\n`;
    h += `    .act = ${a.realm ? 9 : n - 1}, .lvl0 = ${a.lvl ? a.lvl[0] : 0}, .lvl1 = ${a.lvl ? a.lvl[1] : 0}, .dark = ${a.kind === 'outdoor' ? 0 : 1},${b.wp ? ` .hasWp = 1, .wp = {${b.wp.map(f).join(', ')}},` : ''}${b.boss && a.boss ? ` .hasBoss = 1, .boss = {${b.boss.map(f).join(', ')}},` : ''}${a.quest !== undefined ? ` .quest = ${a.quest + 1}, .boss = {${b.boss.map(f).join(', ')}},` : ''} .nGates = ${gates.length}, .gates = {${gates.join(', ')}} };\n`;
  }
  for (const a of list) if (a.kind === 'interior') {
    const o = doorOf(a);
    h += addGate(a.town, gate([o.x - 0.55, o.z - 0.5, o.x + 0.55, o.z + 0.4], a.id, ...arrival(a.id, a.town)));
  }
  h += '}\n';
  fs.writeFileSync(`src/act${n}.h`, h);
  console.log(`wrote src/act${n}.h: ${list.length} places (waypoint bits borrowed so far: ${nb})`);
}
writeAct(AREAS3, 3, 'AREA_S_END', 'AREA_A3_END', 'III');
writeAct(AREAS4, 4, 'AREA_A3_END', 'AREA_A4_END', 'IV');
writeAct(AREAS5, 5, 'AREA_A4_END', 'AREA_A5_END', 'V');
writeAct(AREAS6, 6, 'AREA_A5_END', 'AREA_A6_END', 'VI');
writeAct(AREAS7, 7, 'AREA_A6_END', 'AREA_COUNT', 'VII');
console.log(`wrote src/sides.h: ${SIDES.length} side places`);
console.log(`wrote src/act2.h: ${AREAS2.length} places`);
