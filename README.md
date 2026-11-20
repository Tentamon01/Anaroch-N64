# Anaroch 64 (sprite version)

A test branch of Anaroch 64: the world stays 3D, but the characters are pre-rendered pictures, the way the
PlayStation's Diablo drew them. `tools/build_sprites.mjs` poses the engine's full-detail characters with the same clips
as the 3D version and renders them from the game's camera angle in 8 directions (CI8 sheets, one per animation). The
game draws each one as a scaled sprite at the depth of its feet, so walls and graves still hide it.

Measured in ares with the swarm test (`-DAUTOPLAY -DSTART_GY -DSWARM -DPROFILE`): 30 FPS with 10 ghouls and with 20,
where the 3D characters gave 22 to 25 with 10.
With a thunderstorm and the mercenary on top: still 30.

- Memory: every animation's frames are cropped to the box they fill; the hero, ghoul and mercenary sheets take 2.2 MB of RAM
  (3.2 MB uncropped did not fit). The hero's armor looks (`--look leather|mail|plate`, restyled while rendering) are
  separate sets; only the worn one is loaded.
- The world is still the 3D one. Next if this version is kept: the world as pre-rendered pictures too, sheets loaded per area.


Anaroch on the Nintendo 64: low-poly 3D with a fixed Diablo-style camera, built with
[libdragon](https://github.com/DragonMinded/libdragon) (preview branch) and [tiny3d](https://github.com/HailToDodongo/tiny3d).

First playable slice: the graveyard. The hero (the engine's `squire` model) fights ghouls (the `beggar` model, tinted);
braziers light the night, the music is the engine's `root-crypt-ambient`.

## Controls
Stick: move (camera-relative). A or B: sword attack (press again late in a swing to chain). Start: begin / rise again.

## Build
Needs the SDK folder next to this one (`../Anaroch_N64_SDK`: toolchain, libdragon preview, tiny3d), MSYS2 and Node.js.

    ./build.sh          # builds anaroch64.z64
    ./build.sh assets   # first regenerates the converted characters and the area

Test builds: `tools/variant.sh <name> "<flags>"` writes `out/<name>.z64`.
`-DAUTOPLAY` makes the hero play by itself, `-DPROFILE` shows CPU / RSP+RDP timings,
`-DPOINT_LIGHTS=n` and `-DAA_MODE=AA_NONE` change the expensive settings.

## Run
Use [ares](https://ares-emu.net) (v148 is in `../Anaroch_N64_SDK/ares`): `pwsh tests/ares_run.ps1 anaroch64.z64`.
Set up the keyboard or a gamepad once in ares under Settings > Input.

BizHawk's Mupen64Plus core (the RTCV build) cannot boot libdragon ROMs: it hangs in the IPL3 bootloader waiting
for the PI DMA busy flag to clear.

## Asset pipeline
- Character textures (`tools/charbake.mjs`, the default; `--vertex-colours` for the old look): the simplified model is cut
  into head, torso, arms and legs, each unwrapped round its own axis, and each texel of its small texture (64x32 or 32x64,
  RGBA16 = 4 KB) is painted from the ORIGINAL model at that point (nearest original triangle facing the same way, its own
  texture read there). Written as assets/ch_<name>_<part>.png. Every triangle is turned to face the way its normals
  point (a fifth came out of the simplification backwards and were culled, leaving holes).
- `tools/convert_char.mjs`: engine VRM -> N64 skinned GLB. Simplification never merges across a border between two bones (those vertices are locked), and
  vertices a limb's root shares with the body stay with the body: one bone per vertex no longer tears the mesh in motion. Simplifies the mesh (meshoptimizer), keeps 20 bones
  (no fingers/toes), one bone per vertex, bakes the texture into vertex colours, retargets `.vrma` clips.
- `tools/build_area.mjs`: generates the graveyard (chunks for culling, lighting baked into vertex colours) and
  `src/area_graveyard.h` (collision grid, light and spawn positions).
- `tools/make_preview.mjs <name>`: three.js preview page of a converted character in `out/`.

Budget measured in ares: CPU update ~3 ms, RSP+RDP ~18 ms per frame, locked at 30 FPS.

## Local SDK patches
`../Anaroch_N64_SDK/libdragon` (preview branch) carries three small local changes:
- `tools/common/polyfill.h`: `memmem` casts `memchr`'s result to `void*` (newer GCC rejects it otherwise).
- `tools/Makefile`: `-Werror` removed (new GCC warnings stopped the tool build).
- `src/audio/mixer.c` `mixer_ch_apply_freq`: clamps a channel's playback rate to its limit instead of asserting.
  SoundFont notes far above their sample's pitch exceeded every fixed limit and crashed the game.

## Music: SoundFonts sampled from Mixcraft (set aside)
The game plays recorded songs (`assets/music/*.mp3`, and `tools/build_ost.mjs` packs only the soundtrack songs some place
names). The MIDI songs and their SoundFonts are out of the ROM for now (in git history); this was the way to make them:
Each song has its own SoundFont (`assets/sf2/<song>.sf2`), made from the very instruments the song uses:
1. `node tools/sampling_mx9.mjs graveyard|title` copies the song's Mixcraft project and replaces every track's notes
   with a "note ladder" (a few isolated notes across the instrument's range, with room to decay). It keeps the file size,
   because each clip keeps its event count. Settings per instrument are in `tools/songs.mjs`.
2. In Mixcraft: open `out/mx/<song>_sampling.mx9`, File > Mix Down To Stems..., WAV 44.1 kHz stereo, tick
   "Ignore Automation: Volume/Pan/Track" and "Clip" (leave Mute Track Effects off), output folder `out/mx/ladder_<song>`.
3. `node tools/build_sf2.mjs graveyard|title` cuts the notes out of the stems, loops the sustained ones with a crossfade,
   and writes the SoundFont (cut samples are kept in `out/mx/samples_<song>` to listen to).
`./build.sh` then converts them to `.sf64`. The SoundFont programs match the program numbers in the MIDI files.

## Display and sound test
- Default: 640x480 (needs the Expansion Pak), video filters off, no edge AA, 4:3 projection, a 17 px Cinzel HUD font
  (`assets/hud.ttf`, SIL Open Font License). `-DLOWRES` gives the old 320x240 with edge AA for a plain 4 MB console.
- The two game songs stream from the cartridge as ULC (light on the RSP), the 45 finished songs of the sound test as Opus
  (about 27 kbps stereo, 26 MB). `node tools/build_ost.mjs` converts them from the Mixcraft exports and writes
  `src/ost_list.h`; already converted songs are skipped. The ROM is about 40 MB.
- Opus always decodes at 48 kHz, above the 32 kHz output rate: `music_play` raises the channel limit to the song's rate,
  or the mixer (which clamps, see the SDK patches) would play the song slow. `--wav-resample` only sets the Opus bitrate.
- Title screen: L opens the sound test (stick or D-pad choose, A play, Z stop, L/R jump ten songs, B back).
- Test builds: `-DAUTOPLAY_SOUND` opens the sound test by itself; `-DMUSIC_MIDI` plays the MIDI files through the sampled SoundFonts instead.

## Items, levels and stats
- Rules come from the original game (`tools/build_items.mjs` writes `src/items_data.h` from its server code): 8 tiers,
  8 melee weapon families, armor, shield, ring and amulet; Poor, Normal, Magic, Rare and Unique pieces with the original affixes.
- Gear on the ground has a model of its kind (`tools/build_loot_models.mjs`), tinted by quality, its name above it.
  A picks up the nearest piece, potion or Tome; gold is picked up by walking over it.
- Controls (defaults; every one can be rebound in Start > Options > Controls, kept on the EEPROM): B attack, A pick up,
  Z skill (none yet), C-Up bag, C-Left / C-Right choose a belt slot, C-Down drink from it, Start pause menu
  (Resume, Save, Load, Options with music and effects volume, Quit to title). `src/settings.c`, `src/pause.c`.
- The bag (C-Up), as in Diablo: a paper doll of what is worn, a 10 x 4 grid where each piece covers its size (dagger 1x2,
  sword 1x3, spear 1x4, axe / armor / bow / shield 2x3, helm / boots 2x2, ring / amulet / potion / scroll 1x1), the 4-slot belt
  and gold. A picks a piece up into the hand and puts it down (swapping with one piece under it), on the doll to wear it, on
  the belt for potions and scrolls; C-Down uses or wears at once; Z drops; a red ground marks a level too low.
- Magic, Rare and Unique pieces drop unidentified: a Scroll of Identify (read, then choose the piece) shows their name and
  properties. A Scroll of Town Portal opens a portal in the field and its twin in town; walking back through the town's one
  returns to the field and closes both. Bows shoot arrows (aimed at the nearest ghoul ahead) to their range.
- Gear models (`tools/build_gear_models.mjs`): the detailed shapes the pictures are painted from, one model per weapon family /
  armor slot and tier (120), reduced to about 300 triangles. Metal and gems use tiny3d's reflection mapping (sphere UV-gen)
  of a studio texture, tinted per vertex by the tier's metal, so blades gleam as they turn; wood and leather have grain
  textures. Used in the hero's hand (held at `src/gear_grip.h`) and on the ground; loaded when needed (24 at most, the
  least used freed). Magic, Rare and Unique pieces on the ground sparkle in their colour.
- Item pictures and the life vial are painted offline by `tools/build_icons.mjs` (detailed models from primitives, rendered
  by `tools/iconlib.mjs`: key, fill and rim light, metals reflecting a studio, wood, leather, glass, gems) into
  `assets/icons/*.png` (RGBA32 sprites, loaded while the bag is open).
- Skills (`src/skills.c`, adapted from the original's skills.js): three trees on the bag's SKILLS page (L/R to it).
  MELEE (melee weapon): Bash, Cleave, Battle Cry, Whirlwind, Shockwave, Leap Slam. RANGED (bow): Multishot, Power Shot,
  Arrow Volley, Fire Arrow, Strafe, Explosive Arrow. SPELLS (any weapon): Fire Bolt, Frost Nova, Second Wind, Fireball,
  Chain Lightning, Teleport. A skill needs a level and the skill above it; one skill point a level from level 2,
  up to 20 ranks (+12 % each). Skills cost Stamina (as in the original: the green vial on the right; 100 + 2 a level; it comes back slowly, faster out of a fight, and fills up in town; green Stamina potions drop). On the page, A learns a
  rank and Z puts the skill on the skill button; in play Z casts it and L changes to the next learned skill. Melee and bow
  skills act at the blow of the weapon's own swing, spells with a casting gesture (the original's Spell_Simple_Shoot).
  Effects are particles (`src/particles.c` on tiny3d's tpx microcode: soft glow sprites, alpha-blended because the RDP's
  additive mode overflows): frost rings, fire bursts with sparks and smoke, crackling lightning, healing motes, the
  whirlwind's dust, frost rising off chilled ghouls, embers over every fire, the Town Portal's swirl, crit sparks, a
  column of gold on a level up. Test build: `-DFX_SHOWCASE` plays them in turn around the hero.
  Skill pictures: `tools/build_skill_icons.py` (the original's game-icons.net glyphs, engraved in gold on a medallion).
  Test build: `-DTEST_SKILL=<S_* number>` makes the autoplay hero learn and use that skill.
- One save slot on a 16 kbit EEPROM (`src/save.c`): stats, level, XP, gear, bag, belt, gold; loading starts in town.
  The title screen offers A continue when a save exists.
- The HUD: a vial of life (bottom left), level and XP, the belt with the chosen slot framed.
- The hero holds the weapon worn (the loot model, on the right hand bone: `src/hero_rig.h` from
  `convert_char.mjs --hand`) and attacks with its kind's clip (`--poses`: the original game's keyframed attack poses
  baked over the Sword_Idle stance: sword slash, axe and mace overhead, hammer slam, spear thrust, whip crack, dagger stab).
- Classic levels: kills give experience (8 + 4 per monster level, x3 for a champion, 20 % less for each level the monster is
  below the hero, down to 5 %). Level 2 needs 100, then 100 x level^1.5. Each level gives 2 stat points for HP, STR, DEF, DEX (a bow's damage; +0.5 % attack speed, +0.1 % crit and evade a point above 10) or ENE (+2 Stamina and +2 % spell damage a point)
  (CHARACTER page, A); a rare Tome on the ground gives one more. A level up heals; a small LEVEL UP rises from the hero's head with a short, dark brass fanfare (made in tools/build_sfx.mjs).
- `tests/host/run.sh` checks the item and level code on the PC. Test builds: `-DAUTOPLAY_MENU` (a bag of loot, opens the menu),
  `-DLOOT_SHOWCASE` (one piece of every kind around the hero), `-DTEST_WEAPON=<base>` (start with that weapon, 6 = a spear),
  `-DCAM_DIST=3.2f` (a close camera).

## Mercenary
- A guard (the engine's `guard_1_morion`, converted like the ghoul: `tools/convert_char.mjs merc ... --atlas --poses sword --hand`)
  waits at a post by the town square. Standing by him with nothing to pick up, the pick-up button hires him (80 + 40 per level
  in gold); he follows the hero from area to area, goes for ghouls near the hero, and the ghouls attack whichever of the two
  is nearer. His life shows top left and comes back slowly; the town heals him. Fallen, he is revived at his post
  (40 + 25 per level). The save keeps him (`P.merc`, save version 4).
- Tests: `-DMERC_TEST` starts with him hired, `-DMERC_VIEW` puts the hero by the post and hires him.

## Weather
- Every visit to a place rolls its weather: clear, fog (pale and thick: the world is drawn only to the end of the fog),
  rain (streaks drawn over the screen, splashes, a looping patter) or a thunderstorm (heavier rain, lightning that lights the
  place and the characters, thunder a moment later). The town is mostly calm. Thunder and rain are made with SoX in
  `tools/build_sfx.mjs`. Test: `-DWEATHER=0..3` forces clear, fog, rain or storm.
- Cost: about 1 ms of drawing and 1 ms of CPU in rain. With ten ghouls on screen in a storm the 3D version dips to about
  20 FPS (it holds 23 to 25 in clear weather); the sprite version holds 30.

## Body armor on the hero
- `tools/build_armor_looks.mjs` restyles the hero's baked torso, arm and leg textures for every body armor tier (Wooden:
  leather, Copper: studded leather, Bronze and Iron: mail, Steel and up: plate, each in its tier's metal), keeping the skin and
  the clothes' folds. The game swaps them into his materials and records his draw block again when the body armor changes.
  Test: `-DTEST_ARMOR=<tier>`.

## Areas
- **Stormreach Keep** (the town; the hero starts here) is built from the ORIGINAL game's own map: `tools/export_town.mts` runs its generator
  (`buildTown`, with the engine's tsx) and `tools/build_town.mjs` turns the map into `assets/town.glb` (stone houses with lit windows, the
  wall, plaza, pines, cliffs, the iron spire, torches, the pond) and `src/area_town.h` (collision, lights, spawn, gate). 80x68 tiles, 1 tile = 1 m.
- **The Graveyard** is the town's field, west of it: the west gate of the keep leads to the graveyard's east gate and back (you keep walking the way you were going), with a fade to black.
- Textures: `tools/build_textures.py` makes 64x64 grey detail textures (I8, the 4 KB of texture memory) from the ORIGINAL
  game's texture set (public/img/pbr: grass, dirt, cobble, sand, water, rock, stone wall, plaster, shingle and slate roofs,
  planks, moss, mud; trees/bark.jpg). The builders tag every surface with a material (`S.state.mat`, `MAT`), and
  `writeArea` in `tools/meshlib.mjs` writes one primitive per material with texture coordinates from the surface's
  orientation; the texture multiplies the coloured, light-baked vertices in one cycle (TEX0 x SHADE), so 30 FPS holds.
- Each area has its own collision grid, lights, spawn points and song (`areas_init` in `src/main.c`). The town has no enemies.
  Songs: the town plays Ashen Hollow v2, the graveyard the Stormreach Fields song (as in the original game).
- Dying brings the hero back to the town (level and gold kept).
- Test builds: `-DSTART_GY` starts in the graveyard, `-DAUTOPLAY_TRAVEL` makes the autoplay hero walk to the town gate, fight, and come back.

## Act I (sprite version)
- `tools/build_acts.mjs` makes every place west of Stormreach and links them: the Stormreach Fields (exits west to the
  Gloomwood and north to the walled Graveyard; the Wolf Den cave), the Gloomwood, the Stormreach Highlands, the Ruined
  Abbey, and the dungeons: Forgotten Crypt 1-2, Hollow Cave 1-2, the Old Mine 1-2, the Catacombs 1-6 (the Carrion Warden
  ends the act). Leaving a map by one side always arrives by the opposite side of the next. `node tools/act1_maps.mjs`
  draws their layouts to out/map_*.png. Only the current place's model is loaded.
- Doors (crypts, catacombs), chests (some empty; locked ones take a key), crates and barrels that break; tall things
  stop sight (monsters notice the hero, and the hero sees monsters, only through clear sight).
- Waypoints (town, Gloomwood, Abbey, Catacombs 1, 3, 5; never on a last or boss level), the Traveler (the next act, once
  this one is done), the Captain of the guard (four hirelings, two of four skills each).
- Blood (Options > Blood), a warning at boot, the studio's splash (a man dragged off by a tentacle), the animated title
  (parallax layers, swaying trees, a shimmering logo, dither fades), three save slots on the
  Controller Pak (in ares: Nintendo 64 > Controller Port 1 > Pak > Controller Pak).
- 640x480 interlaced, pictures swapped on whole field pairs and the world moved in whole frames (smooth 30); sprites
  drawn filtered; each animation direction its own cropped sheet; attacks and deaths 12 frames.

## Act II: the Sunscar Wastes (sprite version)
- Reached through the Traveler once the Carrion Warden has fallen (and back to Stormreach the same way); `tools/build_acts.mjs`
  makes it too: Sunscar Post (a walled town of mud brick: a well, stalls, palms, the Captain with his spearmen), the
  Golden Dunes (exits west to the Dry Oasis and north to the Scorched Canyon; the Sand Tombs 1-2 under it), the
  Scorched Canyon (Scorpion Hollow 1-2), the Dry Oasis (its pool, a waypoint), the Vale of Kings (the Great Pyramid
  1-3), the Obelisk Field (a waypoint; the Obelisk Vaults 1-5, waypoints on 1 and 3, the Nameless Pharaoh at the bottom).
- Its dead are mummies (they do not bleed); skeleton archers walk in both acts. Monster levels 16 to 31.
- No rain in the desert: clear nights under an amber moon, or dust on the wind. Respawning, the Town Portal and loading
  a game all lead to the town of the act (loading: the furthest act reached).

## Townsfolk, houses and optional quests (sprite version)
- The towns' houses can be walked into: walk into a door facing the square and you are inside (and back out by the
  house's own door, facing the street). Stormreach: Gideon's Trading House (the merchant), the Scriptorium (Brother
  Ansel, the appraiser), the Storm Lantern (Marta the innkeeper, Finn the bard). Sunscar Post: Zahra's Bazaar, the House
  of Nefer, the Cistern House. Each is its own small place (`tools/build_acts.mjs`, kind `interior`): one room, its tall
  walls north and west, its door in the low south wall.
- Townsfolk walk about their spot, stop and turn to the hero, and have a few lines each (the pick-up button); their names
  show over their heads within 8 m ("!" when they have a quest to give or to reward). Only the pictures of the people of
  the place the hero is in are loaded (stand and walk, 8 directions).
- Six optional quests, none needed to go on; each foe waits at the bottom of a fork off the act's roads, and the giver
  then offers a choice of two rewards:
  - The Restless Barrow (Marta): the Barrow Downs, south of the Fields, and the Old Barrow: Hrothgar the Unquiet.
    A free hireling from the Captain, or a rare piece.
  - The Ink-Witch (Brother Ansel): the Windshear Peak, north of the Highlands, and the Drowned Shrine: Sister Vexa.
    Identification free for good, or a skill point.
  - The Buried Caravan (Zahra): the Salt Flats, south of the Dunes, and the Buried Caravan: Khepri the Grave-Robber.
    3000 gold, or a rare piece.
  - The Bitter Well (Amun the water-carrier): the Bitter Well 1-2 under the Dry Oasis: the Mother of Scorpions.
    Its foe always drops a Book of Skill (one skill point, read from the bag); Amun pays 2000 gold or a rare piece.
  - The Forsworn (Sergeant Bram): the Old Watch Road, south of the Gloomwood, and the Watchtower Cellars: Orsik the
    Forsworn. Bram's armorer then reforges one plain (white) piece into a Rare one, once: talk to Bram with it first in
    the bag (he names it; ask again).
  - The Quarry Boy (Oda the farmer): the Broken Quarry, south of the Highlands, and the Deep Pit: Grul the Stone-Eater.
    1500 gold, or a skill point.
- One quest in each act gives something special: Act I the reforging of a plain piece into a Rare one (the Forsworn),
  Act II a Book of Skill from its foe (the Bitter Well), Act III the Elixir of the Mire (the Stilt Fever), Act IV the Scroll of the Four Winds, +10 % to all
  resistances for good (the Four Winds). Test flag QUEST_TEST=2 (Bram), 3 (Barnaby).
- The pause menu's Quests page lists the quests given and what is left of each. Saves: version 11 (quests); version 10
  games still load, with none.
- The side places are numbered after Act II's (`src/sides.h`), so the waypoints of older saves keep their places.
- Test flags: `QUEST_TEST` (the Barrow's reward and the quest page), `WARP_TO=AREA_...` with `WARP_X`/`WARP_Z`,
  `WALK_FROM_X`/`WALK_FROM_Z` with `WALK_TEST`.

## Act III: the Rotmire (sprite version)
- Reached by the Traveler from Sunscar Post once the Pharaoh has fallen. Mirewatch (the town, a boardwalk village on
  stilts round its silent Reed Bell; Rowan's Trading Hut, the Chapel on Stilts, the Leech and Lantern), Blackwater
  Mire (the Root Crypt 1-2), the Witch's Bower (the Hollow Rot 1-2), the Sunken Causeway (the old road over black
  water), the Leech Pools (the Drowned Lodge), the Heartwood (giant willows) and the Heartrot 1-4: the Bramble Mother.
  Monster levels 28 to 40; its monsters are giant toads (the sprite library's frog), with the skeleton archers.
- Swamp themes in `tools/build_acts.mjs`: black pools, willows (crossed cards, their moss hanging), dead snags, reeds,
  logs; green-grey stone and mud in its dungeons; a green mist more often than not. Its songs: the Blackwater Mire
  ones, Gloomwood Hamlet for the town, the Root Crypt and Drowned Grotto for its depths.
- Optional quests: the Drowned Choir (Father Sallow: the Cantor of Roots, the Root Crypt 2), the Stilt Fever
  (Barnaby: Mother Gristle, the Hollow Rot 2; the Elixir of the Mire, three stat points for any stat), the Leech-Fisher's Net (Old Kester: the Drowned Huntsman, the Drowned
  Lodge, south of the Causeway). Nine quests in all (saves version 12; 10 and 11 still load).
- Act III's places are numbered after the side places; its waypoints borrow the bits of side places that never have
  one (`wpBit`), so P.waypoints stays 64 bits. Its hirelings are Act II's spearmen until the crossbowmen have pictures.
- The places' collision grids are files in the ROM now (`filesystem/*.grid`), read when the hero arrives: they no
  longer sit in memory (about 1.9 MB free in the Heartwood).

## Act IV: Rimehold (sprite version)
- Reached by the Traveler from Mirewatch once the Bramble Mother has fallen (the `act4` cutscene the first time).
  Rimehold (the town: longhouses under snow, a palisade, its Ice Bell frozen in its frame; Sigrun's Trading Hall,
  Halvard's House, the Mead Hall), the Rimefields (the Ice Caverns 1-2), Frostpine Reach (the Seers' Barrow), the
  Glacier and the Frozen Throne Hall 1-4: the Hoarfrost Jarl. Monster levels 40 to 52; its monsters are frost wolves
  (`spr_m_wolf`, 40 % of their bite cold, the Jarl's 60 %), with the archers and cultists.
- Snow themes in `tools/build_acts.mjs` (`snow`, `snowforest`, `glacier`, `rimetown`; places marked `ice`): snowy
  firs (crossed cards with snow on their boughs), drifts, snowy rocks, ice spikes and cliffs, pale blue stone and
  frozen pools below; a cold haze on the wind, moonlight on the snow. Acts III and IV are written by one function
  (`writeAct`), and their waypoints borrow side places' bits from one shared list.
- Optional quests: the White Wolf (Einar: Fenra the White, the Ice Caverns 2) and the Four Winds (Halvard: the Last
  Seer, the Seers' Barrow; the scroll, read from the belt). Eleven quests in all.
- When the Jarl falls a white rift opens where he stood: it leads to Cinderforge (Act V), its cutscene the first time.
- Acts in the code: 0 to 3 for Acts I to IV; the Golden Revel is act 9 now (it was 3).
- Its songs are borrowed from the ROM's (the Windshear Peak's for the town, the Frost Caves' for the caverns) until
  its own are added.

## Acts V and VI: Cinderforge, the Drowned Coast (sprite version)
- Act V (act 4 in the code): Cinderforge, the Cinder Flats (the Molten Cave 1-2), the Burning Fields (the Slag Pits),
  the Ashen Peak and the Forge of Ash 1-4: the Cinder Smith. Monster levels 52 to 64; fire demons (`spr_m_big_demon`).
  Themes `ash`, `lavafield`, `cinderpeak`, `ashtown` (places marked `ember`): basalt, ash, glowing lava (drawn with its
  own light, no light sources), charred snags, obsidian spikes.
- Act VI (act 5): Drowned Harbor, the Crystalmere Shallows (the Sea Caves 1-2), the Wrecking Coast (the Wreck of the
  Heron), the Salt Cliffs and the Sunken Cathedral 1-4: the Bellringer. Monster levels 64 to 76; fish-folk
  (`spr_m_big_fish`). Themes `harbor`, `coast`, `shallows` (places marked `sea`): the sea along the south, beaches,
  driftwood, wrecks' ribs, crystal spires.
- Four more quests (the Kiln-Mother, the Slagborn, the Drowned Captain, the Wreck of the Heron): fifteen, all the bits
  P.quests has. The marks that sat above the quests (the free hire, cutscenes seen, the Four Winds) are in P.flags now
  (saves version 13; version 12 games move them over on loading).
- The Traveler goes Rimehold - Cinderforge - Drowned Harbor and back; the `act5` and `act6` cutscenes. The Bellringer
  leaves a rift to the Last Camp (Act VII).
- Each town has its own hireling captain (name and picture): the Captain of the Guard, Tariq of the Spears, Bosun
  Hadley, Valdis the War-Sage, Chieftain Orm, Harbormaster Quill (and the Captain again at the Last Camp).
- Their waypoints borrow the bits of the side houses and of Act I and II places without a waypoint, after the side
  places'.
- Size: see "Cartridge size and memory" below.

## Act VII: the Pale Throne, the end, New Game+ (sprite version)
- Act VII (act 6 in the code), beyond the gate: the Last Camp (tents round a great fire, the six clappers on stakes,
  those who followed the hero: Gideon trades, Brother Ansel reads, Marta, Finn, the Captain), the Ashen Strand (the
  Bleeding Mines 1-2), the Pallid Waste (the Bone Cathedral 1-2), the Gate of Bone and the Pale Throne 1-4: the Pale
  King. Monster levels 76 to 90; skull-ghosts (`spr_m_fly_ghost_skull`, half their harm poison). Themes `palecamp`,
  `strand`, `pallid` (places marked `pale`): grey ash, dead trees white as bone, grave markers, ghostly pools.
- A sixteenth quest: the Warden of Chains (Marta: her father, in the Bleeding Mines 2; ten stat points or a rare
  piece). P.quests is full.
- The end: the Pale King fallen, "The Seven Bells ring together"; four seconds later the `ending` cutscene, then the
  credits roll (A / Start skips them); the hero wakes at the Last Camp, where the Traveler offers New Game+.
- New Game+ (asked twice, to be sure): from Stormreach again, the hero as he is (level, stats, skills, gear, gold, his
  hireling); the quests, the acts and the waypoints forgotten, keys gone. Monsters 40 levels higher each time (at most
  99), with half again their life and a third more harm per round; what drops has 10 more item levels each time. The
  save slots say NG+. Saves version 14 (13 still loads).
- Item level (hidden): every piece is made at its monster's level (plus New Game+'s). Its properties grow with it, now
  past level 80 too: up to half again as much at item level 120.
- Hirelings of their own in every act: Act III crossbowmen (Piercing Bolt, Fire Bolts, Volley, Hunter's Mark), Act IV
  battle mages (Frost Lance, Ice Armor, Lightning, Mana Shield), Act V barbarians (Leap, War Cry, Frenzy, Berserk),
  Act VI harpooners (Harpoon, Net, Riptide, Sea Legs), Act VII paladins (Holy Fire, Prayer, Smite, Holy Shield). The
  crossbowmen, mages and harpooners strike from afar. Pictures `spr_merc2` to `spr_merc6`.
- The debug page has "New Game+ now" and "Play the ending".

## The demo
`./build_demo.sh` (after `./build.sh`) makes `anaroch64_demo.z64`, about 30 MB: all of Act I (Stormreach, its fields,
dungeons and side quests, the Golden Revel). Built with `-DDEMO`: the Traveler goes no further (he thanks the player),
the title says DEMO, no Debug page, waypoints of Act I only, and its saves are its own on the Controller Pak (a full
game's could lead past Act I). Its filesystem is a copy without the later acts' places, monsters, townsfolk, hirelings
and cutscenes.

## Cartridge size and memory
- The ROM must stay within the cartridge's 64 MB. The cutscenes are encoded at quality 45 of 100 (`Q=..` for
  `tools/cutscene/encode.sh`), their sound and the menu songs in Opus.
- Memory (8 MB with the Expansion Pak, about 6.9 MB of heap): nothing is loaded under the warning, the splash and the
  title (the first place, its people, the monsters, the hireling and the hero's pictures come with the new game, after
  its cutscene). Changing places, everything that can go goes first (people, monsters, hireling, the hero's and the
  archers' pictures), the new model loads into the long free stretch they leave, and they come back behind it: a big
  model could otherwise find no room however much was free. A cutscene frees the same before its video.
- Test flag MEM_TEST: heap figures on the warning screen and during cutscenes; MEM_TEST=n stops at the n-th place
  loaded with its figures.
- `../Anaroch_N64_SDK/tiny3d` carries a local addition, `t3d_model_load_buf` / `t3d_model_free_buf` (a model read
  into a buffer of one's own; tried for the places, not used now).

## Debug page
The pause menu's Debug page (left / right picks, Z / R by ten, A does): go to any place; spawn a monster, a champion,
an archer, a cultist, a Gildling or the act's boss before the hero; give a Normal, Magic, Rare or Unique piece, potions,
a Book of Skill, an Elixir, the Four Winds scroll or portal scrolls; set the level (up only), add gold or stat and
skill points; set how many acts are done; step a quest through given, slain and rewarded; kill every monster; heal;
know every waypoint; God mode and One-hit kills (whether or not their codes were found); open a rift to the Golden Revel;
and where the hero stands. Test flags DEBUG_VIEW (the page opens by itself) and DEBUG_DO (a few of its doings in turn).

## The game's texts
`docs/texts.txt` (`python tools/texts.py`): every text of the game, one entry each: where it is, its words now (OLD:),
and an empty NEW: line to write a new version on. `python tools/texts.py import docs/texts.txt` puts the new words into
the sources (the item tables' changes are kept in tools/text_overrides.json for tools/build_items.mjs); then
`node tools/cutscene/subs.mjs` and `./build.sh`. (`python tools/texts.py xlsx` makes a spreadsheet instead.)

## The studio's seal
The splash's logo: the seal of `docs/seal.html` (look A, bone and blood, an eye in its middle), rendered at 840 pixels into
`tools/seal_840.png`, over the big TENTA GAMES; `tools/build_splash.mjs` makes `assets/title_tenta.png` of both, a dark red glow behind.

## The map and the mini-map
- The pause menu's Map page: the place as a picture made from its collision grid (a pixel a cell: walls light, low
  things dimmer, open ground dark; solid rock and deep forest left out so the walls stand out), and on it the hero
  (white), the ways out, doors and dungeon mouths (gold), the waypoint (blue), the hireling (green), the Traveler
  (yellow). Only what the hero has seen (7 cells round him); towns and houses are known whole. What was seen is kept
  for the last eight places, for the session (the Controller Pak has no room for it).
- The mini-map: the cells round the hero in the top right corner, the same picture and marks; Z on the Map page
  switches it off or on. Test flag MAP_VIEW=s (the Map page after s seconds of play).

## The ghouls
The ghouls are the beggar with his head taken off and a skull on the head bone (old yellowed bone, black eye sockets
and nose, a hanging jaw of teeth) and grey-green dead skin: `tools/build_sprites.mjs --undead --tint ghoul` for the
game and the title, the same skull in the cutscene studio (its head and neck bones drawn in, so the face, hair and
beard go).

## Cheat codes
Entered on the title screen (eight buttons in a row; a chime and "CHEAT UNLOCKED" when one is found), unlocked for good
(kept on the cartridge's EEPROM with the settings), then switched on and off on the pause menu's Cheats page:

| Cheat | Code | |
|---|---|---|
| God Mode | Up Up Down Down C-Up C-Up C-Down C-Down | no harm comes to you |
| Midas | R Z R Z Left Right Left Right | gold falls ten times as thick |
| One Hit | Z Z Z C-Left C-Right C-Left C-Right R | every foe falls to one blow |
| Giant | C-Up C-Down C-Up C-Down Up Up Up Up | you stand half again as tall |
| Wayfarer | Left Left Right Right C-Left C-Left C-Right C-Right | every waypoint known (used from the page) |
| Scholar | Up C-Up Down C-Down Left C-Left Right C-Right | one level gained (used from the page) |

(D-pad for Up/Down/Left/Right.) The settings are version 4 now; before, they were written as version 2 and read only as
version 3, so they never came back after a restart. Test flag CHEAT_TEST.

## The Gildling and the Golden Revel
- One place in 256 with monsters (not the towns) has a Gildling: a small gilt goblin (the library's blob orc) trailing
  gold dust. It never fights: once it sees the hero (or is struck) it runs, round what is in the way, and after 25 s of
  the chase it is gone. Slain, it spills five heaps of gold and four Rare (now and then Unique) pieces, and a golden
  rift tears open where it fell. Test flag GOBLIN_TEST (always one, the hero beside it, one blow).
- The rift leads to the Golden Revel (`tools/build_acts.mjs` theme revel; act 9 in the code, none of the seven): a
  sunny meadow, golden paths, candy-coloured trees, flowers, giant spotted mushrooms, heaps of gold, about 150 gold
  stacks on the ground (1 to 20 gold each, there again each visit), and merry bunnies of the hero's level, many at once,
  that give six times the gold, four times the experience and often a Rare or Unique piece. A rift at its start leads
  back to where the Gildling fell; dying there wakes the hero in that act's town. The one place allowed to run under
  30 FPS (it is meant to be crowded).

## Monsters through the game
- How many at once grows with the place's monster level: three by Stormreach (the Fields), four or five in the
  Gloomwood and the Highlands, six at the Abbey, seven or eight down the Catacombs, ten from Act II on.
- Skeleton archers from monster level 6 (the Highlands, mid Act I); cultists from level 10 (the Ruined Abbey, the
  end of Act I): hooded, frail, they keep their distance and cast slow violet bolts that a shield does not stop
  (`spr_cult`, from the executioner model). Their pictures are loaded only where they walk.

## Cutscenes
- Two videos: the intro (a new game) and the ending (the Pale King fallen), MPEG-1 at quality 45: soft and a little
  crusty, on purpose. Between the acts, three pictures each (`assets/st_<act>_<k>.png`, frames of the studio's staged
  scenes made by `sh tools/cutscene/stills.sh`): 256 colours, dithered, stretched to the screen, each drifting slowly
  closer and fading into the next, timed to the act's subtitles, over its music; A or Start skips
  (`story_play`). A cutscene with no video plays its pictures.
- Pre-rendered videos (MPEG-1, 320 wide, 30 frames a second from 15 rendered) with the game's music and subtitles the
  game draws itself in the HUD's lettering, played over the game's own screen by libdragon's video player; A or Start
  skips. The intro (the tale until now: the silent bells, the rite under the crypt, the king who rose, the dead of the
  Graveyard, the stranger on the road) plays at a new game; `act2` to `act6` play the first time the Traveler takes
  the hero on, once they exist. A missing cutscene is simply not played.
- Made in the cutscene studio (`tools/cutscene`), a page that stages each shot with the game's own maps (their baked
  light), its characters (the medieval VRMs and their clips, the ghoul, the hero) and a few made-up things (the gate of
  light, the bells: hung by their headstocks, swinging on their axles), on Vite and the VRM loaders of the web engine:
  - `node G:/GitHub/Anaroch_Engine/node_modules/vite/bin/vite.js --config tools/cutscene/vite.config.mjs` (or the
    `cutscene` entry of the web engine's `.claude/launch.json`), then `http://localhost:5199/?play=intro` to watch
    (`&at=12&still` holds a moment), `?render=intro` to render every frame into out/cs_intro/;
  - `sh tools/cutscene/encode.sh intro graveyard` (FFmpeg and libdragon's videoconv64): assets/cs/cs_intro.m1v and
    .wav64 (the build copies them into the ROM), and src/cs_subs.h from tools/cutscene/intro.srt.
- The shots are in `tools/cutscene/scenes.js`; the intro is about 3.6 MB.
