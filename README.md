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
