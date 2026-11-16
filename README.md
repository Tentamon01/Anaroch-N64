# Anaroch 64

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
- `tools/convert_char.mjs`: engine VRM -> N64 skinned GLB. Simplifies the mesh (meshoptimizer), keeps 20 bones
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

## Music: SoundFonts sampled from Mixcraft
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
  B picks up the nearest piece or potion; gold is picked up by walking over it.
- Start opens the pause menu: INVENTORY (equipment, 20-slot bag, tooltips; A wear/take off, Z drop) and CHARACTER.
- Classic levels: kills give experience (8 + 4 per monster level, x3 for a champion, 20 % less for each level the monster is
  below the hero, down to 5 %). Level 2 needs 100, then 100 x level^1.5. Each level gives 2 stat points for HP, STR or DEF
  (CHARACTER page, A); a rare Tome on the ground gives one more. A level up heals.
- `tests/host/run.sh` checks the item and level code on the PC. Test builds: `-DAUTOPLAY_MENU` (a bag of loot, opens the menu),
  `-DLOOT_SHOWCASE` (one piece of every kind around the hero).

## Areas
- **Stormreach Keep** (the town; the hero starts here) is built from the ORIGINAL game's own map: `tools/export_town.mts` runs its generator
  (`buildTown`, with the engine's tsx) and `tools/build_town.mjs` turns the map into `assets/town.glb` (stone houses with lit windows, the
  wall, plaza, pines, cliffs, the iron spire, torches, the pond) and `src/area_town.h` (collision, lights, spawn, gate). 80x68 tiles, 1 tile = 1 m.
- **The Graveyard** is the town's field. The west gate of the keep leads to its south gate and back, with a fade to black.
- Each area has its own collision grid, lights, spawn points and song (`areas_init` in `src/main.c`). The town has no enemies.
  Songs: the town plays Ashen Hollow v2, the graveyard the Stormreach Fields song (as in the original game).
- Dying brings the hero back to the town (level and gold kept).
- Test builds: `-DSTART_GY` starts in the graveyard, `-DAUTOPLAY_TRAVEL` makes the autoplay hero walk to the town gate, fight, and come back.
