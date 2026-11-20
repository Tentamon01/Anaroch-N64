// Anaroch 64: first playable slice.
// Low-poly 3D, fixed Diablo-style camera, one area (the graveyard), the hero and ghouls.
// Combat with sounds, hit-stop and screen shake; experience and levels; gear, gold, potions and Tomes dropped as loot.
#include <libdragon.h>
#include <t3d/t3d.h>
#include <t3d/t3dmath.h>
#include <t3d/t3dmodel.h>
#include <t3d/t3dskeleton.h>
#include <t3d/t3danim.h>
#include "area_town.h"
#include "area_graveyard.h"
#include "sfx_list.h"
#include "ost_list.h"
#include "hud.h"
#include "title.h"
#include "splash.h"
#include "items.h"
#include "menu.h"
#include "pause.h"
#include "settings.h"
#include "save.h"
#include "hero_rig.h"
#include "weapon_kinds.h"
#include "hero_sets.h"   // (the hero: a set of pictures per weapon kind and body armor look)
#include "spr_ghoul.h"
#include "spr_merc.h"
#include "spr_merc1.h"
#include "spr_merc2.h"
#include "spr_merc3.h"
#include "spr_merc4.h"
#include "spr_merc5.h"
#include "spr_merc6.h"
#include "spr_skel.h"
#include "spr_trav.h"
#include "spr_mummy.h"
#include "spr_npcm1.h"
#include "spr_npca1.h"
#include "spr_npcm2.h"
#include "spr_npca2.h"
#include "spr_tf_inn.h"
#include "spr_tf_bard.h"
#include "spr_tf_farmer.h"
#include "spr_tf_oldw.h"
#include "spr_tf_guard.h"
#include "spr_tf_water.h"
#include "spr_tf_naila.h"
#include "spr_tf_sefu.h"
#include "spr_tf_pilgrim.h"
#include "spr_tf_rowan.h"
#include "spr_tf_sallow.h"
#include "spr_tf_barnaby.h"
#include "spr_tf_kester.h"
#include "spr_tf_veyne.h"
#include "spr_tf_toms.h"
#include "spr_tf_sigrun.h"
#include "spr_tf_halvard.h"
#include "spr_tf_torvald.h"
#include "spr_tf_einar.h"
#include "spr_tf_thorkel.h"
#include "spr_m_wolf.h"
#include "spr_m_big_demon.h"
#include "spr_m_big_fish.h"
#include "spr_m_fly_ghost_skull.h"
#include "spr_tf_brann.h"
#include "spr_tf_ulla.h"
#include "spr_tf_gorm.h"
#include "spr_tf_hild.h"
#include "spr_tf_dagr.h"
#include "spr_tf_marin.h"
#include "spr_tf_osric.h"
#include "spr_tf_bess.h"
#include "spr_tf_corwin.h"
#include "spr_tf_ysolde.h"
#include "spr_tf_cap1.h"
#include "spr_tf_cap2.h"
#include "spr_tf_cap3.h"
#include "spr_tf_cap4.h"
#include "spr_tf_cap5.h"
#include "spr_tf_cap6.h"
#include "spr_m_big_frog.h"
#include "spr_m_big_bunny.h"
#include "spr_m_blob_orc.h"
#include "spr_cult.h"
#include "cs_subs.h"
#include "merc_rig.h"
#include "skel_rig.h"
#include "icons.h"
#include "skills.h"
#include "particles.h"
#include "gear_grip.h"

#define FB_COUNT 2            // (two: a third would let finished pictures queue up, and the game would answer late)
#ifndef SPR_Z_BIAS
#define SPR_Z_BIAS 0.002f
#endif
#define U 64.0f              // model units per metre (gltf_to_t3d --base-scale)
#ifndef MAX_GHOULS
#define MAX_GHOULS 10        // monsters in play at once (the game must hold 24 FPS or more with all of them on screen)
#endif
#define MAX_DROPS 12
#define MAX_FLOATS 16
#define CAM_YAW   0.62f      // radians, camera sits south-south-east of the hero
#define CAM_PITCH 0.90f
#ifndef CAM_DIST
#define CAM_DIST  12.75f    // (sprite version: a quarter farther than the 3D version's 10.2)
#endif
#ifndef POINT_LIGHTS
#define POINT_LIGHTS 1       // nearest braziers lit per frame (each costs RSP time on every vertex)
#endif
#ifdef RES_MID
static const resolution_t resMid = { .width = 512, .height = 384, .interlaced = INTERLACE_HALF };
#define DISPLAY_RES resMid                          // a step between 320x240 and 640x480
#endif
#ifndef FPS_LIMIT
#define FPS_LIMIT 30
#endif
#ifndef DISPLAY_RES
#ifdef LOWRES
#define DISPLAY_RES RESOLUTION_320x240              // fits a plain 4 MB console
#else
// sharp, but the frame buffers need the Expansion Pak. Interlaced: the TV shows the odd lines, then the even ones.
// libdragon's own 640x480 may change frames between the two, and anything moving then shows a comb of stripes;
// swapping only on whole pairs keeps both halves of a picture together (the game runs at 30 frames: one per pair)
#define DISPLAY_RES ((resolution_t){ .width = 640, .height = 480, .interlaced = INTERLACE_FULL })
#endif
#endif
#ifndef DISPLAY_FILTER
#define DISPLAY_FILTER FILTERS_DISABLED             // no video blur; FILTERS_RESAMPLE_ANTIALIAS_DEDITHER is the soft look
#endif
#ifndef AA_MODE
#ifdef LOWRES
#define AA_MODE AA_REDUCED       // smooths the jagged edges of the 320x240 picture
#else
#define AA_MODE AA_NONE          // at 640x480 the edges are fine, and the RDP time is saved (30 FPS needs it)
#endif
#endif

// animation speeds of the clips at 1x, in metres per second (matched so the feet do not slide)
#define JOG_CLIP_SPEED  3.0f
#define WALK_CLIP_SPEED 1.25f
#define HERO_SPEED      3.6f
#define CHAMPION_CHANCE 0.08f    // a ghoul is a champion (blue, bigger, three times the life, better loot)
#define TOME_CHANCE     0.01f    // a Tome (one stat point) from a kill; ten times that from a champion
#define GHOUL_SPEED     1.5f

// font styles

// ---------------------------------------------------------------- the places of the game
typedef struct { float x0, z0, x1, z1; int dest; float ax, az, arot; } Gate;
// a door (two cells along x, or along z when axis is 1), a chest (locked: type 2), a crate, a barrel: by cell
enum { PROP_DOOR, PROP_CHEST, PROP_CHEST_LOCKED, PROP_CRATE, PROP_BARREL };
typedef struct PropDef { uint8_t type, axis, cx, cz; } PropDef;   // walking into the box leaves for `dest`
typedef struct {
  const char *name, *song;
  int w, h; const uint8_t *grid; const char *gridFile;   // its collision grid: in memory (the town, the Graveyard) or a file in the ROM
  int nLights; const float (*lights)[3];
  int nSpawns; const float (*spawns)[2];
  float start[2];
  int nGates; Gate gates[6];
  const char *file;            // its model; only the place the hero is in is loaded (see area_load)
  uint8_t lvl0, lvl1;          // the levels of its monsters
  uint8_t dark;                // underground: no moon, no weather, black fog
  uint8_t hasWp, hasBoss;      // a waypoint here (at wp); the act's boss waits here (at boss)
  int nProps; const struct PropDef *props;   // its doors, chests, crates and barrels (by cell)
  float wp[2], boss[2];
  uint8_t act;                 // its act (0 Act I, 1 Act II)
  uint8_t inside, nSpots;      // a house's inside: no monsters, no weather; its people stand at its spots
  uint8_t quest;               // an optional quest's foe waits here (at boss): the quest's number + 1
  int nPiles; const float (*piles)[2];   // gold stacks on the ground (the Golden Revel's), picked up by walking over them
  uint8_t wpBit;               // its waypoint's bit in P.waypoints + 1 (0: its own number; Act III's borrow side places')
  float spots[2][2];
  T3DModel *model;
} Area;
enum { AREA_TOWN, AREA_GRAVEYARD };
#include "act1.h"              // (the places of Act I, tools/build_acts.mjs: AREA_FIELDS ... AREA_A1_END)
#include "act2.h"              // (Act II, the desert: AREA_POST, its town ... AREA_A2_END)
#include "sides.h"             // (the side places: the quests' forks, the towns' houses ... AREA_S_END)
#include "act3.h"              // (Act III, the Rotmire: AREA_MIRE, its town on stilts ... AREA_A3_END)
#include "act4.h"              // (Act IV, the glacier: AREA_RIME, its longhouses ... AREA_A4_END)
#include "act5.h"              // (Act V, the mountains of fire: AREA_FORGE ... AREA_A5_END)
#include "act6.h"              // (Act VI, the Drowned Coast: AREA_HARBOR ... AREA_A6_END)
#include "act7.h"              // (Act VII, beyond the gate: AREA_CAMP ... AREA_COUNT)
static Area areas[AREA_COUNT];
static const Area *A;          // the place the hero is in
static int areaId = AREA_TOWN, prevArea = AREA_TOWN;   // (prevArea: where the hero came from)
static int act_of(int id) { return areas[id].act; }                   // the act a place is in: 0 Act I, 1 Act II
static int act_of_town(int act) { return act == 6 ? AREA_CAMP : act == 5 ? AREA_HARBOR : act == 4 ? AREA_FORGE : act == 3 ? AREA_RIME : act == 2 ? AREA_MIRE : act == 1 ? AREA_POST : AREA_TOWN; }
#define ACT_REVEL 9                                      // (the Golden Revel's: no act's)
#ifdef DEMO
#define IS_DEMO 1                                        // the demo: all of Act I (the Traveler goes no further; build_demo.sh)
#else
#define IS_DEMO 0
#endif
static int riftBackArea = AREA_TOWN; static float riftBackX, riftBackZ;   // where the Golden Revel's rift leads back to
static int town_of(int act) { return act == ACT_REVEL ? (areas[riftBackArea].act == ACT_REVEL ? AREA_TOWN : act_of_town(areas[riftBackArea].act)) : act_of_town(act); }   // (the Revel: the town of the act it was entered from)
static bool is_town(int id) { return id == AREA_TOWN || id == AREA_POST || id == AREA_MIRE || id == AREA_RIME || id == AREA_FORGE || id == AREA_HARBOR || id == AREA_CAMP; }
static uint64_t wp_mask(int id) { return 1ull << (areas[id].wpBit ? areas[id].wpBit - 1 : id); }   // its waypoint's bit
static bool is_safe(int id) { return is_town(id) || areas[id].inside; }
static bool is_realm(int id) { return areas[id].act == ACT_REVEL; }   // the Golden Revel   // a town or one of its houses: no monsters

static void areas_init(void) {
  areas[AREA_TOWN] = (Area){
    .name = "STORMREACH KEEP", .song = "town", .file = "rom:/town.t3dm", .w = TN_W, .h = TN_H, .grid = tn_grid,
    .nLights = TN_LIGHTS, .lights = tn_lights, .nSpawns = 0, .spawns = NULL,
    .start = { tn_start[0], tn_start[1] },
    .nGates = 1, .gates = {{ tn_gate[0], tn_gate[1], tn_gate[2], tn_gate[3], AREA_FIELDS, a1_town_west_arrive[0], a1_town_west_arrive[1], a1_town_west_arrive[2] }},   // west, onto the Stormreach Fields
  };
  areas[AREA_GRAVEYARD] = (Area){
    .name = "THE GRAVEYARD", .song = "graveyard", .file = "rom:/graveyard.t3dm", .lvl0 = 1, .lvl1 = 3, .w = GY_W, .h = GY_H, .grid = gy_grid,
    .nLights = GY_LIGHTS, .lights = gy_lights, .nSpawns = GY_SPAWNS, .spawns = gy_spawns,
    .start = { gy_start[0], gy_start[1] },
    .nGates = 1, .gates = {{ gy_gate[0], gy_gate[1], gy_gate[2], gy_gate[3], AREA_TOWN, tn_arrive[0], tn_arrive[1], T3D_PI / 2 }},       // east through the town's west gate
  };
  // the graveyard (a side place of the Fields): back south to them, and down into its open crypt
  areas[AREA_GRAVEYARD].gates[0] = a1_graveyard_gates[0];
  areas[AREA_GRAVEYARD].gates[1] = a1_graveyard_gates[1];
  areas[AREA_GRAVEYARD].nGates = 2;
  act1_init(areas);
  act2_init(areas);
  sides_init(areas);
  act3_init(areas);
  act4_init(areas);
  act5_init(areas);
  act6_init(areas);
  act7_init(areas);
  A = &areas[AREA_TOWN];
}

// ---------------------------------------------------------------- helpers
static float clampf(float v, float lo, float hi) { return v < lo ? lo : v > hi ? hi : v; }
static float frand(void) { return (float)(rand() & 0xFFFF) / 65535.0f; }
static float wrap_angle(float a) { while (a > T3D_PI) a -= 2 * T3D_PI; while (a < -T3D_PI) a += 2 * T3D_PI; return a; }

static uint8_t curGrid[96 * 96];   // the place's collision grid, copied when it is loaded: doors open, crates break
static bool solid_cell(int cx, int cz) {
  if (cx < 0 || cz < 0 || cx >= A->w || cz >= A->h) return true;
  return curGrid[cz * A->w + cx] != 0;
}
static bool solid_at(float x, float z, float r) {
  for (int i = 0; i < 4; i++) {
    float px = x + ((i & 1) ? r : -r), pz = z + ((i & 2) ? r : -r);
    if (solid_cell((int)floorf(px + A->w / 2), (int)floorf(pz + A->h / 2))) return true;
  }
  return false;
}
static void move_slide(float *x, float *z, float dx, float dz, float r) {
  if (!solid_at(*x + dx, *z, r)) *x += dx;
  if (!solid_at(*x, *z + dz, r)) *z += dz;
}
// Steering around obstacles: keeps the unit direction (dx, dz) if the way ahead is free, otherwise turns it
// to the nearest free direction (alternating left and right). `side` remembers the last choice so the walker
// keeps going around the same side of a gravestone instead of dithering.
static void steer(float x, float z, float *dx, float *dz, int *side) {
  static const float angles[] = {0.45f, 0.9f, 1.35f, 1.8f};
  if (!solid_at(x + *dx * 0.55f, z + *dz * 0.55f, 0.28f)) return;
  for (int i = 0; i < 4; i++) for (int s = 0; s < 2; s++) {
    float a = angles[i] * ((s == 0) == (*side >= 0) ? 1.0f : -1.0f);
    float c = cosf(a), sn = sinf(a), nx = *dx * c - *dz * sn, nz = *dx * sn + *dz * c;
    if (!solid_at(x + nx * 0.55f, z + nz * 0.55f, 0.28f)) { *dx = nx; *dz = nz; *side = a >= 0 ? 1 : -1; return; }
  }
}

// ---------------------------------------------------------------- sound
// Mixer channels: 0..MUSIC_VOICES-1 belong to the MIDI synth, the next SFX_VOICES to sound effects.
#ifdef MUSIC_MIDI
#define MUSIC_VOICES 24
#else
#define MUSIC_VOICES 2
#endif
#define SFX_VOICES   8
#define MASTER_VOLUME 0.6f  // overall mix level, keeps the sum of all voices from clipping
#define SFX_MASTER    0.5f  // effects relative to the music
static wav64_t sfx[SFX_COUNT];
static int sfxChannel = 0;

static void sfx_init(void) {
  for (int i = 0; i < SFX_COUNT; i++) wav64_open(&sfx[i], sfx_files[i]);
}
static void sfx_play(int id, float vol) {
  int ch = MUSIC_VOICES + sfxChannel;
  wav64_play(&sfx[id], ch);
  float v = vol * SFX_MASTER * S.sfx / 10.0f;
  mixer_ch_set_vol(ch, v, v);
  sfxChannel = (sfxChannel + 1) % SFX_VOICES;
}

// Music. By default the original recordings from Mixcraft are streamed from the cartridge as Opus
// (so the songs sound exactly like in the web game, reverb and stereo included). The alternative, built
// with -DMUSIC_MIDI, plays the MIDI files through SoundFonts sampled from the Mixcraft instruments
// (tools/sampling_mx9.mjs, tools/build_sf2.mjs): much smaller and adaptable, but not the same sound.
#ifdef MUSIC_MIDI
static sf64_bank_t *musicBank;
static sf64_synth_t *musicSynth;
static mid64player_t *musicSong;
static const char *musicCurrent;

static void music_play(const char *name) {
  if (musicCurrent && strcmp(musicCurrent, name) == 0) return;
  char mid[48], bank[48];
  snprintf(mid, sizeof mid, "rom:/%s.mid64", name); snprintf(bank, sizeof bank, "rom:/%s.sf64", name);
  if (musicSong) { mid64player_stop(musicSong); mid64player_close(musicSong); musicSong = NULL; }
  if (musicSynth) { sf64_synth_close(musicSynth); musicSynth = NULL; }
  if (musicBank) { sf64_close(musicBank); musicBank = NULL; }
  musicBank = sf64_load(bank);
  assertf(musicBank, "cannot load %s", bank);
  musicSynth = sf64_synth_create(musicBank);
  sf64_synth_set_mode(musicSynth, SF64_MODE_GM1);
  // notes pitched far above their sample need more than the output rate (as libdragon's audioplayer does)
  for (int c = 0; c < MUSIC_VOICES; c++) mixer_ch_set_limits(c, 0, 96000, 0);
  sf64_synth_set_channels(musicSynth, 0, MUSIC_VOICES, MIXER_PRIORITY_MUSIC);
  musicSong = mid64player_load(mid);
  mid64player_set_loop(musicSong, true);
  mid64player_play(musicSong, sf64_synth_midi_target(musicSynth));
  musicCurrent = name;
}
static void music_tick(void) { }
#else
static wav64_t musicWav;
static bool musicOpen;
static char musicCurrent[32];

static void music_stop(void) {
  if (musicOpen) { mixer_ch_stop(0); mixer_ch_stop(1); wav64_close(&musicWav); musicOpen = false; }
  musicCurrent[0] = 0;
}
static void music_play(const char *name) {
  if (strcmp(musicCurrent, name) == 0) return;
  char fn[48]; snprintf(fn, sizeof fn, "rom:/%s.wav64", name);
  music_stop();
  wav64_open(&musicWav, fn);
  // not looped by libdragon: its Opus loop fails at the end of the song ("opus decode error: invalid argument"), and
  // the files' own loop is a sample short of the song; music_tick starts it again from the top instead
  wav64_set_loop(&musicWav, false);
  // Opus songs are always 48 kHz, above the 32 kHz output rate that is a channel's default limit (the mixer would
  // hold them back to 32 kHz and they would play slow): raise the limit to the song's own rate first
  float hz = musicWav.wave.frequency;
  for (int c = 0; c < 2; c++) mixer_ch_set_limits(c, 0, hz > 32000 ? hz : 0, 0);
  wav64_play(&musicWav, 0);              // a stereo stream takes channels 0 and 1
  mixer_ch_set_vol(0, S.music / 10.0f, S.music / 10.0f);
  musicOpen = true;
  strncpy(musicCurrent, name, sizeof musicCurrent - 1);
}
// a song that has ended begins again (called each frame, before the mixer is fed)
static void music_tick(void) {
  if (musicOpen && !mixer_ch_playing(0)) { wav64_play(&musicWav, 0); mixer_ch_set_vol(0, S.music / 10.0f, S.music / 10.0f); }
}
#endif
// ---------------------------------------------------------------- weather
// Each visit to a place rolls its weather: clear, fog (thick, pale, it hides what is far off), rain (streaks over the
// screen, splashes on the ground, the patter of it) or a thunderstorm (heavier rain, lightning that lights the whole
// place for a moment, thunder a little after). The fog's distances also set how far the world is drawn.
enum { WX_CLEAR, WX_FOG, WX_RAIN, WX_STORM };
static int weather = WX_CLEAR;
static float fogNear = 20.0f, fogFar = 31.0f;     // metres from the camera (the hero stands at CAM_DIST)
static color_t fogCol;
static float boltT = -1, nextBolt = 8, thunderIn = -1;   // seconds since the flash (-1: none), until the next, until its thunder
#define RAIN_CH (MUSIC_VOICES + SFX_VOICES)
#define RAIN_DROPS 70
static struct { float x, y, v, len; } drops2d[RAIN_DROPS];
static void weather_set(int w) {
  weather = w;
  fogCol = w == WX_FOG ? RGBA32(38, 42, 50, 255) : w >= WX_RAIN ? RGBA32(16, 18, 26, 255) : RGBA32(14, 15, 24, 255);
  // (the camera is 12.75 m from the hero and the top of the screen about 20 m from it, its corners 23: a clear night
  // shows all of the screen, fog hides its far half)
  fogNear = w == WX_FOG ? 11.0f : w >= WX_RAIN ? 17.0f : 20.0f;
  fogFar = w == WX_FOG ? 22.0f : w >= WX_RAIN ? 28.0f : 31.0f;
  boltT = -1; thunderIn = -1; nextBolt = 3 + frand() * 6;
  for (int i = 0; i < RAIN_DROPS; i++) { drops2d[i].x = frand() * 340 - 10; drops2d[i].y = frand() * 240; drops2d[i].v = 260 + frand() * 140; drops2d[i].len = 5 + frand() * 6; }
  if (w >= WX_RAIN) {
    wav64_set_loop(&sfx[SFX_RAIN], true);
    wav64_play(&sfx[SFX_RAIN], RAIN_CH);
    float v = (w == WX_STORM ? 0.8f : 0.55f) * SFX_MASTER * S.sfx / 10.0f;
    mixer_ch_set_vol(RAIN_CH, v, v);
  } else mixer_ch_stop(RAIN_CH);
}
static void weather_roll(int area) {
  if (areas[area].dark) {                                // underground: still air, the dark closes in sooner
    weather_set(WX_CLEAR);
    fogCol = RGBA32(0, 0, 0, 255); fogNear -= 1.5f; fogFar -= 1.0f;
    return;
  }
#ifdef WEATHER
  weather_set(WEATHER); (void)area;                      // test: always this weather
  if (act_of(area) == 1) fogCol = weather == WX_FOG ? RGBA32(72, 54, 38, 255) : RGBA32(26, 18, 16, 255);
  if (act_of(area) == 2) fogCol = weather == WX_FOG ? RGBA32(40, 52, 38, 255) : RGBA32(12, 18, 14, 255);
  if (act_of(area) == 3) fogCol = weather == WX_FOG ? RGBA32(150, 162, 182, 255) : RGBA32(22, 28, 42, 255);
#else
  float r = frand();
  static float townR;                                    // (out of one of its houses: the town's weather as it was)
  if (is_town(area)) { if (areas[prevArea].inside) r = townR; townR = r; }
  if (act_of(area) == ACT_REVEL) { weather_set(WX_CLEAR); fogCol = RGBA32(170, 205, 255, 255); }   // the Revel: a fair day, a sky-blue haze
  else if (act_of(area) == 6) {                          // beyond the gate: a pale haze more often than not, no rain
    weather_set(r < (is_town(area) ? 0.55f : 0.35f) ? WX_CLEAR : WX_FOG);
    fogCol = weather == WX_FOG ? RGBA32(108, 104, 120, 255) : RGBA32(18, 16, 24, 255);
  } else if (act_of(area) == 4) {                        // the mountains of fire: clear, or ash on the wind (no rain)
    weather_set(r < (is_town(area) ? 0.6f : 0.45f) ? WX_CLEAR : WX_FOG);
    fogCol = weather == WX_FOG ? RGBA32(74, 42, 32, 255) : RGBA32(30, 14, 10, 255);
  } else if (act_of(area) == 5) {                        // the coast: sea mist, rain off the water, storms
    weather_set(is_town(area) ? (r < 0.5f ? WX_CLEAR : r < 0.8f ? WX_FOG : WX_RAIN) : (r < 0.3f ? WX_CLEAR : r < 0.6f ? WX_FOG : r < 0.85f ? WX_RAIN : WX_STORM));
    fogCol = weather == WX_FOG ? RGBA32(64, 78, 88, 255) : RGBA32(14, 20, 28, 255);
  } else if (act_of(area) == 3) {                        // the north: still and cold, or snow-haze on the wind (no rain)
    weather_set(r < (is_town(area) ? 0.6f : 0.4f) ? WX_CLEAR : WX_FOG);
    fogCol = weather == WX_FOG ? RGBA32(150, 162, 182, 255) : RGBA32(22, 28, 42, 255);
  }
  else if (act_of(area) == 2) {                          // the swamp: mist more often than not, rain, a green dark
    weather_set(is_town(area) ? (r < 0.5f ? WX_CLEAR : r < 0.85f ? WX_FOG : WX_RAIN) : (r < 0.3f ? WX_CLEAR : r < 0.7f ? WX_FOG : r < 0.9f ? WX_RAIN : WX_STORM));
    fogCol = weather == WX_FOG ? RGBA32(40, 52, 38, 255) : weather >= WX_RAIN ? RGBA32(10, 16, 12, 255) : RGBA32(12, 18, 14, 255);
  } else if (act_of(area) == 1) {                        // the desert: clear, or dust on the wind (no rain)
    weather_set(r < (is_town(area) ? 0.8f : 0.6f) ? WX_CLEAR : WX_FOG);
    fogCol = weather == WX_FOG ? RGBA32(72, 54, 38, 255) : RGBA32(26, 18, 16, 255);
  }
  else if (is_town(area)) weather_set(r < 0.65f ? WX_CLEAR : r < 0.8f ? WX_FOG : WX_RAIN);   // the town: mostly calm
  else weather_set(r < 0.35f ? WX_CLEAR : r < 0.6f ? WX_FOG : r < 0.82f ? WX_RAIN : WX_STORM);
#endif
}
// how bright the lightning is now (0..1): a strike, a flicker, a second strike, then it fades
static float bolt_light(void) {
  float t = boltT;
  if (t < 0) return 0;
  if (t < 0.07f) return 1;
  if (t < 0.13f) return 0.15f;
  if (t < 0.2f) return 0.8f;
  return t < 0.7f ? 0.8f * (0.7f - t) / 0.5f : 0;
}
static void weather_update(float dt, float hx, float hz) {
  if (weather < WX_RAIN) return;
  float wind = weather == WX_STORM ? 70 : 25;
  for (int i = 0; i < RAIN_DROPS; i++) {
    drops2d[i].y += drops2d[i].v * dt; drops2d[i].x += wind * dt;
    if (drops2d[i].y > 240) { drops2d[i].y -= 250 + frand() * 20; drops2d[i].x = frand() * 360 - 40; }
  }
  // splashes on the ground round the hero
  int n = 1;
  for (int k = 0; k < n; k++) if (frand() < (weather == WX_STORM ? 0.8f : 0.5f))
    parts_emit(hx + (frand() - 0.5f) * 14, 0.05f, hz + (frand() - 0.5f) * 11, 0, 1.2f, 0, 0.18f, 3.0f, 0.06f, 0.02f, RGBA32(190, 205, 230, 170), RGBA32(150, 170, 210, 0), 0);
  if (weather == WX_STORM) {
    if (boltT >= 0) { boltT += dt; if (boltT > 0.7f) boltT = -1; }
    nextBolt -= dt;
    if (nextBolt <= 0) { boltT = 0; nextBolt = 6 + frand() * 10; thunderIn = 0.3f + frand() * 1.4f; }
    if (thunderIn >= 0) { thunderIn -= dt; if (thunderIn < 0) sfx_play(SFX_THUNDER1 + (rand() & 1), 1.0f); }
  }
}
// the rain's streaks and the lightning's flash, over the 3D (before the HUD)
static void weather_draw(float hs) {
  if (weather < WX_RAIN && boltT < 0) return;
  rdpq_sync_pipe();
  rdpq_set_mode_standard();
  rdpq_mode_combiner(RDPQ_COMBINER_FLAT);
  rdpq_mode_blender(RDPQ_BLENDER_MULTIPLY);
  if (weather >= WX_RAIN) {
    rdpq_set_prim_color(RGBA32(170, 185, 215, weather == WX_STORM ? 120 : 95));
    int w = hs > 1.5f ? 2 : 1;
    for (int i = 0; i < RAIN_DROPS; i++) {
      float x = drops2d[i].x * hs, y = drops2d[i].y * hs, l = drops2d[i].len * hs;
      if (x < 0 || x >= 320 * hs - w || y + l < 0) continue;
      rdpq_fill_rectangle(x, y < 0 ? 0 : y, x + w, y + l);
    }
  }
  float b = bolt_light();
  if (b > 0) { rdpq_set_prim_color(RGBA32(215, 225, 255, (uint8_t)(150 * b))); rdpq_fill_rectangle(0, 0, 320 * hs, 240 * hs); }
}

// plays one of `count` variants starting at `first`
static void sfx_var(int first, int count, float vol) { sfx_play(first + rand() % count, vol); }

// ---------------------------------------------------------------- characters
enum { ST_IDLE, ST_MOVE, ST_ATTACK, ST_HIT, ST_DEAD, ST_GONE };

typedef struct {
  T3DSkeleton skel, skelLoco;
  T3DAnim idle, walk, run, attack, hit, death;
  T3DAnim *atk;        // the attack that plays (the hero's changes with the weapon)
  bool hasRun;
} Rig;

typedef struct {
  float x, z, rot;
  int state;
  float stateTime;
  int hp, maxHp, level, str, def;
  bool champion;
  bool dealt, swung;   // this swing: damage done / swing sound played
  float cooldown;
  float flash;         // red flash after being struck
  int side;            // steering memory: which way round obstacles
  float stun, chill;   // seconds left: stunned (stands still), chilled (half speed, tinted blue)
  float lift;          // metres off the ground (the hero in a Leap Slam)
  float animDebt;      // time not yet given to the animation (ghouls animate every other frame)
  float sprT, spd;     // the sprite's loop clock (seconds of clip), the ground speed of the last frame
  uint8_t kind;        // monsters: KIND_GHOUL, KIND_ARCHER (by slot, see monster_kind)
  bool alert;          // has seen (or been struck by) the hero or his mercenary: hunts; otherwise wanders near home
  float homeX, homeZ, wanderX, wanderZ, wanderT, lostT, callT;
  bool boss;           // the act's boss (bigger, stronger, does not come back)
  uint8_t questFoe;    // an optional quest's foe (the quest's number + 1)
  Rig rig;
  T3DMat4FP *mat, *shadowMat;
} Actor;
static Actor hero, merc;     // (defined below)
enum { KIND_GHOUL, KIND_ARCHER, KIND_GOBLIN, KIND_CASTER };   // (KIND_CASTER: the cultist, from the end of Act I)   // the monsters' kinds (Actor.kind; the Gildling: one in 256 places)

static void rig_init(Rig *r, T3DModel *m, const char *walk, const char *run, const char *attack, const char *hit) {
  r->skel = t3d_skeleton_create_buffered(m, FB_COUNT);
  r->skelLoco = t3d_skeleton_clone(&r->skel, false);
  r->idle = t3d_anim_create(m, "Idle_Loop");      t3d_anim_attach(&r->idle, &r->skel);
  r->walk = t3d_anim_create(m, walk);             t3d_anim_attach(&r->walk, &r->skelLoco);
  r->hasRun = run != NULL;
  if (run) { r->run = t3d_anim_create(m, run);    t3d_anim_attach(&r->run, &r->skelLoco); }
  r->attack = t3d_anim_create(m, attack);         t3d_anim_attach(&r->attack, &r->skel);
  r->atk = &r->attack;
  r->hit = t3d_anim_create(m, hit);               t3d_anim_attach(&r->hit, &r->skel);
  r->death = t3d_anim_create(m, "Death01");       t3d_anim_attach(&r->death, &r->skel);
  T3DAnim *once[] = { &r->attack, &r->hit, &r->death };
  for (int i = 0; i < 3; i++) { t3d_anim_set_looping(once[i], false); t3d_anim_set_playing(once[i], false); }
}

static void actor_alloc(Actor *a) {
  a->mat = malloc_uncached(sizeof(T3DMat4FP) * FB_COUNT);
  a->shadowMat = malloc_uncached(sizeof(T3DMat4FP) * FB_COUNT);
}

static void actor_set_state(Actor *a, int st) {
  a->state = st; a->stateTime = 0; a->dealt = false; a->swung = false;
  if (a != &hero && a != &merc) return;                // (the monsters have no skeleton: their pictures follow stateTime)
  Rig *r = &a->rig;
  T3DAnim *an = st == ST_ATTACK ? r->atk : st == ST_HIT ? &r->hit : st == ST_DEAD ? &r->death : NULL;
  if (an) { t3d_anim_set_time(an, 0); t3d_anim_set_playing(an, true); }
}

// Advances the animations and poses the skeleton. speed = ground speed in m/s (0 = standing).
// Returns the locomotion clip that played (for footsteps), or NULL.
static void sprite_tick(Actor *a, float dt, float speed) {
  a->spd = speed;
  a->sprT += dt * (speed > 0.05f ? ((a == &hero || a == &merc) && speed > 1.7f ? speed / JOG_CLIP_SPEED : clampf(speed / WALK_CLIP_SPEED, 0.5f, 1.6f)) : 1.0f);
  if (a->sprT > 1000) a->sprT -= 1000;
}
static T3DAnim *actor_animate(Actor *a, float dt, float speed) {
  sprite_tick(a, dt, speed);
  Rig *r = &a->rig;
  T3DAnim *loco = NULL;
  switch (a->state) {
    case ST_ATTACK: t3d_anim_update(r->atk, dt); break;
    case ST_HIT:    t3d_anim_update(&r->hit, dt); break;
    case ST_DEAD: case ST_GONE: t3d_anim_update(&r->death, dt); break;
    default:
      t3d_anim_update(&r->idle, dt);
      if (speed > 0.05f) {
        // the clip plays at the rate that matches the ground speed
        if (r->hasRun && speed > 1.7f) { loco = &r->run; t3d_anim_set_speed(loco, speed / JOG_CLIP_SPEED); }
        else { loco = &r->walk; t3d_anim_set_speed(loco, clampf(speed / WALK_CLIP_SPEED, 0.5f, 1.6f)); }
        t3d_anim_update(loco, dt);
        t3d_skeleton_blend(&r->skel, &r->skel, &r->skelLoco, clampf(speed / 0.6f, 0, 1));
      }
  }
  t3d_skeleton_update(&r->skel);
  return loco;
}

static void actor_matrix(Actor *a, int fb, float sink) {
  // rot is the heading as atan2(x, z) (model forward = +Z); tiny3d's Euler Y turns the other way, hence -rot
  float sc = a->champion ? 1.15f : 1.0f;
  t3d_mat4fp_from_srt_euler(&a->mat[fb], (float[3]){sc, sc, sc}, (float[3]){0, -a->rot, 0},
                            (float[3]){a->x * U, (a->lift - sink) * U, a->z * U});
  t3d_mat4fp_from_srt_euler(&a->shadowMat[fb], (float[3]){1, 1, 1}, (float[3]){0, 0, 0},
                            (float[3]){a->x * U, 0.03f * U, a->z * U});
}

static bool alive(const Actor *a) { return a->state != ST_DEAD && a->state != ST_GONE; }
static __attribute__((unused)) float dist2(const Actor *a, const Actor *b) { float dx = a->x - b->x, dz = a->z - b->z; return dx * dx + dz * dz; }

// ---------------------------------------------------------------- game state
static Actor hero;
static Actor ghouls[MAX_GHOULS];
// the mercenary (as Diablo II's hirelings): hired in the town for gold, follows the hero from place to place and fights
// beside him; the ghouls go for whichever of the two is nearer. Fallen, he is revived (for gold) at his post in the town.
enum { MERC_ABSENT, MERC_POST, MERC_FOLLOW };
enum { MA_MIGHT, MA_DEFIANCE, MA_THORNS, MA_BLIGHT };      // Act II: the spearman's auras
static bool aura(int k); static bool aura_on_hero(int k);   // (below)
static Actor merc;
static int mercMode = MERC_ABSENT;
static float mercPost[2];                  // where he waits in the town to be hired
#define MERC_GEAR (1 * 8 + 2)
#define SKEL_BOW_GEAR (FAMILY_BOW * 8 + 1)       // a plain bow (icons.c numbering)              // his sword: the sword family's iron model (icons.c numbering)
static int merc_cost(void) { return P.merc == 2 ? 40 + 25 * P.level : 80 + 40 * P.level; }   // revive / hire
static int ghoulCount = 0;      // how many are in play: none in the town
static rdpq_font_t *hudFontPtr;     // (the title recolours its style FS_DYN as it fades its words)
#ifdef TITLE_TEST
static int gameMode = 0;   // test: straight to the title
#else
static int gameMode = 7;
#endif
// gameMode: 0 title, 1 play, 2 dead, 3 sound test, 4 bag, 5 pause, 6 waypoints, 7 the warning at boot,
                          // 8 saves, 9 hirelings, 10 the studio's splash
static int kills = 0, gold = 0;
static int beltSel = 0;            // the belt slot C-left / C-right chose
static bool hasSave = false;
static sprite_t *vialFull, *vialEmpty, *vialStamina;   // the life vial of the HUD       // a saved game is on the cartridge
static float hitstop = 0;   // gameplay freezes for a moment when a blow lands
static float shake = 0;     // camera shake strength (metres)

// the hero's numbers come from the stats and the gear (items.c)
static void sync_hero(void) {
  hero.maxHp = P.maxLife; hero.level = P.level;
  if (hero.hp > hero.maxHp) hero.hp = hero.maxHp;
}

// ---- floating numbers / words
typedef struct { bool on; float x, y, z, t; int style; char text[12]; } Float;
static Float floats[MAX_FLOATS];
static void float_add(float x, float y, float z, int style, const char *text) {
  int best = 0;
  for (int i = 0; i < MAX_FLOATS; i++) { if (!floats[i].on) { best = i; break; } if (floats[i].t > floats[best].t) best = i; }
  Float *f = &floats[best];
  f->on = true; f->x = x + (frand() - 0.5f) * 0.3f; f->y = y; f->z = z; f->t = 0; f->style = style;
  strncpy(f->text, text, sizeof(f->text) - 1); f->text[sizeof(f->text) - 1] = 0;
}
static void float_num(const Actor *a, int style, int n, const char *prefix) {
  char buf[12]; snprintf(buf, sizeof buf, "%s%d", prefix, n);
  float_add(a->x, 1.9f, a->z, style, buf);
}

// ---- loot on the ground
enum { DROP_GOLD, DROP_POTION, DROP_ITEM, DROP_TOME };
typedef struct { bool on; int type, amount; float x, z, t; T3DMat4FP *mat; Item item; } Drop;
static Drop drops[MAX_DROPS];

static void drop_spawn(int type, int amount, float x, float z) {
  if (type == DROP_GOLD && cheat_on(CH_MIDAS)) amount *= 10;   // (the cheat)
  for (int i = 0; i < MAX_DROPS; i++) if (!drops[i].on) {
    Drop *d = &drops[i];
    d->on = true; d->type = type; d->amount = amount; d->t = 0; d->item.used = 0;
    d->x = x; d->z = z;
    move_slide(&d->x, &d->z, (frand() - 0.5f) * 0.9f, (frand() - 0.5f) * 0.9f, 0.15f);
    return;
  }
}
#define PICKUP_REACH 1.4f          // metres: B picks up the nearest gear or potion this close
static int nearDrop = -1;          // the drop B would pick up now (-1: none)

static void drop_item(const Item *it, float x, float z) {
  for (int i = 0; i < MAX_DROPS; i++) if (!drops[i].on) {
    drop_spawn(DROP_ITEM, 1, x, z);
    for (int j = 0; j < MAX_DROPS; j++) if (drops[j].on && drops[j].type == DROP_ITEM && drops[j].t == 0 && !drops[j].item.used) { drops[j].item = *it; break; }
    return;
  }
}

static struct { bool on; int area; float x, z, t; } portal;   // an open Town Portal (see read_portal_scroll)
#define MAX_ARROWS 16
// kind: 0 an arrow, 1 a fire arrow (bursts small), 2 a fire bolt, 3 a fireball (bursts), 4 an explosive arrow
typedef struct { bool on; float x, z, dx, dz, left; T3DMat4FP *mat; uint8_t kind; bool pierce; float mult, burst, speed; uint32_t hit; } Arrow;
static Arrow arrows[MAX_ARROWS];
// the skeleton archers' arrows: they fly straight and hurt the hero or his mercenary
#define MAX_EARROWS 12
typedef struct { bool on; float x, z, dx, dz, left; int str; uint8_t magic; T3DMat4FP *mat; } EArrow;   // (magic: a cultist's bolt)
static EArrow earrows[MAX_EARROWS];

// ---------------------------------------------------------------- spawning
// New Game+: monsters 40 levels higher each time (at most 99), tougher and harder-hitting besides
static int ng_lvl(int l) { l += 40 * P.ngPlus; return l > 99 ? 99 : l; }
static void ng_toughen(Actor *g) { if (!P.ngPlus) return; g->maxHp = g->maxHp * (2 + P.ngPlus) / 2; g->str = g->str * (10 + 3 * P.ngPlus) / 10; g->hp = g->maxHp; }
static void ghoul_spawn(Actor *g) {
  // a spawn point near the hero but out of his sight (9 to 24 m): the fields are big, the fights come to him
  int pick = -1;
  for (int tries = 0; tries < 40 && pick < 0; tries++) {
    int i = rand() % A->nSpawns;
    float dx = A->spawns[i][0] - hero.x, dz = A->spawns[i][1] - hero.z, d2 = dx * dx + dz * dz;
    if (d2 > 9 * 9 && d2 < 24 * 24) pick = i;
  }
  for (int tries = 0; tries < 16 && pick < 0; tries++) {        // none there: anywhere not too close
    int i = rand() % A->nSpawns;
    float dx = A->spawns[i][0] - hero.x, dz = A->spawns[i][1] - hero.z;
    if (dx * dx + dz * dz > 64.0f || tries == 15) pick = i;
  }
  g->x = A->spawns[pick][0]; g->z = A->spawns[pick][1];
  // the graveyard is Stormreach's field: monsters of level 0 to 2, as the original has it for the first zone.
  // Their stats come from the SP of their level and the Zombie's shares (hunt.js monsterStats).
  g->level = ng_lvl(A->lvl0 + rand() % (A->lvl1 - A->lvl0 + 1));   // (the field next to the town: 0 to 2; deeper in Act 1, more)
  if (is_realm(areaId)) g->level = P.level + rand() % 3;   // (the Revel: its beasts grow with the hero)
  g->champion = frand() < CHAMPION_CHANCE;
  int sp = (int)sp_total[g->level];
  g->maxHp = 10 + (int)(sp * GHOUL_HP_SHARE); g->str = 10 + (int)(sp * GHOUL_STR_SHARE); g->def = 10 + (int)(sp * GHOUL_DEF_SHARE);
  if (g->champion) { g->maxHp *= 3; g->str = g->str * 13 / 10; }
  if (g->kind == KIND_ARCHER) { g->maxHp = g->maxHp * 7 / 10; g->str = g->str * 8 / 10; }   // bones: brittle, but they shoot
  if (g->kind == KIND_CASTER) { g->maxHp = g->maxHp * 6 / 10; g->str = g->str * 11 / 10; }   // a cultist: frail, its bolts hurt
  g->rot = frand() * 6.28f; g->hp = g->maxHp; g->cooldown = 1.0f; g->flash = 0; g->stun = g->chill = 0;
  g->alert = false; g->lostT = 0; g->callT = 0; g->wanderT = frand() * 3; g->boss = false; g->questFoe = 0;
  g->homeX = g->wanderX = g->x; g->homeZ = g->wanderZ = g->z;
  ng_toughen(g);
  actor_set_state(g, ST_IDLE);
  g->sprT = frand() * 3;
}

// the materials of the ground (tools/meshlib.mjs: <area>_grass, _dirt, _cobble, _sand, _water), found by name once
static bool merc_offer(void); static void hire_open(void); static void merc_place(void);   // (below)
static bool debug_do(int row, int v); void map_draw_page(void); static void map_enter(int id); static void map_reveal(void);
static int npc_nearest(void); static void npc_talk(int i); static void place_free(float *q, float x, float z, float step);
static const T3DMaterial *groundKnown[48]; static bool groundIs[48]; static int groundN;
static void ground_cache_reset(void) { groundN = 0; }
static bool is_ground(const T3DMaterial *m) {
  const T3DMaterial **known = groundKnown; bool *isG = groundIs; int n = groundN;
  for (int i = 0; i < n; i++) if (known[i] == m) return isG[i];
  const char *nm = m->name ? m->name : "";
  bool g = strstr(nm, "_grass") || strstr(nm, "_dirt") || strstr(nm, "_cobble") || strstr(nm, "_sand") || strstr(nm, "_water") || strstr(nm, "_darkstone") || strstr(nm, "_moss");
  if (n < 48) { known[n] = m; isG[n] = g; groundN = n + 1; }
  return g;
}
#ifdef STAGES
static uint64_t stageT[8]; static float stageMs[8];
#define STAGE(k) do { rspq_wait(); stageT[k] = get_ticks(); } while (0)
#else
#define STAGE(k) do { } while (0)
#endif
static void skills_reset(void);     // (below) no effect or skill carries over to another place
static bool camSnap = true;        // the camera jumps to the hero (after a change of place)
static float areaBanner = 0;       // the name of the place, shown for a few seconds after arriving

// the place's model: loaded when the hero comes, the one before freed (Act 1 is too big to keep in memory at once);
// drawn per object (chunk) so off-screen chunks are skipped
static int loadedArea = -1;
static void ground_cache_reset(void);
static void gore_clear(void);
static void props_load(void);
static void monster_sheets(int act);   // (below)
static void town_people(int id);
// ---------------------------------------------------------------- the optional quests
// None is needed to go on (like the original's side quests): each is given by someone in a town, its foe waits at the
// bottom of a fork off the act's roads, and its giver then offers a choice of two rewards. Four bits each in P.quests.
enum { Q_BARROW, Q_CODEX, Q_CARAVAN, Q_WELL, Q_TOWER, Q_QUARRY, Q_CHOIR, Q_FEVER, Q_NET, Q_HUNT, Q_WINDS, Q_KILN, Q_SLAG, Q_TIDE, Q_HERON, Q_CHAINS, Q_COUNT };   // (sixteen at most: four bits each)
// P.flags: marks (items.c reads FL_WINDS)
enum { FL_HIRE_SPENT = 1, FL_CS_ACT2 = 2, FL_CS_ACT3 = 4, FL_WINDS = 8, FL_CS_ACT4 = 16, FL_CS_ACT5 = 32, FL_CS_ACT6 = 64, FL_CS_ACT7 = 128, FL_CS_END = 256 };
static float endT;                       // the Pale King fallen: the end comes when it runs out
// the credits ('*': a heading, in gold)
static const char *const credits[] = {
  "*ANAROCH 64", "", "The Seven Bells ring together.", "The dead of Anaroch lie down at last,", "and the gate under Stormreach closes.", "",
  "In the quiet, the hero may rest,", "having walked long enough.", "", "", "",
  "*TENTA GAMES", "", "*Design, story and direction", "Tenta Games", "",
  "*Programming, maps, cutscenes", "Tenta Games, with Claude", "",
  "*Made with", "libdragon and tiny3d", "three.js for the cutscene studio", "",
  "*Characters and monsters", "the medieval VRM set and the sprite library", "(their credits: library/README.md)", "",
  "*Tested on", "ares", "", "", "",
  "*THANK YOU FOR PLAYING", "", "New Game+ awaits.", "Ask the Traveler at the Last Camp.",
};
#define CREDITS_N (int)(sizeof credits / sizeof credits[0])
#define CREDITS_SECS ((250 + CREDITS_N * 15 + 20) / 16.0f)
enum { Q_GIVEN = 1, Q_SLAIN = 2, Q_REWARDED = 4, Q_CHOSE_B = 8 };
typedef struct {
  const char *title, *giver, *foe;
  const char *offer[2], *remind[2], *slain[2], *thanks, *choice[2], *after[2];
  const char *log[2];                    // what the quest page says: while it is open, once its foe has fallen
} QuestDef;
static const QuestDef quests[Q_COUNT] = {
  { "THE RESTLESS BARROW", "Marta", "HROTHGAR THE UNQUIET",
    {"My father lies in the Old Barrow, past the", "Fields' south road. Something wears his mail."},
    {"Hrothgar the Unquiet, folk call it now.", "South of the Fields: the Barrow Downs."},
    {"HROTHGAR THE UNQUIET IS AT REST", "Marta waits at the Storm Lantern"},
    "Father sleeps. Take what you will.",
    {"The Captain owes me: one hireling, free", "Father's war-gear: a rare piece"},
    {"Father sleeps, and so does the Lantern.", "Sit by the fire, friend. It's on me."},
    {"Hrothgar: the Old Barrow, south of the Fields", "Hrothgar rests. Back to Marta (the Lantern)."} },
  { "THE INK-WITCH", "Brother Ansel", "SISTER VEXA",
    {"A witch reads stolen books in the Drowned", "Shrine, up the Windshear Peak. Stop her."},
    {"Sister Vexa. North of the Highlands, up", "the Windshear Peak. Mind the cold."},
    {"SISTER VEXA HAS FALLEN", "Brother Ansel waits in the Scriptorium"},
    "Her ink is dry. What shall I give you?",
    {"I read your finds for free, always", "A lesson: one skill point"},
    {"The books are safe. Bring me your finds,", "child: I read them gladly."},
    {"Vexa: Drowned Shrine, north of the Highlands", "Vexa has fallen. Back to Brother Ansel."} },
  { "THE BURIED CARAVAN", "Zahra", "KHEPRI THE GRAVE-ROBBER",
    {"My caravan went south to the Salt Flats and", "the sand closed over it. Find who robs it."},
    {"Khepri the Grave-Robber. South of the Dunes,", "under the Salt Flats: the Buried Caravan."},
    {"KHEPRI THE GRAVE-ROBBER HAS FALLEN", "Zahra waits in her bazaar"},
    "My caravan is avenged. Choose, friend.",
    {"Three thousand gold", "The best piece I saved: a rare one"},
    {"The camels still won't go south. Wise", "beasts. Now, buy something."},
    {"Khepri: the Buried Caravan, south of the Dunes", "Khepri has fallen. Back to Zahra."} },
  { "THE BITTER WELL", "Amun", "THE MOTHER OF SCORPIONS",
    {"The Oasis well tastes of poison. Something", "breeds down there. Go down the Bitter Well."},
    {"The Mother of Scorpions, two levels down.", "The well's mouth is by the Oasis pool."},
    {"THE MOTHER OF SCORPIONS HAS FALLEN", "Amun waits by the well of Sunscar Post"},
    "The water will run sweet. Take this.",
    {"Two thousand gold", "A rare piece from the caravans"},
    {"Sweet water again. Drink, friend:", "it's the only thing here that's free."},
    {"The Mother of Scorpions: the Oasis's well", "She has fallen. Back to Amun (the Post)."} },
  { "THE FORSWORN", "Sergeant Bram", "ORSIK THE FORSWORN",
    {"Captain Orsik held the old watchtower. He", "broke his oath, and the dead kept him on."},
    {"South off the Gloomwood: the Old Watch Road.", "He waits in the cellars of the tower."},
    {"ORSIK THE FORSWORN HAS FALLEN", "Sergeant Bram waits by the town's gate"},
    "The oath's kept. My armorer owes you one.",
    {"", ""},
    {"The armorer reforged your piece. Fine", "work. Don't let the dead scratch it."},
    {"Orsik: Watchtower Cellars, south of Gloomwood", "Orsik has fallen. Back to Sergeant Bram."} },
  { "THE QUARRY BOY", "Oda", "GRUL THE STONE-EATER",
    {"My boy cuts stone at the Broken Quarry,", "south of the Highlands. He's not come home."},
    {"Something they dug up eats the stone, and", "the men. The Deep Pit, under the quarry."},
    {"GRUL THE STONE-EATER HAS FALLEN", "Oda waits in Stormreach's square"},
    "My boy's home, and the quarry's quiet.",
    {"His wages, saved: 1500 gold", "My father's lesson: one skill point"},
    {"He's back to cutting stone. Fool boy.", "I'd have kept him home. You can't, though."},
    {"Grul: the Deep Pit, south of the Highlands", "Grul has fallen. Back to Oda (the square)."} },
  { "THE DROWNED CHOIR", "Father Sallow", "THE CANTOR OF ROOTS",
    {"The Order kept a chapter in the Root Crypt.", "They still sing down there. The dead listen."},
    {"Their cantor leads them. The Root Crypt,", "off Blackwater Mire: its lowest level."},
    {"THE CANTOR OF ROOTS IS SILENT", "Father Sallow waits in the Chapel on Stilts"},
    "The singing's stopped. Take my thanks.",
    {"A blessing: five stat points", "The chapter's relic: a rare piece"},
    {"Quiet in the crypt, at last. Bring me what", "you find: I read it, for the usual price."},
    {"The Cantor: the Root Crypt's lowest level", "The Cantor is silent. Back to Father Sallow."} },
  { "THE STILT FEVER", "Barnaby", "MOTHER GRISTLE",
    {"A fever's in the village. The Bower witch", "brews it. Bring me her cure, or her heart."},
    {"Mother Gristle, in the Hollow Rot, under", "the Witch's Bower, north of the Mire."},
    {"MOTHER GRISTLE HAS FALLEN", "Barnaby waits at the Leech and Lantern"},
    "Her heart cures them. Her still made this:",
    {"", ""},
    {"The fever's breaking. Half the village", "drinks here now. The other half pays."},
    {"Gristle: the Hollow Rot, under the Bower", "Gristle has fallen. Back to Barnaby."} },
  { "THE LEECH-FISHER'S NET", "Old Kester", "THE DROWNED HUNTSMAN",
    {"My net came up with a hunter's horn, and it", "blew. The Drowned Lodge, south of the road."},
    {"South off the Sunken Causeway, the Leech", "Pools: the lodge is under them."},
    {"THE DROWNED HUNTSMAN HAS FALLEN", "Old Kester waits on the stilt-walk"},
    "The horn's quiet. Here, for your trouble.",
    {"The huntsman's gear: a rare piece", "Old Kester's tricks: five stat points"},
    {"Fish are biting again. Leeches too, but", "you can't have one without the other."},
    {"The Huntsman: the Drowned Lodge (the Pools)", "He has fallen. Back to Old Kester."} },
  { "THE WHITE WOLF", "Einar", "FENRA THE WHITE",
    {"A she-wolf white as the snow leads the pack.", "She has my brother's scent. The Ice Caverns."},
    {"Fenra the White. Under the Rimefields, the", "Ice Caverns' second level. Her den."},
    {"FENRA THE WHITE HAS FALLEN", "Einar waits by Rimehold's gate"},
    "The pack's broken. Take what you like.",
    {"My brother's savings: 4000 gold", "Fenra's pelt, made up: a rare piece"},
    {"The wolves keep to the Glacier now.", "Let them. It's theirs anyway."},
    {"Fenra: the Ice Caverns, level 2 (Rimefields)", "Fenra has fallen. Back to Einar."} },
  { "THE FOUR WINDS", "Halvard", "THE LAST SEER",
    {"The Seers read the winds, and the winds lied.", "The last one won't die. Frostpine's barrow."},
    {"The Seers' Barrow, in Frostpine Reach.", "Bring me back what the last Seer kept."},
    {"THE LAST SEER IS SILENT", "Halvard waits in his house"},
    "Its scroll. Read it, and the winds are yours:",
    {"", ""},
    {"The winds bend round you now. Fire, frost,", "the storm, the rot: all of them, a little."},
    {"The Last Seer: the Seers' Barrow (Frostpine)", "The Seer is silent. Back to Halvard."} },
  { "THE KILN-MOTHER", "Hild", "THE KILN-MOTHER",
    {"Something nests in the Molten Cave and lays", "its eggs in the lava. My sons went to see."},
    {"The Kiln-Mother, at the cave's bottom. Under", "the Cinder Flats, west of the gate."},
    {"THE KILN-MOTHER HAS FALLEN", "Hild waits by the Iron Bell"},
    "The nest's cold. Take what you will.",
    {"What my sons earned: 5000 gold", "Their mother's gift: a rare piece"},
    {"My boys work the bellows again. Loud as", "ever. I've never been so glad of noise."},
    {"The Kiln-Mother: the Molten Cave, level 2", "She has fallen. Back to Hild."} },
  { "THE SLAGBORN", "Dagr", "THE SLAGBORN",
    {"The Smith pours his failures in the Slag Pits.", "One of them got up. It's still walking."},
    {"In the Burning Fields, the Slag Pits: what", "the Smith threw away, he made too well."},
    {"THE SLAGBORN IS BROKEN", "Dagr waits at the forge's gate"},
    "Broken at last. A smith's thanks:",
    {"A smith's lesson: one skill point", "A smith's eye: five stat points"},
    {"The pits are quiet. I'd still not walk", "past them at night. Nobody does."},
    {"The Slagborn: the Slag Pits (Burning Fields)", "It is broken. Back to Dagr."} },
  { "THE DROWNED CAPTAIN", "Corwin", "THE DROWNED CAPTAIN",
    {"My captain went down with the Gull, and now", "he's calling the crew from the Sea Caves."},
    {"The Sea Caves, under the Shallows. Captain", "Rusk is at the bottom. Mind the tide."},
    {"THE DROWNED CAPTAIN HAS FALLEN", "Corwin waits on the quay"},
    "He'll stop calling now. For you:",
    {"The Gull's last pay chest: 6000 gold", "The captain's own: a rare piece"},
    {"I dreamed of him last night, and he was", "only angry about the rum. Good."},
    {"The Drowned Captain: the Sea Caves, level 2", "He has fallen. Back to Corwin."} },
  { "THE WRECK OF THE HERON", "Ysolde", "THE BOSUN OF BONES",
    {"The Heron ran aground on the Wrecking Coast.", "Her bosun keeps the hold. I want her bell."},
    {"West of the Shallows, the Wrecking Coast:", "the wreck's hold. The Bosun of Bones."},
    {"THE BOSUN OF BONES HAS FALLEN", "Ysolde waits by the Tide Bell"},
    "The Heron's bell, back. You've earned this:",
    {"The harbor's thanks: two skill points", "The Heron's strongbox: a rare piece"},
    {"The Heron's bell hangs by the Tide Bell now.", "Two bells, and neither will ring. Yet."},
    {"The Bosun: the Wreck of the Heron (the Coast)", "He has fallen. Back to Ysolde."} },
  { "THE WARDEN OF CHAINS", "Marta", "THE WARDEN OF CHAINS",
    {"They chained my father in the Bleeding Mines,", "after the Barrow. The Warden keeps him there."},
    {"The Bleeding Mines, under the Ashen Strand.", "The Warden of Chains, at the bottom."},
    {"THE WARDEN OF CHAINS HAS FALLEN", "Marta waits by the fire"},
    "Father's free, this time for good. Here:",
    {"Ten stat points: what you've earned", "Father's sword-arm: a rare piece"},
    {"He's gone where the bells can't reach him.", "Sit by the fire, friend. It's still on me."},
    {"The Warden: the Bleeding Mines, level 2", "He has fallen. Back to Marta."} },
};
static int q_state(int q) { return (int)(P.quests >> (q * 4)) & 15; }
static void q_set(int q, int bits) { P.quests |= (uint64_t)bits << (q * 4); }
// the pause menu's quest page: a title and a line for each quest given
int quest_log(char lines[][64], uint8_t *gold, int max) {
  int n = 0;
  for (int pass = 0; pass < 2; pass++) for (int q = 0; q < Q_COUNT && n + 2 <= max; q++) {   // (the open ones first, then the done)
    int st = q_state(q);
    if (!(st & Q_GIVEN) || !(st & Q_REWARDED) != !pass) continue;
    snprintf(lines[n], 64, "%s%s", quests[q].title, st & Q_REWARDED ? "  (done)" : ""); gold[n++] = 1;
    if (st & Q_REWARDED) snprintf(lines[n], 64, "%s", quests[q].after[0]);
    else if (st & Q_SLAIN) snprintf(lines[n], 64, "%s", quests[q].log[1]);
    else snprintf(lines[n], 64, "%s", quests[q].log[0]);
    gold[n++] = 0;
  }
  return n;
}
static void npcs_enter(int id);        // (below: the townsfolk of the place)
static void area_drop(void) {                           // the place's model out of memory
  rspq_wait();                                         // (the last frames may still draw the old one)
  if (loadedArea >= 0 && areas[loadedArea].model) {
    T3DModelIter it = t3d_model_iter_create(areas[loadedArea].model, T3D_CHUNK_TYPE_OBJECT);
    while (t3d_model_iter_next(&it)) if (it.object->userBlock) { rspq_block_free(it.object->userBlock); it.object->userBlock = NULL; }
    t3d_model_free(areas[loadedArea].model);
    areas[loadedArea].model = NULL;
  }
  loadedArea = -1;
}
static void area_load(int id) {
  if (loadedArea == id) return;
  area_drop();
  ground_cache_reset();
  assertf(areas[id].w * areas[id].h <= (int)sizeof curGrid, "place too big for the grid");
  if (areas[id].grid) memcpy(curGrid, areas[id].grid, areas[id].w * areas[id].h);
  else { FILE *gf = fopen(areas[id].gridFile, "rb"); assertf(gf, "no %s", areas[id].gridFile); fread(curGrid, 1, areas[id].w * areas[id].h, gf); fclose(gf); }
#ifdef MEM_TEST
  { heap_stats_t h; sys_get_heap_stats(&h); static int n; if (++n >= MEM_TEST) assertf(0, "loading %s: used %d free %d frag %d KB", areas[id].name, h.used / 1024, h.free / 1024, h.fragmented / 1024); }   // test: memory as a place loads (the MEM_TEST-th)
#endif
  areas[id].model = t3d_model_load(areas[id].file);
  T3DModelIter it = t3d_model_iter_create(areas[id].model, T3D_CHUNK_TYPE_OBJECT);
  while (t3d_model_iter_next(&it)) {
    rspq_block_begin();
    t3d_model_draw_object(it.object, NULL);
    it.object->userBlock = rspq_block_end();
  }
  loadedArea = id;
}
// the hero stands at (x, z) in area `id`, facing `rot`
static void npcs_free(void);
// ---- the Gildling and its rift: one place in 256 with monsters has a Gildling: it runs from the hero, and after 25 s
// of the chase it slips away; slain, it spills gold and rare gear and tears open a rift to the Golden Revel
static struct { bool on; int area; float x, z, t; } rift;
static T3DMat4FP *riftMat;
static bool goblin_roll(void) {
#ifdef GOBLIN_TEST
  return true;                                         // test: always
#else
  return (rand() & 255) == 0;
#endif
}
static void goblin_sheets(bool want);   // (below: the Gildling's pictures)
static void cult_sheets(bool want);
// the Revel's gold stacks: each picked up once a visit, 1 to 20 gold
static uint8_t pileOn[160];
static T3DMat4FP *pileMat;
// ---- the cutscenes: pre-rendered videos (tools/cutscene: staged with the game's own maps and characters), their
// subtitles and their music; played over the game's own screen, A or Start skips. None there: nothing happens
#define CS_STR_(x) #x
#define CS_STR(x) CS_STR_(x)
#ifdef CS_TEST
#define CS_NEW_GAME CS_STR(CS_TEST)                     // test: this cutscene at a new game (-DCS_TEST=act3)
#else
#define CS_NEW_GAME "intro"
#endif
static void cs_osd(void *ctx, int frame, float t, fmv_control_t *ctrl) {
  (void)frame;
#ifdef MEM_TEST
  { heap_stats_t h; sys_get_heap_stats(&h); text(FS_GOLD, 16, 16, "heap %d KB used of %d", h.used / 1024, h.total / 1024); }   // test: memory during a cutscene
#endif
  for (const CsCue *c = ctx; c && c->a; c++) if (t >= c->t0 && t < c->t1) {   // its subtitles, in the HUD's lettering
    float a = fminf(1, fminf((t - c->t0) / 0.4f, (c->t1 - t) / 0.4f));
    if (a > 0.5f) { text_c_outlined(FS_WHITE, 200, c->a); if (c->b[0]) text_c_outlined(FS_WHITE, 214, c->b); }   // (outlined: readable on snow)
  }
  joypad_poll();
  joypad_buttons_t b = joypad_get_buttons_pressed(JOYPAD_PORT_1);
  if (t > 0.5f && (b.a || b.start)) ctrl->stop(ctrl);
}
static void sheets_drop(void); static void heavy_drop(void); static void heavy_load(void);
static bool heavyOut;                                    // (the hero's and archers' pictures freed for a cutscene)
#ifdef MEM_TEST
static int memAtCs;                                        // test: free memory when the last cutscene began
#endif
// between the acts: two or three pictures (assets/st_<name>_<k>, tools/cutscene/stills.sh) under the act's subtitles,
// each drifting slowly closer, one fading into the next; A or Start skips. Only the intro and the ending are videos.
static void story_play(const char *name) {
  char fn[40]; int n = 0;
  for (int k = 0; k < 3; k++) { snprintf(fn, sizeof fn, "rom:/st_%s_%d.sprite", name, k); FILE *f = fopen(fn, "rb"); if (!f) break; fclose(f); n++; }
  if (!n) return;
  const CsCue *cues = NULL;
  for (int i = 0; csSubs[i].name; i++) if (!strcmp(csSubs[i].name, name)) cues = csSubs[i].cues;
  float total = 6.0f * n;
  for (const CsCue *c = cues; c && c->a; c++) if (c->t1 + 1.0f > total) total = c->t1 + 1.0f;
  // when each picture comes: with the subtitles (the first under the first line, the last under the last, the middle
  // one across those between), else evenly
  float at[4]; int m = 0; for (const CsCue *c = cues; c && c->a; c++) m++;
  for (int k = 0; k < n; k++) at[k] = m >= n ? (k ? cues[(k * m + n / 2) / n].t0 - 0.3f : 0) : total * k / n;
  if (m >= n && n > 1) at[n - 1] = cues[m - 1].t0 - 0.3f;
  at[n] = total;
  sprite_t *pic[3] = {0};
  music_play("graveyard");
  uint64_t start = get_ticks_us();
  for (;;) {
    float t = (get_ticks_us() - start) / 1e6f;
    if (t >= total) break;
    joypad_poll();
    joypad_buttons_t b = joypad_get_buttons_pressed(JOYPAD_PORT_1);
    if (t > 0.6f && (b.a || b.start)) break;
    int i = 0; while (i + 1 < n && t >= at[i + 1]) i++;
    float u = (t - at[i]) / (at[i + 1] - at[i]), fadeIn = 0.7f / (at[i + 1] - at[i]);   // (the last 0.7 s: the next one fades in)
    bool next = i + 1 < n && u > 1 - fadeIn;
    for (int k = 0; k < n; k++) {                          // (in memory: the picture shown and, as it ends, the next)
      bool want = k == i || (next && k == i + 1);
      if (want && !pic[k]) { snprintf(fn, sizeof fn, "rom:/st_%s_%d.sprite", name, k); pic[k] = sprite_load(fn); }
      if (!want && pic[k]) { rspq_wait(); sprite_free(pic[k]); pic[k] = NULL; }
    }
    surface_t *disp = display_get();
    rdpq_attach_clear(disp, NULL);
    float W = display_get_width(), H = display_get_height();
    for (int k = i; k <= (next ? i + 1 : i); k++) {
      float v = k == i ? u : 0, zoom = 1.04f + 0.08f * v, sc = W / 256.0f * zoom;   // (a slow drift closer, sideways by turns)
      float x = (W - 256 * sc) / 2 + ((k & 1) ? -1 : 1) * 14 * hs * (v - 0.5f), y = (H - 192 * sc) / 2;
      rdpq_set_mode_standard(); rdpq_mode_filter(FILTER_BILINEAR);
      if (k != i) { rdpq_mode_combiner(RDPQ_COMBINER1((0, 0, 0, TEX0), (0, 0, 0, PRIM))); rdpq_mode_blender(RDPQ_BLENDER_MULTIPLY); rdpq_set_prim_color(RGBA32(255, 255, 255, (uint8_t)(clampf((u - (1 - fadeIn)) / fadeIn, 0, 1) * 255))); }
      rdpq_sprite_blit(pic[k], x, y, &(rdpq_blitparms_t){ .scale_x = sc, .scale_y = sc });
    }
    rdpq_set_mode_standard(); rdpq_mode_combiner(RDPQ_COMBINER_FLAT); rdpq_mode_blender(RDPQ_BLENDER_MULTIPLY);
    float black = fmaxf(1 - t / 0.6f, (t - (total - 0.9f)) / 0.9f);
    if (black > 0) hud_rect(0, 0, 320, 240, RGBA32(0, 0, 0, (uint8_t)(clampf(black, 0, 1) * 255)));
    rdpq_mode_blender(0);
    for (const CsCue *c = cues; c && c->a; c++) if (t >= c->t0 && t < c->t1) { text_c_outlined(FS_WHITE, 200, c->a); if (c->b[0]) text_c_outlined(FS_WHITE, 214, c->b); }
    rdpq_detach_show();
    music_tick();
    mixer_try_play();
  }
  rspq_wait();
  for (int k = 0; k < n; k++) if (pic[k]) sprite_free(pic[k]);
}
static void cutscene_play(const char *name) {
  char fn[40]; snprintf(fn, sizeof fn, "rom:/cs_%s.m1v", name);
  FILE *f = fopen(fn, "rb"); if (!f) { story_play(name); return; }   // (no video: the pictures)
  fclose(f);
  music_stop();
  rspq_wait();
  npcs_free(); area_drop(); goblin_sheets(false); cult_sheets(false);   // (room for the video: a place is entered right after)
  sheets_drop();                                         // (and the monsters' and the hireling's pictures: loaded again on arriving)
  const CsCue *cues = NULL;
  for (int i = 0; csSubs[i].name; i++) if (!strcmp(csSubs[i].name, name)) cues = csSubs[i].cues;
  heavy_drop();                                          // (the hero's and the archers' pictures too: the video wants a long free stretch)
  fmv_play(fn, &(fmv_parms_t){ .disable_display_init = true, .disable_subtitles = true, .osd_callback = cs_osd, .osd_ctx = (void *)cues });   // (they come back in enter_area, after the place's model)
}
static void enter_area(int id, float x, float z, float rot) {
  // (the old place's people and, in another act, its monsters' pictures go first: the new model wants one long free
  // stretch of memory, not the holes between them)
  // another place: everything that can go goes first (its people, the monsters, the hireling, the hero's and the archers'
  // pictures), then its model takes the long free stretch they leave, then they come back behind it
  if (loadedArea != id) { npcs_free(); area_drop(); sheets_drop(); heavy_drop(); goblin_sheets(false); cult_sheets(false); }
  area_load(id);
  heavy_load();
  monster_sheets(act_of(id));                          // (each act its own dead: one set in memory)
  prevArea = areaId; areaId = id; A = &areas[id];
  if (is_town(id)) { town_people(id); P.waypoints |= wp_mask(id); }   // (an act's town: its waypoint known on arriving)
  npcs_enter(id);
  map_enter(id);
  hero.x = x; hero.z = z; hero.rot = rot; hero.flash = 0;
  if (hero.state != ST_DEAD) actor_set_state(&hero, ST_IDLE);
  t3d_skeleton_reset(&hero.rig.skel);
  // how many at once: three by the town, more the deeper the hero goes (the Catacombs' bottom seven or eight, every
  // place from Act II on ten); the Revel always crowded. Which kinds: archers from monster level 6 (the Highlands),
  // cultists from level 10 (the Ruined Abbey); the Revel: its merry beasts only
  { int n = 3 + A->lvl1 / 3; ghoulCount = !A->nSpawns ? 0 : is_realm(id) ? MAX_GHOULS : n < MAX_GHOULS ? n : MAX_GHOULS; }
  bool archers = A->lvl1 >= 6, casters = A->lvl1 >= 10;
  for (int i = 0; i < MAX_GHOULS; i++) ghouls[i].kind = is_realm(id) ? KIND_GHOUL : (casters && i % 5 == 4) ? KIND_CASTER : (archers && i % 3 == 2) ? KIND_ARCHER : KIND_GHOUL;
  cult_sheets(casters && !is_realm(id) && ghoulCount > 4);
  for (int i = 0; i < ghoulCount; i++) ghoul_spawn(&ghouls[i]);
  bool gob = ghoulCount > 1 && !is_safe(id) && !is_realm(id) && goblin_roll();
  goblin_sheets(gob);
  if (gob) {                                           // a Gildling, out of sight, its sack heavy
    Actor *g = &ghouls[ghoulCount - 1];
    g->kind = KIND_GOBLIN; ghoul_spawn(g); g->champion = false;
    g->level = ng_lvl(A->lvl1 + 1); int sp = (int)sp_total[g->level];
    g->maxHp = (10 + (int)(sp * GHOUL_HP_SHARE)) * 6; g->hp = g->maxHp; g->lostT = 0; ng_toughen(g);
  }
  if (rift.on && rift.area != id && !is_realm(id)) rift.on = false;   // (a rift left behind closes)
  if (A->nPiles) for (int i = 0; i < A->nPiles && i < 160; i++) {   // the Revel's gold, there again on each visit
    pileOn[i] = 1;
    t3d_mat4fp_from_srt_euler(&pileMat[i], (float[3]){1.6f, 1.6f, 1.6f}, (float[3]){0, i * 1.7f, 0}, (float[3]){A->piles[i][0] * U, 0.03f * U, A->piles[i][1] * U});
  }
  if (A->hasBoss && !(P.actDone & (1 << act_of(id))) && ghoulCount) {   // the act's lord: the Carrion Warden (the Catacombs), the Nameless Pharaoh (the Obelisk Vaults)
    Actor *b = &ghouls[0];
    b->x = b->homeX = b->wanderX = A->boss[0]; b->z = b->homeZ = b->wanderZ = A->boss[1];
    b->boss = true; b->champion = true; b->level = ng_lvl(A->lvl1 + 2);
    int sp = (int)sp_total[b->level];
    b->maxHp = (10 + (int)(sp * GHOUL_HP_SHARE)) * 8; b->str = (10 + (int)(sp * GHOUL_STR_SHARE)) * 3 / 2; b->def = 10 + (int)(sp * GHOUL_DEF_SHARE) * 2;
    b->hp = b->maxHp; ng_toughen(b);
  }
  if (A->quest && !(q_state(A->quest - 1) & Q_SLAIN) && ghoulCount) {   // an optional quest's foe (it comes back until it falls)
    Actor *b = &ghouls[0];
    b->x = b->homeX = b->wanderX = A->boss[0]; b->z = b->homeZ = b->wanderZ = A->boss[1];
    b->questFoe = A->quest; b->champion = true; b->level = ng_lvl(A->lvl1 + 1);
    int sp = (int)sp_total[b->level];
    b->maxHp = (10 + (int)(sp * GHOUL_HP_SHARE)) * 6; b->str = (10 + (int)(sp * GHOUL_STR_SHARE)) * 4 / 3; b->def = 10 + (int)(sp * GHOUL_DEF_SHARE) * 2;
    b->hp = b->maxHp; ng_toughen(b);
  }
  for (int i = 0; i < MAX_DROPS; i++) drops[i].on = false;
  for (int i = 0; i < MAX_FLOATS; i++) floats[i].on = false;
  for (int i = 0; i < MAX_ARROWS; i++) arrows[i].on = false;
  for (int i = 0; i < MAX_EARROWS; i++) earrows[i].on = false;
  skills_reset();
  merc_place();
  gore_clear();
  props_load();
  weather_roll(id);
  if (is_town(id)) P.stamina = P.maxStamina;           // a rest in town fills Stamina (the original's rule)
  camSnap = true; areaBanner = 3.0f;
  music_play(A->song);
}
// the hero rises again in the town, whole
static void respawn(void) {                            // (in the town of the act he fell in)
  hero.hp = hero.maxHp; hero.state = ST_IDLE;
  int t = town_of(act_of(areaId));
  enter_area(t, areas[t].start[0], areas[t].start[1], T3D_PI);
}
// a new game: level 1, nothing in the pockets, in the town (new_hero: the same with nothing loaded: at the start, under
// the title, and before a saved game is read)
static bool newGameEnters = true;
static void new_game(void) {
  items_new_player(); sync_hero(); hero.hp = hero.maxHp; gold = 0; kills = 0; beltSel = 0; portal.on = false;
  areaId = AREA_TOWN;                                  // (a new game begins in Act I)
  P.waypoints = 1ull << AREA_TOWN;                     // (the town's is known from the start)
#ifdef AUTOPLAY_MENU
  { Item it; for (int k = 0; k < 40 && !bag_full(); k++) if (item_roll_drop(&it, 20 + k % 20, SRC_CHAMPION, 200)) bag_add(&it); }   // test: a bag of loot to look at
#endif
#ifdef MERC_TEST
  P.merc = 1; gold = 500;                               // test: a mercenary from the start
#ifdef MERC_CLASS
  P.mercClass = MERC_CLASS; P.mercSkills = 0 | (3 << 2);   // test: that act's kind, its first and last skills
#ifdef TEST_AURA
  P.mercSkills = TEST_AURA | (1 << 2);                  // test: this aura (and Impale)
#endif
#endif
#endif
  if (newGameEnters) respawn();
#ifdef TEST_WEAPON
  P.equip[SLOT_WEAPON] = item_make_normal(TEST_WEAPON); stats_recalc(); sync_hero();   // test: start with this base (6: a spear)
#endif
#ifdef TEST_ARMOR
  P.equip[SLOT_CHEST] = item_make_normal(TEST_ARMOR * BASES_PER_TIER + FAMILY_COUNT + 1); stats_recalc(); sync_hero();   // test: body armor of this tier
#endif
#ifdef SKILL_PAGE_TEST
  // test: a level 20 hero with some of every tree learned
  P.level = 20; P.skillPoints = 60;
  { static const int learn[] = {S_BASH, S_WEAPONMASTERY, S_WEAPONMASTERY, S_WEAPONMASTERY, S_IRONSKIN, S_IRONSKIN, S_BATTLECRY, S_SHOCKWAVE, S_STOMP, S_MULTISHOT, S_BOWMASTERY, S_FIREBOLT, S_ARCANEMIND, S_ARCANEMIND};
    for (unsigned i = 0; i < sizeof learn / sizeof *learn; i++) { skill_learn(learn[i]); }
    stats_recalc(); sync_hero(); }
#endif
#ifdef PROP_TEST
  { Item k = item_make_key(); bag_add(&k); bag_add(&k); }   // test: keys for the locked chests
#endif
#ifdef START_AREA
  enter_area(START_AREA, areas[START_AREA].start[0], areas[START_AREA].start[1], T3D_PI);   // test: start in this place (AREA_...)
#endif
#ifdef START_GY
  enter_area(AREA_GRAVEYARD, areas[AREA_GRAVEYARD].start[0], areas[AREA_GRAVEYARD].start[1], T3D_PI);   // test: start in the graveyard
#endif
#ifdef TEST_UNIQUES
  // test: the unique weapons in a ring round the hero, Soulreaper in his hand
  for (int k = 0; k < UNIQUE_WEAPONS; k++) {
    Item it = item_make_normal(0); it.rarity = RAR_UNIQUE; it.base = k; it.ident = 1;
    if (k == 3) { P.equip[SLOT_WEAPON] = it; stats_recalc(); sync_hero(); continue; }
    float a = k * 6.2832f / UNIQUE_WEAPONS;
    drop_item(&it, hero.x + cosf(a) * 2.0f, hero.z + sinf(a) * 2.0f);
  }
#endif
#ifdef LOOT_SHOWCASE
  // test: one piece of every kind on the ground in a ring around the hero (8 weapon families, then 6 other slots)
  for (int k = 0; k < FAMILY_COUNT + 6; k++) {
    int base = 4 * BASES_PER_TIER + (k < FAMILY_COUNT ? k : FAMILY_COUNT + (k - FAMILY_COUNT));   // steel pieces
    Item it = item_make_normal(base); it.rarity = k % 4;
    float a = k * 6.2832f / (FAMILY_COUNT + 6);
    drop_item(&it, hero.x + cosf(a) * 2.2f, hero.z + sinf(a) * 2.2f);
  }
#endif
}
static void new_hero(void) { newGameEnters = false; new_game(); newGameEnters = true; }

// walking through a gate: fade to black, change place, fade back in
static int travelGate = -1;        // the gate being walked through (-1: none)
static float fade = 0;             // 0 clear .. 1 black
static int fadeDir = 0;

// ---------------------------------------------------------------- combat
// kills give experience; a level up gives stat points, spent in the character window (Start)
static float levelFlash = 0;       // "LEVEL UP" shown on screen for a while
static int cheatNote; static float cheatNoteT;   // the cheat just unlocked on the title screen (its word, for a while)
static void gain_exp(int amount) {
  if (amount <= 0) return;
  if (gain_xp(amount)) {
    sync_hero(); hero.hp = hero.maxHp;              // a level up heals
    // no words: a ring of gold light at his feet and sparks rising round him
    parts_ring(hero.x, hero.z, 0.2f, 1.4f, 0.6f, 28, 0.22f, RGBA32(255, 225, 120, 255), RGBA32(255, 150, 40, 0), 0);
    for (int k = 0; k < 26; k++) {
      float a = k * 0.2417f * 6.2832f, r = 0.35f + frand() * 0.25f;
      parts_emit(hero.x + cosf(a) * r, 0.1f + frand() * 0.4f, hero.z + sinf(a) * r, 0, 1.6f + frand() * 1.2f, 0, 0.9f + frand() * 0.5f, frand() * 0.35f,
                 0.16f, 0.04f, RGBA32(255, 235, 150, 255), RGBA32(255, 170, 60, 0), 0);
    }
    sfx_play(SFX_LEVELUP, 1.0f);                         // a short, dark fanfare (tools/build_sfx.mjs)
  }
}

static void boss_death_start(Actor *g);
static char sayText[2][64]; static float sayT;
static void say(const char *a, const char *b) { snprintf(sayText[0], sizeof sayText[0], "%s", a); snprintf(sayText[1], sizeof sayText[1], "%s", b ? b : ""); sayT = 4.5f; }
static void ghoul_killed(Actor *g) {
  if (g->boss) {                                       // the act is done: the traveler will take the hero on
    boss_death_start(g);                                 // (his own death: see boss_death_update)
    g->boss = false; P.actDone |= 1 << act_of(areaId);
    static const char *const done[7][2] = {{"ACT I COMPLETE", "The Storm Bell rings. The Traveler awaits"}, {"ACT II COMPLETE", "The Sand Bell rings in Sunscar Post"}, {"ACT III COMPLETE", "The Reed Bell rings over Mirewatch"}, {"ACT IV COMPLETE", "The ice splits: a way opens beyond the throne"}, {"ACT V COMPLETE", "The Iron Bell rings, and the ice answers"}, {"ACT VI COMPLETE", "The Tide Bell rings: the way to the gate opens"}, {"THE PALE KING IS ENDED", "The Seven Bells ring together"}};
    if (act_of(areaId) == 6) endT = 4.5f;                // (the end: the bells, then its cutscene and the credits)
    if (act_of(areaId) == 3 || act_of(areaId) == 5) rift.t = 0;   // (the way on: it opens where the Jarl fell, where the Bellringer fell)
    say(done[act_of(areaId)][0], done[act_of(areaId)][1]);
    sfx_play(SFX_LEVELUP, 1.0f);
    for (int k = 0; k < 3; k++) { Item it; if (item_roll_drop(&it, g->level, SRC_BOSS, P.mod[K_MAGIC_FIND_PERCENT])) drop_item(&it, g->x + (frand() - 0.5f), g->z + (frand() - 0.5f)); }
    drop_spawn(DROP_GOLD, 400 + g->level * 30, g->x, g->z);
  }
  if (g->questFoe) {                                   // an optional quest's foe: its giver waits
    int q = g->questFoe - 1; g->questFoe = 0;
    q_set(q, Q_SLAIN);
    say(quests[q].slain[0], quests[q].slain[1]);
    sfx_play(SFX_LEVELUP, 0.8f);
    for (int k = 0; k < 2; k++) { Item it; if (item_roll_drop(&it, g->level, SRC_BOSS, P.mod[K_MAGIC_FIND_PERCENT])) drop_item(&it, g->x + (frand() - 0.5f), g->z + (frand() - 0.5f)); }
    if (q == Q_WELL) { Item b = item_make_scroll(SCROLL_SKILLBOOK); drop_item(&b, g->x, g->z + 0.6f); }   // (always: a Book of Skill)
    drop_spawn(DROP_GOLD, 200 + g->level * 20, g->x, g->z);
  }
  if (g->kind == KIND_GOBLIN) {                        // the Gildling: its sack bursts, and a rift tears open where it fell
    kills++;
    gain_exp(xp_for_kill(g->level + 1, P.level, true) * 3);
    for (int k = 0; k < 5; k++) drop_spawn(DROP_GOLD, (300 + g->level * 40) * (100 + P.mod[K_GOLD_FIND_PERCENT]) / 100, g->x + (frand() - 0.5f) * 1.6f, g->z + (frand() - 0.5f) * 1.6f);
    for (int k = 0; k < 4; k++) { Item it; item_roll_rare(&it, g->level + 2, 25); drop_item(&it, g->x + (frand() - 0.5f) * 1.4f, g->z + (frand() - 0.5f) * 1.4f); }
    rift.on = true; rift.area = areaId; rift.x = g->x; rift.z = g->z - 0.8f; rift.t = 0;
    say("A GOLDEN RIFT OPENS", "Something bright lies beyond it");
    sfx_play(SFX_CHIME, 1.0f); sfx_play(SFX_LEVELUP, 0.7f);
    return;
  }
  if (is_realm(areaId)) {                              // the Revel's beasts: gold, experience and fine gear, lots of each
    kills++;
    gain_exp(xp_for_kill(g->level + 1, P.level, g->champion) * 4);
    drop_spawn(DROP_GOLD, (int)(GHOUL_GOLD * (1 + g->level * 0.06f) * 6) * (100 + P.mod[K_GOLD_FIND_PERCENT]) / 100, g->x, g->z);
    if (frand() < 0.6f) { Item it; item_roll_rare(&it, g->level + 1, 12); drop_item(&it, g->x, g->z); }
    sfx_play(SFX_COIN, 0.6f);
    return;
  }
  kills++;
  float lm = 1 + g->level * 0.06f;                    // rewards grow 6 % a level (hunt.js rewardFor)
  int k = g->champion ? 3 : 1;
  gain_exp(xp_for_kill(g->level + 1, P.level, g->champion));   // ghouls of level 0..2 count as monster levels 1..3
  if (frand() < (g->champion ? 0.6f : 0.15f))          // gold: now and then (the original's 0.35 rained it)
    drop_spawn(DROP_GOLD, (int)(GHOUL_GOLD * lm * k) * (100 + P.mod[K_GOLD_FIND_PERCENT]) / 100, g->x, g->z);
  if (frand() < 0.05f) { Item pot = item_make_potion(); drop_item(&pot, g->x, g->z); }
  if (frand() < 0.03f) { Item pot = item_make_stamina_potion(); drop_item(&pot, g->x, g->z); }
  if (frand() < (g->champion ? 0.12f : 0.02f)) { Item sc = item_make_scroll(frand() < 0.5f ? SCROLL_PORTAL : SCROLL_IDENTIFY); drop_item(&sc, g->x, g->z); }
  if (frand() < TOME_CHANCE * (g->champion ? 10 : 1)) drop_spawn(DROP_TOME, 1, g->x, g->z);
  if (frand() < (g->champion ? 0.12f : 0.02f)) { Item k = item_make_key(); drop_item(&k, g->x, g->z); }
  Item it;
  int src = g->champion ? SRC_CHAMPION : SRC_NORMAL;
  if (item_roll_drop(&it, g->level, src, P.mod[K_MAGIC_FIND_PERCENT])) drop_item(&it, g->x, g->z);
  if (g->champion && frand() < 0.25f && item_roll_drop(&it, g->level, src, P.mod[K_MAGIC_FIND_PERCENT])) drop_item(&it, g->x, g->z);
  if (P.mod[K_LIFE_PER_KILL] && hero.state != ST_DEAD) { hero.hp += P.mod[K_LIFE_PER_KILL]; if (hero.hp > hero.maxHp) hero.hp = hero.maxHp; }
  sfx_var(SFX_GDIE1, 2, 0.8f);
}

// ---------------------------------------------------------------- blood
// Flesh bleeds: a spray away from the blow, a splash on the ground now and then, a pool under the fallen. Bones
// (the skeletons) give chips of bone and dust instead. The splashes stay until the hero leaves the place (the oldest
// make way for new ones). Off in Options > Blood.
#define MAX_GORE 40
typedef struct { bool on; uint8_t kind; float x, z, rot, sc; } Gore;
static Gore gore[MAX_GORE];
static T3DMat4FP *goreMat;          // [MAX_GORE * FB_COUNT]
static int goreNext;
static bool bleeds(const Actor *a) { return a == &hero || a == &merc || a->kind == KIND_CASTER || (a->kind == KIND_GHOUL && act_of(areaId) == 0); }   // (Act II's mummies: dust and linen)
static void gore_add(float x, float z, int kind, float sc) {
  if (solid_at(x, z, 0.05f)) return;
  Gore *g = &gore[goreNext]; goreNext = (goreNext + 1) % MAX_GORE;
  *g = (Gore){ true, (uint8_t)kind, x, z, frand() * 6.2832f, sc };
  for (int f = 0; f < FB_COUNT; f++)
    t3d_mat4fp_from_srt_euler(&goreMat[(g - gore) * FB_COUNT + f], (float[3]){sc, 1, sc}, (float[3]){0, g->rot, 0}, (float[3]){x * U, 0.025f * U, z * U});
}
static void gore_clear(void) { for (int i = 0; i < MAX_GORE; i++) gore[i].on = false; }
static void blood_hit(const Actor *a, float fromX, float fromZ, bool big, bool dead) {
  float dx = a->x - fromX, dz = a->z - fromZ, l = sqrtf(dx * dx + dz * dz) + 0.001f; dx /= l; dz /= l;
  if (!bleeds(a)) {                                    // bone: chips and dust
    for (int k = 0; k < (dead ? 16 : 7); k++)
      parts_emit(a->x, 1.0f + frand() * 0.4f, a->z, dx * (1 + frand() * 2) + (frand() - 0.5f) * 2, 1.0f + frand() * 1.5f, dz * (1 + frand() * 2) + (frand() - 0.5f) * 2, 0.5f, 0, 0.09f, 0.05f, RGBA32(225, 215, 190, 255), RGBA32(150, 140, 120, 0), 9.0f);
    return;
  }
  if (!S.gore) return;
  int n = dead ? 22 : big ? 14 : 8;
  for (int k = 0; k < n; k++)                          // the spray: away from the blow, falling
    parts_emit(a->x + (frand() - 0.5f) * 0.2f, 0.9f + frand() * 0.5f, a->z + (frand() - 0.5f) * 0.2f,
               dx * (1.2f + frand() * 2.5f) + (frand() - 0.5f) * 1.6f, 0.8f + frand() * 1.8f, dz * (1.2f + frand() * 2.5f) + (frand() - 0.5f) * 1.6f,
               0.45f + frand() * 0.25f, 0, 0.12f + frand() * 0.08f, 0.05f, RGBA32(150, 8, 8, 255), RGBA32(70, 0, 0, 0), 11.0f);
  if (dead) gore_add(a->x, a->z, 1, 0.6f + frand() * 0.35f);
  else if (big || frand() < 0.45f) gore_add(a->x + dx * (0.5f + frand() * 0.6f), a->z + dz * (0.5f + frand() * 0.6f), frand() < 0.6f ? 0 : 2, 0.8f + frand() * 0.6f);
}
static bool merc_has(int k);
// the elements: a share of a monster's blow is fire, cold, lightning or poison (by its kind and its land), and the hero's
// resistance to that element takes off its share of it
enum { EL_FIRE, EL_COLD, EL_LIGHTNING, EL_POISON, EL_NONE };
static int mon_element(const Actor *g, int *pct) {
  if (g->kind == KIND_CASTER) { *pct = 60; return EL_LIGHTNING; }          // a cultist's bolt
  if (g->kind != KIND_GHOUL) { *pct = 0; return EL_NONE; }                 // arrows: plain
  switch (act_of(areaId)) {
    case 1: *pct = 25; return EL_POISON;                                   // the mummies' rot
    case 2: *pct = 35; return EL_POISON;                                   // the toads' venom
    case 3: *pct = g->boss ? 60 : 40; return EL_COLD;                      // the north's frost: the wolves' bite, the Jarl's
    case 4: *pct = g->boss ? 60 : 45; return EL_FIRE;                      // the demons' fire, the Cinder Smith's
    case 6: *pct = g->boss ? 60 : 40; return EL_POISON;                    // beyond the gate: the grave's breath, the Pale King's
    case 5: *pct = g->boss ? 60 : 40; return EL_LIGHTNING;                 // the sea's storms: the fish-folk's spears, the Bellringer's
    default: *pct = 0; return EL_NONE;
  }
}
static int resisted(int dmg, int el, int pct) {
  if (el == EL_NONE || pct <= 0 || dmg <= 0) return dmg;
  int e = dmg * pct / 100;
  return dmg - e + e * (100 - P.res[el]) / 100;
}
static void hurt(Actor *a, int dmg, float fromX, float fromZ, bool crit) {
  if (!alive(a)) return;
  if (a == &merc && P.mercClass == 0 && merc_has(2)) dmg = dmg * 3 / 4;     // Shield Wall
  if (a == &merc && ((P.mercClass == 3 && merc_has(3)) || (P.mercClass == 5 && merc_has(3)))) dmg = dmg * 4 / 5;   // Mana Shield, Sea Legs
  if (a == &merc && P.mercClass == 4 && merc_has(3)) dmg = dmg * 6 / 5;     // Berserk: less care
  if ((a == &merc || a == &hero) && P.mercClass == 6 && merc_has(3) && P.merc == 1) dmg = dmg * 17 / 20;   // Holy Shield
  if (a == &hero && P.mercClass == 3 && merc_has(1) && P.merc == 1) dmg = dmg * 17 / 20;   // Ice Armor
  if (a == &hero && cheat_on(CH_GOD)) dmg = 0;          // (the cheats)
  if (a != &hero && a != &merc && cheat_on(CH_ONEHIT) && dmg > 0) dmg = a->hp;
  a->hp -= dmg;
  a->flash = 0.15f;
  float dx = a->x - fromX, dz = a->z - fromZ, l = sqrtf(dx * dx + dz * dz) + 0.001f;
  float kb = crit ? 0.45f : 0.25f;
  move_slide(&a->x, &a->z, dx / l * kb, dz / l * kb, 0.3f); // knockback
  if (a == &hero) {                                    // (no damage numbers: the red flash, the sound and the vial tell it)
    sfx_var(SFX_HHURT1, 2, 0.7f);
    shake = fmaxf(shake, 0.07f);
  }
  if (a != &hero && a != &merc) { a->alert = true; a->lostT = 0; }   // a monster struck knows where it came from
  if (dmg > 0) blood_hit(a, fromX, fromZ, crit, a->hp <= 0);
  if (a->hp <= 0) { a->hp = 0; actor_set_state(a, ST_DEAD); }
  else if (a->state != ST_ATTACK || a != &hero) actor_set_state(a, ST_HIT);
}

// ---------------------------------------------------------------- the hero's blows
// the weapon in his hand (FAMILY_COUNT: bare hands) and what a monster's body is made of (src/weapon_kinds.h)
static int wkind_now(void) { return P.equip[SLOT_WEAPON].used ? item_family(&P.equip[SLOT_WEAPON]) : FAMILY_COUNT; }
static int body_of(const Actor *g) {
  if (g->kind == KIND_ARCHER) return BODY_BONE;                          // the skeleton archers
  if (g->kind != KIND_GHOUL) return BODY_FLESH;                          // cultists, the Gildling
  switch (act_of(areaId)) {
    case 2: case 3: return BODY_HIDE;                                    // the toads; the wolves
    case 4: case 5: return BODY_HARD;                                    // the demons; the fish-folk
    case 6: return BODY_BONE;                                            // the skull-ghosts
    default: return BODY_FLESH;                                          // the ghouls, the mummies
  }
}
static float cryLeft, cryBonus;     // Battle Cry: seconds left, damage bonus (0.35 = +35 %)
static bool hero_strike_x(Actor *g, float mult, bool *critOut) {
  const WeaponKind *wk = &weaponKinds[wkind_now()];
  float critChance = CRIT_BASE_CHANCE + (P.mod[K_CRIT_CHANCE_PERCENT] + P.mod[K_DEADLY_STRIKE_PERCENT]) / 100.0f + (wk->trick == WT_CRIT ? 0.20f : 0);
  int enh = P.mod[K_ENHANCE_DAMAGE_PERCENT] + (int)((mult * (1 + (cryLeft > 0 ? cryBonus : 0)) - 1) * 100) + (aura_on_hero(MA_MIGHT) ? 25 : 0) + (wk->trick == WT_FOCUS ? 20 : 0);
  Hit h = calc_damage(P.ranged ? P.Dex : P.Str, P.wMin, P.wMax, enh, critChance + P.critBonus, g->def, 0, 0);   // bows: Dexterity
  h.dmg = h.dmg * bodyTakes[body_of(g)][wk->dtype] / 100;              // slash, blunt, pierce against its body
  int dmg = h.dmg * (100 + P.mod[K_DAMAGE_VS_UNDEAD_PERCENT]) / 100   // ghouls are undead
          + P.mod[K_FIRE_DAMAGE] + P.mod[K_COLD_DAMAGE] + P.mod[K_LIGHTNING_DAMAGE] + P.mod[K_POISON_DAMAGE];
  if (P.mod[K_CULLING_STRIKE_PERCENT] && g->hp - dmg > 0 && (g->hp - dmg) * 100 < g->maxHp * P.mod[K_CULLING_STRIKE_PERCENT]) dmg = g->hp;
  bool knock = P.mod[K_KNOCKBACK_PERCENT] && frand() * 100 < P.mod[K_KNOCKBACK_PERCENT];
  hurt(g, dmg, hero.x, hero.z, h.crit || knock);
  if (P.mod[K_LIFESTEAL_PERCENT] && dmg > 0) { int st = dmg * P.mod[K_LIFESTEAL_PERCENT] / 100; hero.hp += st < 1 ? 1 : st; if (hero.hp > hero.maxHp) hero.hp = hero.maxHp; }
  if (h.crit) parts_burst(g->x, 1.0f, g->z, 14, 3.5f, 0.6f, 0.35f, 0.25f, RGBA32(255, 245, 200, 255), RGBA32(255, 150, 40, 0), 6.0f);
  if (g->state == ST_DEAD) ghoul_killed(g);
  else sfx_var(SFX_GHURT1, 2, 0.5f);
  *critOut = h.crit;
  return true;
}
static bool hero_strike(Actor *g, bool *critOut) { return hero_strike_x(g, 1.0f, critOut); }
// a spell's damage: no weapon, no defense; frost chills
static void spell_hit(Actor *g, float dmg, bool frost) {
  if (!alive(g)) return;
  int d = (int)(dmg * (0.85f + 0.3f * frand())); if (d < 1) d = 1;
  hurt(g, d, hero.x, hero.z, false);
  if (frost) g->chill = fmaxf(g->chill, 3.0f);
  if (g->state == ST_DEAD) ghoul_killed(g); else sfx_var(SFX_GHURT1, 2, 0.4f);
}
static void strike_feedback(bool crit) {
  sfx_play(crit ? SFX_CRIT1 : SFX_HIT1 + rand() % 2, 0.8f);
  hitstop = crit ? 0.09f : 0.05f;
  shake = fmaxf(shake, crit ? 0.10f : 0.05f);
}

// ---- the look of skills: particles (src/particles.c). A ring spreads over the ground, an orb bursts, a bolt crackles
enum { FX_RING, FX_ORB, FX_BOLT };
static color_t fade_of(color_t c) { return RGBA32(c.r * 2 / 5, c.g * 2 / 5, c.b * 2 / 5, 0); }
static void fx_add(int type, float x, float z, float r0, float r1, float dur, color_t c, float delay) {
  if (type == FX_RING) {
    float r = fmaxf(r0, r1);
    parts_ring(x, z, r0, r1, dur, 16 + (int)(r * 12), 0.5f, c, fade_of(c), delay);
    if (r > 1.5f) parts_ring(x, z, r0 * 0.5f, r1 * 0.75f, dur * 1.2f, 8 + (int)(r * 4), 0.6f, c, fade_of(c), delay + 0.04f);
  } else parts_burst(x, 0.9f, z, 26, fmaxf(r0, r1) * 1.6f, 0.8f, dur * 1.8f, 0.55f, c, fade_of(c), 0);
}
static void fx_bolt(float x0, float z0, float x1, float z1, color_t c) {
  float len = sqrtf((x1 - x0) * (x1 - x0) + (z1 - z0) * (z1 - z0));
  parts_line(x0, z0, x1, z1, 1.0f, 4 + (int)(len * 7), 0.32f, RGBA32(255, 255, 255, 255), c, 0.12f, 0.22f);
  parts_line(x0, z0, x1, z1, 1.0f, 3 + (int)(len * 4), 0.55f, c, fade_of(c), 0.45f, 0.3f);
}
#define C_FIRE  RGBA32(255, 140, 40, 255)
#define C_FROST RGBA32(140, 200, 255, 255)
#define C_GOLD  RGBA32(255, 210, 90, 255)
#define C_LIGHT RGBA32(200, 220, 255, 255)
#define C_HEAL  RGBA32(120, 255, 140, 255)
#define C_DUST  RGBA32(200, 180, 150, 255)

// arrows of a bow: fly straight at the weapon's shot speed until they hit a ghoul or reach the bow's range
static void shot(float dx, float dz, int kind, float mult, float burst, bool pierce, float speed) {
  for (int i = 0; i < MAX_ARROWS; i++) if (!arrows[i].on) {
    T3DMat4FP *m = arrows[i].mat;
    arrows[i] = (Arrow){ true, hero.x + dx * 0.5f, hero.z + dz * 0.5f, dx, dz, kind >= 2 && kind <= 3 ? 10.0f : P.reach, m, (uint8_t)kind, pierce, mult, burst, speed, 0 };
    return;
  }
}
// the direction to the nearest ghoul ahead (within the cone of cos `minDot` and `range`), else straight ahead
static void aim(float range, float minDot, float *fx, float *fz) {
  *fx = sinf(hero.rot); *fz = cosf(hero.rot);
  float best = 1e9f;
  for (int i = 0; i < ghoulCount; i++) {
    Actor *g = &ghouls[i];
    if (!alive(g)) continue;
    float dx = g->x - hero.x, dz = g->z - hero.z, d = sqrtf(dx * dx + dz * dz);
    if (d < range && d < best && (dx * sinf(hero.rot) + dz * cosf(hero.rot)) / (d + 1e-3f) > minDot) { best = d; *fx = dx / d; *fz = dz / d; }
  }
}
static void arrow_shoot(void) {
  // aim at the nearest ghoul in front (within 35 degrees), else straight ahead
  float fx = sinf(hero.rot), fz = cosf(hero.rot), best = 1e9f;
  for (int i = 0; i < ghoulCount; i++) {
    Actor *g = &ghouls[i];
    if (!alive(g)) continue;
    float dx = g->x - hero.x, dz = g->z - hero.z, d = sqrtf(dx * dx + dz * dz);
    if (d < P.reach && d < best && (dx * sinf(hero.rot) + dz * cosf(hero.rot)) / (d + 1e-3f) > 0.82f) { best = d; fx = dx / d; fz = dz / d; }
  }
  shot(fx, fz, 0, 1.0f, 0, false, 0);
}
// ---- the lords' deaths, each its own: the Carrion Warden bursts in blood and bone and his carrion crows scatter; the
// Nameless Pharaoh runs out as sand; the Bramble Mother withers inside a ring of thorns; the Hoarfrost Jarl freezes,
// then shatters; the Cinder Smith erupts and falls to ash; the storm strikes the Bellringer down; the Pale King goes out
// in a pillar of white light
static struct { bool on; int act; Actor *g; float t, x, z, last; } bd;
static float bdFlash; static color_t bdFlashCol;
static void boss_death_start(Actor *g) {
  bd = (typeof(bd)){ true, act_of(areaId), g, 0, g->x, g->z, -1 };
  shake = fmaxf(shake, 0.35f);
}
static bool bd_at(float when) { return bd.last < when && bd.t >= when; }   // (once, as the time passes `when`)
static void bd_flash(color_t c, float k) { bdFlash = fmaxf(bdFlash, k); bdFlashCol = c; }
static void boss_death_update(float dt) {
  bdFlash = fmaxf(0, bdFlash - dt * 1.6f);
  if (!bd.on) return;
  bd.last = bd.t; bd.t += dt;
  float x = bd.x, z = bd.z, t = bd.t;
  #define RND (frand() - 0.5f)
  switch (bd.act) {
    case 0:                                                  // the Carrion Warden: blood and bone, the crows
      if (bd_at(0.01f)) { for (int k = 0; k < 4; k++) gore_add(x + RND * 2.4f, z + RND * 2.4f, k & 1, 1.2f + frand() * 0.6f); bd_flash(RGBA32(120, 10, 10, 255), 0.5f);
        for (int k = 0; k < 40; k++) parts_emit(x, 1.0f, z, RND * 5, 2 + frand() * 3, RND * 5, 1.4f, 0, 0.12f, 0.08f, RGBA32(220, 210, 185, 255), RGBA32(140, 120, 90, 0), -6); }
      if (t < 2.4f && frand() < 0.8f) { float a = frand() * 6.28f; parts_emit(x + cosf(a) * 0.6f, 1.2f, z + sinf(a) * 0.6f, cosf(a) * 2.2f, 1.5f + frand() * 1.5f, sinf(a) * 2.2f, 1.6f, 0, 0.28f, 0.16f, RGBA32(20, 16, 18, 255), RGBA32(10, 8, 8, 0), 0.4f); }
      break;
    case 1:                                                  // the Nameless Pharaoh: sand, in a whirl going up
      if (bd_at(0.01f)) bd_flash(RGBA32(255, 210, 120, 255), 0.6f);
      if (t < 3.2f) for (int k = 0; k < 2; k++) { float a = t * 6 + k * 3.14f + RND, r = 0.4f + t * 0.35f; parts_emit(x + cosf(a) * r, 0.2f + t * 0.6f, z + sinf(a) * r, -sinf(a) * 1.5f, 1.2f, cosf(a) * 1.5f, 1.2f, 0, 0.22f, 0.1f, RGBA32(230, 190, 110, 230), RGBA32(200, 150, 80, 0), 0); }
      break;
    case 2:                                                  // the Bramble Mother: thorns round her, leaves falling, she withers
      if (bd_at(0.01f)) { fx_add(FX_RING, x, z, 0.4f, 4.0f, 0.7f, RGBA32(120, 200, 80, 255), 0); fx_add(FX_RING, x, z, 0.3f, 2.6f, 0.6f, RGBA32(90, 150, 50, 255), 0.25f); bd_flash(RGBA32(150, 230, 110, 255), 0.4f); }
      if (t < 3.0f && frand() < 0.7f) parts_emit(x + RND * 3, 2.6f + frand(), z + RND * 3, RND * 0.6f, -0.4f, RND * 0.6f, 2.2f, 0, 0.2f, 0.16f, RGBA32(110, 150, 60, 255), RGBA32(110, 80, 40, 0), 0.6f);
      if (t < 1.6f && frand() < 0.6f) parts_emit(x + RND * 1.2f, 0.1f, z + RND * 1.2f, 0, 2.4f, 0, 0.9f, 0, 0.16f, 0.06f, RGBA32(80, 60, 30, 255), RGBA32(60, 40, 20, 0), 0);
      break;
    case 3:                                                  // the Hoarfrost Jarl: frozen solid, then in pieces
      if (bd_at(0.01f)) { fx_add(FX_RING, x, z, 0.3f, 2.2f, 0.5f, C_FROST, 0); bd_flash(RGBA32(200, 230, 255, 255), 0.3f); }
      if (t < 1.3f && bd.g) bd.g->stateTime = fminf(bd.g->stateTime, 0.15f);   // (his fall stops: the ice has him)
      if (bd_at(1.3f)) {
        bd_flash(RGBA32(230, 245, 255, 255), 0.9f); shake = fmaxf(shake, 0.5f);
        fx_add(FX_RING, x, z, 0.5f, 5.0f, 0.6f, C_FROST, 0);
        for (int k = 0; k < 60; k++) parts_emit(x, 1.1f + frand(), z, RND * 7, 1 + frand() * 4, RND * 7, 1.4f, 0, 0.18f, 0.1f, RGBA32(220, 240, 255, 255), RGBA32(140, 190, 240, 0), -7);
      }
      break;
    case 4:                                                  // the Cinder Smith: three eruptions, then the ash
      for (int e = 0; e < 3; e++) if (bd_at(e * 0.6f + 0.01f)) {
        bd_flash(RGBA32(255, 150, 60, 255), 0.45f); shake = fmaxf(shake, 0.3f);
        fx_add(FX_RING, x, z, 0.3f, 3.0f + e, 0.5f, C_FIRE, 0);
        for (int k = 0; k < 30; k++) parts_emit(x + RND * 0.8f, 0.4f, z + RND * 0.8f, RND * 3, 3 + frand() * 4, RND * 3, 1.0f, 0, 0.35f, 0.1f, RGBA32(255, 200, 90, 255), RGBA32(200, 40, 10, 0), 2);
      }
      if (t > 1.8f && t < 3.6f && frand() < 0.8f) parts_emit(x + RND * 1.6f, 1.6f + frand(), z + RND * 1.6f, RND * 0.4f, -0.3f, RND * 0.4f, 2.0f, 0, 0.14f, 0.1f, RGBA32(90, 86, 82, 255), RGBA32(50, 48, 46, 0), 0.3f);
      break;
    case 5:                                                  // the Bellringer: the storm takes him
      for (int e = 0; e < 3; e++) if (bd_at(e * 0.8f + 0.01f)) {
        boltT = 0; thunderIn = 0.15f; shake = fmaxf(shake, 0.4f);
        fx_bolt(x + RND * 1.5f, z - 3.5f, x, z, C_LIGHT); fx_bolt(x, z, x + RND * 3, z + RND * 3, C_LIGHT);
        fx_add(FX_RING, x, z, 0.3f, 3.5f, 0.5f, RGBA32(120, 220, 210, 255), 0);
        for (int k = 0; k < 24; k++) { float a = frand() * 6.28f; parts_emit(x, 0.2f, z, cosf(a) * 3.5f, 2 + frand() * 2, sinf(a) * 3.5f, 0.9f, 0, 0.16f, 0.06f, RGBA32(170, 230, 230, 255), RGBA32(80, 160, 180, 0), -6); }
      }
      break;
    case 6:                                                  // the Pale King: a pillar of white light, and he is gone
      if (t < 2.8f) for (int k = 0; k < 3; k++) parts_emit(x + RND * 1.0f, frand() * 0.5f, z + RND * 1.0f, 0, 3 + frand() * 3, 0, 1.4f, 0, 0.34f, 0.12f, RGBA32(255, 255, 255, 255), RGBA32(220, 210, 255, 0), 0);
      if (bd_at(2.6f)) { bd_flash(RGBA32(255, 255, 255, 255), 1.0f); shake = fmaxf(shake, 0.45f); fx_add(FX_RING, x, z, 0.5f, 6.0f, 0.8f, C_GOLD, 0); }
      break;
  }
  #undef RND
  if (bd.t > 4.5f) bd.on = false;
}
// how the dying lord looks now: his tint, how far he has sunk; false: gone
static bool boss_death_look(const Actor *a, color_t *tint, float *sink) {
  if (!bd.on || a != bd.g) return true;
  float t = bd.t; *sink = 0;
  #define MIXC(c0, c1, k) RGBA32((c0).r + ((c1).r - (c0).r) * (k), (c0).g + ((c1).g - (c0).g) * (k), (c0).b + ((c1).b - (c0).b) * (k), 255)
  switch (bd.act) {
    case 0: *tint = MIXC(*tint, RGBA32(110, 90, 80, 255), fminf(1, t / 2)); if (t > 1.6f) *sink = (t - 1.6f) * 0.7f; break;
    case 1: *tint = MIXC(*tint, RGBA32(230, 195, 130, 255), fminf(1, t / 1.2f)); if (t > 1.0f) *sink = (t - 1.0f) * 0.8f; break;
    case 2: *tint = MIXC(*tint, RGBA32(110, 80, 50, 255), fminf(1, t / 2.2f)); if (t > 2.0f) *sink = (t - 2.0f) * 0.6f; break;
    case 3: if (t >= 1.3f) return false; *tint = MIXC(*tint, RGBA32(235, 248, 255, 255), fminf(1, t / 1.0f)); break;
    case 4: *tint = MIXC(*tint, RGBA32(60, 52, 48, 255), fminf(1, t / 2.0f)); if (t > 2.2f) *sink = (t - 2.2f) * 0.8f; break;
    case 5: if (t > 2.0f) *sink = (t - 2.0f) * 0.7f; break;
    case 6: if (t >= 2.6f) return false; *tint = MIXC(*tint, RGBA32(255, 255, 255, 255), fminf(1, t / 2.4f)); break;
  }
  #undef MIXC
  return *sink < 2.2f;
}
static void burst_at(float x, float z, float radius, float mult, bool weapon, color_t c) {
  for (int k = 0; k < ghoulCount; k++) {
    Actor *g = &ghouls[k];
    if (!alive(g)) continue;
    float dx = g->x - x, dz = g->z - z;
    if (dx * dx + dz * dz > radius * radius) continue;
    if (weapon) { bool crit; hero_strike_x(g, mult, &crit); } else spell_hit(g, mult, false);
  }
  fx_add(FX_RING, x, z, 0.2f, radius, 0.35f, c, 0);
  parts_burst(x, 0.7f, z, 34, radius * 2.2f, 1.2f, 0.55f, 0.6f, RGBA32(255, 230, 140, 255), c, 2.0f);           // sparks
  parts_burst(x, 0.5f, z, 10, radius * 0.6f, 1.4f, 1.2f, 0.9f, RGBA32(70, 60, 55, 160), RGBA32(30, 28, 26, 0), -0.6f);   // smoke
  shake = fmaxf(shake, 0.08f);
  sfx_play(SFX_CRIT1, 0.6f);
}
static void earrows_update(float dt) {
  for (int i = 0; i < MAX_EARROWS; i++) {
    EArrow *e = &earrows[i];
    if (!e->on) continue;
    float step = (e->magic ? 2.1f : 2.75f) * dt;          // (slow: a quarter of an arrow's speed, so it can be dodged; a bolt slower still)
    if (e->magic && frand() < 0.6f) parts_emit(e->x, 1.2f, e->z, 0, 0.2f, 0, 0.4f, 0, 0.14f, 0.03f, RGBA32(200, 120, 255, 255), RGBA32(90, 30, 160, 0), 0);
    e->x += e->dx * step; e->z += e->dz * step; e->left -= step;
    if (e->left <= 0 || solid_at(e->x, e->z, 0.05f)) { e->on = false; continue; }
    Actor *who = NULL;
    if (alive(&hero)) { float hx = hero.x - e->x, hz = hero.z - e->z; if (hx * hx + hz * hz < 0.45f * 0.45f) who = &hero; }
    if (!who && mercMode == MERC_FOLLOW && alive(&merc)) { float mx = merc.x - e->x, mz = merc.z - e->z; if (mx * mx + mz * mz < 0.45f * 0.45f) who = &merc; }
    if (!who) continue;
    e->on = false;
    if (who == &merc) { Hit h = calc_damage(e->str, 0, -1, 0, CRIT_BASE_CHANCE, merc.def, 0.08f, 0.10f); if (!h.evaded && !h.blocked) hurt(&merc, h.dmg, e->x - e->dx, e->z - e->dz, false); continue; }
    Hit h = calc_damage(e->str, 0, -1, 0, CRIT_BASE_CHANCE, P.Def, P.mod[K_EVADE_CHANCE_PERCENT] / 100.0f + P.evadeBonus, P.mod[K_BLOCK_CHANCE_PERCENT] / 100.0f);
    if (h.evaded) float_add(hero.x, 1.9f, hero.z, FS_GREY, "EVADE");
    else if (h.blocked && !e->magic) { float_add(hero.x, 1.9f, hero.z, FS_GREY, "BLOCK"); sfx_play(SFX_CRIT1, 0.5f); }
    else { int dmg = (e->magic ? resisted(h.dmg, EL_LIGHTNING, 70) : h.dmg) - P.mod[K_DAMAGE_REDUCTION]; hurt(&hero, dmg < 0 ? 0 : dmg, e->x - e->dx, e->z - e->dz, false); }
    if (hero.state == ST_DEAD) gameMode = 2;
  }
}
static void arrows_update(float dt) {
  for (int i = 0; i < MAX_ARROWS; i++) {
    Arrow *a = &arrows[i];
    if (!a->on) continue;
    float speed = a->speed > 0 ? a->speed : P.ranged ? families[FAMILY_BOW].proj : 13.0f;
    float step = speed * dt;
    a->x += a->dx * step; a->z += a->dz * step; a->left -= step;
    if (a->kind == 2 || a->kind == 3) {                    // a bolt or ball of fire: a bright core and a trail of flame
      float big = a->kind == 3 ? 1.0f : 0.7f;
      parts_emit(a->x, 1.1f, a->z, 0, 0, 0, 0.07f, 0, 0.9f * big, 0.8f * big, RGBA32(255, 245, 200, 255), RGBA32(255, 200, 90, 255), 0);
      parts_emit(a->x, 1.1f, a->z, (frand() - 0.5f), 0.4f + frand() * 0.4f, (frand() - 0.5f), 0.35f, 0, 0.6f * big, 0.15f, RGBA32(255, 150, 40, 230), RGBA32(160, 30, 10, 0), -1.0f);
    } else if (a->kind == 5)                                  // an ice arrow: frost behind
      parts_emit(a->x, 1.1f, a->z, 0, 0.2f, 0, 0.3f, 0, 0.3f, 0.08f, RGBA32(210, 240, 255, 230), RGBA32(80, 140, 255, 0), 0);
    else if (a->kind == 1 || a->kind == 4)                // a fire arrow, an explosive arrow: sparks behind
      parts_emit(a->x, 1.1f, a->z, 0, 0.3f, 0, 0.25f, 0, 0.35f, 0.1f, a->kind == 1 ? RGBA32(255, 160, 50, 230) : RGBA32(255, 220, 120, 230), RGBA32(120, 30, 10, 0), -0.5f);
    if (a->left <= 0 || solid_at(a->x, a->z, 0.05f)) {
      if (a->burst > 0) burst_at(a->x, a->z, a->burst, a->mult, a->kind != 3, a->kind == 3 || a->kind == 1 ? C_FIRE : C_DUST);
      a->on = false; continue;
    }
    for (int k = 0; k < ghoulCount; k++) {
      Actor *g = &ghouls[k];
      if (!alive(g) || (a->hit & (1u << k))) continue;
      float dx = g->x - a->x, dz = g->z - a->z;
      if (dx * dx + dz * dz > 0.5f * 0.5f) continue;
      a->hit |= 1u << k;
      if (a->burst > 0) { burst_at(a->x, a->z, a->burst, a->mult, a->kind != 3, a->kind == 3 || a->kind == 1 ? C_FIRE : C_DUST); a->on = false; break; }
      if (a->kind == 5) g->chill = 3.0f;                                     // an ice arrow chills
      if (a->kind == 2) spell_hit(g, a->mult, false);                        // a fire bolt
      else { bool crit; hero_strike_x(g, a->mult, &crit); strike_feedback(crit); }
      if (a->kind == 2) parts_burst(a->x, 1.1f, a->z, 16, 2.0f, 0.6f, 0.35f, 0.45f, RGBA32(255, 220, 120, 255), C_FIRE, 1.0f);
      if (!a->pierce) { a->on = false; break; }
    }
  }

}

// ---------------------------------------------------------------- Town Portal
// Read in the field, a Scroll of Town Portal opens a portal there and its twin in the town. Walking into the town's one takes
// the hero back to the field, and both close behind him.
#define PORTAL_TOWN town_of(act_of(portal.area))
#define TOWN_PORTAL_X (areas[PORTAL_TOWN].start[0] + 1.6f)
#define TOWN_PORTAL_Z (areas[PORTAL_TOWN].start[1] - 1.0f)
static struct { int area; float x, z, rot; bool closePortal; } travelTo;   // where a fade to black leads

static bool read_portal_scroll(void) {
  if (is_safe(areaId)) { float_add(hero.x, 1.9f, hero.z, FS_GREY, "ALREADY IN TOWN"); return false; }
  portal.on = true; portal.area = areaId; portal.t = 0;
  portal.x = hero.x + sinf(hero.rot) * 1.4f; portal.z = hero.z + cosf(hero.rot) * 1.4f;
  sfx_play(SFX_LEVELUP, 0.5f);
  return true;
}
static bool act5_way(void) { return (areaId == AREA_THRONE4 && (P.actDone & 8)) || (areaId == AREA_CATH4 && (P.actDone & 32)); }   // (the Frozen Throne, the Jarl fallen; the Cathedral, the Bellringer fallen)
static void cutscene_play(const char *name);
static void rift_update(float dt) {
  if (fadeDir != 0) return;
  rift.t += dt;
  float rx, rz; int to;
  static float wayNote;
  wayNote -= dt;
  if (act5_way()) {
    rx = A->boss[0]; rz = A->boss[1] - 1.2f;
    if (frand() < 0.7f) { float a = frand() * 6.28f; parts_emit(rx + cosf(a) * 0.55f * cosf(CAM_YAW), 1.05f + sinf(a) * 0.95f, rz - cosf(a) * 0.55f * sinf(CAM_YAW), 0, 0.3f, 0, 0.6f, 0, 0.3f, 0.1f, RGBA32(220, 235, 255, 240), RGBA32(120, 150, 255, 0), 0); }
    float dx = hero.x - rx, dz = hero.z - rz;
    if (dx * dx + dz * dz < 0.8f * 0.8f && wayNote <= 0) {
      if (areaId == AREA_THRONE4) {                      // through the ice, to the mountains of fire
        if (!(P.flags & FL_CS_ACT5)) { P.flags |= FL_CS_ACT5; cutscene_play("act5"); }
        travelTo = (typeof(travelTo)){ AREA_FORGE, areas[AREA_FORGE].start[0], areas[AREA_FORGE].start[1], T3D_PI, false }; fadeDir = 1; wayNote = 5.0f;
      } else {                                         // through the gate, to the Last Camp
        if (!(P.flags & FL_CS_ACT7)) { P.flags |= FL_CS_ACT7; cutscene_play("act7"); }
        travelTo = (typeof(travelTo)){ AREA_CAMP, areas[AREA_CAMP].start[0], areas[AREA_CAMP].start[1], T3D_PI, false }; fadeDir = 1; wayNote = 5.0f;
      }
    }
    return;
  }
  if (rift.on && areaId == rift.area) { rx = rift.x; rz = rift.z; to = AREA_REVEL; }
  else if (is_realm(areaId)) { rx = A->start[0]; rz = A->start[1] - 2.0f; to = riftBackArea; }
  else return;
  if (frand() < 0.7f) { float a = frand() * 6.28f; parts_emit(rx + cosf(a) * 0.55f * cosf(CAM_YAW), 1.05f + sinf(a) * 0.95f, rz - cosf(a) * 0.55f * sinf(CAM_YAW), 0, 0.3f, 0, 0.6f, 0, 0.3f, 0.1f, RGBA32(255, 230, 120, 240), RGBA32(255, 150, 40, 0), 0); }
  float dx = hero.x - rx, dz = hero.z - rz;
  if (dx * dx + dz * dz > 0.6f * 0.6f || (rift.t < 1.0f && !is_realm(areaId))) return;
  if (to == AREA_REVEL) { riftBackArea = rift.area; riftBackX = rift.x; riftBackZ = rift.z + 1.2f; travelTo = (typeof(travelTo)){ AREA_REVEL, areas[AREA_REVEL].start[0], areas[AREA_REVEL].start[1], 0, false }; }
  else { travelTo = (typeof(travelTo)){ riftBackArea, riftBackX, riftBackZ, 0, false }; rift.on = false; }
  fadeDir = 1;
}
static void portal_update(float dt) {
  if (!portal.on || fadeDir != 0) return;
  portal.t += dt;
  bool here = areaId == portal.area, inTown = areaId == PORTAL_TOWN;
  if (!here && !inTown) return;
  float px = here ? portal.x : TOWN_PORTAL_X, pz = here ? portal.z : TOWN_PORTAL_Z;
  float dx = hero.x - px, dz = hero.z - pz;
  if (dx * dx + dz * dz > 0.6f * 0.6f || portal.t < 1.0f) return;
  if (here) travelTo = (typeof(travelTo)){ PORTAL_TOWN, TOWN_PORTAL_X, TOWN_PORTAL_Z + 1.0f, 0, false };
  else travelTo = (typeof(travelTo)){ portal.area, portal.x - sinf(hero.rot) * 0.0f, portal.z + 0.9f, 0, true };
  fadeDir = 1;
}

// ---------------------------------------------------------------- skills
static int casting = -1;           // the skill of the swing playing now (-1: a plain attack)
static float spinLeft, spinPulse;  // Whirlwind
static float leapT = -1, leapX0, leapZ0, leapX1, leapZ1;   // Leap Slam in the air (leapT 0..1)
static float healLeft, healRate;   // Second Wind
static float teleportWait;
static T3DAnim spellAnim;
static struct { bool on; float x, z, t, radius, dmg; } meteor;
static void meteor_update(float dt) {
  if (!meteor.on) return;
  meteor.t -= dt;
  float h = meteor.t * 9.0f;                             // falling: a trail of fire from the sky
  for (int k = 0; k < 3; k++) parts_emit(meteor.x - h * 0.4f + (frand() - 0.5f) * 0.3f, h + 0.3f, meteor.z - h * 0.2f + (frand() - 0.5f) * 0.3f, 0, 0.5f, 0, 0.35f, 0, 0.7f, 0.2f, RGBA32(255, 220, 120, 255), RGBA32(200, 60, 20, 0), -1.0f);
  if (meteor.t > 0) return;
  meteor.on = false;
  burst_at(meteor.x, meteor.z, meteor.radius, meteor.dmg, false, C_FIRE);
  parts_burst(meteor.x, 0.4f, meteor.z, 30, meteor.radius * 2.5f, 2.0f, 0.8f, 0.9f, RGBA32(255, 200, 90, 255), RGBA32(160, 40, 10, 0), 6.0f);
  shake = fmaxf(shake, 0.16f);
}
static void skills_reset(void) { parts_clear(); spinLeft = 0; leapT = -1; hero.lift = 0; casting = -1; meteor.on = false; }

// what a skill does at the moment of its blow (or its release)
static void skill_fire(int s) {
  const SkillDef *k = &skills[s];
  int rank = P.skill[s];
  float pw = skill_power(s, rank), base = spell_base(P.level) * (1 + P.spellBonus);
  float fx = sinf(hero.rot), fz = cosf(hero.rot);
  switch (k->type) {
    case SK_SLAM: case SK_CONE: {
      float reach = P.reach + (k->type == SK_CONE ? 0.6f : 0.3f), cosMin = k->type == SK_CONE ? cosf(k->a / 2) : 0.5f;
      bool landed = false, anyCrit = false;
      for (int i = 0; i < ghoulCount; i++) {
        Actor *g = &ghouls[i];
        if (!alive(g)) continue;
        float dx = g->x - hero.x, dz = g->z - hero.z, d = sqrtf(dx * dx + dz * dz);
        if (d > reach || (dx * fx + dz * fz) / (d + 1e-3f) < cosMin) continue;
        bool crit; hero_strike_x(g, pw, &crit); landed = true; anyCrit |= crit;
        if (k->type == SK_SLAM) { g->stun = k->b; fx_add(FX_RING, g->x, g->z, 0.2f, 1.0f, 0.3f, C_GOLD, 0); }
        if (k->type == SK_SLAM) break;                      // Bash: one foe
      }
      if (k->type == SK_CONE) fx_add(FX_RING, hero.x + fx * 0.9f, hero.z + fz * 0.9f, 0.3f, 1.4f, 0.25f, C_DUST, 0);
      if (landed) strike_feedback(anyCrit);
      break;
    }
    case SK_CRY:
      cryLeft = k->a; cryBonus = pw;
      fx_add(FX_RING, hero.x, hero.z, 0.3f, 3.5f, 0.5f, C_GOLD, 0); fx_add(FX_RING, hero.x, hero.z, 0.3f, 2.5f, 0.5f, C_GOLD, 0.12f);
      float_add(hero.x, 2.3f, hero.z, FS_GOLD, "BATTLE CRY");
      sfx_play(SFX_LEVELUP, 0.6f);
      break;
    case SK_SPIN: spinLeft = 1.25f; spinPulse = 0; break;
    case SK_LINE: {
      bool landed = false, anyCrit = false;
      for (int i = 0; i < ghoulCount; i++) {
        Actor *g = &ghouls[i];
        if (!alive(g)) continue;
        float dx = g->x - hero.x, dz = g->z - hero.z, along = dx * fx + dz * fz, side = fabsf(dx * fz - dz * fx);
        if (along < 0 || along > k->a || side > k->b / 2) continue;
        bool crit; hero_strike_x(g, pw, &crit); g->stun = fmaxf(g->stun, 0.6f); landed = true; anyCrit |= crit;
      }
      for (int r = 1; r <= (int)k->a; r++) fx_add(FX_RING, hero.x + fx * r, hero.z + fz * r, 0.2f, 0.8f, 0.3f, C_DUST, r * 0.05f);
      shake = fmaxf(shake, 0.12f);
      if (landed) strike_feedback(anyCrit); else sfx_play(SFX_HIT1, 0.6f);
      break;
    }
    case SK_LEAP: {
      float ax, az; aim(k->a, 0.5f, &ax, &az);
      float dist = k->a * 0.7f;
      for (int i = 0; i < ghoulCount; i++) { Actor *g = &ghouls[i]; if (!alive(g)) continue; float dx = g->x - hero.x, dz = g->z - hero.z, d = sqrtf(dx * dx + dz * dz); if (d < k->a && fabsf(dx / (d + 1e-3f) - ax) < 0.05f && fabsf(dz / (d + 1e-3f) - az) < 0.05f) dist = d - 0.6f; }
      leapX0 = hero.x; leapZ0 = hero.z; leapX1 = hero.x + ax * dist; leapZ1 = hero.z + az * dist; leapT = 0;
      hero.rot = atan2f(ax, az);
      break;
    }
    case SK_FAN: {
      int n = (int)k->a;
      for (int i = 0; i < n; i++) { float a = hero.rot + (n > 1 ? (i / (float)(n - 1) - 0.5f) * k->b : 0); shot(sinf(a), cosf(a), 0, pw, 0, false, 0); }
      break;
    }
    case SK_PIERCE: { float ax, az; aim(P.reach, 0.82f, &ax, &az); shot(ax, az, 0, pw, 0, true, families[FAMILY_BOW].proj * 1.5f); break; }
    case SK_FIREARROW: { float ax, az; aim(P.reach, 0.82f, &ax, &az); shot(ax, az, 1, pw, k->a, false, 0); break; }
    case SK_EXPLODE: { float ax, az; aim(P.reach, 0.82f, &ax, &az); shot(ax, az, 4, pw, k->a, false, 0); break; }
    case SK_STRAFE: {
      int shots = 0;
      for (int i = 0; i < ghoulCount && shots < (int)k->a; i++) {
        Actor *g = &ghouls[i];
        if (!alive(g)) continue;
        float dx = g->x - hero.x, dz = g->z - hero.z, d = sqrtf(dx * dx + dz * dz);
        if (d > P.reach) continue;
        shot(dx / d, dz / d, 0, pw, 0, false, 0); shots++;
      }
      if (!shots) shot(fx, fz, 0, pw, 0, false, 0);
      break;
    }
    case SK_FIREBOLT: { float ax, az; aim(10, 0.8f, &ax, &az); shot(ax, az, 2, base * pw, 0, false, 12.0f); break; }
    case SK_FIREBALL: { float ax, az; aim(10, 0.8f, &ax, &az); shot(ax, az, 3, base * pw, k->a, false, 10.0f); break; }
    case SK_NOVA:
      for (int i = 0; i < ghoulCount; i++) {
        Actor *g = &ghouls[i];
        float dx = g->x - hero.x, dz = g->z - hero.z;
        if (alive(g) && dx * dx + dz * dz < k->a * k->a) { spell_hit(g, base * pw, true); g->chill = k->b; }
      }
      fx_add(FX_RING, hero.x, hero.z, 0.3f, k->a, 0.4f, C_FROST, 0);
      fx_add(FX_RING, hero.x, hero.z, 0.3f, k->a * 0.7f, 0.4f, C_FROST, 0.08f);
      sfx_play(SFX_CRIT1, 0.5f);
      break;
    case SK_STOMP:                                         // all around: struck with the weapon, stunned
      for (int i = 0; i < ghoulCount; i++) {
        Actor *g = &ghouls[i];
        float dx = g->x - hero.x, dz = g->z - hero.z;
        if (alive(g) && dx * dx + dz * dz < k->a * k->a) { bool c; hero_strike_x(g, pw, &c); if (alive(g)) g->stun = k->b; }
      }
      fx_add(FX_RING, hero.x, hero.z, 0.3f, k->a, 0.35f, C_DUST, 0);
      parts_burst(hero.x, 0.2f, hero.z, 26, k->a * 2.0f, 0.8f, 0.5f, 0.5f, RGBA32(150, 125, 95, 220), RGBA32(70, 60, 50, 0), 4.0f);
      shake = fmaxf(shake, 0.12f);
      sfx_play(SFX_CRIT1, 0.7f);
      break;
    case SK_ICEARROW: { float ax, az; aim(P.reach, 0.82f, &ax, &az); shot(ax, az, 5, pw, 0, true, families[FAMILY_BOW].proj * 1.3f); break; }
    case SK_METEOR: {                                      // where the nearest foe in front stands (or ahead), a stone falls
      float ax, az; aim(10, 0.7f, &ax, &az);
      float tx = hero.x + ax * 6, tz = hero.z + az * 6, best = 12 * 12;
      for (int i = 0; i < ghoulCount; i++) { Actor *g = &ghouls[i]; float dx = g->x - hero.x, dz = g->z - hero.z, d = dx * dx + dz * dz; if (alive(g) && d < best && (dx * ax + dz * az) > 0) { best = d; tx = g->x; tz = g->z; } }
      meteor.on = true; meteor.x = tx; meteor.z = tz; meteor.t = k->b; meteor.radius = k->a; meteor.dmg = base * pw;
      fx_add(FX_RING, tx, tz, k->a, 0.4f, k->b, C_FIRE, 0);   // (a ring closes on the spot)
      break;
    }
    case SK_PASSIVE: break;
    case SK_HEAL:
      healLeft = k->a; healRate = hero.maxHp * pw / k->a;
      fx_add(FX_RING, hero.x, hero.z, 1.4f, 0.2f, 0.6f, C_HEAL, 0);
      sfx_play(SFX_DRINK, 0.6f);
      break;
    case SK_CHAIN: {
      float lx = hero.x, lz = hero.z; uint32_t hit = 0;
      for (int j = 0; j < (int)k->a; j++) {
        int best = -1; float bd = k->b * k->b;
        for (int i = 0; i < ghoulCount; i++) {
          Actor *g = &ghouls[i];
          if (!alive(g) || (hit & (1u << i))) continue;
          float dx = g->x - lx, dz = g->z - lz, d = dx * dx + dz * dz;
          if (d < bd) { bd = d; best = i; }
        }
        if (best < 0) break;
        Actor *g = &ghouls[best]; hit |= 1u << best;
        fx_bolt(lx, lz, g->x, g->z, C_LIGHT);
        lx = g->x; lz = g->z;
        spell_hit(g, base * pw, false);
      }
      if (!hit) fx_bolt(hero.x, hero.z, hero.x + fx * 3, hero.z + fz * 3, C_LIGHT);
      sfx_play(SFX_CRIT1, 0.5f);
      break;
    }
    case SK_TELEPORT: {
      float tx = hero.x, tz = hero.z;
      for (float d = 0.5f; d <= k->a; d += 0.25f) { float x = hero.x + fx * d, z = hero.z + fz * d; if (!solid_at(x, z, 0.3f)) { tx = x; tz = z; } }
      fx_add(FX_ORB, hero.x, hero.z, 3, 0.5f, 0.3f, C_LIGHT, 0);
      hero.x = tx; hero.z = tz; camSnap = false;
      fx_add(FX_ORB, hero.x, hero.z, 0.5f, 3, 0.3f, C_LIGHT, 0);
      teleportWait = k->cooldown;
      break;
    }
  }
}

// the skill button: checks the weapon, the Stamina and the wait, then starts the cast (most play an attack clip and act at its blow)
static void skill_start(void) {
  int s = P.activeSkill;
  if (s < 0 || !P.skill[s] || skill_passive(s)) { float_add(hero.x, 1.9f, hero.z, FS_GREY, "NO SKILL CHOSEN"); return; }
  const SkillDef *k = &skills[s];
  if (!skill_weapon_ok(s)) { float_add(hero.x, 1.9f, hero.z, FS_GREY, k->weapon == W_BOW ? "NEEDS A BOW" : "NEEDS A MELEE WEAPON"); return; }
  float cost = skill_stamina(s, P.skill[s]);
  if (P.stamina < cost) { float_add(hero.x, 1.9f, hero.z, FS_GREEN, "NOT ENOUGH STAMINA"); return; }
  if (k->type == SK_TELEPORT && teleportWait > 0) return;
  if (spinLeft > 0 || leapT >= 0) return;
  P.stamina -= cost;
  casting = s;
  if (k->tree == TREE_SPELLS) hero.rig.atk = &spellAnim;  // spells: a casting gesture
  actor_set_state(&hero, ST_ATTACK);
}

// reads or drinks a potion or scroll (from the belt or the bag); false if it was not used up
static bool use_consumable(const Item *it) {
  if (it->kind == KIND_POTION && it->base == POTION_ELIXIR) {   // three stat points
    P.points += 3; float_add(hero.x, 1.9f, hero.z, FS_GOLD, "+3 STAT POINTS"); sfx_play(SFX_LEVELUP, 0.6f); return true;
  }
  if (it->kind == KIND_SCROLL && it->base == SCROLL_WINDS) {   // +10 % to all resistances, for good
    P.flags |= FL_WINDS; stats_recalc(); float_add(hero.x, 1.9f, hero.z, FS_GOLD, "+10% ALL RESISTANCES"); sfx_play(SFX_LEVELUP, 0.6f); return true;
  }
  if (it->kind == KIND_SCROLL && it->base == SCROLL_SKILLBOOK) {   // one skill point
    P.skillPoints++; float_add(hero.x, 1.9f, hero.z, FS_GOLD, "+1 SKILL POINT"); sfx_play(SFX_LEVELUP, 0.6f); return true;
  }
  if (it->kind == KIND_POTION && it->base == 1) {      // Stamina
    if (P.stamina >= P.maxStamina) { float_add(hero.x, 1.9f, hero.z, FS_GREY, "FULL STAMINA"); return false; }
    P.stamina = fminf(P.maxStamina, P.stamina + P.maxStamina * 0.45f * (100 + P.mod[K_POTION_EFFECT_PERCENT]) / 100);
    float_add(hero.x, 1.9f, hero.z, FS_GREEN, "STAMINA");
    sfx_play(SFX_DRINK, 0.7f);
    return true;
  }
  if (it->kind == KIND_POTION) {
    if (hero.hp >= hero.maxHp) { float_add(hero.x, 1.9f, hero.z, FS_GREY, "FULL LIFE"); return false; }
    int heal = hero.maxHp * 45 * (100 + P.mod[K_POTION_EFFECT_PERCENT]) / 10000; if (heal < 1) heal = 1;
    if (hero.hp + heal > hero.maxHp) heal = hero.maxHp - hero.hp;
    hero.hp += heal;
    float_num(&hero, FS_GREEN, heal, "+");
    sfx_play(SFX_DRINK, 0.7f);
    return true;
  }
  if (it->kind == KIND_SCROLL && it->base == SCROLL_PORTAL) return read_portal_scroll();
  return false;
}

// ---------------------------------------------------------------- the gear's 3D models
// one per weapon family / armor slot and tier (ids as icon_id: family * 8 + tier, then 72 + (slot - 1) * 8 + tier);
// loaded when first needed (call gear_need() before drawing), at most GEAR_KEEP at once, the least recently used freed
#define GEAR_MODELS ICON_COUNT   // (ids of the potions and scrolls have none: gear_need skips them)
#define GEAR_KEEP 24
static T3DModel *gearModel[GEAR_MODELS];
static rspq_block_t *gearBlock[GEAR_MODELS];
static uint32_t gearUsed[GEAR_MODELS], gearFrame;
static int gearLoaded;
static void gear_need(int id) {
  if (id < 0 || id >= GEAR_MODELS) return;
  gearUsed[id] = gearFrame;
  if (gearBlock[id]) return;
  if (gearLoaded >= GEAR_KEEP) {
    int lru = -1;
    for (int i = 0; i < GEAR_MODELS; i++) if (gearBlock[i] && gearUsed[i] + 2 < gearFrame && (lru < 0 || gearUsed[i] < gearUsed[lru])) lru = i;
    if (lru >= 0) { rspq_wait(); rspq_block_free(gearBlock[lru]); t3d_model_free(gearModel[lru]); gearBlock[lru] = NULL; gearModel[lru] = NULL; gearLoaded--; }
  }
  char fn[40];
  if (id >= ICON_POTION && id < ICON_UNIQUE) return;
  if (id >= ICON_UNIQUE) snprintf(fn, sizeof fn, "rom:/gear_u%d.t3dm", id - ICON_UNIQUE);
  else if (id < FAMILY_COUNT * TIER_COUNT) snprintf(fn, sizeof fn, "rom:/gear_w%d_%d.t3dm", id / TIER_COUNT, id % TIER_COUNT);
  else snprintf(fn, sizeof fn, "rom:/gear_a%d_%d.t3dm", (id - FAMILY_COUNT * TIER_COUNT) / TIER_COUNT, id % TIER_COUNT);
  gearModel[id] = t3d_model_load(fn);
  rspq_block_begin(); t3d_model_draw(gearModel[id]); gearBlock[id] = rspq_block_end();
  gearLoaded++;
}
static void gear_draw(int id) { if (id >= 0 && id < GEAR_MODELS && gearBlock[id]) rspq_block_run(gearBlock[id]); }

// ---------------------------------------------------------------- the hero's weapon
// attack clips in weapon family order (dagger sword axe mace flail hammer spear whip), then bare hands
static T3DAnim heroAtk[FAMILY_COUNT + 1];
static const char *const heroAtkClip[FAMILY_COUNT + 1] = {"Atk_dagger", "Atk_sword", "Atk_axe", "Atk_mace", "Atk_mace", "Atk_hammer", "Atk_spear", "Atk_whip", "Atk_bow", "Atk_fist"};
static const float heroAtkHit[FAMILY_COUNT + 1] = {0.40f, 0.44f, 0.52f, 0.50f, 0.50f, 0.56f, 0.45f, 0.50f, 0.50f, 0.40f};   // when the blow lands / the arrow leaves
// where each weapon model is held: its grip along the model's x (metres, tools/build_loot_models.mjs)

static T3DMat4FP *weaponHold;      // per family: weapon model -> right hand bone
static int heroAtkKind = FAMILY_COUNT;

static void hero_weapon_init(T3DModel *mHero) {
  spellAnim = t3d_anim_create(mHero, "Spell_Simple_Shoot");
  t3d_anim_attach(&spellAnim, &hero.rig.skel);
  t3d_anim_set_looping(&spellAnim, false); t3d_anim_set_playing(&spellAnim, false);
  for (int k = 0; k <= FAMILY_COUNT; k++) {
    heroAtk[k] = t3d_anim_create(mHero, heroAtkClip[k]);
    t3d_anim_attach(&heroAtk[k], &hero.rig.skel);
    t3d_anim_set_looping(&heroAtk[k], false); t3d_anim_set_playing(&heroAtk[k], false);
  }
  weaponHold = malloc_uncached(sizeof(T3DMat4FP) * FAMILY_COUNT);
  T3DMat4 hand, grip, m;
  memcpy(&hand, hero_hand_weapon, sizeof hand);
  for (int f = 0; f < FAMILY_COUNT; f++) {
    t3d_mat4_identity(&grip);
    grip.m[3][0] = -gearGrip[f] * U;
    t3d_mat4_mul(&m, &hand, &grip);
    t3d_mat4_to_fixed(&weaponHold[f], &m);
  }
}
// the clip of the weapon now worn (after a change of weapon, at the next swing)
static void hero_weapon_update(void) {
  int f = P.equip[SLOT_WEAPON].used ? item_family(&P.equip[SLOT_WEAPON]) : -1;
  int k = f >= 0 ? f : FAMILY_COUNT;
  if (hero.state != ST_ATTACK) { heroAtkKind = k; hero.rig.atk = &heroAtk[k]; casting = -1; }
}

// ---------------------------------------------------------------- the body armor shows on the hero
// His torso, arms and legs take the textures of the worn body armor's tier (tools/build_armor_looks.mjs: leather, studded
// leather, mail, plate in the tier's metal); none worn, his own clothes. His draw block is recorded again on a change.
static T3DModel *heroModel;
static rspq_block_t *dplHero;
static T3DMaterial *lookMat[5];
static sprite_t *lookOwn[5], *lookTex[TIER_COUNT][5];
static int lookNow = -2;
static __attribute__((unused)) void hero_look_update(void) {   // (the 3D version's; here hero_spr_look)
  return;   // (sprite version: the armor looks would need a set of the hero's pictures for each)
  const Item *a = &P.equip[SLOT_CHEST];
  int want = a->used ? icon_id(a) - (FAMILY_COUNT * TIER_COUNT + TIER_COUNT) : -1;
  if (want >= TIER_COUNT) want = TIER_COUNT - 1;
  if (want == lookNow) return;
  static const char *const part[5] = {"torso", "arml", "armr", "legl", "legr"};
  if (lookNow == -2) for (int k = 0; k < 5; k++) {       // the first time: find the materials (hero_m1..m5), keep his own
    char nm[16]; snprintf(nm, sizeof nm, "hero_m%d", k + 1);
    lookMat[k] = t3d_model_get_material(heroModel, nm);
    lookOwn[k] = lookMat[k] ? lookMat[k]->textureA.texture : NULL;
  }
  lookNow = want;
  for (int k = 0; k < 5; k++) {
    if (!lookMat[k]) continue;
    sprite_t *t = lookOwn[k];
    if (want >= 0) {
      if (!lookTex[want][k]) { char fn[48]; snprintf(fn, sizeof fn, "rom:/ch_hero_%s_a%d.sprite", part[k], want); lookTex[want][k] = sprite_load(fn); }
      t = lookTex[want][k];
    }
    lookMat[k]->textureA.texture = t;
  }
  rspq_wait();
  if (dplHero) rspq_block_free(dplHero);
  rspq_block_begin(); t3d_model_draw_skinned(heroModel, &hero.rig.skel); dplHero = rspq_block_end();
}

// ---------------------------------------------------------------- up / down in the menus
// The D-pad and C buttons at once; the stick from a light push (a quarter of its way: a slow-ramping stick, or a
// keyboard turned into one, would otherwise lag); held, it repeats.
static int menu_dy(joypad_inputs_t in, joypad_buttons_t pressed) {
  static int held; static float heldT;
  int dy = (pressed.d_up || pressed.c_up) ? -1 : (pressed.d_down || pressed.c_down) ? 1 : 0;
  if (dy) { held = 0; return dy; }
  int now = in.stick_y > 25 ? -1 : in.stick_y < -25 ? 1 : 0;
  if (!now) { held = 0; return 0; }
  if (now != held) { held = now; heldT = 0.35f; return now; }
  heldT -= 1.0f / FPS_LIMIT;
  if (heldT <= 0) { heldT = 0.12f; return now; }
  return 0;
}

// ---------------------------------------------------------------- waypoints
// A dais in the town, in a few places of each act and every other level of the long dungeons. Coming near one
// lights it (it is found for good); standing on it, the pick-up button opens the list of those found: any of them
// is a step away. They are kept in the save (P.waypoints).
static int wpList[32], wpN, wpCur;
static void wp_open(void) {
  wpN = 0; wpCur = 0;
  for (int i = 0; i < AREA_COUNT && wpN < 32; i++) if (areas[i].hasWp && (P.waypoints & wp_mask(i))) { if (i == areaId) wpCur = wpN; wpList[wpN++] = i; }
  gameMode = 6;
}
static bool wp_near(float r) { if (!A->hasWp) return false; float dx = hero.x - A->wp[0], dz = hero.z - A->wp[1]; return dx * dx + dz * dz < r * r; }
static void wp_update(void) {
  if (!A->hasWp) return;
  if (!(P.waypoints & wp_mask(areaId)) && wp_near(2.4f)) {
    P.waypoints |= wp_mask(areaId);
    say("WAYPOINT ACTIVATED", NULL);
    sfx_play(SFX_LEVELUP, 0.5f);
    parts_ring(A->wp[0], A->wp[1], 0.2f, 1.3f, 0.7f, 24, 0.2f, RGBA32(170, 220, 255, 255), RGBA32(40, 100, 255, 0), 0);
  }
  if ((P.waypoints & wp_mask(areaId)) && frand() < 0.3f) {   // a glow rising off a lit one
    float a = frand() * 6.2832f, r = frand() * 0.7f;
    parts_emit(A->wp[0] + cosf(a) * r, 0.25f, A->wp[1] + sinf(a) * r, 0, 0.7f + frand() * 0.5f, 0, 0.9f, 0, 0.12f, 0.03f, RGBA32(170, 220, 255, 220), RGBA32(40, 100, 255, 0), 0);
  }
}
// the list: up / down to choose, A to go, B to stay
static void wp_input(joypad_inputs_t in, joypad_buttons_t pressed) {
  int dy = menu_dy(in, pressed);
  if (dy && wpN) wpCur = (wpCur + dy + wpN) % wpN;
  if (pressed.b || pressed.start) { gameMode = 1; return; }
  if (pressed.a && wpN) {
    int to = wpList[wpCur];
    gameMode = 1;
    if (to == areaId) return;
    travelTo = (typeof(travelTo)){ to, areas[to].wp[0], areas[to].wp[1] + 1.6f, 0, false };
    fadeDir = 1;
    sfx_play(SFX_LEVELUP, 0.4f);
  }
}
static void wp_draw(void) {
  hud_dim(150);
  rdpq_set_mode_standard(); rdpq_mode_combiner(RDPQ_COMBINER_FLAT);
  int h = 30 + wpN * 14;
  hud_rect(69, 39, 182, h + 2, (color_t){96, 74, 40, 255}); hud_rect(70, 40, 180, h, (color_t){22, 19, 17, 235});
  hud_rect(74, 62 + wpCur * 14, 172, 13, (color_t){40, 70, 140, 255});
  text_c(FS_GOLD, 32, "WAYPOINTS");
  text(FS_GOLD, 80, 56, "ACT I");
  for (int i = 0; i < wpN; i++) text(wpList[i] == areaId ? FS_GREY : FS_WHITE, 90, 72 + i * 14, "%s", areas[wpList[i]].name);
  text_c(FS_GREY, 230, "up / down choose    A travel    B close");
}

// ---------------------------------------------------------------- the saved games: three slots on the cartridge (SRAM)
// One list for saving (from the pause menu: any slot, the old game in it is replaced) and loading (from the pause menu
// or the title's Continue: a used slot).
static int slotMode, slotCur, slotBack;          // 0 save, 1 load; the game mode to go back to
static SlotInfo slotInfo[SAVE_SLOTS];
static int slotErr;
static char slotNote[48]; static float slotNoteT;
static void slots_read(void) {
  slotErr = SAVE_OK;
  for (int i = 0; i < SAVE_SLOTS; i++) if (!save_slot_info(i, &slotInfo[i]) && save_error() == SAVE_NO_SRAM) slotErr = save_error();   // (a missing pak is fine: it only held old games)
}
static void slots_open(int mode, int back) {
  slots_read();
  slotMode = mode; slotBack = back; slotCur = 0; slotNoteT = 0;
  if (mode == 1) for (int i = 0; i < SAVE_SLOTS; i++) if (slotInfo[i].used) { slotCur = i; break; }
  gameMode = 8;
}
static void slots_input(joypad_inputs_t in, joypad_buttons_t pressed) {
  int dy = menu_dy(in, pressed);
  slotCur = (slotCur + dy + SAVE_SLOTS) % SAVE_SLOTS;
  if (slotNoteT > 0) slotNoteT -= 1.0f / FPS_LIMIT;
  if (pressed.b) { gameMode = slotBack; return; }
  if (!pressed.a) return;
  if (slotErr != SAVE_OK) return;                             // (no SRAM: nothing to try again)
  if (slotMode == 0) {
    if (save_game(slotCur, gold)) { hasSave = true; slots_read(); snprintf(slotNote, sizeof slotNote, "Saved in slot %d", slotCur + 1); }
    else snprintf(slotNote, sizeof slotNote, "The cartridge could not save");
    slotNoteT = 2.5f;
  } else if (slotInfo[slotCur].used) {
    int g;
    if (load_game(slotCur, &g)) {
      new_hero(); load_game(slotCur, &gold); sync_hero(); hero.hp = hero.maxHp;
      { int t = (P.actDone & 32) ? AREA_CAMP : (P.actDone & 16) ? AREA_HARBOR : (P.actDone & 8) ? AREA_FORGE : (P.actDone & 4) ? AREA_RIME : (P.actDone & 2) ? AREA_MIRE : (P.actDone & 1) ? AREA_POST : AREA_TOWN; enter_area(t, areas[t].start[0], areas[t].start[1], T3D_PI); }   // (the furthest act reached; Act I: Stormreach)
      merc_place(); gameMode = 1; music_play(A->song); areaBanner = 3.0f;
    }
  }
}
static void slots_draw(void) {
  hud_dim(150);
  rdpq_set_mode_standard(); rdpq_mode_combiner(RDPQ_COMBINER_FLAT);
  hud_rect(49, 49, 222, 112, (color_t){96, 74, 40, 255}); hud_rect(50, 50, 220, 110, (color_t){22, 19, 17, 240});
  text_c(FS_GOLD, 40, slotMode == 0 ? "SAVE THE GAME" : "LOAD A GAME");
  if (slotErr != SAVE_OK) {
    text_c(FS_RED, 92, "This cartridge cannot save");
    text_c(FS_GREY, 110, "(it has no save memory: SRAM)");
  } else for (int i = 0; i < SAVE_SLOTS; i++) {
    int y = 58 + i * 34;
    if (i == slotCur) hud_rect(54, y, 212, 30, (color_t){70, 54, 30, 255});
    text(FS_GOLD, 62, y + 12, "SLOT %d", i + 1);
    if (slotInfo[i].used) {
      text(FS_WHITE, 120, y + 12, "Level %d", slotInfo[i].level);
      text(FS_GREY, 120, y + 25, "%s%s   %d gold", slotInfo[i].ngPlus ? "NG+  " : "", slotInfo[i].actDone & 64 ? "Game done" : slotInfo[i].actDone & 32 ? "Act VII" : slotInfo[i].actDone & 16 ? "Act VI" : slotInfo[i].actDone & 8 ? "Act V" : slotInfo[i].actDone & 4 ? "Act IV" : slotInfo[i].actDone & 2 ? "Act III" : slotInfo[i].actDone & 1 ? "Act II" : "Act I", slotInfo[i].gold);
    } else text(FS_GREY, 120, y + 12, "empty");
  }
  if (slotNoteT > 0) text_c(FS_GOLD, 178, "%s", slotNote);
  text_c(FS_GREY, 230, slotMode == 0 ? "A save here    B back" : "A load    B back");
}

// ---------------------------------------------------------------- the Traveler (in the town)
// He takes the hero on to the next act, once this one is done (its boss fallen).
static Actor traveler;
static float appraiseT;             // the appraiser has named his price: asking again within this pays it
static void appraise(void) {
  int n = 0, cost = 0;
  for (int i = 0; i < BAG_SIZE; i++) if (P.bag[i].used && P.bag[i].kind == KIND_GEAR && !P.bag[i].ident && P.bag[i].rarity >= RAR_MAGIC) { n++; cost += item_identify_cost(&P.bag[i]); }
  char a[64], b[64];
  if (!n) { say(act_of(areaId) ? "Nothing in your pack hides its name." : "Your pack holds no secrets, child.", NULL); return; }
  if (act_of(areaId) == 0 && (q_state(Q_CODEX) & (Q_REWARDED | Q_CHOSE_B)) == Q_REWARDED) {   // (Ansel's thanks: for nothing)
    for (int i = 0; i < BAG_SIZE; i++) if (P.bag[i].used && P.bag[i].kind == KIND_GEAR && !P.bag[i].ident && P.bag[i].rarity >= RAR_MAGIC) P.bag[i].ident = 1;
    snprintf(a, sizeof a, "%d identified, freely given.", n); say(a, NULL); sfx_play(SFX_COIN, 0.6f); return;
  }
  if (appraiseT <= 0) {
    snprintf(a, sizeof a, "%d piece%s to read: %d gold.", n, n > 1 ? "s" : "", cost);
    say(a, "Ask again and I will read them."); appraiseT = 5.0f; return;
  }
  int done = 0, paid = 0;                              // the cheapest first, as long as the gold lasts
  for (;;) {
    int best = -1;
    for (int i = 0; i < BAG_SIZE; i++) if (P.bag[i].used && P.bag[i].kind == KIND_GEAR && !P.bag[i].ident && P.bag[i].rarity >= RAR_MAGIC && (best < 0 || item_identify_cost(&P.bag[i]) < item_identify_cost(&P.bag[best]))) best = i;
    if (best < 0 || item_identify_cost(&P.bag[best]) > gold) break;
    gold -= item_identify_cost(&P.bag[best]); paid += item_identify_cost(&P.bag[best]);
    P.bag[best].ident = 1; done++;
  }
  appraiseT = 0;
  if (!done) { say("You cannot pay for even one.", NULL); return; }
  sfx_play(SFX_COIN, 0.8f);
  snprintf(a, sizeof a, "%d identified for %d gold.", done, paid);
  if (done < n) snprintf(b, sizeof b, "%d more when you have the gold.", n - done); else b[0] = 0;
  say(a, b[0] ? b : NULL);
}
// New Game+: from the beginning again, the hero as he is (level, stats, skills, gear, gold, his hireling), the quests and
// the acts and the waypoints forgotten, keys (quest things) gone; the monsters stronger, what they drop finer
static void ng_begin(void) {
  P.ngPlus++; itemLevelBonus = 10 * P.ngPlus;
  P.quests = 0; P.flags &= ~FL_HIRE_SPENT; P.actDone = 0; P.waypoints = 0;
  for (int i = 0; i < BAG_SIZE; i++) if (P.bag[i].used && P.bag[i].kind == KIND_KEY) bag_remove(i);
  for (int i = 0; i < BELT_SIZE; i++) if (P.belt[i].used && P.belt[i].kind == KIND_KEY) memset(&P.belt[i], 0, sizeof(Item));
  travelTo = (typeof(travelTo)){ AREA_TOWN, areas[AREA_TOWN].start[0], areas[AREA_TOWN].start[1], T3D_PI, false }; fadeDir = 1;
  char b[24]; snprintf(b, sizeof b, "NEW GAME+%d", P.ngPlus); say(b, "The dead are stronger now. So are you.");
}
static bool trav_near(void) { if (!is_town(areaId)) return false; float dx = hero.x - traveler.x, dz = hero.z - traveler.z; return dx * dx + dz * dz < 2.0f * 2.0f; }
static void trav_go(int town) {
  travelTo = (typeof(travelTo)){ town, areas[town].start[0], areas[town].start[1], T3D_PI, false };
  fadeDir = 1;
}
static void trav_talk(void) {
  if (areaId == AREA_TOWN) {
#ifdef DEMO
    if (P.actDone & 1) say("Thank you for playing the Anaroch 64 demo!", "The full game goes on east, to the Sunscar Wastes.");
#else
    if (P.actDone & 1) { if (!(P.flags & FL_CS_ACT2)) { P.flags |= FL_CS_ACT2; cutscene_play("act2"); } say("East, then, to the Sunscar Wastes.", "Mind the sand: it remembers."); trav_go(AREA_POST); }
#endif
    else say("The roads beyond are death for now.", "Silence what stirs under the Ruined Abbey first.");
  } else if (areaId == AREA_POST) {
    if (P.actDone & 2) { if (!(P.flags & FL_CS_ACT3)) { P.flags |= FL_CS_ACT3; cutscene_play("act3"); } say("South, then, where the rivers met.", "They call it the Rotmire now. It grows."); trav_go(AREA_MIRE); }
    else { say("Back to Stormreach, then.", "The Pharaoh will wait. He is good at it."); trav_go(AREA_TOWN); }
  } else if (areaId == AREA_MIRE) {
    if (P.actDone & 4) { if (!(P.flags & FL_CS_ACT4)) { P.flags |= FL_CS_ACT4; cutscene_play("act4"); } say("North, then, to Rimehold.", "Wrap up: the ice is older than the dead."); trav_go(AREA_RIME); }
    else { say("Back to Sunscar Post, then.", "The mud will remember your boots."); trav_go(AREA_POST); }
  } else if (areaId == AREA_RIME) {
    if (P.actDone & 8) { if (!(P.flags & FL_CS_ACT5)) { P.flags |= FL_CS_ACT5; cutscene_play("act5"); } say("South-east, then, to the mountains of fire.", "Cinderforge: they cast the bells there."); trav_go(AREA_FORGE); }
    else { say("Back to Mirewatch, then.", "Mind the thaw: it smells of the Rotmire."); trav_go(AREA_MIRE); }
  } else if (areaId == AREA_FORGE) {
    if (P.actDone & 16) { if (!(P.flags & FL_CS_ACT6)) { P.flags |= FL_CS_ACT6; cutscene_play("act6"); } say("Down to the sea, then. The Drowned Coast.", "The last bell is under the water."); trav_go(AREA_HARBOR); }
    else { say("Back to Rimehold, then.", "Your boots will freeze. Mine always do."); trav_go(AREA_RIME); }
  } else if (areaId == AREA_HARBOR) {
    if (P.actDone & 32) { if (!(P.flags & FL_CS_ACT7)) { P.flags |= FL_CS_ACT7; cutscene_play("act7"); } say("Through the gate, then. The last camp.", "Six bells ring behind us. One to go."); trav_go(AREA_CAMP); }
    else { say("Back to Cinderforge, then.", "Dry your boots by the forges."); trav_go(AREA_FORGE); }
  } else if (P.actDone & 64) {                         // the game finished: New Game+ (asked twice, to be sure)
    static float askT;
    if (askT > 0) { askT = 0; ng_begin(); return; }
    say("The bells are rung. Begin again, stronger?", "Ask me again to begin New Game+."); askT = 6.0f;
  } else {
    say("Back to Drowned Harbor, then.", "The living still need ferrying."); trav_go(AREA_HARBOR);
  }
}

// ---------------------------------------------------------------- doors, chests, crates and barrels
// Made fresh each time the hero comes to a place. A door opens with the pick-up button (and stays open); a chest
// too: often something in it, now and then nothing; a locked one takes a key from the bag and always pays. Crates
// and barrels break when struck, now and then with a little in them.
#define MAX_PROPS 96
typedef struct { uint8_t type, axis, open; uint8_t cx, cz; float x, z; } Prop;
static Prop props[MAX_PROPS];
static int nProps;
static T3DMat4FP *propMat;          // [MAX_PROPS * FB_COUNT]
static void prop_matrix(Prop *p) {
  float x = p->x, z = p->z, rot = 0;
  if (p->type == PROP_DOOR) {                           // hinged at its first cell's edge, along x (or z); open: swung a quarter round
    x = p->cx - A->w / 2.0f + (p->axis ? 0.5f : 0); z = p->cz - A->h / 2.0f + (p->axis ? 0 : 0.5f);
    rot = (p->axis ? T3D_PI / 2 : 0) + (p->open ? T3D_PI / 2 : 0);
  }
  for (int f = 0; f < FB_COUNT; f++) t3d_mat4fp_from_srt_euler(&propMat[(p - props) * FB_COUNT + f], (float[3]){1, 1, 1}, (float[3]){0, rot, 0}, (float[3]){x * U, 0, z * U});
}
static void props_load(void) {
  nProps = A->nProps < MAX_PROPS ? A->nProps : MAX_PROPS;
  for (int i = 0; i < nProps; i++) {
    const PropDef *d = &A->props[i]; Prop *p = &props[i];
    p->type = d->type; p->axis = d->axis; p->open = 0; p->cx = d->cx; p->cz = d->cz;
    p->x = d->cx - A->w / 2.0f + 0.5f + (d->type == PROP_DOOR && !d->axis ? 0.5f : 0); p->z = d->cz - A->h / 2.0f + 0.5f + (d->type == PROP_DOOR && d->axis ? 0.5f : 0);
    prop_matrix(p);
  }
}
static void prop_free_cells(Prop *p) {
  curGrid[p->cz * A->w + p->cx] = 0;
  if (p->type == PROP_DOOR) curGrid[(p->cz + (p->axis ? 1 : 0)) * A->w + p->cx + (p->axis ? 0 : 1)] = 0;
}
// what a chest gives: the monster level of the place; a locked one more and surely
static void chest_loot(Prop *p) {
  int lvl = A->lvl1, locked = p->type == PROP_CHEST_LOCKED;
  if (!locked && frand() < 0.3f) return;                // nothing in it
  float x = p->x, z = p->z + 0.8f;
  Item it;
  if (frand() < (locked ? 1.0f : 0.6f)) drop_spawn(DROP_GOLD, (20 + lvl * 12) * (locked ? 3 : 1) * (100 + P.mod[K_GOLD_FIND_PERCENT]) / 100, x - 0.4f, z);
  for (int k = 0; k < (locked ? 2 : 1); k++) if (item_roll_drop(&it, lvl, locked || frand() < 0.5f ? SRC_CHAMPION : SRC_NORMAL, P.mod[K_MAGIC_FIND_PERCENT])) drop_item(&it, x + (k ? 0.5f : 0.1f), z + 0.2f * k);
  if (frand() < 0.3f) { Item pot = frand() < 0.7f ? item_make_potion() : item_make_stamina_potion(); drop_item(&pot, x + 0.5f, z - 0.2f); }
  if (frand() < 0.12f) { Item sc = item_make_scroll(frand() < 0.5f ? SCROLL_PORTAL : SCROLL_IDENTIFY); drop_item(&sc, x - 0.3f, z + 0.3f); }
}
static int key_in_bag(void) { for (int i = 0; i < BAG_SIZE; i++) if (P.bag[i].used && P.bag[i].kind == KIND_KEY) return i; return -1; }
// the door or chest the pick-up button would open now (-1: none)
static int prop_near(void) {
  int best = -1; float bd = 1.8f * 1.8f;
  for (int i = 0; i < nProps; i++) {
    Prop *p = &props[i];
    if (p->open || (p->type != PROP_DOOR && p->type != PROP_CHEST && p->type != PROP_CHEST_LOCKED)) continue;
    float dx = p->x - hero.x, dz = p->z - hero.z, d = dx * dx + dz * dz;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}
static void say(const char *a, const char *b);
static void prop_use(int i) {
  Prop *p = &props[i];
  if (p->type == PROP_CHEST_LOCKED) {
    int k = key_in_bag();
    if (k < 0) { say("LOCKED", "A key would open it"); sfx_play(SFX_CRIT1, 0.3f); return; }
    bag_remove(k);
  }
  p->open = 1;
  if (p->type == PROP_DOOR) { prop_free_cells(p); sfx_play(SFX_HIT1, 0.5f); }
  else { chest_loot(p); sfx_play(SFX_COIN, 0.6f); }
  prop_matrix(p);
}
// a blow lands in front of the hero: crates and barrels in reach break
static void props_struck(float fx, float fz, float reach) {
  for (int i = 0; i < nProps; i++) {
    Prop *p = &props[i];
    if (p->open || (p->type != PROP_CRATE && p->type != PROP_BARREL)) continue;
    float dx = p->x - hero.x, dz = p->z - hero.z, d = sqrtf(dx * dx + dz * dz);
    if (d > reach + 0.5f || (dx * fx + dz * fz) / (d + 0.001f) < 0.2f) continue;
    p->open = 1; prop_free_cells(p); prop_matrix(p);
    sfx_play(SFX_HIT2, 0.6f);
    parts_burst(p->x, 0.5f, p->z, 12, 2.5f, 1.2f, 0.5f, 0.12f, RGBA32(150, 110, 70, 255), RGBA32(90, 60, 40, 0), 9.0f);
    if (frand() < 0.2f) drop_spawn(DROP_GOLD, 5 + A->lvl1 * 4, p->x, p->z + 0.5f);
    else if (frand() < 0.1f) { Item pot = item_make_potion(); drop_item(&pot, p->x, p->z + 0.5f); }
  }
}

// drink from the chosen belt slot
static int pendingIdentify = -1;   // a Scroll of Identify read from this belt slot: the bag opens to choose the piece
static void belt_drink(void) {
  Item *b = &P.belt[beltSel];
  if (!b->used) { float_add(hero.x, 1.9f, hero.z, FS_GREY, "EMPTY SLOT"); return; }
  if (b->kind == KIND_SCROLL && b->base == SCROLL_IDENTIFY) { pendingIdentify = beltSel; return; }
  if (use_consumable(b)) memset(b, 0, sizeof(Item));
}

// ---------------------------------------------------------------- update
static void hero_update(float dt, joypad_inputs_t in, joypad_buttons_t pressed) {
  hero.stateTime += dt;
  hero.flash -= dt;
  float speed = 0;
  // the swing lasts the weapon's swing time, shorter with attack speed
  hero_weapon_update();
  t3d_anim_set_speed(hero.rig.atk, t3d_anim_get_length(hero.rig.atk) / P.swing * (1 + P.mod[K_ATTACK_SPEED_PERCENT] / 100.0f + P.speedBonus));

  if (hero.state == ST_DEAD) { actor_animate(&hero, dt, 0); return; }

  // stick -> world direction relative to the camera
  float sx = in.stick_x / 80.0f, sy = in.stick_y / 80.0f;
  float mag = clampf(sqrtf(sx * sx + sy * sy), 0, 1);
  if (mag < 0.15f) mag = 0;
  float fwdX = -sinf(CAM_YAW), fwdZ = -cosf(CAM_YAW), rightX = cosf(CAM_YAW), rightZ = -sinf(CAM_YAW);
  float dirX = rightX * sx + fwdX * sy, dirZ = rightZ * sx + fwdZ * sy;
  float dl = sqrtf(dirX * dirX + dirZ * dirZ);
  bool attackPressed = act_in(pressed, ACT_ATTACK);

  // the belt: choose a slot, drink from it; the skill button has nothing yet
  if (act_in(pressed, ACT_BELT_PREV)) beltSel = (beltSel + BELT_SIZE - 1) % BELT_SIZE;
  if (act_in(pressed, ACT_BELT_NEXT)) beltSel = (beltSel + 1) % BELT_SIZE;
  if (act_in(pressed, ACT_BELT_USE)) belt_drink();
  if (act_in(pressed, ACT_SKILL_NEXT)) {
    int n = skill_next_known(P.activeSkill < 0 ? -1 : P.activeSkill);
    if (n >= 0) { P.activeSkill = (int8_t)n; float_add(hero.x, 2.1f, hero.z, FS_GOLD, skills[n].name); }
  }
  // Stamina comes back slowly; the skills that last
  {
    bool fighting = false;
    for (int i = 0; i < ghoulCount && !fighting; i++) { float dx = ghouls[i].x - hero.x, dz = ghouls[i].z - hero.z; fighting = alive(&ghouls[i]) && dx * dx + dz * dz < 8 * 8; }
    P.stamina = fminf(P.maxStamina, P.stamina + P.maxStamina * (fighting ? 0.006f : 0.015f) * (1 + P.staminaRegen) * dt);
  }
  if (cryLeft > 0) cryLeft -= dt;
  if (teleportWait > 0) teleportWait -= dt;
  if (healLeft > 0) {
    healLeft -= dt; hero.hp = (int)fminf(hero.maxHp, hero.hp + healRate * dt + 0.5f);
    float a = frand() * 6.28f;
    parts_emit(hero.x + cosf(a) * 0.5f, 0.2f + frand() * 0.6f, hero.z + sinf(a) * 0.5f, 0, 0.9f + frand() * 0.6f, 0, 0.9f, 0, 0.32f, 0.12f, RGBA32(150, 255, 160, 230), RGBA32(40, 160, 60, 0), 0);
  }
  if (cryLeft > 0 && frand() < 0.3f) parts_emit(hero.x + (frand() - 0.5f) * 0.6f, 0.3f, hero.z + (frand() - 0.5f) * 0.6f, 0, 1.4f, 0, 0.6f, 0, 0.22f, 0.08f, C_GOLD, RGBA32(160, 90, 20, 0), 0);
  if (spinLeft > 0) {                                   // Whirlwind: turn fast, strike all around at each pulse
    spinLeft -= dt; spinPulse -= dt; hero.rot += 16.0f * dt;
    for (int k = 0; k < 2; k++) {                        // dust and the gleam of the blade, thrown round
      float a = hero.rot + k * 3.14f, r = 1.1f;
      parts_emit(hero.x + sinf(a) * r, 0.5f + frand() * 0.6f, hero.z + cosf(a) * r, cosf(a) * 4, 0.3f, -sinf(a) * 4, 0.35f, 0, 0.4f, 0.15f, k ? RGBA32(230, 235, 255, 220) : C_DUST, RGBA32(80, 70, 60, 0), 0);
    }
    if (spinPulse <= 0) {
      spinPulse = 1.25f / skills[S_WHIRLWIND].b;
      bool landed = false, anyCrit = false;
      for (int i = 0; i < ghoulCount; i++) { Actor *g = &ghouls[i]; float dx = g->x - hero.x, dz = g->z - hero.z; if (alive(g) && dx * dx + dz * dz < skills[S_WHIRLWIND].a * skills[S_WHIRLWIND].a) { bool c; hero_strike_x(g, skill_power(S_WHIRLWIND, P.skill[S_WHIRLWIND]), &c); landed = true; anyCrit |= c; } }
      fx_add(FX_RING, hero.x, hero.z, 0.5f, skills[S_WHIRLWIND].a, 0.2f, C_DUST, 0);
      if (landed) strike_feedback(anyCrit); else sfx_var(SFX_SWING1, 3, 0.5f);
    }
  }
  if (leapT >= 0) {                                     // Leap Slam: in the air, then the crash
    leapT += dt / 0.48f;
    float k = fminf(leapT, 1.0f);
    float nx = leapX0 + (leapX1 - leapX0) * k, nz = leapZ0 + (leapZ1 - leapZ0) * k;
    move_slide(&hero.x, &hero.z, nx - hero.x, nz - hero.z, 0.28f);
    hero.lift = sinf(k * T3D_PI) * 1.6f;
    if (leapT >= 1.0f) {
      leapT = -1; hero.lift = 0;
      for (int i = 0; i < ghoulCount; i++) { Actor *g = &ghouls[i]; float dx = g->x - hero.x, dz = g->z - hero.z; if (alive(g) && dx * dx + dz * dz < skills[S_LEAPSLAM].b * skills[S_LEAPSLAM].b) { bool c; hero_strike_x(g, skill_power(S_LEAPSLAM, P.skill[S_LEAPSLAM]), &c); g->stun = 1.0f; } }
      fx_add(FX_RING, hero.x, hero.z, 0.3f, skills[S_LEAPSLAM].b, 0.35f, C_DUST, 0);
      shake = fmaxf(shake, 0.15f); sfx_play(SFX_CRIT1, 0.8f);
    }
    actor_animate(&hero, dt, 0);
    return;
  }
  if (act_in(pressed, ACT_SKILL) && (hero.state == ST_IDLE || hero.state == ST_MOVE)) skill_start();

  if (hero.state == ST_IDLE || hero.state == ST_MOVE) {
    if (attackPressed) {
      if (mag > 0) hero.rot = atan2f(dirX, dirZ);
      actor_set_state(&hero, ST_ATTACK);
    } else if (mag > 0 && dl > 0.001f) {
      float target = atan2f(dirX, dirZ);
      // turn fast; snap when the stick points far away so the hero never runs sideways
      float diff = wrap_angle(target - hero.rot);
      hero.rot += diff * clampf(dt * (fabsf(diff) > 1.5f ? 30.0f : 18.0f), 0, 1);
      speed = mag * HERO_SPEED * (100 + P.mod[K_MOVE_SPEED_PERCENT]) / 100.0f;
      move_slide(&hero.x, &hero.z, dirX / dl * speed * dt, dirZ / dl * speed * dt, 0.28f);
      hero.state = ST_MOVE;
    } else hero.state = ST_IDLE;
  } else if (hero.state == ST_ATTACK) {
    float t = t3d_anim_get_time(hero.rig.atk) / t3d_anim_get_length(hero.rig.atk);   // 0..1 through the swing
    float hitAt = hero.rig.atk == &spellAnim ? 0.45f : heroAtkHit[heroAtkKind];
    if (!hero.swung && t > hitAt - 0.15f) { hero.swung = true; sfx_var(SFX_SWING1, 3, 0.6f); }
    if (!hero.dealt && t > hitAt) {
      hero.dealt = true;
      if (casting >= 0) { skill_fire(casting); casting = -1; }
      else if (P.ranged) arrow_shoot();
      else {
        // the weapon's kind says whom the blow finds: the nearest one or two in its cone, all in it, all round, or a line
        const WeaponKind *wk = &weaponKinds[wkind_now()];
        float fx = sinf(hero.rot), fz = cosf(hero.rot);
        bool landed = false, anyCrit = false;
        Actor *hit[MAX_GHOULS]; float hd[MAX_GHOULS]; int nh = 0;
        for (int i = 0; i < ghoulCount; i++) {
          Actor *g = &ghouls[i];
          if (!alive(g)) continue;
          float dx = g->x - hero.x, dz = g->z - hero.z, d = sqrtf(dx * dx + dz * dz), ahead = dx * fx + dz * fz;
          bool in = wk->line > 0 ? ahead > -0.2f && ahead < P.reach + 0.3f && fabsf(dx * fz - dz * fx) < wk->line
                                 : d < P.reach + 0.3f && ahead / (d + 0.001f) > wk->cone;
          if (!in) continue;
          int k = nh++;                                    // (kept nearest first)
          while (k > 0 && hd[k - 1] > d) { hit[k] = hit[k - 1]; hd[k] = hd[k - 1]; k--; }
          hit[k] = ghouls + i; hd[k] = d;
        }
        if (wk->targets && nh > wk->targets) nh = wk->targets;
        for (int j = 0; j < nh; j++) {
          Actor *g = hit[j]; bool crit;
          hero_strike(g, &crit); landed = true; anyCrit |= crit;
          if (!alive(g)) continue;
          if (wk->trick == WT_STUN && frand() < 0.20f) g->stun = fmaxf(g->stun, 0.8f);
          if (wk->trick == WT_CRUSH) {                    // the hammer: thrown back, and often dazed
            float dx = g->x - hero.x, dz = g->z - hero.z, l = sqrtf(dx * dx + dz * dz) + 0.001f;
            move_slide(&g->x, &g->z, dx / l * 0.5f, dz / l * 0.5f, 0.3f);
            if (frand() < 0.35f) g->stun = fmaxf(g->stun, 1.0f);
          }
          if (wk->trick == WT_SLOW) g->chill = fmaxf(g->chill, 1.5f);
        }
        if (landed) strike_feedback(anyCrit);
        props_struck(fx, fz, P.reach);
      }
    }
    // chain a new swing late in the animation, and cancel into movement after the blow
    if (t > 0.92f && attackPressed) { if (mag > 0) hero.rot = atan2f(dirX, dirZ); actor_set_state(&hero, ST_ATTACK); }
    else if (!t3d_anim_is_playing(hero.rig.atk) || (t > 0.8f && mag > 0)) hero.state = ST_IDLE;
  } else if (hero.state == ST_HIT) {
    if (!t3d_anim_is_playing(&hero.rig.hit) || hero.stateTime > 0.25f) hero.state = ST_IDLE;
  }

  if (fadeDir == 0 && gameMode == 1) {
    for (int gi = 0; gi < A->nGates; gi++) {
      const Gate *g = &A->gates[gi];
      if (hero.x > g->x0 && hero.x < g->x1 && hero.z > g->z0 && hero.z < g->z1) { travelGate = gi; travelTo = (typeof(travelTo)){ g->dest, g->ax, g->az, g->arot, false }; fadeDir = 1; }
    }
  }

  // a slow regeneration (half a percent of life a second) plus what the gear gives
  static float regen = 0;
  regen += dt * hero.maxHp * (0.005f + P.mod[K_LIFE_REGEN_PERCENT] / 1000.0f);
  while (regen >= 1) { regen -= 1; if (hero.hp < hero.maxHp) hero.hp++; }

  // footsteps: one at each half of the locomotion cycle
  T3DAnim *loco = actor_animate(&hero, dt, speed);
  static float lastPhase = 0;
  if (loco) {
    float len = t3d_anim_get_length(loco), ph = fmodf(t3d_anim_get_time(loco), len * 0.5f);
    if (ph < lastPhase) sfx_var(SFX_STEP1, 3, 0.35f);
    lastPhase = ph;
  }

  // gold is picked up by walking over it; gear, potions and Tomes with the pick-up button (the nearest one in reach)
  if (merc_offer() && act_in(pressed, ACT_PICKUP)) hire_open();
  else if (nearDrop < 0 && act_in(pressed, ACT_PICKUP) && prop_near() >= 0) prop_use(prop_near());
  else if (nearDrop < 0 && act_in(pressed, ACT_PICKUP) && wp_near(1.3f) && (P.waypoints & wp_mask(areaId))) wp_open();
  else if (nearDrop < 0 && act_in(pressed, ACT_PICKUP) && trav_near()) trav_talk();
  else if (nearDrop < 0 && act_in(pressed, ACT_PICKUP) && npc_nearest() >= 0) npc_talk(npc_nearest());
  nearDrop = -1;
  float nearD = PICKUP_REACH * PICKUP_REACH;
  for (int i = 0; i < MAX_DROPS; i++) {
    Drop *d = &drops[i];
    if (!d->on || d->t < 0.4f || d->type == DROP_GOLD) continue;
    float dx = d->x - hero.x, dz = d->z - hero.z, dd = dx * dx + dz * dz;
    if (dd < nearD) { nearD = dd; nearDrop = i; }
  }
  for (int i = 0; i < MAX_DROPS; i++) {
    Drop *d = &drops[i];
    if (!d->on || d->t < 0.4f) continue;
    float dx = d->x - hero.x, dz = d->z - hero.z;
    if (d->type == DROP_GOLD ? dx * dx + dz * dz > 0.7f * 0.7f : !(act_in(pressed, ACT_PICKUP) && i == nearDrop)) continue;
    if (d->type == DROP_GOLD) {
      gold += d->amount; d->on = false;               // (no text on a pickup: the sound says it)
      sfx_play(SFX_COIN, 0.7f);
    } else if (d->type == DROP_POTION) {
      Item pot = item_make_potion();
      if (!bag_add(&pot)) { float_add(hero.x, 1.9f, hero.z, FS_RED, "BAG FULL"); continue; }
      d->on = false;
      sfx_play(SFX_POTION, 0.7f);
    } else if (d->type == DROP_TOME) {                 // read at once: one more stat point
      P.points++; d->on = false;
      float_add(hero.x, 1.9f, hero.z, FS_GOLD, "+1 STAT POINT");
      sfx_play(SFX_LEVELUP, 0.6f);
    } else {                                           // gear goes into the bag
      if (!bag_add(&d->item)) {
        float_add(hero.x, 1.9f, hero.z, FS_RED, "BAG FULL");
        continue;
      }
      d->on = false;
      sfx_play(SFX_POTION, 0.5f);
    }
  }
}

static int animParity;     // which half of the ghouls animates this frame
#ifdef SWARM
#define AGGRO 60.0f          // test: every ghoul comes at once
#else
#define AGGRO 9.0f
#endif
// ---------------------------------------------------------------- what the monsters notice
// A monster wanders near where it rose until it sees the hero or his mercenary: within SIGHT metres in front of it (a wide
// cone; within HEAR metres any way round), with nothing big between them (a wall, a crypt: the collision grid along the
// line, more than a gravestone's width of it). Struck, it knows at once. An alerted monster calls the others near it, and
// gives up after LOSE_TIME seconds beyond LOSE metres.
#ifdef ALL_ARCHERS
#define monster_kind(i) KIND_ARCHER                                 // test: archers only
#else
#define monster_kind(i) ((i) % 3 == 2 ? KIND_ARCHER : KIND_GHOUL)   // every third is a skeleton archer
#endif
#ifdef SWARM
#define SIGHT 60.0f          // test: every monster comes at once
#else
#define SIGHT 9.0f
#endif
#define HEAR 3.0f
#define LOSE 16.0f
#define LOSE_TIME 4.0f
#define CALL_RANGE 6.0f
// sight: stopped by anything taller than a man between the two (walls, closed doors, trees, crypts: 2 in the grid);
// graves, crates and chests (1) are seen over
static bool clear_line(float x0, float z0, float x1, float z1) {
  float dx = x1 - x0, dz = z1 - z0, d = sqrtf(dx * dx + dz * dz);
  int n = (int)(d * 3);
  for (int k = 1; k < n; k++) {
    float f = (float)k / n;
    int cx = (int)floorf(x0 + dx * f + A->w / 2), cz = (int)floorf(z0 + dz * f + A->h / 2);
    if (cx < 0 || cz < 0 || cx >= A->w || cz >= A->h || curGrid[cz * A->w + cx] == 2) return false;
  }
  return true;
}
static bool sees(const Actor *g, const Actor *t) {
  if (!alive(t)) return false;
  float dx = t->x - g->x, dz = t->z - g->z, d2 = dx * dx + dz * dz;
  if (d2 > SIGHT * SIGHT) return false;
  float d = sqrtf(d2);
  if (d > HEAR && (dx * sinf(g->rot) + dz * cosf(g->rot)) / d < -0.3f) return false;   // behind it
  return clear_line(g->x, g->z, t->x, t->z);
}
static Actor *ghoul_target(const Actor *g) {
  if (mercMode != MERC_FOLLOW || !alive(&merc)) return &hero;
  return dist2(g, &merc) < dist2(g, &hero) ? &merc : &hero;
}
static void goblin_update(Actor *g, float dt) {
  g->stateTime += dt; g->flash -= dt;
  float speed = 0;
  if (alive(g) && frand() < 0.5f)                      // gold dust trailing off it
    parts_emit(g->x + (frand() - 0.5f) * 0.4f, 0.3f + frand() * 0.8f, g->z + (frand() - 0.5f) * 0.4f, 0, 0.4f, 0, 0.7f, 0, 0.1f, 0.03f, RGBA32(255, 230, 110, 255), RGBA32(255, 180, 40, 0), 0.5f);
  if (g->state == ST_DEAD) { if (g->stateTime > 3.5f) g->state = ST_GONE; sprite_tick(g, dt, 0); return; }
  if (g->state == ST_GONE) return;                     // (it does not come back)
  if (g->state == ST_HIT && g->stateTime < 0.2f) { sprite_tick(g, dt, 0); return; }
  float dx = g->x - hero.x, dz = g->z - hero.z, d = sqrtf(dx * dx + dz * dz) + 0.001f;
  if (!g->alert && (d < 9.0f || g->hp < g->maxHp)) { g->alert = true; sfx_play(SFX_COIN, 0.5f); }
  if (g->alert) {
    g->lostT += dt;
    if (g->lostT > 25.0f) {                            // away, sack and all
      for (int k = 0; k < 30; k++) parts_emit(g->x, 0.5f + frand(), g->z, (frand() - 0.5f) * 3, frand() * 2, (frand() - 0.5f) * 3, 0.8f, 0, 0.15f, 0.04f, RGBA32(255, 230, 110, 255), RGBA32(255, 160, 40, 0), 2);
      g->state = ST_GONE; g->stateTime = 99; g->hp = 0;
      say("THE GILDLING GOT AWAY", "Its gold with it");
      return;
    }
    if (d < 14.0f) {                                   // away from the hero, round what is in the way
      float mx = dx / d, mz = dz / d;
      steer(g->x, g->z, &mx, &mz, &g->side);
      speed = 3.1f;
      g->rot += wrap_angle(atan2f(mx, mz) - g->rot) * clampf(dt * 8.0f, 0, 1);
      float ox = g->x, oz = g->z;
      move_slide(&g->x, &g->z, mx * speed * dt, mz * speed * dt, 0.28f);
      if (fabsf(g->x - ox) + fabsf(g->z - oz) < speed * dt * 0.2f) { float a = frand() * 6.283f; move_slide(&g->x, &g->z, cosf(a) * 0.3f, sinf(a) * 0.3f, 0.28f); }   // (cornered: it darts)
    }
  }
  g->state = speed > 0 ? ST_MOVE : ST_IDLE; g->spd = speed;
  sprite_tick(g, dt, speed);
}
static void ghoul_update(Actor *g, float dt) {
  if (g->kind == KIND_GOBLIN) { goblin_update(g, dt); return; }
  if (g->chill > 0) {                                  // chilled: everything at half speed, frost rising off it
    g->chill -= dt; dt *= 0.5f;
    if (frand() < 0.25f) parts_emit(g->x + (frand() - 0.5f) * 0.5f, 0.3f + frand() * 1.2f, g->z + (frand() - 0.5f) * 0.5f, 0, 0.5f, 0, 0.6f, 0, 0.18f, 0.05f, RGBA32(200, 235, 255, 230), RGBA32(80, 140, 255, 0), 0);
  }
  if (g->stun > 0 && alive(g)) { g->stun -= dt; g->flash -= dt; sprite_tick(g, 0, 0); return; }
  g->stateTime += dt;
  g->cooldown -= dt;
  g->flash -= dt;
  float speed = 0;
  Actor *tg = ghoul_target(g);                         // the hero or his mercenary, whichever is nearer
  float dx = tg->x - g->x, dz = tg->z - g->z, d = sqrtf(dx * dx + dz * dz);
  bool heroAlive = alive(tg);

  // senses: alerted by a sight of either of them; it forgets them far away after a while; it calls the others near it
  if (!g->alert && alive(g) && (sees(g, &hero) || (mercMode == MERC_FOLLOW && sees(g, &merc)))) g->alert = true;
  if (g->alert) {
    if (!heroAlive || d > LOSE) { g->lostT += dt; if (g->lostT > LOSE_TIME) { g->alert = false; g->homeX = g->x; g->homeZ = g->z; } }
    else g->lostT = 0;
    g->callT -= dt;
    if (g->callT <= 0) {
      g->callT = 1.0f;
      for (int i = 0; i < ghoulCount; i++) { Actor *o = &ghouls[i]; if (o != g && alive(o) && !o->alert && dist2(o, g) < CALL_RANGE * CALL_RANGE) { o->alert = true; o->callT = 1.0f; } }
    }
  }
  bool archer = g->kind == KIND_ARCHER || g->kind == KIND_CASTER, caster = g->kind == KIND_CASTER;
  float shot = caster ? spr_cult_anim[2].secs : spr_skel_anim[2].secs;   // (its clip: the bow drawn, the spell cast)

  switch (g->state) {
    case ST_IDLE: case ST_MOVE:
      if (!g->alert) {                                   // wandering near home: a few steps, a pause, a few steps
        g->wanderT -= dt;
        float wx = g->wanderX - g->x, wz = g->wanderZ - g->z, wd = sqrtf(wx * wx + wz * wz);
        if (g->wanderT <= 0) {
          g->wanderT = 2.5f + frand() * 4.0f;
          float a = frand() * 6.2832f, r = frand() * 3.5f;
          g->wanderX = g->homeX + cosf(a) * r; g->wanderZ = g->homeZ + sinf(a) * r;
        }
        if (wd > 0.4f && g->wanderT < 2.5f) {
          speed = 0.6f;
          float mx = wx / wd, mz = wz / wd;
          steer(g->x, g->z, &mx, &mz, &g->side);
          g->rot += wrap_angle(atan2f(mx, mz) - g->rot) * clampf(dt * 4.0f, 0, 1);
          move_slide(&g->x, &g->z, mx * speed * dt, mz * speed * dt, 0.28f);
          g->state = ST_MOVE;
        } else g->state = ST_IDLE;
        break;
      }
      if (!heroAlive) { g->state = ST_IDLE; break; }
      if (archer) {                                      // shoots whenever it can; between shots keeps 5 to 9 m away
        float target = atan2f(dx, dz);
        bool line = clear_line(g->x, g->z, tg->x, tg->z);
        if (line && d < 11.0f && g->cooldown <= 0) { actor_set_state(g, ST_ATTACK); break; }   // (turns to aim while drawing)
        float mx = 0, mz = 0;
        if (d > 9.0f || !line) { mx = dx / d; mz = dz / d; speed = GHOUL_SPEED; }
        else if (d < 4.5f) { mx = -dx / d; mz = -dz / d; speed = GHOUL_SPEED * 0.8f; }
        if (speed > 0) {
          steer(g->x, g->z, &mx, &mz, &g->side);
          g->rot += wrap_angle(atan2f(mx, mz) - g->rot) * clampf(dt * 6.0f, 0, 1);
          move_slide(&g->x, &g->z, mx * speed * dt, mz * speed * dt, 0.28f);
          g->state = ST_MOVE;
        } else {
          g->rot += wrap_angle(target - g->rot) * clampf(dt * 8.0f, 0, 1);
          g->state = ST_IDLE;
        }
        break;
      }
      {
        float target = atan2f(dx, dz);
        g->rot += wrap_angle(target - g->rot) * clampf(dt * 6.0f, 0, 1);
        if (d > 1.15f) {
          speed = GHOUL_SPEED;
          float mx = dx / d, mz = dz / d;
          steer(g->x, g->z, &mx, &mz, &g->side);
          g->rot += wrap_angle(atan2f(mx, mz) - g->rot) * clampf(dt * 6.0f, 0, 1);
          move_slide(&g->x, &g->z, mx * speed * dt, mz * speed * dt, 0.28f);
          g->state = ST_MOVE;
        } else {
          g->state = ST_IDLE;
          if (g->cooldown <= 0) {
            actor_set_state(g, ST_ATTACK);
            if (rand() & 1) sfx_var(SFX_GATK1, 2, 0.45f);
          }
        }
      }
      break;
    case ST_ATTACK: {
      float t = g->stateTime;
      if (archer) {                                      // draws, looses (half way through the clip), lowers the bow
        g->rot += wrap_angle(atan2f(dx, dz) - g->rot) * clampf(dt * 8.0f, 0, 1);
        if (!g->dealt && t > shot * 0.5f) {
          g->dealt = true;
          for (int i = 0; i < MAX_EARROWS; i++) if (!earrows[i].on) {
            EArrow *e = &earrows[i];
            float aim = atan2f(dx, dz) + (frand() - 0.5f) * 0.12f;
            e->on = true; e->dx = sinf(aim); e->dz = cosf(aim); e->x = g->x + e->dx * 0.5f; e->z = g->z + e->dz * 0.5f; e->left = 14.0f; e->str = g->str;
            e->magic = caster; if (caster) { e->str = g->str * 13 / 10; e->left = 12.0f; }
            if (caster) sfx_play(SFX_CHIME, 0.25f); else sfx_var(SFX_SWING1, 3, 0.35f);
            break;
          }
        }
        if (t >= shot) { g->state = ST_IDLE; g->cooldown = (caster ? 2.2f : 1.4f) + frand() * 1.2f; }
        break;
      }
      if (!g->dealt && t > 0.42f) {
        g->dealt = true;
        float fx = sinf(g->rot), fz = cosf(g->rot);
        if (tg == &merc) {
          if (heroAlive && d < 1.6f && (dx * fx + dz * fz) / (d + 0.001f) > 0.3f) {
            Hit h = calc_damage(g->str, 0, -1, 0, CRIT_BASE_CHANCE, aura(MA_DEFIANCE) ? merc.def * 13 / 10 : merc.def, 0.08f, 0.10f);
            if (!h.evaded && !h.blocked) { hurt(&merc, h.dmg, g->x, g->z, false); if (aura(MA_THORNS)) { hurt(g, h.dmg * 4 / 10 + 1, merc.x, merc.z, false); if (g->state == ST_DEAD) ghoul_killed(g); } }
          }
        } else if (heroAlive && d < 1.6f && (dx * fx + dz * fz) / (d + 0.001f) > 0.3f) {
          Hit h = calc_damage(g->str, 0, -1, 0, CRIT_BASE_CHANCE, aura_on_hero(MA_DEFIANCE) ? P.Def * 13 / 10 : P.Def, P.mod[K_EVADE_CHANCE_PERCENT] / 100.0f + P.evadeBonus, P.mod[K_BLOCK_CHANCE_PERCENT] / 100.0f);
          if (h.evaded) float_add(hero.x, 1.9f, hero.z, FS_GREY, "EVADE");
          else if (h.blocked) { float_add(hero.x, 1.9f, hero.z, FS_GREY, "BLOCK"); sfx_play(SFX_CRIT1, 0.5f); }
          else { int pct, el = mon_element(g, &pct), dmg = resisted(h.dmg, el, pct) - P.mod[K_DAMAGE_REDUCTION]; hurt(&hero, dmg < 0 ? 0 : dmg, g->x, g->z, false); }
          if (P.mod[K_THORNS] && !h.evaded) { hurt(g, P.mod[K_THORNS], hero.x, hero.z, false); if (g->state == ST_DEAD) ghoul_killed(g); }
          if (aura_on_hero(MA_THORNS) && !h.evaded && !h.blocked && alive(g)) { hurt(g, h.dmg * 4 / 10 + 1, hero.x, hero.z, false); if (g->state == ST_DEAD) ghoul_killed(g); }   // Thorns
          if (hero.state == ST_DEAD) gameMode = 2;
        }
      }
      if (g->stateTime >= spr_ghoul_anim[2].secs) { g->state = ST_IDLE; g->cooldown = 0.8f + frand() * 0.8f; }
      break;
    }
    case ST_HIT:
      if (g->stateTime >= spr_ghoul_anim[3].secs) { g->state = ST_IDLE; g->cooldown = 0.5f; }
      break;
    case ST_DEAD:
      if (g->stateTime > 3.5f) g->state = ST_GONE;
      break;
    case ST_GONE:
      if (g->stateTime > 6.0f) ghoul_spawn(g);
      break;
  }
  // ghouls animate at half the frame rate, half of them on each frame (the skeletons are the heaviest work of the CPU)
  sprite_tick(g, dt, speed);
}

// ---------------------------------------------------------------- the characters' pictures (tools/build_sprites.mjs)
// one sheet per animation: a row per direction (0 = facing the camera), a column per frame
enum { SA_IDLE, SA_MOVE, SA_ATTACK, SA_HIT, SA_DEATH, SA_COUNT };
typedef struct { int frames; float secs; int loop; } SprAnim;
typedef struct { int cw, ch, x0, y0; } SprCell;   // a direction's cell: its size, where it sits in the full frame
// a character's pictures: a sheet per animation and direction (each cropped to what its frames fill: memory is short)
typedef struct { sprite_t *sheet[SA_COUNT][SPR_DIRS]; SprAnim anim[SA_COUNT]; SprCell cell[SA_COUNT][SPR_DIRS]; int w, h, ay; } SprChar;
static SprChar sprHero, sprGhoul, sprMerc, sprSkel, sprTrav;
static SprChar sprGoblin; static bool goblinLoaded;   // (loaded only while a Gildling is about)
static SprChar sprCult; static bool cultLoaded;       // (loaded only where cultists walk)
static void spr_load(SprChar *c, const char *name, int w, int h, int ay, const void *meta, const void *cells) {
  const SprAnim *m = meta; const SprCell (*cl)[SPR_DIRS] = cells;
  c->w = w; c->h = h; c->ay = ay;
  for (int i = 0; i < SA_COUNT; i++) {
    c->anim[i] = m[i];
    for (int d = 0; d < SPR_DIRS; d++) { char f[48]; snprintf(f, sizeof f, "rom:/spr_%s_%d_%d.sprite", name, i, d); c->sheet[i][d] = sprite_load(f); c->cell[i][d] = cl[i][d]; }
  }
}
// which picture an actor shows now
static void spr_pick(const SprChar *c, const Actor *a, float atkFrac, int *anim, int *frame) {
  int an; float k;
  switch (a->state) {
    case ST_ATTACK: an = SA_ATTACK; k = atkFrac >= 0 ? atkFrac : a->stateTime / c->anim[SA_ATTACK].secs; break;
    case ST_HIT: an = SA_HIT; k = a->stateTime / c->anim[SA_HIT].secs; break;
    case ST_DEAD: case ST_GONE: an = SA_DEATH; k = a->stateTime / c->anim[SA_DEATH].secs; break;
    default: an = a->spd > 0.05f ? SA_MOVE : SA_IDLE; k = fmodf(a->sprT / c->anim[an].secs, 1.0f);
  }
  int n = c->anim[an].frames, f = (int)(k * n);
  *anim = an; *frame = f < 0 ? 0 : f >= n ? n - 1 : f;
}
static bool sprGhost; static color_t ghostCol;
// something tall between (x, z) and the camera, near enough to hide what stands there (a 4 m roof hides 3 m behind it
// at the camera's pitch): only those get a silhouette
static bool hidden_from_camera(float x, float z) {
  float sx = sinf(CAM_YAW), sz = cosf(CAM_YAW);
  for (float t = 0.6f; t < 3.6f; t += 0.4f) {
    int cx = (int)floorf(x + sx * t + A->w / 2), cz = (int)floorf(z + sz * t + A->h / 2);
    if (cx < 0 || cz < 0 || cx >= A->w || cz >= A->h) return false;
    uint8_t g = curGrid[cz * A->w + cx];
    if (g >= 2 || (g && areaId == AREA_TOWN)) return true;   // (tall; the town's grid marks its houses 1)
  }
  return false;
}    // drawing silhouettes (see the characters' drawing): one flat colour, no depth
static void spr_draw(T3DViewport *vp, const T3DVec3 *cam, const SprChar *c, const Actor *a, float atkFrac, float scaleMul, color_t tint) {
  T3DVec3 p0, p1;
  float y = a->lift - (a->state == ST_GONE ? clampf(a->stateTime * 0.4f, 0, 2.0f) * 0.3f : 0);
  t3d_viewport_calc_viewspace_pos(vp, &p0, &(T3DVec3){{a->x * U, y * U, a->z * U}});
  t3d_viewport_calc_viewspace_pos(vp, &p1, &(T3DVec3){{a->x * U, (y + 1) * U, a->z * U}});
  float sc = (p0.v[1] - p1.v[1]) / (SPR_PPM * cosf(CAM_PITCH)) * scaleMul;   // the picture's pixels per metre -> the screen's here
  if (sc <= 0.05f) return;
  int anim, frame; spr_pick(c, a, atkFrac, &anim, &frame);
  int dir = ((int)lroundf(wrap_angle(a->rot - CAM_YAW) / (T3D_PI / 4)) + 8) & 7;
  // fog as the 3D gets it: by the distance from the camera
  float dx = a->x * U - cam->v[0], dy = y * U - cam->v[1], dz = a->z * U - cam->v[2];
  float fog = clampf((sqrtf(dx * dx + dy * dy + dz * dz) / U - fogNear) / (fogFar - fogNear), 0, 1);
  float lit = (1 + bolt_light() * 0.6f) * (A->dark ? 0.78f : 1.0f);
  if (sprGhost) rdpq_set_prim_color(ghostCol);
  else {
  rdpq_set_prim_color(RGBA32(fminf(255, tint.r * lit) * (1 - fog), fminf(255, tint.g * lit) * (1 - fog), fminf(255, tint.b * lit) * (1 - fog), 255));
  rdpq_set_env_color(RGBA32(fogCol.r * fog, fogCol.g * fog, fogCol.b * fog, 255));
  }
  // in front of or behind the world: the whole picture at the depth of its feet, a little toward the camera
  float z = (p0.v[2] + 1) * 0.5f - SPR_Z_BIAS;
  rdpq_mode_zoverride(true, clampf(z, 0, 1), 0);
  const SprCell *C_ = &c->cell[anim][dir];
  rdpq_sprite_blit(c->sheet[anim][dir], p0.v[0] + (C_->x0 - c->w * 0.5f) * sc, p0.v[1] + (C_->y0 - c->ay) * sc, &(rdpq_blitparms_t){
    .s0 = frame * C_->cw, .t0 = 0, .width = C_->cw, .height = C_->ch, .scale_x = sc, .scale_y = sc });
}

// ---------------------------------------------------------------- the townsfolk
// In the towns and their houses: each walks about its spot, turns to the hero when he comes near, and says its piece
// (the pick-up button). The merchants trade, the appraisers read unknown gear, some give optional quests. Their names
// show over their heads when the hero is near. Only the pictures of the people of the place the hero is in are loaded
// (stand and walk; the place's people change, their pictures with them).
enum { LOOK_GIDEON, LOOK_ANSEL, LOOK_ZAHRA, LOOK_NEFER, LOOK_INN, LOOK_BARD, LOOK_FARMER, LOOK_OLDW, LOOK_GUARD, LOOK_WATER, LOOK_NAILA, LOOK_SEFU, LOOK_PILGRIM,
       LOOK_ROWAN, LOOK_SALLOW, LOOK_BARNABY, LOOK_KESTER, LOOK_VEYNE, LOOK_TOMS,
       LOOK_SIGRUN, LOOK_HALVARD, LOOK_TORVALD, LOOK_EINAR, LOOK_THORKEL,
       LOOK_BRANN, LOOK_ULLA, LOOK_GORM, LOOK_HILD, LOOK_DAGR, LOOK_MARIN, LOOK_OSRIC, LOOK_BESS, LOOK_CORWIN, LOOK_YSOLDE,
       LOOK_CAP1, LOOK_CAP2, LOOK_CAP3, LOOK_CAP4, LOOK_CAP5, LOOK_CAP6, LOOK_COUNT };   // (LOOK_CAP1 + act: the hireling captain of each town)
#define LOOK(N, n) { #n, SPR_##N##_W, SPR_##N##_H, SPR_##N##_ANCHOR_Y, spr_##n##_anim, spr_##n##_cell }
static const struct { const char *file; int w, h, ay; const void *anim, *cell; } looks[LOOK_COUNT] = {
  LOOK(NPCM1, npcm1), LOOK(NPCA1, npca1), LOOK(NPCM2, npcm2), LOOK(NPCA2, npca2), LOOK(TF_INN, tf_inn), LOOK(TF_BARD, tf_bard),
  LOOK(TF_FARMER, tf_farmer), LOOK(TF_OLDW, tf_oldw), LOOK(TF_GUARD, tf_guard), LOOK(TF_WATER, tf_water), LOOK(TF_NAILA, tf_naila),
  LOOK(TF_SEFU, tf_sefu), LOOK(TF_PILGRIM, tf_pilgrim), LOOK(TF_ROWAN, tf_rowan), LOOK(TF_SALLOW, tf_sallow), LOOK(TF_BARNABY, tf_barnaby),
  LOOK(TF_KESTER, tf_kester), LOOK(TF_VEYNE, tf_veyne), LOOK(TF_TOMS, tf_toms),
  LOOK(TF_SIGRUN, tf_sigrun), LOOK(TF_HALVARD, tf_halvard), LOOK(TF_TORVALD, tf_torvald), LOOK(TF_EINAR, tf_einar), LOOK(TF_THORKEL, tf_thorkel),
  LOOK(TF_BRANN, tf_brann), LOOK(TF_ULLA, tf_ulla), LOOK(TF_GORM, tf_gorm), LOOK(TF_HILD, tf_hild), LOOK(TF_DAGR, tf_dagr),
  LOOK(TF_MARIN, tf_marin), LOOK(TF_OSRIC, tf_osric), LOOK(TF_BESS, tf_bess), LOOK(TF_CORWIN, tf_corwin), LOOK(TF_YSOLDE, tf_ysolde),
  LOOK(TF_CAP1, tf_cap1), LOOK(TF_CAP2, tf_cap2), LOOK(TF_CAP3, tf_cap3), LOOK(TF_CAP4, tf_cap4), LOOK(TF_CAP5, tf_cap5), LOOK(TF_CAP6, tf_cap6),
};
enum { NR_TALK, NR_SHOP, NR_APPRAISE };
typedef struct {
  uint8_t area, look, role; int8_t quest, spot;   // spot: one of a house's (-1: outdoors, x z from the place's start)
  float x, z, roam;                              // how far it wanders from its spot
  const char *name;
  uint8_t nTalk; const char *talk[3][2];         // its small talk, in turn
} NpcDef;
static const NpcDef npcDefs[] = {
  // Stormreach (Act I): in the streets
  { AREA_TOWN, LOOK_FARMER, NR_TALK, Q_QUARRY, -1, -6.5f, -2.5f, 3.0f, "ODA THE FARMER", 3, {
    {"Gideon trades, Brother Ansel reads runes,", "Marta pours. Their doors face the square."},
    {"Nothing grows past the Graveyard wall.", "Nothing that stays dead, anyway."},
    {"My cows wandered to the Barrow Downs.", "Only their bells came back."} } },
  { AREA_TOWN, LOOK_OLDW, NR_TALK, -1, -1, 8.0f, 2.0f, 2.5f, "OLD WILMA", 3, {
    {"Brother Ansel can name a ring before you", "know it's cursed. The Scriptorium, south."},
    {"Marta at the Lantern lost her father twice:", "once to the fever, once to the Barrow."},
    {"The Windshear Peak? North of the Highlands.", "Cold enough to keep a witch fresh."} } },
  { AREA_TOWN, LOOK_GUARD, NR_TALK, Q_TOWER, -1, -30.0f, 1.5f, 2.0f, "SERGEANT BRAM", 3, {
    {"The gate's open. The Fields aren't safe.", "Believe whichever you like."},
    {"The Captain hires out swords by the square.", "Cheaper than a grave."},
    {"Wolves in the Den, worse in the Gloomwood,", "worst of all under the Abbey."} } },
  // its houses
  { AREA_I_TRADE, LOOK_GIDEON, NR_SHOP, -1, 0, 0, 0, 1.4f, "GIDEON THE MERCHANT", 0, {{0}} },
  { AREA_I_SCRIP, LOOK_ANSEL, NR_APPRAISE, Q_CODEX, 0, 0, 0, 1.2f, "BROTHER ANSEL", 0, {{0}} },
  { AREA_I_INN, LOOK_INN, NR_TALK, Q_BARROW, 0, 0, 0, 1.0f, "MARTA THE INNKEEPER", 2, {
    {"Ale or stew, and both taste of smoke.", "Sit by the fire: it's the warm side."},
    {"Hirelings drink here when the Captain pays.", "Which is never, so they drink here less."} } },
  { AREA_I_INN, LOOK_BARD, NR_TALK, -1, 1, 0, 0, 1.6f, "FINN THE BARD", 3, {
    {"A song of the Carrion Warden? It ends badly.", "All the good ones do."},
    {"Marta pours the only honest ale this side", "of the mountains. Don't tell her I said so."},
    {"The Barrow Downs were farms, once. Now the", "dead keep the fields and the living keep away."} } },
  // Sunscar Post (Act II): in the streets
  { AREA_POST, LOOK_WATER, NR_TALK, Q_WELL, -1, 2.5f, -5.5f, 1.5f, "AMUN THE WATER-CARRIER", 2, {
    {"Water! Clean water, from the Post's well.", "The Oasis's is bitter now."},
    {"A skin of water costs more than wine here.", "Ask Zahra. She sells both."} } },
  { AREA_POST, LOOK_NAILA, NR_TALK, -1, -1, -5.0f, 1.0f, 3.0f, "NAILA", 3, {
    {"Zahra's bazaar, Old Nefer's house and the", "cistern: the doors nearest the square."},
    {"The Salt Flats lie south of the Dunes,", "white as bone and as friendly."},
    {"The Pharaoh had no name, so they gave him", "none. The priests are thorough here."} } },
  { AREA_POST, LOOK_SEFU, NR_TALK, -1, -1, 4.5f, 3.0f, 0.6f, "OLD SEFU", 3, {
    {"A coin for an old man? No? The sand takes", "everything anyway."},
    {"I walked the Vale of Kings once. The kings", "were walking too."},
    {"The well went bitter. Amun knows why,", "but nobody pays him to say."} } },
  // its houses
  { AREA_I_BAZAAR, LOOK_ZAHRA, NR_SHOP, Q_CARAVAN, 0, 0, 0, 1.4f, "ZAHRA THE TRADER", 0, {{0}} },
  { AREA_I_NEFER, LOOK_NEFER, NR_APPRAISE, -1, 0, 0, 0, 1.0f, "OLD NEFER", 0, {{0}} },
  { AREA_I_CISTERN, LOOK_PILGRIM, NR_TALK, -1, 1, 0, 0, 1.5f, "BROTHER IDRIS", 3, {
    {"Cool here, by the cistern: the only cool", "thing in all the Wastes."},
    {"I came for the Obelisks. I stay for the", "shade."},
    {"Rest, friend. The sand will be just as hot", "tomorrow."} } },
  // Mirewatch (Act III): on the stilt-walks
  { AREA_MIRE, LOOK_KESTER, NR_TALK, Q_NET, -1, 3.5f, -4.5f, 1.5f, "OLD KESTER", 2, {
    {"Leeches for the fever, eels for the pot.", "The mire gives, if you don't mind what."},
    {"Don't step off the boards. The mud knows", "your name the second time."} } },
  { AREA_MIRE, LOOK_VEYNE, NR_TALK, -1, -1, -5.0f, 1.0f, 2.5f, "LADY VEYNE", 3, {
    {"I had a manor in the Greendelta. It's under", "the Heartwood now, and so is my husband."},
    {"Rowan trades, Father Sallow reads, Barnaby", "pours. Their doors face the bell."},
    {"They say the Bramble Mother was a healer.", "She still is. That's the horror of it."} } },
  { AREA_MIRE, LOOK_TOMS, NR_TALK, -1, -1, -22.0f, 0.5f, 2.0f, "WARDEN TOMS", 3, {
    {"West is Blackwater Mire. North, the Bower:", "witches. Keep to the old roads."},
    {"The Sunken Causeway runs west to the", "Heartwood. Half of it's under water."},
    {"Toads the size of oxen. I'd laugh, if one", "hadn't eaten my brother."} } },
  // its houses
  { AREA_I_ROWAN, LOOK_ROWAN, NR_SHOP, -1, 0, 0, 0, 1.4f, "ROWAN THE TRADER", 0, {{0}} },
  { AREA_I_SALLOW, LOOK_SALLOW, NR_APPRAISE, Q_CHOIR, 0, 0, 0, 1.0f, "FATHER SALLOW", 0, {{0}} },
  { AREA_I_LEECH, LOOK_BARNABY, NR_TALK, Q_FEVER, 0, 0, 0, 1.0f, "BARNABY", 2, {
    {"Swamp gin. Don't ask what's in it, and", "don't drink it near a lamp."},
    {"Nobody leaves the stilts after dark. Or", "before it. Or much at all, really."} } },
  // Rimehold (Act IV): by the frozen bell
  { AREA_RIME, LOOK_EINAR, NR_TALK, Q_HUNT, -1, -24.0f, 1.0f, 2.0f, "EINAR THE HUNTER", 2, {
    {"Wolves don't come this close to the fires.", "These ones do. Something leads them."},
    {"West is the Rimefields, then Frostpine,", "then the Glacier. Then nothing, they say."} } },
  { AREA_RIME, LOOK_THORKEL, NR_TALK, -1, -1, -5.0f, 1.5f, 2.5f, "THORKEL", 3, {
    {"Sigrun trades, Halvard reads, Torvald pours.", "Their doors face the bell."},
    {"The bell froze the night the Jarl woke.", "We left it. Nobody wants to hear it ring."},
    {"The Jarl ruled from the ice before my", "grandfather's grandfather. He's back on it."} } },
  // its houses
  { AREA_I_SIGRUN, LOOK_SIGRUN, NR_SHOP, -1, 0, 0, 0, 1.4f, "SIGRUN THE TRADER", 0, {{0}} },
  { AREA_I_HALVARD, LOOK_HALVARD, NR_APPRAISE, Q_WINDS, 0, 0, 0, 1.0f, "HALVARD THE SEER", 0, {{0}} },
  { AREA_I_MEAD, LOOK_TORVALD, NR_TALK, -1, 0, 0, 0, 1.0f, "TORVALD", 3, {
    {"Mead's hot, the fire's hotter. Sit as long", "as you like. Pay as long as you sit."},
    {"The Throne Hall's under the Glacier. My", "father saw its door. He stopped talking after."},
    {"Hunters come in with frost on their beards", "and leave with mead in them. Fair trade."} } },
  // Cinderforge (Act V): by the Iron Bell and its forge
  { AREA_FORGE, LOOK_HILD, NR_TALK, Q_KILN, -1, 5.0f, -4.5f, 1.5f, "HILD", 2, {
    {"Every family here works a forge. Every one", "of them lost someone to the Smith's."},
    {"The Iron Bell was cast in that pit, right", "there. The Smith's first. He's proud of it."} } },
  { AREA_FORGE, LOOK_DAGR, NR_TALK, Q_SLAG, -1, -24.0f, 1.0f, 2.0f, "DAGR THE GATEWARD", 3, {
    {"West, the Cinder Flats; then the Burning", "Fields; then the Peak. Then the Forge of Ash."},
    {"Brann sells, Ulla reads, Gorm pours. Their", "doors face the bell."},
    {"The Smith made the dead their armor. Good", "work, too. That's the worst of it."} } },
  { AREA_I_BRANN, LOOK_BRANN, NR_SHOP, -1, 0, 0, 0, 1.4f, "BRANN THE SMITH", 0, {{0}} },
  { AREA_I_ULLA, LOOK_ULLA, NR_APPRAISE, -1, 0, 0, 0, 1.0f, "ULLA THE ASSAYER", 0, {{0}} },
  { AREA_I_GORM, LOOK_GORM, NR_TALK, -1, 0, 0, 0, 1.0f, "GORM", 3, {
    {"They call it the Quenching Tub because the", "smiths come here to cool off. And to drink."},
    {"Ash in the ale? That's the house flavor.", "It's in everything here, friend."},
    {"The Smith cast seven bells for the old king.", "Now he casts chains. Same fire."} } },
  // Drowned Harbor (Act VI): on the quays, by the Tide Bell
  { AREA_HARBOR, LOOK_CORWIN, NR_TALK, Q_TIDE, -1, 5.0f, -4.5f, 1.5f, "CORWIN THE SAILOR", 2, {
    {"Half the harbor's under the sea since the", "Bellringer came. The other half's waiting."},
    {"Ships don't come in any more. The ones that", "do, nobody's sailing them."} } },
  { AREA_HARBOR, LOOK_YSOLDE, NR_TALK, Q_HERON, -1, -24.0f, 1.0f, 2.0f, "YSOLDE OF THE WATCH", 3, {
    {"West, the Shallows, the Wrecking Coast, the", "Salt Cliffs. The Cathedral's under the sea."},
    {"Marin sells, Osric reads, Bess pours. Their", "doors face the bell."},
    {"They say the Bellringer rang the Tide Bell", "once, and the sea came in to listen."} } },
  { AREA_I_MARIN, LOOK_MARIN, NR_SHOP, -1, 0, 0, 0, 1.4f, "MARIN THE CHANDLER", 0, {{0}} },
  { AREA_I_OSRIC, LOOK_OSRIC, NR_APPRAISE, -1, 0, 0, 0, 1.0f, "BROTHER OSRIC", 0, {{0}} },
  { AREA_I_BESS, LOOK_BESS, NR_TALK, -1, 0, 0, 0, 1.0f, "BESS", 3, {
    {"Salt fish, salt pork, salt ale. You get used", "to it. Or you get thirsty."},
    {"My husband went out with the Gull. I keep", "his chair. He'll want it, one way or another."},
    {"The cathedral bells rang under the water last", "night. Nobody's been in it for a hundred years."} } },
  // the Last Camp (Act VII): those who followed the hero, round the fire
  { AREA_CAMP, LOOK_GIDEON, NR_SHOP, -1, -1, -6.0f, 1.5f, 0.8f, "GIDEON THE MERCHANT", 0, {{0}} },
  { AREA_CAMP, LOOK_ANSEL, NR_APPRAISE, -1, -1, 6.0f, -4.5f, 0.8f, "BROTHER ANSEL", 0, {{0}} },
  { AREA_CAMP, LOOK_INN, NR_TALK, Q_CHAINS, -1, -4.0f, -5.0f, 1.2f, "MARTA", 2, {
    {"I brought the Lantern's last cask. Someone", "has to keep the living fed, even here."},
    {"Ansel says the rite runs backwards: six", "clappers rung at the gate, the seventh taken."} } },
  { AREA_CAMP, LOOK_BARD, NR_TALK, -1, -1, 8.0f, 2.5f, 1.5f, "FINN THE BARD", 3, {
    {"A song of the Pale King? Nobody's finished", "one. You might give it an ending."},
    {"West, the Pallid Waste; then the Gate of Bone;", "then his throne, four halls down."},
    {"The Strand's mines bleed. Don't ask me how.", "Don't go and look, either. Marta's father..."} } },
};
#define NPC_DEFS (int)(sizeof npcDefs / sizeof npcDefs[0])
#define MAX_NPC 4
typedef struct { Actor a; int def, talkN; float homeX, homeZ, tx, tz, wait; } Npc;
static Npc npcs[MAX_NPC];
static int npcN;
static SprChar sprLook[MAX_NPC];
static int lookOf[MAX_NPC] = {-1, -1, -1, -1};
// each town's hireling captain: his own name and picture (loaded with the townsfolk, freed with them)
static const char *const captainNames[7] = {"CAPTAIN OF THE GUARD", "TARIQ OF THE SPEARS", "BOSUN HADLEY", "VALDIS THE WAR-SAGE", "CHIEFTAIN ORM", "HARBORMASTER QUILL", "CAPTAIN OF THE GUARD"};   // (the last camp: the Captain followed the hero)
static SprChar sprCapt; static int captLoaded = -1;
static void npcs_free(void) {
  rspq_wait();                                         // (the last frames may still draw the old pictures)
  if (captLoaded >= 0) { for (int i = 0; i < SA_COUNT; i++) for (int d = 0; d < SPR_DIRS; d++) sprite_free(sprCapt.sheet[i][d]); captLoaded = -1; }
  for (int k = 0; k < MAX_NPC; k++) if (lookOf[k] >= 0) {
    for (int i = 0; i < SA_COUNT; i++) for (int d = 0; d < SPR_DIRS; d++) sprite_free(sprLook[k].sheet[i][d]);
    lookOf[k] = -1;
  }
  npcN = 0;
}
static void npcs_enter(int id) {
  npcs_free();
  if (is_town(id)) { int k = act_of(id); if (k > 5) k = 0; const typeof(looks[0]) *L = &looks[LOOK_CAP1 + k]; spr_load(&sprCapt, L->file, L->w, L->h, L->ay, L->anim, L->cell); captLoaded = k; }
  for (int i = 0; i < NPC_DEFS && npcN < MAX_NPC; i++) {
    const NpcDef *d = &npcDefs[i];
    if (d->area != id) continue;
    Npc *n = &npcs[npcN];
    float q[2];
    if (d->spot >= 0 && d->spot < areas[id].nSpots) { q[0] = areas[id].spots[d->spot][0]; q[1] = areas[id].spots[d->spot][1]; }
    else place_free(q, areas[id].start[0] + d->x, areas[id].start[1] + d->z, 0.6f);
    memset(n, 0, sizeof *n);
    n->a.x = n->homeX = n->tx = q[0]; n->a.z = n->homeZ = n->tz = q[1];
    n->a.rot = d->spot >= 0 ? 0 : frand() * 6.28f; n->a.state = ST_IDLE; n->a.hp = 1;
    n->def = i; n->wait = 0.5f + frand() * 3;
    const typeof(looks[0]) *L = &looks[d->look];
    spr_load(&sprLook[npcN], L->file, L->w, L->h, L->ay, L->anim, L->cell); lookOf[npcN] = d->look;
    npcN++;
  }
}
static void npcs_update(float dt) {
  for (int i = 0; i < npcN; i++) {
    Npc *n = &npcs[i]; Actor *a = &n->a; const NpcDef *d = &npcDefs[n->def];
    float hx = hero.x - a->x, hz = hero.z - a->z;
    a->spd = 0;
    if (hx * hx + hz * hz < 2.6f * 2.6f) {             // the hero is near: it stops and turns to him
      a->rot += wrap_angle(atan2f(hx, hz) - a->rot) * clampf(dt * 4, 0, 1);
    } else if (n->wait > 0) {
      n->wait -= dt;
      if (n->wait <= 0) { float ang = frand() * 6.283f, r = d->roam * (0.3f + 0.7f * frand()); n->tx = n->homeX + cosf(ang) * r; n->tz = n->homeZ + sinf(ang) * r; }
    } else {
      float dx = n->tx - a->x, dz = n->tz - a->z, dl = sqrtf(dx * dx + dz * dz);
      if (dl < 0.12f) n->wait = 2.0f + frand() * 4.0f;
      else {
        float st = 0.85f * dt, ox = a->x, oz = a->z;
        move_slide(&a->x, &a->z, dx / dl * st, dz / dl * st, 0.28f);
        float mv = sqrtf((a->x - ox) * (a->x - ox) + (a->z - oz) * (a->z - oz));
        if (mv < st * 0.3f) n->wait = 1.0f + frand() * 2.0f;   // (blocked: it thinks of somewhere else)
        else { a->spd = 0.85f; a->rot += wrap_angle(atan2f(dx, dz) - a->rot) * clampf(dt * 6, 0, 1); }
      }
    }
    sprite_tick(a, dt, 0);
  }
}
static int npc_nearest(void) {
  if (!is_safe(areaId)) return -1;
  int best = -1; float bd = 2.4f * 2.4f;
  for (int i = 0; i < npcN; i++) { float dx = hero.x - npcs[i].a.x, dz = hero.z - npcs[i].a.z, dd = dx * dx + dz * dz; if (dd < bd) { bd = dd; best = i; } }
  return best;
}
// ---- the quests' talk and rewards
static int choiceQ = -1, choiceCur;
static void quest_reward(int q, int b) {
  q_set(q, Q_REWARDED | (b ? Q_CHOSE_B : 0));
  sfx_play(SFX_LEVELUP, 0.6f);
  switch (q * 2 + b) {
    case 0: say("The Captain will give you a man, free.", "Ask him when you want a sword at your side."); break;
    case 2: say("Bring me what you find, child.", "I will read it for nothing."); break;
    case 4: gold += 3000; sfx_play(SFX_COIN, 0.9f); say("3000 GOLD", "Zahra counts it out twice"); break;
    case 6: gold += 2000; sfx_play(SFX_COIN, 0.9f); say("2000 GOLD", "Amun pays in water-coin"); break;
    case 8: case 9: say("Bring me a plain piece: white, no magic.", "My armorer will make it rare. Once."); break;   // (Bram's: his armorer, once)
    case 30: P.points += 10; say("TEN STAT POINTS", "Spend them on the character page"); break;
    case 22: gold += 5000; sfx_play(SFX_COIN, 0.9f); say("5000 GOLD", "Hild counts it out in iron coin"); break;
    case 24: P.skillPoints++; say("ONE SKILL POINT", "Spend it on the skill page"); break;
    case 25: P.points += 5; say("FIVE STAT POINTS", "Spend them on the character page"); break;
    case 26: gold += 6000; sfx_play(SFX_COIN, 0.9f); say("6000 GOLD", "The Gull's chest, salt and all"); break;
    case 28: P.skillPoints += 2; say("TWO SKILL POINTS", "Spend them on the skill page"); break;
    case 18: gold += 4000; sfx_play(SFX_COIN, 0.9f); say("4000 GOLD", "Einar's brother saved it, coin by coin"); break;
    case 20: case 21: { Item w = item_make_scroll(SCROLL_WINDS); if (!bag_add(&w)) drop_item(&w, hero.x, hero.z + 0.8f); say("SCROLL OF THE FOUR WINDS", "+10% to all resistances, for good (read it)"); break; }
    case 14: case 15: { Item e = item_make_elixir(); if (!bag_add(&e)) drop_item(&e, hero.x, hero.z + 0.8f); say("ELIXIR OF THE MIRE", "Three stat points for any stat (drink it)"); break; }
    case 3: case 11: P.skillPoints++; say("ONE SKILL POINT", "Spend it on the skill page"); break;
    case 10: gold += 1500; sfx_play(SFX_COIN, 0.9f); say("1500 GOLD", "Oda counts it out in copper"); break;
    case 12: case 17: P.points += 5; say("FIVE STAT POINTS", "Spend them on the character page"); break;
    default: {                                         // (1, 5, 7, 13, 16) a rare piece, read already
      Item it = {0}; int lv = P.level + 2;
      for (int k = 0; k < 400; k++) if (item_roll_drop(&it, lv, SRC_BOSS, 900) && it.kind == KIND_GEAR && it.rarity >= RAR_RARE) break;
      it.ident = 1;
      if (!bag_add(&it)) drop_item(&it, hero.x + sinf(hero.rot) * 0.8f, hero.z + cosf(hero.rot) * 0.8f);
      char buf[48]; item_title(&it, buf, sizeof buf); say("A GIFT", buf);
    }
  }
}
static bool quest_talk(int q, bool talker) {          // true: the quest had something to say
  int st = q_state(q);
  if (st & Q_REWARDED) { if (talker) { say(quests[q].after[0], quests[q].after[1]); return true; } return false; }
  if (!(st & Q_GIVEN)) { q_set(q, Q_GIVEN); say(quests[q].offer[0], quests[q].offer[1]); sfx_play(SFX_COIN, 0.3f); return true; }
  if ((st & Q_SLAIN) && quests[q].choice[0][0] == 0) { say(quests[q].thanks, NULL); quest_reward(q, 0); return true; }   // (one reward: no choice)
  if (st & Q_SLAIN) { choiceQ = q; choiceCur = 0; gameMode = 11; return true; }
  if (talker) { say(quests[q].remind[0], quests[q].remind[1]); return true; }
  return false;
}
static float imbueT; static int imbueAt = -1;       // Bram has named the piece he would reforge (asking again within this)
static void bram_reforge(void) {
  int k = -1;
  for (int i = 0; i < BAG_SIZE && k < 0; i++) if (P.bag[i].used && P.bag[i].kind == KIND_GEAR && P.bag[i].rarity == RAR_NORMAL) k = i;
  char a[64], t[48];
  if (k < 0) { say("Bring me a plain piece: white, no magic.", "Put the one you want first in your pack."); return; }
  if (imbueT <= 0 || imbueAt != k) {
    snprintf(a, sizeof a, "Your %s? Ask again and it's done.", item_base_name(&P.bag[k]));
    say(a, "(The first plain piece in your pack.)"); imbueT = 5.0f; imbueAt = k; return;
  }
  item_imbue(&P.bag[k], P.level + 2); q_set(Q_TOWER, Q_CHOSE_B); imbueT = 0;   // (Q_CHOSE_B: the reforging is spent)
  sfx_play(SFX_LEVELUP, 0.7f); say("REFORGED", item_title(&P.bag[k], t, sizeof t));
}
static void npc_talk(int i) {
  Npc *n = &npcs[i]; const NpcDef *d = &npcDefs[n->def];
  if (d->quest == Q_TOWER && (q_state(Q_TOWER) & (Q_REWARDED | Q_CHOSE_B)) == Q_REWARDED) { bram_reforge(); return; }
  if (d->quest >= 0 && quest_talk(d->quest, d->role == NR_TALK)) return;
  if (d->role == NR_SHOP) { gameMode = 4; menu_open_shop(); return; }
  if (d->role == NR_APPRAISE) { appraise(); return; }
  if (d->nTalk) { int k = n->talkN++ % d->nTalk; say(d->talk[k][0], d->talk[k][1]); }
}
static void choice_input(joypad_inputs_t in, joypad_buttons_t pressed) {
  int dy = menu_dy(in, pressed);
  if (dy) choiceCur ^= 1;
  if (pressed.b || pressed.start) { gameMode = 1; return; }   // (later: the choice waits)
  if (pressed.a) { gameMode = 1; quest_reward(choiceQ, choiceCur); }
}
static void choice_draw(void) {
  const QuestDef *Q = &quests[choiceQ];
  hud_dim(140);
  rdpq_set_mode_standard(); rdpq_mode_combiner(RDPQ_COMBINER_FLAT);
  hud_rect(29, 69, 262, 92, (color_t){96, 74, 40, 255}); hud_rect(30, 70, 260, 90, (color_t){22, 19, 17, 240});
  hud_rect(34, 104 + choiceCur * 20, 252, 18, (color_t){70, 54, 30, 255});
  text_c(FS_GOLD, 62, "%s", Q->title);
  text_c(FS_WHITE, 88, "%s", Q->thanks);
  for (int k = 0; k < 2; k++) text_c(k == choiceCur ? FS_GOLD : FS_WHITE, 117 + k * 20, "%s", Q->choice[k]);
  text_c(FS_GREY, 176, "A choose    B later");
}
static const char *npc_hint(int i) {                    // what the pick-up button does by it
  const NpcDef *d = &npcDefs[npcs[i].def]; static char buf[64];
  int st = d->quest >= 0 ? q_state(d->quest) : Q_REWARDED;
  if (d->quest >= 0 && (!(st & Q_GIVEN) || ((st & Q_SLAIN) && !(st & Q_REWARDED)))) snprintf(buf, sizeof buf, "talk to %s", d->name);
  else if (d->role == NR_SHOP) snprintf(buf, sizeof buf, "trade with %s", d->name);
  else if (d->role == NR_APPRAISE) snprintf(buf, sizeof buf, "%s identifies, for gold", d->name);
  else snprintf(buf, sizeof buf, "talk to %s", d->name);
  return buf;
}
static bool npc_news(int i) {                           // a quest to give or to reward: "!" over its head
  const NpcDef *d = &npcDefs[npcs[i].def];
  if (d->quest < 0) return false;
  int st = q_state(d->quest);
  return !(st & Q_GIVEN) || ((st & Q_SLAIN) && !(st & Q_REWARDED));
}

// ---------------------------------------------------------------- the mercenary
// his strength follows the hero's level
// Act I's hirelings: guards of Stormreach. A little weaker than the hero (three quarters of his strength), a little
// tougher (a third more life, a fifth more defense), each a few percent better or worse than the next; they keep up
// with the hero's level. Each knows two of four skills.
// Each act hires its own kind: Act I's guards, Act II's spearmen with their auras, Act III's crossbowmen, Act IV's battle
// mages, Act V's barbarians (those three are written down for their acts; their pictures and deeds come with them).
// An aura works on the hero (and the hireling) within AURA_RANGE of him, or on the foes near him.
enum { MS_CLEAVE, MS_BASH, MS_SHIELD, MS_RALLY };          // Act I: the guard's
// A hireling knows two: for most kinds two different ones of their four; a kind with a second list (the spearmen) takes
// one of the first (an aura) and one of the second (a fighting skill), never two auras. Always drawn at random.
typedef struct { const char *name, *sheet; float reach; const char *skill[4], *text[4]; const char *skill2[4], *text2[4]; } MercClass;
static const MercClass mercClasses[7] = {
  {"Guard", "merc", 1.15f, {"Cleave", "Bash", "Shield Wall", "Rally"},
   {"strikes all before him", "may stun what he hits", "takes a quarter less harm", "heals you both now and then"}},
  {"Spearman", "merc1", 1.9f, {"Might", "Defiance", "Thorns", "Blight"},
   {"aura: you both strike harder", "aura: you both are harder to hurt", "aura: who strikes you is hurt back", "aura: foes near him slowed, poisoned"},
   {"Jab", "Impale", "Charge", "Fend"},
   {"quick thrusts after his blow", "now and then a deep thrust", "rushes at foes from afar", "strikes all before him"}},
  {"Crossbowman", "merc2", 7.0f, {"Piercing Bolt", "Fire Bolts", "Volley", "Hunter's Mark"},
   {"a bolt through them all", "bolts that burn", "a spread of bolts", "his mark: they take more harm"}},
  {"Battle Mage", "merc3", 6.0f, {"Frost Lance", "Ice Armor", "Lightning", "Mana Shield"},
   {"a lance of ice that chills", "armor of ice on you", "lightning from his hands", "his harm taken from his strength"}},
  {"Barbarian", "merc4", 1.3f, {"Leap", "War Cry", "Frenzy", "Berserk"},
   {"leaps onto the foe", "a cry that stuns them", "faster with every blow", "great harm, less care"}},
  {"Harpooner", "merc5", 5.0f, {"Harpoon", "Net", "Riptide", "Sea Legs"},
   {"drags the foe to him", "a net that slows them", "a wave round where it lands", "takes a fifth less harm"}},
  {"Paladin", "merc6", 1.4f, {"Holy Fire", "Prayer", "Smite", "Holy Shield"},
   {"foes near him burn", "heals you now and then", "may stun what he hits", "you both take less harm"}},
};
// the kinds, by the act they are hired in
enum { MC_GUARD, MC_SPEAR, MC_XBOW, MC_MAGE, MC_BARB, MC_HARP, MC_PALADIN };
#define MC(k) (P.mercClass == (k))
#define AURA_RANGE 9.0f
enum { MP_JAB, MP_IMPALE, MP_CHARGE, MP_FEND };          // Act II: the spearman's fighting skills (his second)
// the name of a kind's first and second skill
static const char *merc_skill_name(int cls, int bits, int which) { const MercClass *c = &mercClasses[cls]; int k = which ? (bits >> 2) & 3 : bits & 3; return which && c->skill2[0] ? c->skill2[k] : c->skill[k]; }
static const char *merc_skill_text(int cls, int bits, int which) { const MercClass *c = &mercClasses[cls]; int k = which ? (bits >> 2) & 3 : bits & 3; return which && c->text2[0] ? c->text2[k] : c->text[k]; }
static int act_now(void) {                               // the act the hero is in
#ifdef MERC_CLASS
  return MERC_CLASS;                                    // test: another act's hirelings
#else
  return act_of(areaId);
#endif
}
static const char *const mercNames[16] = {"Alwin", "Bertram", "Cedric", "Doran", "Edwin", "Garrick", "Hugh", "Osric",
                                          "Roland", "Wulfric", "Brann", "Godwin", "Leofric", "Merek", "Tobin", "Ulric"};
static bool merc_has(int k) { return (P.mercSkills & 3) == k || ((P.mercSkills >> 2) & 3) == k; }
// an aura of the spearman at work on the hero (near him) or, for Blight, round the spearman
static bool aura(int k) { return P.merc == 1 && P.mercClass == 1 && mercMode == MERC_FOLLOW && alive(&merc) && (P.mercSkills & 3) == k; }
static bool spear_has(int k) { return P.mercClass == 1 && ((P.mercSkills >> 2) & 3) == k; }
static bool aura_on_hero(int k) { if (!aura(k)) return false; float dx = hero.x - merc.x, dz = hero.z - merc.z; return dx * dx + dz * dz < AURA_RANGE * AURA_RANGE; }
static void merc_stats_of(int var, int *hp, int *str, int *def) {
  float k = 1 + var / 100.0f;
  *hp = (int)(hero.maxHp * 1.3f * k); *str = (int)(P.Str * 0.75f * k); *def = (int)(P.Def * 1.2f * k);
}
static void merc_stats(void) {
  merc.level = P.level;
  merc_stats_of(P.mercVar, &merc.maxHp, &merc.str, &merc.def);
}
// where he is when the hero arrives somewhere (or a game is loaded)
static void merc_sheets(void);
static void merc_place(void) {
  merc_stats();
  merc_sheets();                                         // (a loaded game's hireling may be of another kind)
  merc.flash = 0; merc.stun = merc.chill = 0; merc.lift = 0;
  if (P.merc == 1) {                                     // with the hero: just behind him
    mercMode = MERC_FOLLOW;
    merc.x = hero.x - sinf(hero.rot) * 1.4f; merc.z = hero.z - cosf(hero.rot) * 1.4f;
    if (solid_at(merc.x, merc.z, 0.3f)) { merc.x = hero.x + 0.8f; merc.z = hero.z; }
    if (solid_at(merc.x, merc.z, 0.3f)) { merc.x = hero.x; merc.z = hero.z; }
    merc.rot = hero.rot;
    if (merc.hp <= 0 || merc.hp > merc.maxHp) merc.hp = merc.maxHp;
    if (is_safe(areaId)) merc.hp = merc.maxHp;          // the town heals him
  } else mercMode = MERC_ABSENT;                         // (hirelings wait with the Captain, in the town)
  if (mercMode != MERC_ABSENT) { actor_set_state(&merc, ST_IDLE); t3d_skeleton_reset(&merc.rig.skel); }
}
// ---- the auras on the ground (tools/build_auras.mjs): 16 frames looping, grey, coloured here deep to hot
#define AURA_FRAMES 16
#define AURA_SIZE 1.8f                                   // metres across (the picture's 72 texels)
static sprite_t *auraSheet;
static int auraLoaded = -1;
static const color_t auraDeep[4] = {{120, 10, 5, 255}, {10, 25, 110, 255}, {110, 40, 5, 255}, {10, 70, 10, 255}};
static const color_t auraHot[4] = {{255, 170, 60, 255}, {170, 215, 255, 255}, {255, 190, 90, 255}, {170, 255, 110, 255}};
static void aura_need(int k) {                           // (only the hireling's own in memory)
  if (k == auraLoaded) return;
  if (auraSheet) { rspq_wait(); sprite_free(auraSheet); auraSheet = NULL; }
  auraLoaded = k;
  if (k >= 0) { char fn[32]; snprintf(fn, sizeof fn, "rom:/aura_%d.sprite", k); auraSheet = sprite_load(fn); }
}
// one aura at (x, z) on the ground: its frame now, `big` 1 under the spearman, less under those it touches
static void aura_draw(T3DViewport *vp, const T3DVec3 *cam, int k, float x, float z, float big, float strength, float time) {
  if (!auraSheet) return;
  T3DVec3 p0, p1;
  t3d_viewport_calc_viewspace_pos(vp, &p0, &(T3DVec3){{x * U, 0, z * U}});
  t3d_viewport_calc_viewspace_pos(vp, &p1, &(T3DVec3){{x * U, U, z * U}});
  float ppm = (p0.v[1] - p1.v[1]) / cosf(CAM_PITCH);       // screen pixels a metre, here
  float sc = ppm * AURA_SIZE * big / 72.0f;
  if (sc <= 0.02f) return;
  float dx = x * U - cam->v[0], dz = z * U - cam->v[2], dy = -cam->v[1];
  float fog = clampf((sqrtf(dx * dx + dy * dy + dz * dz) / U - fogNear) / (fogFar - fogNear), 0, 1);
  int frame = (int)(time * 10) % AURA_FRAMES;            // (1.6 s a loop)
  rdpq_set_prim_color(RGBA32(auraDeep[k].r, auraDeep[k].g, auraDeep[k].b, (uint8_t)(255 * strength * (1 - fog))));
  rdpq_set_env_color(auraHot[k]);
  rdpq_mode_zoverride(true, clampf((p0.v[2] + 1) * 0.5f - SPR_Z_BIAS, 0, 1), 0);
  rdpq_sprite_blit(auraSheet, p0.v[0] - 36 * sc, p0.v[1] - 28 * sc, &(rdpq_blitparms_t){ .s0 = (frame & 3) * 72, .t0 = (frame >> 2) * 56, .width = 72, .height = 56, .scale_x = sc, .scale_y = sc });
}

// the act's dead: ghouls in Act I, mummies in Act II (one set in memory)
static int monsterSheetsOf = -1;
static void monster_sheets(int act) {
  if (act == monsterSheetsOf) return;
  if (monsterSheetsOf >= 0) { rspq_wait(); for (int i = 0; i < SA_COUNT; i++) for (int d = 0; d < SPR_DIRS; d++) sprite_free(sprGhoul.sheet[i][d]); }
  monsterSheetsOf = act;
  if (act == 6) spr_load(&sprGhoul, "m_fly_ghost_skull", SPR_M_FLY_GHOST_SKULL_W, SPR_M_FLY_GHOST_SKULL_H, SPR_M_FLY_GHOST_SKULL_ANCHOR_Y, spr_m_fly_ghost_skull_anim, spr_m_fly_ghost_skull_cell);   // (the Pale King's court: skull-ghosts)
  else if (act == 5) spr_load(&sprGhoul, "m_big_fish", SPR_M_BIG_FISH_W, SPR_M_BIG_FISH_H, SPR_M_BIG_FISH_ANCHOR_Y, spr_m_big_fish_anim, spr_m_big_fish_cell);   // (the coast's fish-folk)
  else if (act == 4) spr_load(&sprGhoul, "m_big_demon", SPR_M_BIG_DEMON_W, SPR_M_BIG_DEMON_H, SPR_M_BIG_DEMON_ANCHOR_Y, spr_m_big_demon_anim, spr_m_big_demon_cell);   // (the fire's demons)
  else if (act == 3) spr_load(&sprGhoul, "m_wolf", SPR_M_WOLF_W, SPR_M_WOLF_H, SPR_M_WOLF_ANCHOR_Y, spr_m_wolf_anim, spr_m_wolf_cell);   // (the north's frost wolves)
  else if (act == ACT_REVEL) spr_load(&sprGhoul, "m_big_bunny", SPR_M_BIG_BUNNY_W, SPR_M_BIG_BUNNY_H, SPR_M_BIG_BUNNY_ANCHOR_Y, spr_m_big_bunny_anim, spr_m_big_bunny_cell);   // (the Revel's merry beasts)
  else if (act == 2) spr_load(&sprGhoul, "m_big_frog", SPR_M_BIG_FROG_W, SPR_M_BIG_FROG_H, SPR_M_BIG_FROG_ANCHOR_Y, spr_m_big_frog_anim, spr_m_big_frog_cell);   // (the Rotmire's giant toads)
  else if (act == 1) spr_load(&sprGhoul, "mummy", SPR_MUMMY_W, SPR_MUMMY_H, SPR_MUMMY_ANCHOR_Y, spr_mummy_anim, spr_mummy_cell);
  else spr_load(&sprGhoul, "ghoul", SPR_GHOUL_W, SPR_GHOUL_H, SPR_GHOUL_ANCHOR_Y, spr_ghoul_anim, spr_ghoul_cell);
}
static void cult_sheets(bool want) {
  if (want == cultLoaded) return;
  rspq_wait();
  if (cultLoaded) for (int i = 0; i < SA_COUNT; i++) for (int d = 0; d < SPR_DIRS; d++) sprite_free(sprCult.sheet[i][d]);
  if (want) spr_load(&sprCult, "cult", SPR_CULT_W, SPR_CULT_H, SPR_CULT_ANCHOR_Y, spr_cult_anim, spr_cult_cell);
  cultLoaded = want;
}
static void goblin_sheets(bool want) {
  if (want == goblinLoaded) return;
  rspq_wait();
  if (goblinLoaded) for (int i = 0; i < SA_COUNT; i++) for (int d = 0; d < SPR_DIRS; d++) sprite_free(sprGoblin.sheet[i][d]);
  if (want) spr_load(&sprGoblin, "m_blob_orc", SPR_M_BLOB_ORC_W, SPR_M_BLOB_ORC_H, SPR_M_BLOB_ORC_ANCHOR_Y, spr_m_blob_orc_anim, spr_m_blob_orc_cell);
  goblinLoaded = want;
}
// the hireling's pictures: his kind's (one set in memory)
static int mercSheetsOf = -1;
static void sheets_drop(void) {
  rspq_wait();
  if (monsterSheetsOf >= 0) { for (int i = 0; i < SA_COUNT; i++) for (int d = 0; d < SPR_DIRS; d++) sprite_free(sprGhoul.sheet[i][d]); monsterSheetsOf = -1; }
  if (mercSheetsOf >= 0) { for (int i = 0; i < SA_COUNT; i++) for (int d = 0; d < SPR_DIRS; d++) sprite_free(sprMerc.sheet[i][d]); mercSheetsOf = -1; }
}
static void merc_sheets(void) {
  int c = P.mercClass > 6 ? 0 : P.mercClass;
  if (c == mercSheetsOf) return;
  if (mercSheetsOf >= 0) { rspq_wait(); for (int i = 0; i < SA_COUNT; i++) for (int d = 0; d < SPR_DIRS; d++) sprite_free(sprMerc.sheet[i][d]); }
  mercSheetsOf = c;
  if (c == 1) spr_load(&sprMerc, "merc1", SPR_MERC1_W, SPR_MERC1_H, SPR_MERC1_ANCHOR_Y, spr_merc1_anim, spr_merc1_cell);
  else if (c == 2) spr_load(&sprMerc, "merc2", SPR_MERC2_W, SPR_MERC2_H, SPR_MERC2_ANCHOR_Y, spr_merc2_anim, spr_merc2_cell);
  else if (c == 3) spr_load(&sprMerc, "merc3", SPR_MERC3_W, SPR_MERC3_H, SPR_MERC3_ANCHOR_Y, spr_merc3_anim, spr_merc3_cell);
  else if (c == 4) spr_load(&sprMerc, "merc4", SPR_MERC4_W, SPR_MERC4_H, SPR_MERC4_ANCHOR_Y, spr_merc4_anim, spr_merc4_cell);
  else if (c == 5) spr_load(&sprMerc, "merc5", SPR_MERC5_W, SPR_MERC5_H, SPR_MERC5_ANCHOR_Y, spr_merc5_anim, spr_merc5_cell);
  else if (c == 6) spr_load(&sprMerc, "merc6", SPR_MERC6_W, SPR_MERC6_H, SPR_MERC6_ANCHOR_Y, spr_merc6_anim, spr_merc6_cell);
  else spr_load(&sprMerc, "merc", SPR_MERC_W, SPR_MERC_H, SPR_MERC_ANCHOR_Y, spr_merc_anim, spr_merc_cell);
}
// ---- the Captain of the guard (in the town, at the post): his list of hirelings
static Actor captain;
static float townPeople[7][4];      // per act's town: the Traveler's x, z, the Captain's post x, z (Act I's: set at the start)
static const char *const merchantNames[7] = {"GIDEON THE MERCHANT", "ZAHRA THE TRADER", "ROWAN THE TRADER", "SIGRUN THE TRADER", "BRANN THE SMITH", "MARIN THE CHANDLER", "GIDEON THE MERCHANT"};
static void place_free(float *q, float x, float z, float step) {   // (the nearest free ground along x)
  q[0] = x; q[1] = z;
  for (int i = 0; i < 40 && solid_at(q[0], q[1], 0.45f); i++) { q[0] += step * ((i & 1) ? 1 : -1) * (i / 2 + 1); }
}
static void town_people(int id) {
  int k = act_of(id);
  if (k >= 1 && townPeople[k][0] == 0 && townPeople[k][1] == 0) {   // Act II's, Act III's: on free ground by the square
    float *q = townPeople[k];
    q[0] = areas[id].start[0] + 4.0f; q[1] = areas[id].start[1] + 1.5f;
    for (int i = 0; i < 30 && solid_at(q[0], q[1], 0.4f); i++) q[0] += 0.6f;
    q[2] = areas[id].start[0] - 3.0f; q[3] = areas[id].start[1] + 0.5f;
    for (int i = 0; i < 30 && solid_at(q[2], q[3], 0.4f); i++) q[2] -= 0.6f;
  }
  traveler.x = townPeople[k][0]; traveler.z = townPeople[k][1];
  mercPost[0] = captain.x = townPeople[k][2]; mercPost[1] = captain.z = townPeople[k][3];
  if (!areas[prevArea].inside) shop_stock(merchantNames[k], k == 6 && P.level < 76 ? 76 : k == 5 && P.level < 64 ? 64 : k == 4 && P.level < 52 ? 52 : k == 3 && P.level < 40 ? 40 : k == 2 && P.level < 30 ? 30 : k == 1 && P.level < 18 ? 18 : P.level);   // (not on coming out of a house)   // (his wares are new each time the hero comes)
}
typedef struct { uint8_t name, skills, cls; int8_t var; int cost; } MercOffer;
static MercOffer offers[4];
static bool q_free_hire(void) { return (q_state(Q_BARROW) & (Q_REWARDED | Q_CHOSE_B)) == Q_REWARDED && !(P.flags & FL_HIRE_SPENT); }
static int offersLevel = -1, hireCur, hireN;
static char hireNote[48]; static float hireNoteT;
static bool merc_offer(void) {                           // the hero stands by the Captain with nothing to pick up
  if (!is_town(areaId) || gameMode != 1) return false;
  float dx = captain.x - hero.x, dz = captain.z - hero.z;
  return dx * dx + dz * dz < 1.9f * 1.9f && nearDrop < 0;
}
static int merc_act(void) { int a = act_now(); return a > 6 ? 0 : a; }   // (each act its own kind; the Revel: Act I's)
static void hire_open(void) {
  static int offersAct = -1;
  if (offersLevel != P.level || offersAct != act_now()) {   // a new list when the hero has grown, or in another act's town
    offersLevel = P.level; offersAct = act_now();
    uint32_t seed = P.level * 2654435761u + P.xp;
    for (int i = 0; i < 4; i++) {
      seed = seed * 1103515245u + 12345u; offers[i].name = (seed >> 16) % 16;
      seed = seed * 1103515245u + 12345u; int a = (seed >> 16) & 3;
      seed = seed * 1103515245u + 12345u; int b = mercClasses[merc_act()].skill2[0] ? (int)((seed >> 16) & 3) : (a + 1 + (seed >> 16) % 3) & 3;
      offers[i].skills = a | (b << 2); offers[i].cls = merc_act();
      seed = seed * 1103515245u + 12345u; offers[i].var = (int)((seed >> 16) % 21) - 10;
      offers[i].cost = (80 + 40 * P.level) * (100 + offers[i].var * 2) / 100;
    }
  }
  hireN = 4 + (P.merc == 2 ? 1 : 0); hireCur = 0; hireNoteT = 0;
  gameMode = 9;
}
static void hire_take(const MercOffer *o, bool revive) {
  int cost = revive ? merc_cost() : o->cost;
  bool free_ = !revive && q_free_hire();
  if (free_) cost = 0;
  if (gold < cost) { snprintf(hireNote, sizeof hireNote, "Not enough gold (%d)", cost); hireNoteT = 2.5f; return; }
  gold -= cost;
  if (free_) P.flags |= FL_HIRE_SPENT;
  if (!revive) { P.mercName = o->name; P.mercSkills = o->skills; P.mercVar = o->var; P.mercClass = o->cls; merc_sheets(); }
  P.merc = 1; merc.hp = 0;
  merc_place();
  merc.x = captain.x + 1.0f; merc.z = captain.z + 0.6f;   // (he steps out from beside the Captain)
  say(revive ? "Back on his feet" : "A new sword at your side", mercNames[P.mercName]);
  sfx_play(SFX_LEVELUP, 0.5f);
  gameMode = 1;
}
static void hire_input(joypad_inputs_t in, joypad_buttons_t pressed) {
  int dy = menu_dy(in, pressed);
  hireCur = (hireCur + dy + hireN) % hireN;
  if (hireNoteT > 0) hireNoteT -= 1.0f / FPS_LIMIT;
  if (pressed.b || pressed.start) { gameMode = 1; return; }
  if (!pressed.a) return;
  bool revive = P.merc == 2 && hireCur == 0;
  hire_take(&offers[hireCur - (P.merc == 2 ? 1 : 0) < 0 ? 0 : hireCur - (P.merc == 2 ? 1 : 0)], revive);
}
static void hire_draw(void) {
  hud_dim(150);
  rdpq_set_mode_standard(); rdpq_mode_combiner(RDPQ_COMBINER_FLAT);
  int top = 34, rowH = 30;
  hud_rect(19, top - 1, 282, hireN * rowH + 4, (color_t){96, 74, 40, 255}); hud_rect(20, top, 280, hireN * rowH + 2, (color_t){22, 19, 17, 240});
  text_c(FS_GOLD, top - 8, "THE CAPTAIN OF THE GUARD");
  for (int r = 0; r < hireN; r++) {
    int y = top + 2 + r * rowH;
    if (r == hireCur) hud_rect(23, y, 274, rowH - 2, (color_t){70, 54, 30, 255});
    if (P.merc == 2 && r == 0) {
      text(FS_WHITE, 30, y + 11, "Revive %s", mercNames[P.mercName]);
      text(FS_GOLD, 230, y + 11, "%d gold", merc_cost());
      text(FS_GREY, 30, y + 23, "%s, %s", merc_skill_name(P.mercClass, P.mercSkills, 0), merc_skill_name(P.mercClass, P.mercSkills, 1));
      continue;
    }
    const MercOffer *o = &offers[r - (P.merc == 2 ? 1 : 0)];
    int hp, str, def; merc_stats_of(o->var, &hp, &str, &def);
    text(FS_WHITE, 30, y + 11, "%s", mercNames[o->name]);
    text(FS_GREY, 90, y + 11, "Lv %d  Life %d  Str %d  Def %d", P.level, hp, str, def);
    if (q_free_hire()) text(FS_GOLD, 246, y + 11, "FREE"); else text(gold >= o->cost ? FS_GOLD : FS_RED, 246, y + 11, "%d", o->cost);
    text(FS_BLUE, 30, y + 23, "%s  -  %s, %s", mercClasses[o->cls].name, merc_skill_name(o->cls, o->skills, 0), merc_skill_name(o->cls, o->skills, 1));
  }
  int cur = P.merc == 2 ? hireCur - 1 : hireCur;
  if (cur >= 0) { const MercOffer *o = &offers[cur];
    const MercClass *mc = &mercClasses[o->cls];
    (void)mc;
    text_c(FS_GREY, top + hireN * rowH + 14, "%s: %s", merc_skill_name(o->cls, o->skills, 0), merc_skill_text(o->cls, o->skills, 0));
    text_c(FS_GREY, top + hireN * rowH + 26, "%s: %s", merc_skill_name(o->cls, o->skills, 1), merc_skill_text(o->cls, o->skills, 1)); }
  if (hireNoteT > 0) text_c(FS_RED, top + hireN * rowH + 40, "%s", hireNote);
  text_c(FS_GREY, 230, P.merc == 1 ? "A hire (he replaces %s)    B back" : "A hire    B back", mercNames[P.mercName]);
}
static void merc_update(float dt) {
  if (mercMode == MERC_ABSENT) return;
  merc.stateTime += dt; merc.cooldown -= dt; merc.flash -= dt;
  float speed = 0;
  if (merc.state == ST_DEAD || merc.state == ST_GONE) {
    if (P.merc == 1) { P.merc = 2; float_add(merc.x, 2.2f, merc.z, FS_RED, "YOUR MERCENARY FELL"); }
    if (merc.state == ST_DEAD && merc.stateTime > 3.5f) merc.state = ST_GONE;
    actor_animate(&merc, dt, 0);
    return;
  }
  if (P.mercClass == 1) {                                // the spearman's aura at work (it is drawn on the ground: aura_draw)
    static float blight;
    blight += dt;
    if ((P.mercSkills & 3) == MA_BLIGHT && blight > 1.0f) {   // Blight: each second, the foes within 6 m poisoned, slowed
      blight = 0;
      for (int i = 0; i < ghoulCount; i++) {
        Actor *g = &ghouls[i];
        if (!alive(g) || dist2(g, &merc) > 6.0f * 6.0f) continue;
        g->chill = fmaxf(g->chill, 1.2f);
        g->hp -= 2 + merc.level / 2; g->flash = 0.08f; g->alert = true;
        if (g->hp <= 0) { g->hp = 0; actor_set_state(g, ST_DEAD); ghoul_killed(g); }
      }
    }
  }
  {
    static float cry, holy, pray; cry += dt; holy += dt; pray += dt;
    if (MC(MC_BARB) && merc_has(1) && cry > 8.0f) {     // War Cry: the foes round him stunned
      bool any = false;
      for (int i = 0; i < ghoulCount; i++) { Actor *g = &ghouls[i]; if (alive(g) && dist2(g, &merc) < 3.0f * 3.0f) { g->stun = 1.5f; any = true; } }
      if (any) { cry = 0; parts_ring(merc.x, merc.z, 0.3f, 3.0f, 0.4f, 20, 0.2f, RGBA32(255, 200, 150, 255), RGBA32(200, 80, 40, 0), 0); sfx_play(SFX_GATK2, 0.5f); }
    }
    if (MC(MC_PALADIN) && merc_has(0) && holy > 1.0f) {   // Holy Fire: each second, the foes within 4 m burn
      holy = 0;
      for (int i = 0; i < ghoulCount; i++) {
        Actor *g = &ghouls[i];
        if (!alive(g) || dist2(g, &merc) > 4.0f * 4.0f) continue;
        g->hp -= 3 + merc.level / 2; g->flash = 0.08f; g->alert = true;
        parts_emit(g->x, 0.8f, g->z, 0, 0.6f, 0, 0.4f, 0, 0.3f, 0.1f, RGBA32(255, 230, 150, 230), RGBA32(255, 150, 40, 0), 0);
        if (g->hp <= 0) { g->hp = 0; actor_set_state(g, ST_DEAD); ghoul_killed(g); }
      }
    }
    if (MC(MC_PALADIN) && merc_has(1) && pray > 6.0f && alive(&hero) && hero.hp < hero.maxHp) {   // Prayer: life for the hero
      pray = 0; hero.hp += hero.maxHp * 5 / 100; if (hero.hp > hero.maxHp) hero.hp = hero.maxHp;
      parts_ring(hero.x, hero.z, 0.2f, 1.0f, 0.5f, 14, 0.16f, RGBA32(255, 250, 200, 255), RGBA32(255, 220, 120, 0), 0);
    }
  }
  static float rally; rally += dt;
  if (P.mercClass == 0 && merc_has(MS_RALLY) && rally > 12.0f && alive(&hero)) {   // Rally: now and then, life for them both
    rally = 0;
    hero.hp += hero.maxHp * 8 / 100; if (hero.hp > hero.maxHp) hero.hp = hero.maxHp;
    merc.hp += merc.maxHp / 10; if (merc.hp > merc.maxHp) merc.hp = merc.maxHp;
    parts_ring(hero.x, hero.z, 0.2f, 1.2f, 0.5f, 18, 0.18f, RGBA32(255, 225, 140, 255), RGBA32(255, 160, 60, 0), 0);
  }
  static float regen; regen += dt * 2.0f;               // two life a second
  if (regen >= 1) { regen -= 1; if (merc.hp < merc.maxHp) merc.hp++; }
  // the nearest ghoul near both of them
  Actor *foe = NULL; float best = 7.0f * 7.0f;
  for (int i = 0; i < ghoulCount; i++) {
    Actor *g = &ghouls[i];
    if (!alive(g) || dist2(g, &hero) > 10.0f * 10.0f) continue;
    float d = dist2(g, &merc);
    if (d < best) { best = d; foe = g; }
  }
  float hx = hero.x - merc.x, hz = hero.z - merc.z, hd = sqrtf(hx * hx + hz * hz);
  if (hd > 15.0f) { merc.x = hero.x - sinf(hero.rot); merc.z = hero.z - cosf(hero.rot); hd = 1; }   // left far behind: catches up
  switch (merc.state) {
    case ST_IDLE: case ST_MOVE: {
      float tx, tz, stop;
      if (foe) { tx = foe->x; tz = foe->z; stop = mercClasses[P.mercClass].reach; }
      else { tx = hero.x - sinf(hero.rot) * 1.2f; tz = hero.z - cosf(hero.rot) * 1.2f; stop = hd > 2.6f ? 0.4f : 99; }
      float dx = tx - merc.x, dz = tz - merc.z, d = sqrtf(dx * dx + dz * dz);
      if (d > stop) {
        bool rush = spear_has(MP_CHARGE) || (MC(MC_BARB) && merc_has(0));   // (Charge, Leap)
        speed = foe ? (rush && d > 3.0f ? 6.5f : 2.6f) : clampf(d * 1.6f, 1.2f, HERO_SPEED);
        if (foe && rush && d > 3.0f && frand() < 0.3f) parts_emit(merc.x, 0.3f, merc.z, 0, 0.4f, 0, 0.3f, 0, 0.25f, 0.05f, RGBA32(200, 180, 150, 180), RGBA32(120, 100, 80, 0), 0);
        float mx = dx / d, mz = dz / d;
        steer(merc.x, merc.z, &mx, &mz, &merc.side);
        merc.rot += wrap_angle(atan2f(mx, mz) - merc.rot) * clampf(dt * 8.0f, 0, 1);
        move_slide(&merc.x, &merc.z, mx * speed * dt, mz * speed * dt, 0.28f);
        merc.state = ST_MOVE;
      } else {
        merc.state = ST_IDLE;
        if (foe) {
          merc.rot += wrap_angle(atan2f(dx, dz) - merc.rot) * clampf(dt * 10.0f, 0, 1);
          if (merc.cooldown <= 0) actor_set_state(&merc, ST_ATTACK);
        }
      }
      break;
    }
    case ST_ATTACK: {
      float t = t3d_anim_get_time(merc.rig.atk) / t3d_anim_get_length(merc.rig.atk);
      if (!merc.dealt && t > 0.44f && mercClasses[P.mercClass].reach > 3.0f) {   // a bolt, a spell, a harpoon: at his foe
        merc.dealt = true;
        if (foe) {
          static const color_t col[7] = {{0}, {0}, {255, 230, 170, 255}, {150, 200, 255, 255}, {0}, {200, 220, 230, 255}, {0}};
          color_t c = MC(MC_XBOW) && merc_has(1) ? RGBA32(255, 140, 40, 255) : col[P.mercClass];
          for (int k = 1; k <= 7; k++) { float f = k / 8.0f; parts_emit(merc.x + (foe->x - merc.x) * f, 1.0f, merc.z + (foe->z - merc.z) * f, 0, 0.1f, 0, 0.25f, 0, 0.12f, 0.03f, c, RGBA32(c.r, c.g, c.b, 0), 0); }
          int bonus = (MC(MC_XBOW) && merc_has(1) ? 40 : 0) + (MC(MC_XBOW) && merc_has(3) ? 35 : 0);   // Fire Bolts, Hunter's Mark
          Hit h = calc_damage(merc.str, 3 + merc.level, 7 + 2 * merc.level, bonus, CRIT_BASE_CHANCE, foe->def, 0, 0);
          Actor *hitList[MAX_GHOULS]; int nh = 0; int pct[MAX_GHOULS];
          hitList[nh] = foe; pct[nh++] = 100;
          float lx = foe->x - merc.x, lz = foe->z - merc.z, ll = sqrtf(lx * lx + lz * lz) + 0.001f;
          for (int i = 0; i < ghoulCount; i++) {
            Actor *g = &ghouls[i];
            if (g == foe || !alive(g)) continue;
            float gx = g->x - merc.x, gz = g->z - merc.z, along = (gx * lx + gz * lz) / ll, off = fabsf(gx * lz - gz * lx) / ll;
            float df = sqrtf((g->x - foe->x) * (g->x - foe->x) + (g->z - foe->z) * (g->z - foe->z));
            int p_ = 0;
            if (MC(MC_XBOW) && merc_has(0) && along > 0 && along < mercClasses[2].reach && off < 0.8f) p_ = 100;   // Piercing Bolt: all on the line
            else if (MC(MC_XBOW) && merc_has(2) && df < 3.0f && nh < 3) p_ = 80;                               // Volley: two more near it
            else if (MC(MC_MAGE) && merc_has(2) && df < 4.0f && nh < 3) p_ = 60;                               // Lightning: it leaps on to two more
            else if (MC(MC_HARP) && merc_has(2) && df < 2.0f) p_ = 60;                                          // Riptide: a wave round it
            if (p_) { hitList[nh] = g; pct[nh++] = p_; }
          }
          for (int i = 0; i < nh; i++) {
            Actor *g = hitList[i];
            hurt(g, h.dmg * pct[i] / 100 + 1, merc.x, merc.z, h.crit && i == 0);
            if (MC(MC_MAGE) && merc_has(0)) g->chill = fmaxf(g->chill, 2.0f);                 // Frost Lance
            if (MC(MC_HARP) && merc_has(1)) g->chill = fmaxf(g->chill, 2.5f);                 // Net
            if (g->state == ST_DEAD) ghoul_killed(g); else sfx_var(SFX_GHURT1, 2, 0.35f);
          }
          if (MC(MC_HARP) && merc_has(0) && alive(foe)) { float d = sqrtf((foe->x - merc.x) * (foe->x - merc.x) + (foe->z - merc.z) * (foe->z - merc.z)); if (d > 1.6f) move_slide(&foe->x, &foe->z, (merc.x - foe->x) / d * 1.5f, (merc.z - foe->z) / d * 1.5f, 0.3f); }   // Harpoon: dragged in
        }
      }
      if (!merc.dealt && t > 0.44f) {
        merc.dealt = true;
        float fx = sinf(merc.rot), fz = cosf(merc.rot);
        for (int i = 0; i < ghoulCount; i++) {            // the sword hits what is in front, within reach
          Actor *g = &ghouls[i];
          if (!alive(g)) continue;
          float dx = g->x - merc.x, dz = g->z - merc.z, d = sqrtf(dx * dx + dz * dz);
          if (d > mercClasses[P.mercClass].reach + 0.5f || (dx * fx + dz * fz) / (d + 0.001f) < 0.4f) continue;
          bool impale = spear_has(MP_IMPALE) && frand() < 0.25f;                      // Impale: a deep thrust
          Hit h = calc_damage(merc.str, 3 + merc.level, 7 + 2 * merc.level, (aura(MA_MIGHT) ? 25 : 0) + (impale ? 150 : 0) + (MC(MC_BARB) && merc_has(3) ? 60 : 0), CRIT_BASE_CHANCE, g->def, 0, 0);   // (Berserk: +60 %)
          hurt(g, h.dmg, merc.x, merc.z, h.crit || impale);
          if (spear_has(MP_JAB) && alive(g)) for (int j = 0; j < 2 && alive(g); j++) hurt(g, h.dmg * 4 / 10 + 1, merc.x, merc.z, false);   // Jab: two quick thrusts more
          if (g->state == ST_DEAD) ghoul_killed(g);
          else { sfx_var(SFX_GHURT1, 2, 0.4f); if ((P.mercClass == 0 && merc_has(MS_BASH) && frand() < 0.25f) || (MC(MC_PALADIN) && merc_has(2) && frand() < 0.25f)) g->stun = 1.2f; }   // Bash, Smite
          if (!((P.mercClass == 0 && merc_has(MS_CLEAVE)) || spear_has(MP_FEND))) break;   // (Cleave, Fend: every one before him)
        }
      }
      if (!t3d_anim_is_playing(merc.rig.atk)) { merc.state = ST_IDLE; merc.cooldown = MC(MC_BARB) && merc_has(2) ? 0.12f : mercClasses[P.mercClass].reach > 3.0f ? 0.6f : 0.35f; }   // (Frenzy: faster; the shooters: slower)
      break;
    }
    case ST_HIT:
      if (!t3d_anim_is_playing(&merc.rig.hit) || merc.stateTime > 0.3f) merc.state = ST_IDLE;
      break;
  }
  actor_animate(&merc, dt, speed);
}

// during a cutscene: the hero's pictures and the skeleton archers' freed, loaded again after it (in the free memory the
// video leaves, before the next place's model comes)
static void heavy_drop(void) {
  if (heavyOut) return;                                  // (not loaded: at the start, the new game's cutscene)
  rspq_wait();
  for (int i = 0; i < SA_COUNT; i++) for (int d = 0; d < SPR_DIRS; d++) { sprite_free(sprHero.sheet[i][d]); sprite_free(sprSkel.sheet[i][d]); }
  heavyOut = true;
}
// the hero's pictures follow his weapon (each kind its own set, with its own attack; bare hands too) and his body armor:
// his clothes, leather (tiers 0-1), mail (2-3), plate (4 and up). One set is in memory at a time.
static int heroSprLook = 0;
static void hero_spr_load(void) {
  const typeof(heroSets[0][0]) *S = &heroSets[heroSprLook / 4][heroSprLook % 4];
  spr_load(&sprHero, S->name, S->w, S->h, S->ay, S->anim, S->cell);
}
static int hero_spr_want(void) {
  const Item *a = &P.equip[SLOT_CHEST];
  int t = a->used ? icon_id(a) - (FAMILY_COUNT * TIER_COUNT + TIER_COUNT) : -1;
  int look = t < 0 ? 0 : t < 2 ? 1 : t < 4 ? 2 : 3;
  int fam = P.equip[SLOT_WEAPON].used ? item_family(&P.equip[SLOT_WEAPON]) : FAMILY_COUNT;
  return fam * 4 + look;
}
static void hero_spr_look(void);
static void hero_spr_look(void) {
  int want = hero_spr_want();
  if (want == heroSprLook) return;
  if (heavyOut) { heroSprLook = want; return; }        // (not loaded yet: heavy_load brings this set)
  if (hero.state == ST_ATTACK) return;                  // (not in the middle of a blow: after it)
  rspq_wait();
  for (int i = 0; i < SA_COUNT; i++) for (int d = 0; d < SPR_DIRS; d++) sprite_free(sprHero.sheet[i][d]);
  heroSprLook = want;
  hero_spr_load();
}
static void heavy_load(void) {
  if (!heavyOut) return;
  heroSprLook = hero_spr_want();
  hero_spr_load();
  spr_load(&sprSkel, "skel", SPR_SKEL_W, SPR_SKEL_H, SPR_SKEL_ANCHOR_Y, spr_skel_anim, spr_skel_cell);
  heavyOut = false;
}

// keep everybody from standing inside each other
static void separate(void) {
  Actor *all[MAX_GHOULS + 2]; int n = 0;
  all[n++] = &hero;
  if (mercMode != MERC_ABSENT && alive(&merc)) all[n++] = &merc;
  for (int i = 0; i < ghoulCount; i++) if (alive(&ghouls[i])) all[n++] = &ghouls[i];
  for (int i = 0; i < n; i++) for (int j = i + 1; j < n; j++) {
    float dx = all[j]->x - all[i]->x, dz = all[j]->z - all[i]->z, d2 = dx * dx + dz * dz;
    if (d2 < 0.6f * 0.6f && d2 > 1e-6f) {
      float d = sqrtf(d2), push = (0.6f - d) * 0.5f;
      move_slide(&all[i]->x, &all[i]->z, -dx / d * push, -dz / d * push, 0.28f);
      move_slide(&all[j]->x, &all[j]->z, dx / d * push, dz / d * push, 0.28f);
    }
  }
}

// ---------------------------------------------------------------- the map (a page of the pause menu) and the mini-map
// The place's collision grid as a picture, a pixel a cell: walls light, low things dimmer, open ground dark, what the
// hero has not seen left out (towns and houses are known whole). What he has seen is kept for the last MAP_SLOTS places
// (for this session only: not saved). On it: the hero, the ways out, the waypoint, the
// hireling, the Traveler.
#define MAP_SLOTS 8
#define MAP_SEE 7                                          // (how far round him he sees: cells)
static uint16_t mapPix[96 * 96] __attribute__((aligned(16)));
static surface_t mapSurf;
static uint8_t mapSeen[MAP_SLOTS][96 * 96 / 8];
static int16_t mapSeenArea[MAP_SLOTS] = {-1, -1, -1, -1, -1, -1, -1, -1};
static uint32_t mapSeenAge[MAP_SLOTS], mapClock;
static int mapSlot = -1, mapLastCx = -999, mapLastCz;
bool miniMapOn = true;
static uint16_t map_cell(int i) {
  uint8_t g = curGrid[i];
  if (g) {                                                   // (solid all round: rock, the forest's depth: left out, the walls stand out)
    int cx = i % A->w, cz = i / A->w; bool edge = false;
    for (int dz = -1; dz <= 1 && !edge; dz++) for (int dx = -1; dx <= 1 && !edge; dx++) {
      int x = cx + dx, z = cz + dz;
      if (x >= 0 && z >= 0 && x < A->w && z < A->h && !curGrid[z * A->w + x]) edge = true;
    }
    if (!edge) return 0;
  }
  return color_to_packed16(g >= 2 ? RGBA32(196, 186, 164, 255) : g == 1 ? RGBA32(118, 106, 90, 255) : RGBA32(58, 50, 42, 255));
}
static void map_mark(int cx, int cz) {
  if (cx < 0 || cz < 0 || cx >= A->w || cz >= A->h) return;
  int i = cz * A->w + cx;
  if (mapSeen[mapSlot][i >> 3] & (1 << (i & 7))) return;
  mapSeen[mapSlot][i >> 3] |= 1 << (i & 7);
  mapPix[i] = map_cell(i);
}
static void map_enter(int id) {                              // (enter_area: the place's picture, from what was seen of it)
  int w = A->w, h = A->h;
  mapSurf = surface_make(mapPix, FMT_RGBA16, w, h, w * 2);
  memset(mapPix, 0, sizeof mapPix);
  mapSlot = -1;
  for (int k = 0; k < MAP_SLOTS; k++) if (mapSeenArea[k] == id) mapSlot = k;
  if (mapSlot < 0) {
    mapSlot = 0; for (int k = 1; k < MAP_SLOTS; k++) if (mapSeenAge[k] < mapSeenAge[mapSlot]) mapSlot = k;
    mapSeenArea[mapSlot] = id; memset(mapSeen[mapSlot], 0, sizeof mapSeen[0]);
  }
  mapSeenAge[mapSlot] = ++mapClock;
  bool all = is_safe(id);
  for (int i = 0; i < w * h; i++) {
    if (all) mapSeen[mapSlot][i >> 3] |= 1 << (i & 7);
    if (mapSeen[mapSlot][i >> 3] & (1 << (i & 7))) mapPix[i] = map_cell(i);
  }
  mapLastCx = -999;
  data_cache_hit_writeback(mapPix, w * h * 2);
}
static void map_reveal(void) {                               // (each frame in play: what is round the hero)
  if (mapSlot < 0) return;
  int cx = (int)floorf(hero.x + A->w / 2.0f), cz = (int)floorf(hero.z + A->h / 2.0f);
  if (cx == mapLastCx && cz == mapLastCz) return;
  mapLastCx = cx; mapLastCz = cz;
  for (int dz = -MAP_SEE; dz <= MAP_SEE; dz++) for (int dx = -MAP_SEE; dx <= MAP_SEE; dx++) if (dx * dx + dz * dz <= MAP_SEE * MAP_SEE) map_mark(cx + dx, cz + dz);
  data_cache_hit_writeback(mapPix, A->w * A->h * 2);
}
// the picture, its part from cell (s0, t0) w x h, at real pixels (x, y), `s` real pixels a cell; then its marks
static void map_blit(int s0, int t0, int w, int h, float x, float y, float s, bool frame) {
  rdpq_set_mode_standard(); rdpq_mode_combiner(RDPQ_COMBINER_FLAT); rdpq_mode_blender(RDPQ_BLENDER_MULTIPLY);
  rdpq_set_prim_color(RGBA32(0, 0, 0, frame ? 150 : 200));
  rdpq_fill_rectangle(x - 2, y - 2, x + w * s + 2, y + h * s + 2);
  rdpq_set_mode_standard(); rdpq_mode_combiner(RDPQ_COMBINER_TEX); rdpq_mode_alphacompare(1); rdpq_mode_filter(FILTER_POINT);
  rdpq_tex_blit(&mapSurf, x, y, &(rdpq_blitparms_t){ .s0 = s0, .t0 = t0, .width = w, .height = h, .scale_x = s, .scale_y = s });
  rdpq_set_mode_standard(); rdpq_mode_combiner(RDPQ_COMBINER_FLAT);
  // a mark at world (wx, wz), `r` real pixels from its middle (only within the shown part)
  #define MAP_DOT(wx, wz, r, col) do { float cx_ = (wx) + A->w / 2.0f - s0, cz_ = (wz) + A->h / 2.0f - t0; \
    if (cx_ >= 0 && cz_ >= 0 && cx_ < w && cz_ < h) { rdpq_set_prim_color(col); rdpq_fill_rectangle(x + cx_ * s - (r), y + cz_ * s - (r), x + cx_ * s + (r), y + cz_ * s + (r)); } } while (0)
  for (int g = 0; g < A->nGates; g++) {                       // the ways out, the doors, the dungeon's mouth: gold
    const Gate *gt = &A->gates[g];
    MAP_DOT((gt->x0 + gt->x1) / 2, (gt->z0 + gt->z1) / 2, s * 1.2f + 1, RGBA32(230, 180, 60, 255));
  }
  if (A->hasWp) MAP_DOT(A->wp[0], A->wp[1], s + 1.5f, RGBA32(90, 160, 255, 255));   // the waypoint: blue
  if (is_town(areaId)) MAP_DOT(traveler.x, traveler.z, s * 0.8f + 1, RGBA32(255, 236, 120, 255));
  if (mercMode == MERC_FOLLOW && alive(&merc)) MAP_DOT(merc.x, merc.z, s * 0.8f + 1, RGBA32(110, 220, 110, 255));
  MAP_DOT(hero.x, hero.z, s * 0.9f + 1.5f, RGBA32(255, 255, 255, 255));            // the hero: white
  #undef MAP_DOT
}
// the pause menu's page: the whole place, as big as it fits
void map_draw_page(void) {
  if (mapSlot < 0 || loadedArea < 0) { text_c(FS_GREY, 120, "No map here."); return; }
  float s = fminf(600.0f / A->w, 360.0f / A->h) * hs / 2;
  float x = (display_get_width() - A->w * s) / 2, y = 64 * hs / 2 + (360 * hs / 2 - A->h * s) / 2;
  map_blit(0, 0, A->w, A->h, x, y, s, true);
  text_c(FS_GOLD, 40, "%s", A->name);
}
// the mini-map: the cells round the hero, in the top right corner
static void minimap_draw(void) {
  if (!miniMapOn || mapSlot < 0 || A->inside) return;
  const int VW = 44, VH = 32;                               // (cells shown)
  int w = A->w < VW ? A->w : VW, h = A->h < VH ? A->h : VH;
  int cx = (int)floorf(hero.x + A->w / 2.0f), cz = (int)floorf(hero.z + A->h / 2.0f);
  int s0 = cx - w / 2, t0 = cz - h / 2;
  s0 = s0 < 0 ? 0 : s0 > A->w - w ? A->w - w : s0; t0 = t0 < 0 ? 0 : t0 > A->h - h ? A->h - h : t0;
  float s = hs * 1.0f;                                      // (a cell a unit: 44 x 32 units)
  map_blit(s0, t0, w, h, (308 - w) * hs, 30 * hs, s, false);
}
// ---------------------------------------------------------------- the debug page (pause menu): go anywhere, make things
enum { DB_GO, DB_SPAWN, DB_ITEM, DB_LEVEL, DB_GOLD, DB_POINTS, DB_ACTS, DB_QUEST, DB_KILL, DB_HEAL, DB_WAYPOINTS, DB_GOD, DB_ONEHIT, DB_RIFT, DB_WHERE, DB_NGPLUS, DB_ENDING, DB_COUNT };
static const char *const dbNames[DB_COUNT] = {"Go to", "Spawn", "Give item", "Set level", "Gold", "Points", "Acts done", "Quest",
  "Kill all monsters", "Heal and refill", "All waypoints", "God mode", "One-hit kills", "Revel rift here", "Where am I", "New Game+ now", "Play the ending"};
static const char *const dbSpawn[] = {"Monster", "Champion", "Archer", "Cultist", "Gildling", "Act boss"};
static const char *const dbItems[] = {"Normal piece", "Magic piece", "Rare piece", "Unique piece", "Life potions", "Stamina potions", "Book of Skill", "Elixir", "Four Winds scroll", "Portal scrolls"};
static const char *const dbGold[] = {"+1000", "+10000", "+100000"};
static const char *const dbPoints[] = {"+5 stat", "+1 skill", "+5 skill"};
int debug_rows(void) { return DB_COUNT; }
const char *debug_name(int row) { return dbNames[row]; }
int debug_count(int row) {
  switch (row) {
    case DB_GO: return AREA_COUNT; case DB_SPAWN: return 6; case DB_ITEM: return 10; case DB_LEVEL: return 99;
    case DB_GOLD: return 3; case DB_POINTS: return 3; case DB_ACTS: return 8; case DB_QUEST: return Q_COUNT; default: return 1;
  }
}
void debug_value(int row, int v, char *b, int n) {
  static const char *const qs[] = {"not given", "given", "slain", "rewarded"};
  b[0] = 0;
  switch (row) {
    case DB_GO: snprintf(b, n, "%s", areas[v].name); break;
    case DB_SPAWN: snprintf(b, n, "%s", dbSpawn[v]); break;
    case DB_ITEM: snprintf(b, n, "%s", dbItems[v]); break;
    case DB_LEVEL: snprintf(b, n, "%d (now %d)", v + 1, P.level); break;
    case DB_GOLD: snprintf(b, n, "%s (%d)", dbGold[v], gold); break;
    case DB_POINTS: snprintf(b, n, "%s", dbPoints[v]); break;
    case DB_ACTS: snprintf(b, n, "%d of 7", v); break;
    case DB_NGPLUS: snprintf(b, n, "now NG+%d", P.ngPlus); break;
    case DB_QUEST: { int st = q_state(v); snprintf(b, n, "%.18s: %s", quests[v].title, qs[st & Q_REWARDED ? 3 : st & Q_SLAIN ? 2 : st & Q_GIVEN ? 1 : 0]); break; }
    case DB_GOD: snprintf(b, n, "%s", (S.cheatOn >> CH_GOD) & 1 ? "On" : "Off"); break;
    case DB_ONEHIT: snprintf(b, n, "%s", (S.cheatOn >> CH_ONEHIT) & 1 ? "On" : "Off"); break;
    case DB_WHERE: snprintf(b, n, "%d  %.1f %.1f", areaId, hero.x, hero.z); break;
  }
}
static void debug_give(const Item *it) { if (!bag_add(it)) drop_item(it, hero.x, hero.z + 0.8f); }
static Actor *debug_slot(void) {                         // a free monster's place (a dead one's, or one more)
  for (int i = 0; i < ghoulCount; i++) if (ghouls[i].state == ST_GONE) return &ghouls[i];
  if (ghoulCount < MAX_GHOULS) return &ghouls[ghoulCount++];
  int far = -1; float fd = -1;                             // (all in use: the one farthest from the hero, not a lord or a quest's foe)
  for (int i = 0; i < ghoulCount; i++) { Actor *g = &ghouls[i]; if (g->boss || g->questFoe) continue; float d = dist2(g, &hero); if (d > fd) { fd = d; far = i; } }
  return far >= 0 ? &ghouls[far] : NULL;
}
// true: back to the game (the menu closes)
static bool debug_do(int row, int v) {
  switch (row) {
    case DB_GO: travelTo = (typeof(travelTo)){ v, areas[v].start[0], areas[v].start[1], T3D_PI, false }; fadeDir = 1; return true;
    case DB_SPAWN: {
      if (!A->nSpawns) { pause_say("no monsters here (a town, a house)"); return false; }
      Actor *g = debug_slot(); if (!g) { pause_say("no room: kill some first"); return false; }
      g->kind = v == 2 ? KIND_ARCHER : v == 3 ? KIND_CASTER : v == 4 ? KIND_GOBLIN : KIND_GHOUL;
      if (v == 3) cult_sheets(true);
      if (v == 4) goblin_sheets(true);
      ghoul_spawn(g);
      g->x = g->homeX = g->wanderX = hero.x + sinf(hero.rot) * 3.0f; g->z = g->homeZ = g->wanderZ = hero.z + cosf(hero.rot) * 3.0f;
      g->champion = v == 1 || v == 5;
      int sp = (int)sp_total[g->level];
      if (v == 1) { g->maxHp *= 3; g->str = g->str * 13 / 10; }
      if (v == 4) { g->champion = false; g->level = A->lvl1 + 1; sp = (int)sp_total[g->level]; g->maxHp = (10 + (int)(sp * GHOUL_HP_SHARE)) * 6; g->lostT = 0; }
      if (v == 5) { g->boss = true; g->level = A->lvl1 + 2; sp = (int)sp_total[g->level]; g->maxHp = (10 + (int)(sp * GHOUL_HP_SHARE)) * 8; g->str = (10 + (int)(sp * GHOUL_STR_SHARE)) * 3 / 2; g->def = 10 + (int)(sp * GHOUL_DEF_SHARE) * 2; }
      g->hp = g->maxHp; pause_say(dbSpawn[v]); return true;
    }
    case DB_ITEM: {
      Item it = {0};
      if (v < 4) { int want = v + RAR_NORMAL; for (int k = 0; k < 2000; k++) if (item_roll_drop(&it, P.level + 2, SRC_BOSS, want == RAR_UNIQUE ? 2000 : 600) && it.kind == KIND_GEAR && it.rarity == want) break; it.ident = 1; }
      else if (v == 4) it = item_make_potion(); else if (v == 5) it = item_make_stamina_potion(); else if (v == 6) it = item_make_scroll(SCROLL_SKILLBOOK);
      else if (v == 7) it = item_make_elixir(); else if (v == 8) it = item_make_scroll(SCROLL_WINDS); else it = item_make_scroll(SCROLL_PORTAL);
      int n = (v == 4 || v == 5 || v == 9) ? 4 : 1;
      for (int k = 0; k < n; k++) debug_give(&it);
      char t[48]; if (v < 4) item_title(&it, t, sizeof t); else snprintf(t, sizeof t, "%s", dbItems[v]); pause_say(t); return false;
    }
    case DB_LEVEL: if (v + 1 <= P.level) { pause_say("only up: a new game to go down"); return false; }
      while (P.level < v + 1 && P.level < 99) gain_exp(xp_to_next(P.level) - P.xp);
      pause_say("level set"); return false;
    case DB_GOLD: gold += v == 0 ? 1000 : v == 1 ? 10000 : 100000; return false;
    case DB_POINTS: if (v == 0) P.points += 5; else P.skillPoints += v == 1 ? 1 : 5; pause_say("points given"); return false;
    case DB_ACTS: P.actDone = (uint8_t)((1 << v) - 1); pause_say("the acts done: set"); return false;
    case DB_QUEST: {                                     // on one step: given, slain, rewarded, and round again
      int st = q_state(v), sh = v * 4;
      P.quests &= ~(15ull << sh);
      if (!(st & Q_GIVEN)) q_set(v, Q_GIVEN); else if (!(st & Q_SLAIN)) q_set(v, Q_GIVEN | Q_SLAIN); else if (!(st & Q_REWARDED)) q_set(v, Q_GIVEN | Q_SLAIN | Q_REWARDED);
      return false;
    }
    case DB_KILL: { int n = 0; for (int i = 0; i < ghoulCount; i++) { Actor *g = &ghouls[i]; if (g->state != ST_DEAD && g->state != ST_GONE) { g->hp = 0; actor_set_state(g, ST_DEAD); ghoul_killed(g); n++; } }
      char t[32]; snprintf(t, sizeof t, "%d slain", n); pause_say(t); return false; }
    case DB_HEAL: hero.hp = hero.maxHp; P.stamina = P.maxStamina; pause_say("healed"); return false;
    case DB_WAYPOINTS: for (int i = 0; i < AREA_COUNT; i++) if (areas[i].hasWp || is_town(i)) P.waypoints |= wp_mask(i); pause_say("every waypoint is known"); return false;
    case DB_GOD: S.cheatOn ^= 1 << CH_GOD; return false;
    case DB_ONEHIT: S.cheatOn ^= 1 << CH_ONEHIT; return false;
    case DB_NGPLUS: ng_begin(); return true;
    case DB_ENDING: P.actDone |= 64; endT = 0.01f; return true;
    case DB_RIFT: if (is_safe(areaId) || is_realm(areaId)) { pause_say("not in a town or the Revel"); return false; }
      rift.on = true; rift.area = areaId; rift.x = hero.x + sinf(hero.rot) * 2.0f; rift.z = hero.z + cosf(hero.rot) * 2.0f; rift.t = 1.0f; return true;
  }
  return false;
}
#ifdef AUTOPLAY
// Test driver: press start, then walk to the nearest ghoul and fight it, pick up loot, drink when low.
static void autoplay(float t, joypad_inputs_t *in, joypad_buttons_t *pressed) {
  static const float wp[][2] = {{0, 10}, {-8, 4}, {-9, -6}, {0, -6}, {8, -5}, {9, 6}};
  static int w = 0;
  memset(pressed, 0, sizeof(*pressed));
  in->stick_x = in->stick_y = 0;
#ifdef SHOP_TEST
  // test: by the merchant (1) or the appraiser (2) of the town, with gold and unidentified loot; talk at 3 s (and 7 s);
  // at the merchant's, buy what is under the cursor at 5 s
  { static float pt; static bool put;
    if (gameMode == 1 || gameMode == 4) pt += 1.0f / FPS_LIMIT;
    if (gameMode == 1 && !put) { put = true; gold = 900; Item it; for (int k = 0; k < 8; k++) if (item_roll_drop(&it, 12, SRC_CHAMPION, 400)) bag_add(&it);
      enter_area(SHOP_TEST == 1 ? AREA_I_TRADE : AREA_I_SCRIP, 0, 0, T3D_PI); hero.x = npcs[0].a.x; hero.z = npcs[0].a.z + 1.8f; hero.rot = T3D_PI; }
    if (gameMode == 4 && pt > 5 && pt < 5.05f) { pressed->a = 1; return; }
    if (gameMode == 1 && put && ((pt > 3 && pt < 3.05f) || (pt > 7 && pt < 7.05f))) { pressed->a = 1; return; }
    if (gameMode == 1 && put) return; }
#endif
#ifdef CHEAT_TEST
  // test: God Mode's code on the title screen (from 2 s, a button every 0.2 s), the game from 5 s; in play, the pause
  // menu's Cheats page at frame 90, God Mode switched on at 130
  { static int f; static float tn;
    static const joypad_buttons_t seq[8] = {{.d_up = 1}, {.d_up = 1}, {.d_down = 1}, {.d_down = 1}, {.c_up = 1}, {.c_up = 1}, {.c_down = 1}, {.c_down = 1}};
    if (gameMode == 0 && t < 5.0f) {
      memset(pressed, 0, sizeof(*pressed));
      if (t > 2.0f && t - tn > 0.2f && f < 8) { tn = t; *pressed = seq[f++]; }
      return;
    }
    static int g; if (gameMode == 1 || gameMode == 5) g++;
    if (g == 90 && gameMode == 1) { gameMode = 5; pause_open(); return; }
    if ((g == 100 || g == 105) && gameMode == 5) { pressed->d_down = 1; in->stick_y = -80; return; }
    if ((g == 115 || g == 130) && gameMode == 5) { pressed->a = 1; return; }
    if (gameMode == 5) return; }
#endif
#ifdef QUEST_TEST
  // test (frames of play): the Barrow's foe slain; in the Storm Lantern by Marta: talk at 90 (the choice), take the
  // second at 165; the quest page at 240
  { static int f; static bool put; if (gameMode == 1 || gameMode == 11 || gameMode == 5) f++;
#if QUEST_TEST == 2
    // (2: Sergeant Bram's reforging: the reward at 90, the piece named at 150, reforged at 180)
    if (gameMode == 1 && !put) { put = true; P.quests = (uint64_t)(Q_GIVEN | Q_SLAIN) << (Q_TOWER * 4); Item w = item_make_normal(3); bag_add(&w); hero.x = npcs[2].a.x; hero.z = npcs[2].a.z + 1.2f; npcs[2].wait = 99; return; }
    if ((f == 90 || f == 150 || f == 180) && gameMode == 1) { npcs[2].a.x = hero.x; npcs[2].a.z = hero.z - 1.2f; pressed->a = 1; return; }
    if (put) return;
#elif QUEST_TEST == 3
    // (3: Barnaby's elixir at 90; drunk from the bag is not driven here)
    if (gameMode == 1 && !put) { put = true; P.quests = (uint64_t)(Q_GIVEN | Q_SLAIN) << (Q_FEVER * 4); enter_area(AREA_I_LEECH, 0, 0, T3D_PI); hero.x = npcs[0].a.x; hero.z = npcs[0].a.z + 1.6f; return; }
    if (f == 90 && gameMode == 1) { pressed->a = 1; return; }
    if (put) return;
#endif
    if (gameMode == 1 && !put) { put = true; P.quests = Q_GIVEN | Q_SLAIN | ((Q_GIVEN) << 4); enter_area(AREA_I_INN, 0, 0, T3D_PI); hero.x = npcs[0].a.x; hero.z = npcs[0].a.z + 1.6f; return; }
    if (f == 90 && gameMode == 1) { pressed->a = 1; return; }
    if (f == 150 && gameMode == 11) { pressed->d_down = 1; return; }
    if (f == 165 && gameMode == 11) { pressed->a = 1; return; }
    if (f == 240 && gameMode == 1) { gameMode = 5; pause_open(); return; }
    if (f == 255 && gameMode == 5) { in->stick_y = -80; return; }
    if (f == 276 && gameMode == 5) { pressed->a = 1; return; }
    if (put) return; }
#endif
  if (gameMode == 4 || gameMode == 5) return;                  // the menu test drives the menu itself
#ifdef MERC_VIEW
  static float playT; if (gameMode == 1 || gameMode == 9) playT += 1.0f / FPS_LIMIT;   // (seconds of play)
  if (gameMode == 9 && playT > 7.0f && playT < 7.05f) { pressed->a = 1; return; }   // test: hire the first on the list
  if (gameMode == 9) return;
#endif
#ifdef SLOT_TEST
  // test (seconds of play): the save list at 3, save in slot 1 at 5, back at 7, the load list at 9
  { static float pt; if (gameMode == 1 || gameMode == 8) pt += 1.0f / FPS_LIMIT;
    if (gameMode == 1 && pt > 3.0f && pt < 3.05f) { slots_open(0, 1); return; }
    if (gameMode == 8 && pt > 5.0f && pt < 5.05f) { pressed->a = 1; return; }
    if (gameMode == 8 && pt > 7.0f && pt < 7.05f) { pressed->b = 1; return; }
    if (gameMode == 1 && pt > 9.0f && pt < 9.05f) { slots_open(1, 1); return; }
    if (gameMode == 8) return; }
#endif
#ifdef MAP_VIEW
  if (gameMode == 5 && t > MAP_VIEW) return;               // (the map test: the page stays open)
#endif
  if (gameMode != 1) { if (fmodf(t, 1.0f) < 0.1f && t > 2.0f) pressed->start = 1; return; }   // (0.1: a frame can be two steps long)
#ifdef WARP_TO
  { static bool warped; if (!warped && t > 6.0f) { warped = true; enter_area(WARP_TO, areas[WARP_TO].start[0], areas[WARP_TO].start[1], T3D_PI); weather_roll(WARP_TO);
#ifdef WARP_X
    hero.x = WARP_X; hero.z = WARP_Z;                    // (and stand here)
#endif
#ifdef GOBLIN_TEST
    { Actor *g = &ghouls[ghoulCount - 1]; hero.x = g->x + 1.0f; hero.z = g->z + 1.0f; S.cheatOn |= 1 << CH_ONEHIT; S.cheats |= 1 << CH_ONEHIT; }   // (by the Gildling, one blow)
#endif
    return; } }   // test: go there once in play (the title's memory freed)
#endif
#ifdef MAP_VIEW
  { static bool opened; if (!opened && t > MAP_VIEW) { opened = true; pause_open_map(); gameMode = 5; return; } }   // test: the map page after MAP_VIEW seconds
#endif
#ifdef BOSSDEATH_TEST
  { static int st; static float t0;                         // test: the act's lord appears before the hero and dies at once
    S.cheatOn |= 1 << CH_GOD;
    if (st == 0 && t > 7.5f) { st = 1; t0 = t; debug_do(DB_SPAWN, 5); }
    else if (st == 1 && t > t0 + 1.0f) { st = 2; for (int i = 0; i < ghoulCount; i++) if (ghouls[i].boss) { ghouls[i].hp = 0; actor_set_state(&ghouls[i], ST_DEAD); ghoul_killed(&ghouls[i]); } }
    if (st) return; }
#endif
#ifdef ENDING_TEST
  { static bool done; if (!done && t > 9.0f) { done = true; debug_do(DB_ENDING, 0); } return; }   // test: the end (its cutscene, the credits)
#endif
#ifdef DEBUG_DO
  { static int k; static const int8_t todo[][2] = {{DB_SPAWN, 0}, {DB_SPAWN, 4}, {DB_SPAWN, 5}, {DB_ITEM, 3}, {DB_RIFT, 0}, {DB_GOD, 0}};
    if (k < 6 && t > 9.0f + k * 0.4f) { debug_do(todo[k][0], todo[k][1]); k++; } return; }   // test: the debug page's doings
#endif
#ifdef DEBUG_VIEW
  { static bool opened; if (!opened && t > 9.0f) { opened = true; pause_open_debug(); gameMode = 5; } return; }   // test: the debug page
#endif
#ifdef WALK_TEST
  ghoulCount = 0;
#ifdef STAND_X
  hero.x = STAND_X; hero.z = STAND_Z; return;            // test: stand here
#endif
#ifdef WALK_FROM_X
  { static bool put; if (!put) { put = true; hero.x = WALK_FROM_X; hero.z = WALK_FROM_Z; } }   // test: walk from here
#endif
  in->stick_x = WALK_X; in->stick_y = WALK_Y; return;   // test: walk one way through an empty place
#endif
#ifdef TEST_UNIQUES
  return;                                                    // test: stand still among the uniques
#endif
#ifdef MERC_VIEW
  // test: stand by the mercenary's post (hire him after 4 s)
  { static bool put; if (!put) { put = true; hero.x = mercPost[0] - 1.3f; hero.z = mercPost[1] + 0.6f; hero.rot = 1.2f; gold = 500; } }
  if (playT > 4.0f && playT < 4.05f) pressed->a = 1;
#ifdef WP_VIEW
  if (t > 14.0f && t < 14.05f) { P.waypoints = ~0ull; wp_open(); }   // test: the list with every waypoint
#endif
  return;
#endif
  if (prop_near() >= 0 && fmodf(t, 0.5f) < 0.05f) { pressed->a = 1; return; }   // opens the doors and chests it passes
#ifdef AUTOPLAY_DIRS
  // stick test: right, left, up, down for 2.5 s each (label drawn on screen)
  static const int8_t sticks[4][2] = {{80, 0}, {-80, 0}, {0, 80}, {0, -80}};
  int phase = ((int)(t / 2.5f)) & 3;
  in->stick_x = sticks[phase][0]; in->stick_y = sticks[phase][1];
  return;
#endif
  if (hero.hp < hero.maxHp * 0.35f && fmodf(t, 0.5f) < 0.04f) {
    if (P.belt[beltSel].used) pressed->c_down = 1; else pressed->c_right = 1;
  }
  while (P.points > 0) { spend_point(rand() % STAT_COUNT); sync_hero(); }  // the test hero spends its points at once
#ifdef TEST_SKILL
  // the test hero learns the skill it is told to (and what it needs), then uses it on the ghouls
  for (int guard = 0; P.skillPoints > 0 && guard < 8; guard++) {
    int s = TEST_SKILL; while (skills[s].need >= 0 && !P.skill[skills[s].need]) s = skills[s].need;
    if (!skill_learn(s)) { P.level = 20; P.skillPoints += 2; }       // (the test may skip the levels a skill waits for)
  }
  P.activeSkill = TEST_SKILL; P.stamina = P.maxStamina;
#endif
#ifdef AUTOPLAY_MENU
  static bool menuShown = false;
  if (!menuShown && t > 12.0f) { menuShown = true; pressed->c_up = 1; return; }
#endif
  Actor *best = NULL; float bd = 1e9f;
  for (int i = 0; i < ghoulCount; i++) {
    Actor *g = &ghouls[i];
    if (!alive(g)) continue;
    float d = dist2(g, &hero); if (d < bd) { bd = d; best = g; }
  }
  float tx, tz;
  Drop *loot = NULL;
  for (int i = 0; i < MAX_DROPS; i++) if (drops[i].on && drops[i].t > 0.4f && (drops[i].type == DROP_GOLD || (drops[i].type == DROP_ITEM && !bag_full()) || drops[i].type == DROP_TOME)) loot = &drops[i];
  bool toGate = ghoulCount == 0;
#ifdef AUTOPLAY_TRAVEL
  if (t > 25.0f) toGate = true;                  // from the fields back to the town
#endif
  if (toGate) { const Gate *g = &A->gates[0]; tx = (g->x0 + g->x1) / 2; tz = (g->z0 + g->z1) / 2; }
  else if (best && bd < 3.0f * 3.0f) { tx = best->x; tz = best->z; }
  else if (loot) { tx = loot->x; tz = loot->z; }
  else if (best && bd < 10.0f * 10.0f) { tx = best->x; tz = best->z; }
  else { tx = wp[w][0]; tz = wp[w][1]; float dx = tx - hero.x, dz = tz - hero.z; if (dx * dx + dz * dz < 1.0f) w = (w + 1) % 6; }
  float dx = tx - hero.x, dz = tz - hero.z, d = sqrtf(dx * dx + dz * dz) + 1e-4f;
  static int side = 1;
  dx /= d; dz /= d; d = 1;
  steer(hero.x, hero.z, &dx, &dz, &side);
  if (nearDrop >= 0 && (!best || bd > 2.5f * 2.5f) && fmodf(t, 0.4f) < 0.05f) pressed->a = 1;
#ifdef TEST_SKILL
  if (best && bd < 6.0f * 6.0f && P.skill[TEST_SKILL] && hero.state != ST_ATTACK && fmodf(t, 0.7f) < 0.1f) { hero.rot = atan2f(best->x - hero.x, best->z - hero.z); pressed->z = 1; }
#endif
  if (best && bd < 1.3f * 1.3f) { if (hero.state != ST_ATTACK) pressed->b = 1; }
  else {
    // world direction -> stick (inverse of the camera-relative mapping in hero_update)
    float fwdX = -sinf(CAM_YAW), fwdZ = -cosf(CAM_YAW), rightX = cosf(CAM_YAW), rightZ = -sinf(CAM_YAW);
    float sx = (dx * rightX + dz * rightZ) / d, sy = (dx * fwdX + dz * fwdZ) / d;
    in->stick_x = (int8_t)(sx * 80); in->stick_y = (int8_t)(sy * 80);
  }
}
#endif

// ---------------------------------------------------------------- HUD
// ---------------------------------------------------------------- sound test
// Every finished song of the game, played from the cartridge. Up/down (stick or D-pad) choose,
// A plays, Z stops, L/R jump ten songs, B goes back.
static int stSel = 0, stPlaying = -1;
static float stPlayTime = 0, stRepeat = 0;

static bool soundtest_frame(float dt, joypad_inputs_t in, joypad_buttons_t pressed, joypad_buttons_t held) {
  stRepeat -= dt;
  bool up = held.d_up || in.stick_y > 40, down = held.d_down || in.stick_y < -40;
  int move = 0;
  if ((up || down) && stRepeat <= 0) { move = down ? 1 : -1; stRepeat = 0.14f; }
  if (!up && !down) stRepeat = 0;
  if (pressed.l) move = -10;
  if (pressed.r) move = 10;
  if (move) {
    stSel += move;
    if (abs(move) > 1) stSel = (int)clampf((float)stSel, 0, OST_COUNT - 1);
    else stSel = (stSel + OST_COUNT) % OST_COUNT;
  }
  if (pressed.a || pressed.start) {
    char n[16]; snprintf(n, sizeof n, "ost_%02d", ost_ids[stSel]);
    music_play(n); stPlaying = stSel; stPlayTime = 0;
  }
  if (pressed.z) { music_stop(); stPlaying = -1; }
  if (stPlaying >= 0) stPlayTime += dt;

  rdpq_attach(display_get(), NULL);
  rdpq_clear(RGBA32(9, 9, 14, 255));
  rdpq_set_mode_standard();
  rdpq_mode_combiner(RDPQ_COMBINER_FLAT);
  text_c(FS_GOLD, 24, "S O U N D   T E S T");
  if (stPlaying >= 0) {
    int t = (int)stPlayTime;
    text_c(FS_GREEN, 40, "now playing: %s   %d:%02d", ost_names[stPlaying], t / 60, t % 60);
  } else text_c(FS_GREY, 40, "nothing playing");
  const int rows = 13;
  int top = (int)clampf((float)(stSel - rows / 2), 0, (float)(OST_COUNT - rows));
  for (int r = 0; r < rows && top + r < OST_COUNT; r++) {
    int i = top + r, y = 62 + r * 11;
    int style = i == stSel ? FS_GOLD : i == stPlaying ? FS_GREEN : FS_WHITE;
    text(style, 40, y, "%s %02d  %s", i == stSel ? ">" : " ", i + 1, ost_names[i]);
    if (i == stPlaying) text(FS_GREEN, 276, y, "*");
  }
  hud_bar(40, 214, 240, 3, (float)(stSel + 1) / OST_COUNT, RGBA32(150, 120, 50, 255));
  text_c(FS_GREY, 232, "up/down choose   A play   Z stop   L/R page   B back");
  rdpq_detach_show();
  return pressed.b;
}

#ifdef MEM_TEST
static int memAt[8];
#define MEMAT(k) do { heap_stats_t h_; sys_get_heap_stats(&h_); memAt[k] = h_.used / 1024; } while (0)
#else
#define MEMAT(k) do { } while (0)
#endif
int main(void) {
  debug_init_isviewer();
  debug_init_usblog();
  asset_init_compression(2);
  dfs_init(DFS_DEFAULT_LOCATION);

  display_init(DISPLAY_RES, DEPTH_16_BPP, FB_COUNT, GAMMA_NONE, DISPLAY_FILTER);
  // a steady 30 (a 60 Hz TV shows 30 or 60 evenly; 45 or 50 would judder). Interlaced, swapping on whole field pairs
  // already gives 30: libdragon's limiter on top halves it again (15 shown, 30 made: the pictures queued up, late)
  if (DISPLAY_RES.interlaced != INTERLACE_FULL) display_set_fps_limit(FPS_LIMIT);
  rdpq_init();
  yuv_init(); video_register_codec(&mpeg1_codec);   // (the cutscenes: MPEG-1 videos, tools/cutscene)
  joypad_init();
  audio_init(32000, AUDIO_DEFAULT_LATENCY); // ~160 ms of buffered audio: plenty of slack at 30 FPS
  mixer_init(MUSIC_VOICES + SFX_VOICES + 1);   // (the last: the rain's loop)
#ifndef MUSIC_MIDI
  wav64_init_compression(2);            // ULC: the two game songs (light on the RSP)
  wav64_init_compression(3);            // Opus: the sound test's songs (the 3D game is not running then)
#endif
  mixer_set_vol(MASTER_VOLUME);         // headroom: 24 synth voices plus effects must not clip


  t3d_init((T3DInitParams){});
  hs = (float)display_get_width() / 320.0f;
  MEMAT(0);
  rdpq_font_t *font = hs > 1.5f ? rdpq_font_load("rom:/hud.font64") : rdpq_font_load_builtin(FONT_BUILTIN_DEBUG_MONO);
  hudFont = hs > 1.5f ? FONT_HUD : FONT_BUILTIN_DEBUG_MONO;
  rdpq_font_style(font, FS_WHITE, &(rdpq_fontstyle_t){ .color = RGBA32(235, 230, 220, 255) });
  rdpq_font_style(font, FS_RED,   &(rdpq_fontstyle_t){ .color = RGBA32(255, 70, 60, 255) });
  rdpq_font_style(font, FS_GOLD,  &(rdpq_fontstyle_t){ .color = RGBA32(255, 210, 70, 255) });
  rdpq_font_style(font, FS_GREEN, &(rdpq_fontstyle_t){ .color = RGBA32(110, 240, 110, 255) });
  rdpq_font_style(font, FS_GREY,  &(rdpq_fontstyle_t){ .color = RGBA32(150, 145, 140, 255) });
  rdpq_font_style(font, FS_BLUE,  &(rdpq_fontstyle_t){ .color = RGBA32(120, 150, 255, 255) });
  rdpq_font_style(font, FS_ORANGE, &(rdpq_fontstyle_t){ .color = RGBA32(235, 150, 60, 255) });
  rdpq_font_style(font, FS_YELLOW, &(rdpq_fontstyle_t){ .color = RGBA32(255, 236, 110, 255) });
  rdpq_font_style(font, FS_STAMINA, &(rdpq_fontstyle_t){ .color = RGBA32(96, 190, 84, 255) });   // the Stamina vial's green
  rdpq_text_register_font(hudFont, font);
  rdpq_font_style(font, FS_DYN, &(rdpq_fontstyle_t){ .color = RGBA32(255, 255, 255, 255) });
  rdpq_font_style(font, FS_BLACK, &(rdpq_fontstyle_t){ .color = RGBA32(0, 0, 0, 255) });   // (the subtitles' outline)
  hudFontPtr = font;
  T3DViewport viewport = t3d_viewport_create_buffered(FB_COUNT);

  settings_load();
  hasSave = save_any();
  areas_init();
#ifdef SAVE_TEST
  {                                                     // test: SAVE_TEST=1 saves a level-7 hero with 4321 gold in slot 1 and reads it back; =2 only reads (after a restart)
    bool ok = true; SlotInfo si;
    if (SAVE_TEST == 1) { items_new_player(); P.level = 7; stats_recalc(); ok = save_game(0, 4321); }
    bool rd = save_slot_info(0, &si);
    assertf(0, "SAVE_TEST %d: sram %d, saved %d, read %d, level %d, gold %d, error %d", SAVE_TEST, save_sram_ok(), ok, rd, si.level, si.gold, save_error());
  }
#endif
  sfx_init();
  MEMAT(1);

  // ---- models
  T3DModel *mHero = t3d_model_load("rom:/hero.t3dm");
  T3DModel *mMerc = t3d_model_load("rom:/merc.t3dm");
  T3DModel *mShadow = t3d_model_load("rom:/shadow.t3dm");
  T3DModel *mGold = t3d_model_load("rom:/gold.t3dm");
  T3DModel *mPotion = t3d_model_load("rom:/potion.t3dm");
  MEMAT(2);
  vialFull = sprite_load("rom:/hud_vial_full.sprite"); vialStamina = sprite_load("rom:/hud_vial_stamina.sprite"); vialEmpty = sprite_load("rom:/hud_vial_empty.sprite");

  MEMAT(3);                                              // (no place loaded at the start: the first comes with the new game)

  actor_alloc(&hero);
  rig_init(&hero.rig, mHero, "Walk_Loop", "Jog_Fwd_Loop", "Atk_sword", "Hit_Chest");
  hero_weapon_init(mHero);
  for (int i = 0; i < MAX_GHOULS; i++) {
    actor_alloc(&ghouls[i]);
    ghouls[i].kind = monster_kind(i);
  }
  for (int i = 0; i < MAX_DROPS; i++) drops[i].mat = malloc_uncached(sizeof(T3DMat4FP) * FB_COUNT);
  actor_alloc(&merc);
  rig_init(&merc.rig, mMerc, "Walk_Loop", "Jog_Fwd_Loop", "Atk_sword", "Hit_Chest");
  MEMAT(4);
  // his post: by the town's square, on free ground
  mercPost[0] = areas[AREA_TOWN].start[0] + 2.5f; mercPost[1] = areas[AREA_TOWN].start[1] - 1.5f;   // (the Captain's post)
  areaId = AREA_TOWN; A = &areas[AREA_TOWN];
  for (int k = 0; k < 24 && solid_at(mercPost[0], mercPost[1], 0.4f); k++) { mercPost[0] += 0.5f * ((k & 1) ? 1 : -1) * (k / 2 + 1); }
  captain.x = mercPost[0]; captain.z = mercPost[1]; captain.rot = 0; captain.state = ST_IDLE; captain.hp = 1;

  heavyOut = true;                                       // (the hero's, the archers', the monsters' and the hireling's pictures: on entering
                                                         // the first place, not under the title and the splash)
  heroModel = mHero;
  for (int i = 0; i < MAX_EARROWS; i++) earrows[i].mat = malloc_uncached(sizeof(T3DMat4FP) * FB_COUNT);
  goreMat = malloc_uncached(sizeof(T3DMat4FP) * MAX_GORE * FB_COUNT);
  T3DMat4FP *wpMat = malloc_uncached(sizeof(T3DMat4FP) * FB_COUNT);
  propMat = malloc_uncached(sizeof(T3DMat4FP) * MAX_PROPS * FB_COUNT);
  enum { PM_DOOR, PM_CHEST, PM_CHEST_OPEN, PM_CRATE, PM_BARREL, PM_DEBRIS, PM_KEY, PM_COUNT };
  static const char *const propFiles[PM_COUNT] = {"door", "chest", "chest_open", "crate", "barrel", "debris", "key"};
  rspq_block_t *dplProp[PM_COUNT];
  for (int k = 0; k < PM_COUNT; k++) { char fn[32]; snprintf(fn, sizeof fn, "rom:/%s.t3dm", propFiles[k]); T3DModel *pm = t3d_model_load(fn); rspq_block_begin(); t3d_model_draw(pm); dplProp[k] = rspq_block_end(); }
  rspq_block_t *dplWaypoint; { T3DModel *wm = t3d_model_load("rom:/waypoint.t3dm"); rspq_block_begin(); t3d_model_draw(wm); dplWaypoint = rspq_block_end(); }
  spr_load(&sprTrav, "trav", SPR_TRAV_W, SPR_TRAV_H, SPR_TRAV_ANCHOR_Y, spr_trav_anim, spr_trav_cell);
  {   // the town's waypoint and the traveler: on free ground near where the hero starts
    A = &areas[AREA_TOWN];
    float wx = areas[AREA_TOWN].start[0] - 3.5f, wz = areas[AREA_TOWN].start[1] + 3.0f;
    for (int k = 0; k < 30 && (solid_at(wx, wz, 1.4f)); k++) { wx -= 0.7f; if (k % 6 == 5) { wx += 4.2f; wz += 0.8f; } }
    areas[AREA_TOWN].hasWp = 1; areas[AREA_TOWN].wp[0] = wx; areas[AREA_TOWN].wp[1] = wz;
    traveler.x = areas[AREA_TOWN].start[0] + 4.0f; traveler.z = areas[AREA_TOWN].start[1] + 3.0f;
    for (int k = 0; k < 30 && solid_at(traveler.x, traveler.z, 0.4f); k++) traveler.x += 0.6f;
    traveler.rot = 0; traveler.state = ST_IDLE; traveler.hp = 1;
    townPeople[0][0] = traveler.x; townPeople[0][1] = traveler.z; townPeople[0][2] = mercPost[0]; townPeople[0][3] = mercPost[1];
  }
  rspq_block_t *dplBlood[3];
  for (int k = 0; k < 3; k++) { char fn[24]; snprintf(fn, sizeof fn, "rom:/blood%d.t3dm", k); T3DModel *bm = t3d_model_load(fn); rspq_block_begin(); t3d_model_draw(bm); dplBlood[k] = rspq_block_end(); }
  rspq_block_begin(); t3d_model_draw(mShadow); rspq_block_t *dplShadow = rspq_block_end();
  rspq_block_begin(); t3d_model_draw(mGold); rspq_block_t *dplGold = rspq_block_end();
  rspq_block_begin(); t3d_model_draw(mPotion); rspq_block_t *dplPotion = rspq_block_end();
  // gear on the ground looks like what it is: one model for every weapon family (items_data.h order), then helm, armor,
  // greaves, shield, ring, amulet (light grey, tinted by quality when drawn; tools/build_loot_models.mjs)
  // then a Tome, a scroll, the portal and an arrow
  #define M_TOME (FAMILY_COUNT + 6)
  #define M_SCROLL (FAMILY_COUNT + 7)
  #define M_PORTAL (FAMILY_COUNT + 8)
  #define M_ARROW (FAMILY_COUNT + 9)
  #define M_FXRING (FAMILY_COUNT + 10)
  #define M_FXORB (FAMILY_COUNT + 11)
  #define M_FXBOLT (FAMILY_COUNT + 12)
  #define LOOT_MODELS (FAMILY_COUNT + 13)
  static const char *const lootModels[LOOT_MODELS] = {
    "rom:/loot_dagger.t3dm", "rom:/loot_sword.t3dm", "rom:/loot_axe.t3dm", "rom:/loot_mace.t3dm", "rom:/loot_flail.t3dm",
    "rom:/loot_hammer.t3dm", "rom:/loot_spear.t3dm", "rom:/loot_whip.t3dm", "rom:/loot_bow.t3dm",
    "rom:/loot_helm.t3dm", "rom:/loot_chest.t3dm", "rom:/loot_legs.t3dm", "rom:/loot_shield.t3dm", "rom:/loot_ring.t3dm", "rom:/loot_amulet.t3dm",
    "rom:/loot_tome.t3dm", "rom:/loot_scroll.t3dm", "rom:/loot_portal.t3dm", "rom:/loot_arrow.t3dm",
    "rom:/loot_fx_ring.t3dm", "rom:/loot_fx_orb.t3dm", "rom:/loot_fx_bolt.t3dm"};
  rspq_block_t *dplItem[LOOT_MODELS];
  parts_init(FB_COUNT);
  for (int i = 0; i < MAX_ARROWS; i++) arrows[i].mat = malloc_uncached(sizeof(T3DMat4FP) * FB_COUNT);
  T3DMat4FP *portalMat = malloc_uncached(sizeof(T3DMat4FP) * FB_COUNT);
  riftMat = malloc_uncached(sizeof(T3DMat4FP) * FB_COUNT);
  pileMat = malloc_uncached(sizeof(T3DMat4FP) * 160);
  for (int m = 0; m < LOOT_MODELS; m++) { T3DModel *im = t3d_model_load(lootModels[m]); rspq_block_begin(); t3d_model_draw(im); dplItem[m] = rspq_block_end(); }

  T3DMat4FP *areaMat = malloc_uncached(sizeof(T3DMat4FP));
  MEMAT(5);
  t3d_mat4fp_identity(areaMat);

  new_hero();                                            // (nothing loaded under the title)
  MEMAT(6);
  // nothing is loaded under the title (it covers the screen): the place, its people, the monsters and the hireling come
  // after the new game's cutscene, in memory it has left whole
  areaId = AREA_GRAVEYARD; A = &areas[AREA_GRAVEYARD];
  ghoulCount = 0; mercMode = MERC_ABSENT; weather_set(WX_CLEAR);   // (no rain or thunder under the title: silence until its song)
  music_stop();                                          // (silence through the warning and the studio's splash: the title's song comes with the title)

  uint8_t colAmbient[4] = {46, 50, 74, 0xFF};
  uint8_t colMoon[4] = {120, 130, 175, 0xFF};
  T3DVec3 moonDir = {{-0.45f, 0.8f, 0.4f}};
  t3d_vec3_norm(&moonDir);

  float lastTime = (float)get_ticks_us() / 1e6f;
  float time = 0;
  int fb = 0;
  T3DVec3 camTarget = {{hero.x * U, 0, hero.z * U}};

#ifdef SPLASH_TEST
  gameMode = 10; splash_start();                        // test: straight to the studio's splash
#endif
  for (;;) {
    fb = (fb + 1) % FB_COUNT;
    float now = (float)get_ticks_us() / 1e6f;
    float realDt = clampf(now - lastTime, 0, 0.1f);
    static float fpsShown = 30; if (realDt > 0) fpsShown += (1.0f / realDt - fpsShown) * 0.1f;   // (measured: libdragon's guess is off when interlaced)
    // in whole frames: the TV shows each frame for exactly two fields, so the world must move by exactly one frame's
    // worth each time (the measured time wobbles by a few milliseconds and the camera and walkers judder with it)
    { float q = roundf(realDt * FPS_LIMIT); realDt = (q < 1 ? 1 : q) / FPS_LIMIT; }
    lastTime = now; time += realDt;

    { static bool once; if (!once) { once = true; MEMAT(7); } }
    music_tick();
    mixer_try_play();
    joypad_poll();
    joypad_inputs_t in = joypad_get_inputs(JOYPAD_PORT_1);
    joypad_buttons_t pressed = joypad_get_buttons_pressed(JOYPAD_PORT_1);
#ifdef AUTOPLAY
    autoplay(time, &in, &pressed);
#endif
#ifdef PROFILE
    uint64_t tFrame = get_ticks();
#endif

#ifdef AUTOPLAY_SOUND   // test driver for the sound test screen: open it, play a song, then scroll down
    if (gameMode == 0 && time > 1.0f) { gameMode = 3; stSel = 6; }
    if (gameMode == 3 && time > 3.0f && stPlaying < 0) pressed.a = 1;
    if (gameMode == 3 && time > 9.0f) in.stick_y = -80;
#endif
    static float warnT;
    static bool titleBack;               // the options were opened from the title
    static int titleCur;
    static float creditsT;
    if (gameMode == 1 && loadedArea >= 0) map_reveal();   // (the map: what is round the hero now known)
    if (gameMode == 1 && endT > 0 && fadeDir == 0) {     // the Pale King fallen: the end's cutscene, then the credits
      endT -= realDt;
      if (endT <= 0) { endT = 0; P.flags |= FL_CS_END; cutscene_play("ending"); gameMode = 12; creditsT = 0; music_play("title"); }
    }
    if (gameMode == 12) {                                // the credits: they roll up, A / Start skips
      creditsT += realDt;
      if (creditsT > CREDITS_SECS || (creditsT > 2.0f && (pressed.a || pressed.start))) {
        gameMode = 1; travelTo = (typeof(travelTo)){ AREA_CAMP, areas[AREA_CAMP].start[0], areas[AREA_CAMP].start[1], T3D_PI, false }; fadeDir = 1;
        say("THE END", "New Game+ is open: ask the Traveler");
      }
      in.stick_x = in.stick_y = 0; pressed = (joypad_buttons_t){0};
    }
    if (gameMode == 7) {                                 // the warning: a few seconds, or A / Start
      warnT += realDt;
      if (warnT > 9.0f || (warnT > 1.0f && (pressed.a || pressed.start))) { gameMode = 10; warnT = 0; splash_start(); }
      in.stick_x = in.stick_y = 0; pressed = (joypad_buttons_t){0};
    }
    if (gameMode == 10) {                                // the studio's splash (A / Start skips)
      int ev = splash_update(realDt, pressed.a || pressed.start);
      if (ev & SPLASH_GROWL) sfx_play(SFX_GATK1, 0.8f);
      if (ev & SPLASH_GRAB) sfx_play(SFX_HHURT1, 1.0f);
      if (ev & SPLASH_THUD) sfx_play(SFX_HIT2, 0.6f);
      if (ev & SPLASH_SCREAM) sfx_play(SFX_SCREAM, 1.0f);
      if (ev & SPLASH_DONE) gameMode = 0;
      in.stick_x = in.stick_y = 0; pressed = (joypad_buttons_t){0};
    }
    {   // coming to the title: with its intro after the studio's screen or a game, else (back from its own pages) to the menu
      static int prevMode = -1; static bool played = true;
      if (gameMode == 1) played = true;
      if (gameMode == 0 && prevMode != 0) { title_enter(played || prevMode == 10 || prevMode == -1); played = false; music_play("title"); }
      prevMode = gameMode;
    }
    if (gameMode == 0) {
      hero.x = sinf(time * 0.05f) * 18.0f; hero.z = cosf(time * 0.037f) * 14.0f;   // (the camera follows him: unseen, he drifts)
      if (titleCur == 1 && !hasSave) titleCur = 0;
      float tdt = realDt; int tdy = menu_dy(in, pressed); bool tgo = pressed.a || pressed.start;
#ifdef TITLE_SLOW
      tdt *= TITLE_SLOW;                                 // test: the title in slow motion
#endif
#ifdef TITLE_PRESS
      { static float tt; tt += realDt;                   // test: Start at 8 s, down at 10 and 11 s, then A on OPTIONS at 13 s
        tgo = (tt > 8 && tt - realDt <= 8) || (tt > 13 && tt - realDt <= 13); tdy = (tt > 10 && tt - realDt <= 10) || (tt > 11 && tt - realDt <= 11) ? 1 : 0; }
#endif
      { int b = first_button(pressed), c = b >= 0 ? cheat_feed(b) : -1;
        if (c >= 0) { cheatNote = c; cheatNoteT = 3.0f; sfx_play(SFX_LEVELUP, 0.8f); } }   // (a code entered: unlocked)
      if (cheatNoteT > 0) cheatNoteT -= tdt;
      int r = title_update(tdt, tdy, tgo, pressed.b, hasSave, &titleCur);
      if (r == TITLE_CHIME) sfx_play(SFX_CHIME, 0.9f);
      if (pressed.l) { gameMode = 3; stSel = 0; }
      else if (r == 0) { title_free(); cutscene_play(CS_NEW_GAME); new_game(); gameMode = 1;   /* (Stormreach and all after the cutscene) */ music_play(A->song); areaBanner = 3.0f; fade = 1; fadeDir = -1; }   // (the game comes out of the black)
      else if (r == 1) slots_open(1, 0);
      else if (r == 2) { gameMode = 5; pause_open_options(); titleBack = true; }
      else if (r == 3) { gameMode = 3; stSel = 0; }
      in.stick_x = in.stick_y = 0; pressed = (joypad_buttons_t){0};
    } else if (gameMode == 2) {
      if (hero.stateTime > 2.5f && (pressed.start || pressed.a)) { respawn(); gameMode = 1; } // rise again in the town, keep level and gold
      pressed = (joypad_buttons_t){0};
    }

    if (gameMode == 1 && fadeDir == 0) {
      if (pressed.start) { gameMode = 5; pause_open(); pressed = (joypad_buttons_t){0}; }
      else if (act_in(pressed, ACT_BAG)) { gameMode = 4; menu_open(); pressed = (joypad_buttons_t){0}; }
    }
    if (gameMode == 5) {
      joypad_buttons_t held = joypad_get_buttons_held(JOYPAD_PORT_1);
      int r = pause_input(in, pressed, held, realDt);
#ifndef MUSIC_MIDI
      if (musicOpen) mixer_ch_set_vol(0, S.music / 10.0f, S.music / 10.0f);
#endif
      if (r == PAUSE_RESUME) { gameMode = titleBack ? 0 : 1; titleBack = false; }
      else if (r == PAUSE_SAVE) slots_open(0, 5);
      else if (r == PAUSE_LOAD) slots_open(1, 5);
      else if (r == PAUSE_CHEAT && !titleBack) {
        if (pause_cheat() == CH_WAYFARER) { for (int i = 0; i < AREA_COUNT; i++) if ((areas[i].hasWp || is_town(i)) && (!IS_DEMO || act_of(i) == 0)) P.waypoints |= wp_mask(i); pause_say("every waypoint is known"); }
        else if (pause_cheat() == CH_SCHOLAR) { gain_exp(xp_to_next(P.level) - P.xp); pause_say("a level gained"); }
      }
      else if (r == PAUSE_DEBUG && !titleBack) { int v, row = pause_debug(&v); if (debug_do(row, v)) gameMode = 1; }
      else if (r == PAUSE_QUIT) { new_hero(); npcs_free(); area_drop(); sheets_drop(); areaId = AREA_GRAVEYARD; A = &areas[AREA_GRAVEYARD]; ghoulCount = 0; mercMode = MERC_ABSENT; weather_set(WX_CLEAR); gameMode = 0; music_play("title"); }
      in.stick_x = in.stick_y = 0; pressed = (joypad_buttons_t){0};
    }
    if (gameMode == 6) { wp_input(in, pressed); in.stick_x = in.stick_y = 0; pressed = (joypad_buttons_t){0}; }
    if (gameMode == 8) { slots_input(in, pressed); in.stick_x = in.stick_y = 0; pressed = (joypad_buttons_t){0}; }
    if (gameMode == 9) { hire_input(in, pressed); in.stick_x = in.stick_y = 0; pressed = (joypad_buttons_t){0}; }
    if (gameMode == 11) { choice_input(in, pressed); in.stick_x = in.stick_y = 0; pressed = (joypad_buttons_t){0}; }
    bool menuOpen = gameMode == 4 || gameMode == 5 || gameMode == 6 || gameMode == 8 || gameMode == 9 || gameMode == 11;
    if (gameMode == 4) {
      joypad_buttons_t held = joypad_get_buttons_held(JOYPAD_PORT_1);
#ifdef AUTOPLAY_MENU
      static float menuTime = 0; menuTime += realDt;            // the test looks at both pages, then closes
      // inventory: the first bag cell after 1.5 s (its tooltip); the character page from 10 s; closed at 20 s
      if (menuTime > 20.0f) { pressed.b = 1; menuTime = 0; }
      else if ((int)(menuTime * 10) == 100 || (int)(menuTime * 10) == 170) pressed.r = 1;   // to CHARACTER, then SKILLS
      else if ((int)(menuTime * 10) == 15) in.stick_x = 80;
#endif
      menuGold = gold;
      int r = menu_input(in, pressed, held, realDt);
      gold = menuGold;
      if (r == MENU_DROP) drop_item(&menu_item, hero.x + sinf(hero.rot) * 0.8f, hero.z + cosf(hero.rot) * 0.8f);
      if (r == MENU_USE && !use_consumable(&menu_item)) bag_add(&menu_item);   // not used (full life, already in town): back in the bag
      if (r == MENU_USE && menu_item.kind == KIND_SCROLL) r = MENU_CLOSE;     // a portal opened: back to the game to walk in
      sync_hero();
      if (r == MENU_CLOSE) { gameMode = 1; icons_release(); }
      in.stick_x = in.stick_y = 0; pressed = (joypad_buttons_t){0};
    }

    if (gameMode == 3) {   // sound test: no 3D at all
      joypad_buttons_t held = joypad_get_buttons_held(JOYPAD_PORT_1);
      if (soundtest_frame(realDt, in, pressed, held)) { stPlaying = -1; gameMode = 0; music_play("title"); }
      continue;
    }

    if (fadeDir != 0) {
      in.stick_x = in.stick_y = 0; pressed = (joypad_buttons_t){0};
      fade += fadeDir * realDt * 4.0f;
      if (fadeDir > 0 && fade >= 1.0f) {
        fade = 1.0f; fadeDir = -1;
        enter_area(travelTo.area, travelTo.x, travelTo.z, travelTo.rot);
        if (travelTo.closePortal) portal.on = false;      // back through the portal: it closes
      } else if (fadeDir < 0 && fade <= 0.0f) { fade = 0; fadeDir = 0; }
    }
    if (areaBanner > 0) areaBanner -= realDt;
    if (levelFlash > 0) levelFlash -= realDt;

    // hit-stop: the world pauses for a few frames when a blow lands
    float dt = menuOpen ? 0 : realDt;
    if (hitstop > 0 && !menuOpen) { hitstop -= realDt; dt = 0; }

    hero_update(dt, in, pressed);
    arrows_update(dt);
    meteor_update(dt);
    portal_update(dt);
    parts_update(dt);
    gearFrame++;
    if (P.equip[SLOT_WEAPON].used) gear_need(icon_id(&P.equip[SLOT_WEAPON]));
    for (int i = 0; i < MAX_DROPS; i++) {
      Drop *d = &drops[i];
      if (!d->on || d->type != DROP_ITEM || d->item.kind != KIND_GEAR) continue;
      gear_need(icon_id(&d->item));
      if (d->item.rarity >= RAR_MAGIC && frand() < 0.12f) {
        static const color_t glint[RAR_COUNT] = {{0}, {0}, {120, 150, 255, 255}, {255, 230, 110, 255}, {255, 150, 60, 255}};
        color_t c = glint[d->item.rarity];
        parts_emit(d->x + (frand() - 0.5f) * 0.6f, 0.1f + frand() * 0.2f, d->z + (frand() - 0.5f) * 0.6f, 0, 0.5f + frand() * 0.4f, 0, 0.8f, 0, 0.2f, 0.05f, c, RGBA32(c.r / 3, c.g / 3, c.b / 3, 0), 0);
      }
    }
#ifdef FX_SHOWCASE
    {   // test: every effect in turn around the hero, one a second (frost ring, fire burst, lightning, healing, cry)
      static float fxT = 0; fxT += realDt;
      if (fxT > 1.0f) {
        fxT = 0; static int fxK = 0; fxK = (fxK + 1) % 5;
        if (fxK == 0) { fx_add(FX_RING, hero.x, hero.z, 0.3f, 4.2f, 0.4f, C_FROST, 0); fx_add(FX_RING, hero.x, hero.z, 0.3f, 2.9f, 0.4f, C_FROST, 0.08f); }
        if (fxK == 1) burst_at(hero.x + 2.0f, hero.z, 2.0f, 0, false, C_FIRE);
        if (fxK == 2) { fx_bolt(hero.x, hero.z, hero.x + 2.5f, hero.z - 1.5f, C_LIGHT); fx_bolt(hero.x + 2.5f, hero.z - 1.5f, hero.x + 1.0f, hero.z - 3.5f, C_LIGHT); }
        if (fxK == 3) { healLeft = 1.0f; healRate = 0; }
        if (fxK == 4) { fx_add(FX_RING, hero.x, hero.z, 0.3f, 3.5f, 0.5f, C_GOLD, 0); cryLeft = 0.8f; }
      }
      if (healLeft > 0) { healLeft -= realDt; float a = frand() * 6.28f; parts_emit(hero.x + cosf(a) * 0.5f, 0.2f + frand() * 0.6f, hero.z + sinf(a) * 0.5f, 0, 0.9f + frand() * 0.6f, 0, 0.9f, 0, 0.32f, 0.12f, RGBA32(150, 255, 160, 230), RGBA32(40, 160, 60, 0), 0); }
    }
#endif
    // embers over the fires near the hero, and the portal's swirl
    for (int i = 0; i < A->nLights; i++) {
      const float *l = A->lights[i];
      float dx = l[0] - hero.x, dz = l[2] - hero.z;
      if (dx * dx + dz * dz < 9 * 9 && frand() < 0.2f)            // (near ones only: the dungeons have many)
        parts_emit(l[0] + (frand() - 0.5f) * 0.25f, l[1] - 0.2f, l[2] + (frand() - 0.5f) * 0.25f, (frand() - 0.5f) * 0.3f, 0.9f + frand() * 0.8f, (frand() - 0.5f) * 0.3f, 0.9f, 0, 0.14f, 0.04f, RGBA32(255, 200, 90, 255), RGBA32(200, 60, 20, 0), -0.3f);
    }
    if (portal.on && (areaId == portal.area || areaId == PORTAL_TOWN) && dt > 0) {
      float px = areaId == portal.area ? portal.x : TOWN_PORTAL_X, pz = areaId == portal.area ? portal.z : TOWN_PORTAL_Z;
      for (int k = 0; k < 2; k++) {
        float a = time * 3 + k * 3.14f + frand() * 0.5f;
        parts_emit(px + cosf(a) * 0.55f * cosf(CAM_YAW), 1.05f + sinf(a) * 0.95f, pz - cosf(a) * 0.55f * sinf(CAM_YAW), 0, 0.2f, 0, 0.5f, 0, 0.3f, 0.1f, RGBA32(150, 200, 255, 230), RGBA32(40, 80, 255, 0), 0);
      }
    }
    if (pendingIdentify >= 0) { gameMode = 4; menu_open_identify(pendingIdentify); pendingIdentify = -1; }
    if (gameMode == 1) {
      rift_update(dt);
      boss_death_update(dt);
      for (int i = 0; i < A->nPiles && i < 160; i++) if (pileOn[i]) {
        float dx = A->piles[i][0] - hero.x, dz = A->piles[i][1] - hero.z;
        if (dx * dx + dz * dz < 0.7f * 0.7f) { int n = 1 + rand() % 20; pileOn[i] = 0; gold += n; sfx_play(SFX_COIN, 0.4f); char b[12]; snprintf(b, sizeof b, "+%d", n); float_add(hero.x, 1.9f, hero.z, FS_GOLD, b); }
      }
    }
    {   // ghouls far from the hero (12 m and more) think and animate every other frame, with twice the time
      static int parity; parity ^= 1; animParity = parity;
      for (int i = 0; i < ghoulCount; i++) {
        Actor *g = &ghouls[i];
        float gdt = gameMode == 0 ? 0 : dt, dx = g->x - hero.x, dz = g->z - hero.z;
        if (dx * dx + dz * dz > 12 * 12 && alive(g)) { if ((i & 1) == parity) ghoul_update(g, gdt * 2); }
        else ghoul_update(g, gdt);
      }
    }
#ifdef TOUR
    // test: every place of the game in turn, 8 seconds each
    { static float tourT; tourT += dt; if (gameMode == 1 && tourT > 8.0f) { tourT = 0; int n = (areaId + 1) % AREA_COUNT; enter_area(n, areas[n].start[0], areas[n].start[1], T3D_PI); } }
#endif
    if (gameMode == 1) { merc_update(dt); weather_update(dt, hero.x, hero.z); earrows_update(dt); wp_update(); }
    if (sayT > 0) sayT -= realDt;
    if (appraiseT > 0) appraiseT -= realDt;
    if (imbueT > 0) imbueT -= realDt;
    if (gameMode == 1) npcs_update(dt);
    if (gameMode == 1) title_free();
    if (is_town(areaId)) {                                  // the traveler idles, turned to the hero when he comes
      sprite_tick(&traveler, dt, 0); sprite_tick(&captain, dt, 0);
      float dx = hero.x - traveler.x, dz = hero.z - traveler.z;
      if (dx * dx + dz * dz < 25) traveler.rot += wrap_angle(atan2f(dx, dz) - traveler.rot) * clampf(dt * 3, 0, 1);
      dx = hero.x - captain.x; dz = hero.z - captain.z;
      if (dx * dx + dz * dz < 25) captain.rot += wrap_angle(atan2f(dx, dz) - captain.rot) * clampf(dt * 3, 0, 1);
    }
    hero_spr_look();                                    // (a change of body armor: his pictures follow)
    separate();
    for (int i = 0; i < MAX_DROPS; i++) if (drops[i].on) { drops[i].t += dt; if (drops[i].t > 60.0f) drops[i].on = false; }
    for (int i = 0; i < MAX_FLOATS; i++) if (floats[i].on) { floats[i].t += realDt; floats[i].y += realDt * 0.9f; if (floats[i].t > 0.9f) floats[i].on = false; }
#ifdef PROFILE
    uint64_t tUpd = get_ticks();
#endif

    // ---- camera: follows the hero smoothly from a fixed angle, with a little shake on impacts
    T3DVec3 want = {{hero.x * U, 0.8f * U, hero.z * U}};
    if (camSnap) { camTarget = want; camSnap = false; }
    else t3d_vec3_lerp(&camTarget, &camTarget, &want, clampf(realDt * 6.0f, 0, 1));
    shake = fmaxf(0, shake - realDt * 0.6f);
    T3DVec3 target = {{camTarget.v[0] + (frand() - 0.5f) * shake * U * 2, camTarget.v[1] + (frand() - 0.5f) * shake * U * 2, camTarget.v[2]}};
    float cd = CAM_DIST * U;
    T3DVec3 camPos = {{
      target.v[0] + sinf(CAM_YAW) * cosf(CAM_PITCH) * cd,
      target.v[1] + sinf(CAM_PITCH) * cd,
      target.v[2] + cosf(CAM_YAW) * cosf(CAM_PITCH) * cd,
    }};
    t3d_viewport_set_perspective(&viewport, T3D_DEG_TO_RAD(44.0f), 4.0f / 3.0f, 0.5f * U, 34.0f * U);
    t3d_viewport_look_at(&viewport, &camPos, &target, &(T3DVec3){{0, 1, 0}});

    actor_matrix(&hero, fb, 0);
    if (mercMode != MERC_ABSENT) actor_matrix(&merc, fb, merc.state == ST_GONE ? clampf(merc.stateTime * 0.4f, 0, 2.0f) : 0);
    for (int i = 0; i < ghoulCount; i++) {
      Actor *g = &ghouls[i];
      float sink = g->state == ST_GONE ? clampf(g->stateTime * 0.4f, 0, 2.0f) : 0; // the dead sink into the earth
      actor_matrix(g, fb, sink);
    }
    for (int i = 0; i < MAX_DROPS; i++) {
      Drop *d = &drops[i];
      if (!d->on) continue;
      // pops out of the body, then bobs and turns slowly
      float pop = d->t < 0.35f ? sinf(d->t / 0.35f * T3D_PI) * 0.6f : 0;
      float y = pop + 0.05f + 0.04f * sinf(time * 3.0f + i);
      float s = d->type == DROP_POTION ? 1.3f : d->type == DROP_ITEM ? 1.0f : 1.5f;
      bool still = d->type == DROP_ITEM || d->type == DROP_TOME;
      float spin = still ? i * 1.3f : time * 1.6f + i;
      if (still) y = pop + 0.02f;
      t3d_mat4fp_from_srt_euler(&d->mat[fb], (float[3]){s, s, s}, (float[3]){0, spin, 0}, (float[3]){d->x * U, y * U, d->z * U});
    }

    if (A->hasWp) t3d_mat4fp_from_srt_euler(&wpMat[fb], (float[3]){1, 1, 1}, (float[3]){0, 0, 0}, (float[3]){A->wp[0] * U, 0, A->wp[1] * U});
    for (int i = 0; i < MAX_EARROWS; i++) if (earrows[i].on)
      t3d_mat4fp_from_srt_euler(&earrows[i].mat[fb], (float[3]){1, 1, 1}, (float[3]){0, atan2f(earrows[i].dz, earrows[i].dx), 0}, (float[3]){earrows[i].x * U, 1.2f * U, earrows[i].z * U});
    for (int i = 0; i < MAX_ARROWS; i++) if (arrows[i].on)
      t3d_mat4fp_from_srt_euler(&arrows[i].mat[fb], (float[3]){1, 1, 1}, (float[3]){0, atan2f(arrows[i].dz, arrows[i].dx), 0}, (float[3]){arrows[i].x * U, 1.1f * U, arrows[i].z * U});
    for (int i = 0; i < MAX_ARROWS; i++) if (arrows[i].on && (arrows[i].kind == 2 || arrows[i].kind == 3))   // bolts of fire are orbs
      t3d_mat4fp_from_srt_euler(&arrows[i].mat[fb], (float[3]){1.2f, 1.2f, 1.2f}, (float[3]){0, time * 6.0f, 0}, (float[3]){arrows[i].x * U, 1.1f * U, arrows[i].z * U});
    bool way5 = act5_way(), riftHere = (rift.on && areaId == rift.area) || is_realm(areaId) || way5;
    if (riftHere) {
      float rx = way5 ? A->boss[0] : is_realm(areaId) ? A->start[0] : rift.x, rz = way5 ? A->boss[1] - 1.2f : is_realm(areaId) ? A->start[1] - 2.0f : rift.z, grow = is_realm(areaId) ? 1.0f : clampf(rift.t * 2.0f, 0.05f, 1.0f) * (way5 ? 1.25f : 1.0f);
      t3d_mat4fp_from_srt_euler(&riftMat[fb], (float[3]){grow, grow, grow}, (float[3]){0, -CAM_YAW, 0}, (float[3]){rx * U, 0, rz * U});
    }
    bool portalHere = portal.on && (areaId == portal.area || areaId == PORTAL_TOWN);
    if (portalHere) {
      float px = areaId == portal.area ? portal.x : TOWN_PORTAL_X, pz = areaId == portal.area ? portal.z : TOWN_PORTAL_Z;
      float grow = clampf(portal.t * 2.0f, 0.05f, 1.0f);
      t3d_mat4fp_from_srt_euler(&portalMat[fb], (float[3]){grow, grow, grow}, (float[3]){0, -CAM_YAW, 0}, (float[3]){px * U, 0, pz * U});
    }

    // ---- draw 3D
    mixer_try_play(); // feed the audio again: display_get() may wait for the 30 FPS limiter
    rdpq_attach(display_get(), display_get_zbuf());
    mixer_try_play();
    t3d_frame_start();
    t3d_viewport_attach(&viewport);

    rdpq_mode_antialias(AA_MODE);
    rdpq_mode_fog(RDPQ_FOG_STANDARD);
    rdpq_set_fog_color(fogCol);
    t3d_screen_clear_color(fogCol);
    t3d_screen_clear_depth();
    t3d_fog_set_range(fogNear * U, fogFar * U);
    t3d_fog_set_enabled(true);
    if (gameMode == 0 || gameMode == 7 || gameMode == 10 || gameMode == 12 || loadedArea < 0) goto title_2d;   // (and while no place is loaded: the title's own pages)   // (the title, the warning and the splash cover the screen: no world under them)

    // area, culled per chunk. Its lighting is baked into the vertex colours (tools/build_area.mjs),
    // so it is drawn with a white ambient and no lights: much cheaper on the RSP.
    t3d_light_set_ambient((uint8_t[]){0xFF, 0xFF, 0xFF, 0xFF});
    t3d_light_set_count(0);
    rdpq_set_prim_color(RGBA32(255, 255, 255, 255));
    STAGE(0);                                            // the area
    t3d_matrix_push(areaMat);
    {
      T3DFrustum frustum = viewport.viewFrustum;
      T3DModelState state = t3d_model_state_create();
      static const T3DObject *vis[512];
      int nv = 0;
      T3DModelIter iter = t3d_model_iter_create(A->model, T3D_CHUNK_TYPE_OBJECT);
      while (t3d_model_iter_next(&iter))
      {
        // only what the hero could see: in the view, and nearer the camera than the end of the fog
        const int16_t *mn = iter.object->aabbMin, *mx = iter.object->aabbMax;
        float qx = clampf(camPos.v[0], mn[0], mx[0]) - camPos.v[0], qy = clampf(camPos.v[1], mn[1], mx[1]) - camPos.v[1], qz = clampf(camPos.v[2], mn[2], mx[2]) - camPos.v[2];
#ifndef NO_CULL
        if (qx * qx + qy * qy + qz * qz > ((fogFar + 1.5f) * U) * ((fogFar + 1.5f) * U)) continue;
#endif   // (past the fog: nothing to see)
#ifdef NO_CULL
        if (nv < 512) vis[nv++] = iter.object;
#else
        if (nv < 512 && t3d_frustum_vs_aabb_s16(&frustum, mn, mx)) vis[nv++] = iter.object;
#endif
      }
      // the ground first, with no depth test or write: it lies under everything, and skipping the depth buffer for the
      // largest surface of the screen saves much of the RDP's time. Then the rest, by material (each texture loaded once).
      // (RAM addresses all have bit 31 set (KSEG0): the ground flag goes above the address's low 24 bits, or the ground
      // would sort among the rest and, drawn without depth, paint over trees, torches and the like)
      #define SORT_KEY(o) ((((uintptr_t)(o)->material) & 0x00FFFFFF) | (is_ground((o)->material) ? 0 : ((uintptr_t)1 << 24)))
      for (int i = 1; i < nv; i++) {                    // (insertion sort: few distinct materials)
        const T3DObject *o = vis[i]; int j = i - 1;
        while (j >= 0 && SORT_KEY(vis[j]) > SORT_KEY(o)) { vis[j + 1] = vis[j]; j--; }
        vis[j + 1] = o;
      }
      for (int i = 0; i < nv; i++) {
        if (i == 0 || vis[i]->material != vis[i - 1]->material) {
          t3d_model_draw_material(vis[i]->material, &state);
          bool ground = is_ground(vis[i]->material);
          rdpq_mode_zbuf(!ground, !ground);
        }
        rspq_block_run(vis[i]->userBlock);
      }
      rdpq_mode_zbuf(true, true);
    }
    t3d_matrix_pop(1);
    if (A->hasWp) {                                      // the waypoint's dais, its heart brighter once found
      uint8_t k = (P.waypoints & wp_mask(areaId)) ? (uint8_t)(225 + 30 * sinf(time * 3)) : 110;
      rdpq_set_prim_color(RGBA32(k, k, 255, 255));
      t3d_matrix_push(&wpMat[fb]); rspq_block_run(dplWaypoint); t3d_matrix_pop(1);
      rdpq_set_prim_color(RGBA32(255, 255, 255, 255));
    }

    // characters and loot are lit live: ambient, moonlight and the nearest braziers, flickering
    {
      float b = bolt_light();
      if (A->dark) { colAmbient[0] = 70; colAmbient[1] = 62; colAmbient[2] = 58; colMoon[0] = colMoon[1] = colMoon[2] = 0; }
      else if (act_of(areaId) == 1) { colAmbient[0] = 74; colAmbient[1] = 58; colAmbient[2] = 54; colMoon[0] = 175; colMoon[1] = 140; colMoon[2] = 108; }   // (the desert's dusk)
      else if (act_of(areaId) == 6) { colAmbient[0] = 66; colAmbient[1] = 62; colAmbient[2] = 80; colMoon[0] = 176; colMoon[1] = 168; colMoon[2] = 200; }   // (the pale light beyond the gate)
      else if (act_of(areaId) == 4) { colAmbient[0] = 70; colAmbient[1] = 58; colAmbient[2] = 58; colMoon[0] = 170; colMoon[1] = 126; colMoon[2] = 104; }   // (the fire's glow)
      else if (act_of(areaId) == 5) { colAmbient[0] = 56; colAmbient[1] = 70; colAmbient[2] = 88; colMoon[0] = 130; colMoon[1] = 160; colMoon[2] = 192; }   // (the sea's night)
      else if (act_of(areaId) == 3) { colAmbient[0] = 70; colAmbient[1] = 80; colAmbient[2] = 104; colMoon[0] = 150; colMoon[1] = 168; colMoon[2] = 205; }   // (moon on snow)
      else if (act_of(areaId) == ACT_REVEL) { colAmbient[0] = 200; colAmbient[1] = 195; colAmbient[2] = 205; colMoon[0] = 150; colMoon[1] = 140; colMoon[2] = 120; }   // (the Revel's sun)
      else if (act_of(areaId) == 2) { colAmbient[0] = 48; colAmbient[1] = 60; colAmbient[2] = 50; colMoon[0] = 100; colMoon[1] = 128; colMoon[2] = 108; }   // (the swamp's green night)
      else { colAmbient[0] = 46; colAmbient[1] = 50; colAmbient[2] = 74; colMoon[0] = 120; colMoon[1] = 130; colMoon[2] = 175; }
      uint8_t amb[4] = {colAmbient[0] + (uint8_t)((200 - colAmbient[0]) * b), colAmbient[1] + (uint8_t)((205 - colAmbient[1]) * b), colAmbient[2] + (uint8_t)((230 - colAmbient[2]) * b), 0xFF};
      t3d_light_set_ambient(amb);
    }
    t3d_light_set_directional(0, colMoon, &moonDir);
    static int order[64]; static float dist[64];        // (the big fields have many fires)
    for (int i = 0; i < A->nLights; i++) {
      float dx = A->lights[i][0] - hero.x, dz = A->lights[i][2] - hero.z;
      dist[i] = dx * dx + dz * dz; order[i] = i;
    }
    for (int i = 0; i < A->nLights; i++) for (int j = i + 1; j < A->nLights; j++)
      if (dist[order[j]] < dist[order[i]]) { int t = order[i]; order[i] = order[j]; order[j] = t; }
    int nl = A->nLights < POINT_LIGHTS ? A->nLights : POINT_LIGHTS;
    for (int i = 0; i < nl; i++) {
      const float *l = A->lights[order[i]];
      float fl = 0.85f + 0.15f * sinf(time * 13.0f + order[i] * 2.1f) * sinf(time * 7.3f + order[i]);
      uint8_t c[4] = {255, (uint8_t)(150 * fl), (uint8_t)(60 * fl), 0xFF};
      t3d_light_set_point(1 + i, c, &(T3DVec3){{l[0] * U, l[1] * U, l[2] * U}}, 6.5f * U * fl, false);
    }
    t3d_light_set_count(1 + nl);

    T3DFrustum charFrustum = viewport.viewFrustum;
    #define ON_SCREEN(px, pz) t3d_frustum_vs_sphere(&charFrustum, &(T3DVec3){{(px) * U, 0.9f * U, (pz) * U}}, 1.1f * U)

    // loot
    rdpq_set_prim_color(RGBA32(255, 255, 255, 255));
    for (int i = 0; i < MAX_DROPS; i++) {
      Drop *d = &drops[i];
      if (!d->on || !ON_SCREEN(d->x, d->z)) continue;
      t3d_matrix_push(&d->mat[fb]);
      if (d->type == DROP_ITEM && d->item.kind == KIND_KEY) rspq_block_run(dplProp[PM_KEY]);
      else if (d->type == DROP_ITEM && d->item.kind == KIND_POTION) rspq_block_run(dplPotion);
      else if (d->type == DROP_ITEM && d->item.kind == KIND_SCROLL) {
        rdpq_set_prim_color(RGBA32(235, 220, 180, 255));
        rspq_block_run(dplItem[M_SCROLL]);
        rdpq_set_prim_color(RGBA32(255, 255, 255, 255));
      } else if (d->type == DROP_ITEM) {
        rdpq_set_prim_color(d->item.rarity == RAR_POOR ? RGBA32(170, 165, 160, 255) : RGBA32(255, 255, 255, 255));
        gear_draw(icon_id(&d->item));
        rdpq_set_prim_color(RGBA32(255, 255, 255, 255));
      } else if (d->type == DROP_TOME) {
        rdpq_set_prim_color(RGBA32(255, 210, 110, 255));
        rspq_block_run(dplItem[M_TOME]);
        rdpq_set_prim_color(RGBA32(255, 255, 255, 255));
      } else rspq_block_run(d->type == DROP_GOLD ? dplGold : dplPotion);
      t3d_matrix_pop(1);
    }
    for (int i = 0; i < MAX_ARROWS; i++) if (arrows[i].on && arrows[i].kind != 2 && arrows[i].kind != 3) {
      bool orb = false;
      rdpq_set_prim_color(orb || arrows[i].kind == 1 ? C_FIRE : arrows[i].kind == 4 ? C_GOLD : RGBA32(255, 255, 255, 255));
      t3d_matrix_push(&arrows[i].mat[fb]); rspq_block_run(dplItem[orb ? M_FXORB : M_ARROW]); t3d_matrix_pop(1);
    }
    rdpq_set_prim_color(RGBA32(200, 190, 170, 255));
    for (int i = 0; i < MAX_EARROWS; i++) if (earrows[i].on) {
      rdpq_set_prim_color(earrows[i].magic ? RGBA32(190, 110, 255, 255) : RGBA32(200, 190, 170, 255));
      t3d_matrix_push(&earrows[i].mat[fb]); rspq_block_run(dplItem[earrows[i].magic ? M_FXORB : M_ARROW]); t3d_matrix_pop(1);
    }
    // doors, chests, crates and barrels (a broken crate or barrel: its pieces)
    rdpq_set_prim_color(RGBA32(255, 255, 255, 255));
    for (int i = 0; i < nProps; i++) {
      Prop *p = &props[i];
      if (!ON_SCREEN(p->x, p->z)) continue;
      int m = p->type == PROP_DOOR ? PM_DOOR : p->type == PROP_CRATE || p->type == PROP_BARREL ? (p->open ? PM_DEBRIS : p->type == PROP_CRATE ? PM_CRATE : PM_BARREL) : (p->open ? PM_CHEST_OPEN : PM_CHEST);
      if (p->type == PROP_CHEST_LOCKED && !p->open) rdpq_set_prim_color(RGBA32(255, 225, 170, 255));   // (locked ones: a richer chest)
      t3d_matrix_push(&propMat[i * FB_COUNT + fb]); rspq_block_run(dplProp[m]); t3d_matrix_pop(1);
      rdpq_set_prim_color(RGBA32(255, 255, 255, 255));
    }
    // blood on the ground (unlit like it, just above it)
    if (S.gore) for (int i = 0; i < MAX_GORE; i++) if (gore[i].on && ON_SCREEN(gore[i].x, gore[i].z)) {
      t3d_matrix_push(&goreMat[i * FB_COUNT + fb]); rspq_block_run(dplBlood[gore[i].kind]); t3d_matrix_pop(1);
    }
    rdpq_set_prim_color(RGBA32(255, 255, 255, 255));
    if (riftHere) {                                      // the rift: a golden glow that pulses
      uint8_t g = (uint8_t)(190 + 50 * sinf(time * 5.0f));
      rdpq_set_prim_color(way5 ? RGBA32(g, 230, 255, 255) : RGBA32(255, g, 80, 255));   // (the way to Act V: white and blue)
      t3d_matrix_push(&riftMat[fb]); rspq_block_run(dplItem[M_PORTAL]); t3d_matrix_pop(1);
      rdpq_set_prim_color(RGBA32(255, 255, 255, 255));
    }
#ifndef NO_PILES
    for (int i = 0; i < A->nPiles && i < 160; i++) if (pileOn[i] && ON_SCREEN(A->piles[i][0], A->piles[i][1])) {   // the Revel's gold stacks
      t3d_matrix_push(&pileMat[i]); rspq_block_run(dplGold); t3d_matrix_pop(1);
    }
#endif
    if (portalHere) {                                    // a blue glow that pulses
      uint8_t g = (uint8_t)(170 + 60 * sinf(time * 5.0f));
      rdpq_set_prim_color(RGBA32(90, g, 255, 255));
      t3d_matrix_push(&portalMat[fb]); rspq_block_run(dplItem[M_PORTAL]); t3d_matrix_pop(1);
      rdpq_set_prim_color(RGBA32(255, 255, 255, 255));
    }

    // characters (skipped when outside the view); flash red when struck
    STAGE(1);                                            // loot, arrows (from the area's end) then the hero
#ifdef HERO_NOPOINT
    t3d_light_set_count(1);
#endif
    t3d_light_set_count(1 + nl);
    STAGE(3);                                            // shadows
    // blob shadows (blended, drawn last)
    rdpq_set_prim_color(RGBA32(0, 0, 0, 110));
    if (gameMode != 0 && gameMode != 7) { t3d_matrix_push(&hero.shadowMat[fb]); rspq_block_run(dplShadow); t3d_matrix_pop(1); }
    if (mercMode != MERC_ABSENT && merc.state != ST_GONE) { t3d_matrix_push(&merc.shadowMat[fb]); rspq_block_run(dplShadow); t3d_matrix_pop(1); }
    for (int i = 0; i < ghoulCount; i++) {
      if (ghouls[i].state == ST_GONE || !ON_SCREEN(ghouls[i].x, ghouls[i].z)) continue;
      t3d_matrix_push(&ghouls[i].shadowMat[fb]); rspq_block_run(dplShadow); t3d_matrix_pop(1);
    }

    // the spearman's aura on the ground, under him and (fainter) under the hero while he is near
    if (aura(P.mercSkills & 3) && ON_SCREEN(merc.x, merc.z)) {
      int k = P.mercSkills & 3;
      aura_need(k);
      rdpq_sync_pipe();
      rdpq_set_mode_standard();
      rdpq_mode_filter(FILTER_BILINEAR);
      rdpq_mode_zbuf(true, false);
      rdpq_mode_blender(RDPQ_BLENDER_MULTIPLY);
      rdpq_mode_combiner(RDPQ_COMBINER1((ENV, PRIM, TEX0, PRIM), (TEX0, 0, PRIM, 0)));
      aura_draw(&viewport, &camPos, k, merc.x, merc.z, 1.0f, 0.95f, time);
      if (aura_on_hero(k) && k != MA_BLIGHT) aura_draw(&viewport, &camPos, k, hero.x, hero.z, 0.55f, 0.6f, time + 0.4f);
      rdpq_mode_zoverride(false, 0, 0);
    } else if (P.mercClass != 1) aura_need(-1);

    // the characters: pictures standing in the 3D, nearest last
    STAGE(2);
    rdpq_sync_pipe();
    rdpq_set_mode_standard();
    // filtered (the pictures are drawn at twice their size at 640x480: smooth, not blocky), cut where the filtered
    // edge is at least half there
    rdpq_mode_filter(FILTER_BILINEAR);
    rdpq_mode_alphacompare(128);
    rdpq_mode_zbuf(true, true);
    rdpq_mode_combiner(RDPQ_COMBINER1((TEX0, 0, PRIM, ENV), (0, 0, 0, TEX0)));
    {
      Actor *order[MAX_GHOULS + 4 + MAX_NPC]; float key[MAX_GHOULS + 4 + MAX_NPC]; int n = 0;
      float fx = -sinf(CAM_YAW), fz = -cosf(CAM_YAW);
      for (int i = 0; i < ghoulCount; i++) {
        Actor *g = &ghouls[i];
        if (g->state == ST_GONE && g->stateTime > 5.0f) continue;
        if (!ON_SCREEN(g->x, g->z)) continue;
        if (!clear_line(hero.x, hero.z, g->x, g->z)) continue;   // out of the hero's sight
#ifdef NO_GHOUL_DRAW
        continue;
#endif
        order[n] = g; key[n++] = g->x * fx + g->z * fz;
      }
      if (gameMode != 0 && gameMode != 7) { order[n] = &hero; key[n++] = hero.x * fx + hero.z * fz; }
      if (is_town(areaId) && ON_SCREEN(traveler.x, traveler.z)) { order[n] = &traveler; key[n++] = traveler.x * fx + traveler.z * fz; }
      if (is_town(areaId) && ON_SCREEN(captain.x, captain.z)) { order[n] = &captain; key[n++] = captain.x * fx + captain.z * fz; }
      for (int i = 0; i < npcN; i++) if (ON_SCREEN(npcs[i].a.x, npcs[i].a.z)) { order[n] = &npcs[i].a; key[n++] = npcs[i].a.x * fx + npcs[i].a.z * fz; }
      if (mercMode != MERC_ABSENT && !(merc.state == ST_GONE && merc.stateTime > 5.0f) && ON_SCREEN(merc.x, merc.z)) { order[n] = &merc; key[n++] = merc.x * fx + merc.z * fz; }
      for (int i = 1; i < n; i++) for (int j = i; j > 0 && key[j] > key[j - 1]; j--) {   // far first
        float tk = key[j]; key[j] = key[j - 1]; key[j - 1] = tk; Actor *ta = order[j]; order[j] = order[j - 1]; order[j - 1] = ta;
      }
#ifndef NO_GHOSTS
      // first the silhouettes of those who fight (the hero, his hireling, the monsters): over everything, faint, in one
      // colour each; then their pictures cover them wherever they stand in plain sight, so a silhouette shows only where
      // a tree, a wall or a roof hides its owner
      rdpq_sync_pipe();
      rdpq_set_mode_standard();
      rdpq_mode_filter(FILTER_BILINEAR);
      rdpq_mode_zbuf(false, false);
      rdpq_mode_blender(RDPQ_BLENDER_MULTIPLY);
      rdpq_mode_combiner(RDPQ_COMBINER1((0, 0, 0, PRIM), (TEX0, 0, PRIM, 0)));
      sprGhost = true;
      for (int i = 0; i < n; i++) {
        Actor *a = order[i];
        if (a->state == ST_DEAD || a->state == ST_GONE || !hidden_from_camera(a->x, a->z)) continue;
        if (a == &hero && !heavyOut) { ghostCol = RGBA32(110, 170, 255, 130); spr_draw(&viewport, &camPos, &sprHero, a, hero.state == ST_ATTACK ? t3d_anim_get_time(hero.rig.atk) / t3d_anim_get_length(hero.rig.atk) : -1, cheat_on(CH_GIANT) ? 1.5f : 1.0f, ghostCol); }
        else if (a == &merc) { ghostCol = RGBA32(120, 230, 140, 110); spr_draw(&viewport, &camPos, &sprMerc, a, merc.state == ST_ATTACK ? t3d_anim_get_time(merc.rig.atk) / t3d_anim_get_length(merc.rig.atk) : -1, 1.0f, ghostCol); }
        else if (a >= &ghouls[0] && a <= &ghouls[MAX_GHOULS - 1] && a->kind == KIND_GOBLIN) { ghostCol = RGBA32(255, 220, 90, 130); spr_draw(&viewport, &camPos, &sprGoblin, a, -1, 0.8f, ghostCol); }
        else if (a >= &ghouls[0] && a <= &ghouls[MAX_GHOULS - 1]) {
          ghostCol = RGBA32(255, 90, 70, 110);
          float big = a->kind == KIND_GHOUL && (act_of(areaId) == 2 || act_of(areaId) == 5) ? 1.3f : 1.0f;
          spr_draw(&viewport, &camPos, a->kind == KIND_CASTER ? &sprCult : a->kind == KIND_ARCHER ? &sprSkel : &sprGhoul, a, -1, big * (a->boss ? 1.6f : a->questFoe ? 1.35f : a->champion ? 1.15f : 1.0f), ghostCol);
        }
      }
      sprGhost = false;
      rdpq_sync_pipe();
      rdpq_set_mode_standard();
      rdpq_mode_filter(FILTER_BILINEAR);
      rdpq_mode_alphacompare(128);
      rdpq_mode_zbuf(true, true);
      rdpq_mode_combiner(RDPQ_COMBINER1((TEX0, 0, PRIM, ENV), (0, 0, 0, TEX0)));
#endif
      for (int i = 0; i < n; i++) {
        Actor *a = order[i];
        if (a == &hero) {
          float k = hero.state == ST_ATTACK ? t3d_anim_get_time(hero.rig.atk) / t3d_anim_get_length(hero.rig.atk) : -1;
          if (!heavyOut) spr_draw(&viewport, &camPos, &sprHero, &hero, k, cheat_on(CH_GIANT) ? 1.5f : 1.0f, hero.flash > 0 ? RGBA32(255, 120, 110, 255) : RGBA32(235, 230, 225, 255));
        } else if (a == &captain) {                     // the town's hireling captain
          if (captLoaded >= 0) spr_draw(&viewport, &camPos, &sprCapt, a, -1, 1.05f, RGBA32(235, 228, 220, 255));
        } else if (a >= &npcs[0].a && a <= &npcs[MAX_NPC - 1].a) {   // the townsfolk, warm in the light of their homes
          spr_draw(&viewport, &camPos, &sprLook[(Npc *)a - npcs], a, -1, 1.0f, A->inside ? RGBA32(255, 236, 210, 255) : RGBA32(240, 232, 220, 255));
        } else if (a == &traveler) {
          spr_draw(&viewport, &camPos, &sprTrav, a, -1, 1.0f, RGBA32(235, 228, 215, 255));
        } else if (a == &merc) {
          float k = merc.state == ST_ATTACK ? t3d_anim_get_time(merc.rig.atk) / t3d_anim_get_length(merc.rig.atk) : -1;
          spr_draw(&viewport, &camPos, &sprMerc, &merc, k, 1.0f, merc.flash > 0 ? RGBA32(255, 120, 110, 255) : RGBA32(225, 222, 215, 255));
        } else {
          color_t t = a->flash > 0 ? RGBA32(255, 100, 90, 255) : a->chill > 0 ? RGBA32(150, 195, 255, 255) : a->champion ? RGBA32(150, 165, 255, 255) : RGBA32(205, 215, 200, 255);
          if (a->kind == KIND_ARCHER && !(a->flash > 0) && !(a->chill > 0) && !a->champion) t = RGBA32(230, 225, 210, 255);   // bone, not dead skin
          else if (act_of(areaId) == 1 && !(a->flash > 0) && !(a->chill > 0) && !a->champion) t = RGBA32(255, 240, 212, 255);   // (a mummy: old linen, not dead skin)
          if (a->boss && !(a->flash > 0)) t = act_of(areaId) == 6 ? RGBA32(230, 220, 255, 255) : act_of(areaId) == 5 ? RGBA32(140, 230, 210, 255) : act_of(areaId) == 4 ? RGBA32(255, 150, 90, 255) : act_of(areaId) == 3 ? RGBA32(170, 215, 255, 255) : act_of(areaId) == 2 ? RGBA32(150, 210, 110, 255) : act_of(areaId) == 1 ? RGBA32(255, 215, 120, 255) : RGBA32(200, 130, 115, 255);   // (the Pharaoh: gilded; the Bramble Mother: thorn-green)
          if (a->questFoe && !(a->flash > 0)) t = RGBA32(200, 175, 255, 255);
          if (a->kind == KIND_GOBLIN) { spr_draw(&viewport, &camPos, &sprGoblin, a, -1, 0.8f, a->flash > 0 ? RGBA32(255, 140, 120, 255) : RGBA32(255, 225, 120, 255)); continue; }   // (the Gildling: gilt)
          float big = a->kind == KIND_GHOUL && (act_of(areaId) == 2 || act_of(areaId) == 5) ? 1.3f : 1.0f;   // (the Rotmire's toads, the coast's fish-folk: giant)
          if (a->kind == KIND_CASTER && !(a->flash > 0)) t = a->champion ? RGBA32(150, 160, 255, 255) : RGBA32(200, 160, 230, 255);
          float sinkB = 0; bool dying = bd.on && a == bd.g;
          if (dying) { t = act_of(areaId) == 6 ? RGBA32(230, 220, 255, 255) : act_of(areaId) == 5 ? RGBA32(140, 230, 210, 255) : act_of(areaId) == 4 ? RGBA32(255, 150, 90, 255) : act_of(areaId) == 3 ? RGBA32(170, 215, 255, 255) : act_of(areaId) == 2 ? RGBA32(150, 210, 110, 255) : act_of(areaId) == 1 ? RGBA32(255, 215, 120, 255) : RGBA32(200, 130, 115, 255);
            if (!boss_death_look(a, &t, &sinkB)) continue; }
          float liftWas = a->lift; if (sinkB > 0) ((Actor *)a)->lift = liftWas - sinkB;
          spr_draw(&viewport, &camPos, a->kind == KIND_CASTER ? &sprCult : a->kind == KIND_ARCHER ? &sprSkel : &sprGhoul, a, -1, big * (a->boss || dying ? 1.6f : a->questFoe ? 1.35f : a->champion ? 1.15f : 1.0f), t);
          ((Actor *)a)->lift = liftWas;
        }
      }
    }
    rdpq_mode_zoverride(false, 0, 0);

    // the particles of skills, fires and portals: last of the 3D, since they do not write depth (then depth back on)
    STAGE(4);                                            // particles
#ifndef NO_PARTS
    parts_draw(fb);
#endif
    rdpq_mode_zbuf(true, true);

    weather_draw(hs);                                    // rain over the world, the lightning's flash
    title_2d:;
    STAGE(5);                                            // the 2D: names, numbers, HUD
    // ---- 2D
    rdpq_sync_pipe();
    rdpq_set_mode_standard();
    rdpq_mode_combiner(RDPQ_COMBINER_FLAT);

    // floating numbers over the heads
    for (int i = 0; i < MAX_FLOATS; i++) {
      Float *f = &floats[i];
      if (!f->on) continue;
      T3DVec3 sp;
      t3d_viewport_calc_viewspace_pos(&viewport, &sp, &(T3DVec3){{f->x * U, f->y * U, f->z * U}});
      int w = (int)(strlen(f->text) * 7 * hs);
      if (sp.v[0] < -40 || sp.v[0] > 360 || sp.v[1] < 0 || sp.v[1] > 240) continue;
      text_raw(f->style, (int)sp.v[0] - w / 2, (int)sp.v[1], "%s", f->text);
    }

    // the names of the townsfolk over their heads, when the hero is near ("!": a quest to give or to reward)
    if (gameMode == 1) for (int i = -2; i < npcN; i++) {
      const Actor *a; const char *nm; bool news = false;
      if (i == -2) { if (!is_town(areaId)) continue; a = &traveler; nm = "THE TRAVELER"; }
      else if (i == -1) { if (!is_town(areaId)) continue; a = &captain; nm = captainNames[act_of(areaId) > 6 ? 0 : act_of(areaId)]; }
      else { a = &npcs[i].a; nm = npcDefs[npcs[i].def].name; news = npc_news(i); }
      float dx = a->x - hero.x, dz = a->z - hero.z;
      if (dx * dx + dz * dz > 8.0f * 8.0f) continue;
      T3DVec3 sp;
      t3d_viewport_calc_viewspace_pos(&viewport, &sp, &(T3DVec3){{a->x * U, 2.15f * U, a->z * U}});
      char buf[40]; snprintf(buf, sizeof buf, news ? "! %s" : "%s", nm);
      int w = (int)(strlen(buf) * 6 * hs);
      if (sp.v[0] < -60 || sp.v[0] > display_get_width() + 60 || sp.v[1] < 0 || sp.v[1] > display_get_height()) continue;
      text_raw(news ? FS_GOLD : FS_WHITE, (int)sp.v[0] - w / 2, (int)sp.v[1], "%s", buf);
    }

    // the name of the piece the hero stands on (the one he would pick up), in the colour of its quality
    for (int i = 0; i < MAX_DROPS; i++) {
      Drop *d = &drops[i];
      if (!d->on || d->type != DROP_ITEM || d->t < 0.35f || i != nearDrop) continue;
#ifdef NO_LABELS
      continue;   // test: the cost of the item names
#endif
      T3DVec3 sp;
      t3d_viewport_calc_viewspace_pos(&viewport, &sp, &(T3DVec3){{d->x * U, 0.55f * U, d->z * U}});
      char buf[48]; item_title(&d->item, buf, sizeof buf);
      int w = (int)(strlen(buf) * 6 * hs);
      if (sp.v[0] < -60 || sp.v[0] > display_get_width() + 60 || sp.v[1] < 0 || sp.v[1] > display_get_height()) continue;
      text_raw(item_style(&d->item), (int)sp.v[0] - w / 2, (int)sp.v[1], "%s", buf);
    }
    rdpq_set_mode_standard();
    rdpq_mode_combiner(RDPQ_COMBINER_FLAT);

    if (gameMode == 1 && mercMode == MERC_FOLLOW && P.merc == 1) {
      int x = (int)(14 * hs), y = (int)(14 * hs), w = (int)(44 * hs), h = (int)(3 * hs) < 2 ? 2 : (int)(3 * hs);
      rdpq_set_prim_color(RGBA32(20, 16, 14, 200)); rdpq_fill_rectangle(x - 1, y - 1, x + w + 1, y + h + 1);
      rdpq_set_prim_color(RGBA32(170, 30, 24, 255)); rdpq_fill_rectangle(x, y, x + w * merc.hp / (merc.maxHp ? merc.maxHp : 1), y + h);
      text_raw(FS_GREY, x, y + h + (int)(9 * hs), "%s", mercNames[P.mercName]);
    }
    if (merc_offer()) {
      text_c(FS_GOLD, 186, "%s  talk to the Captain of the guard", btn_names[S.binds[ACT_PICKUP]]);
    } else if (gameMode == 1 && nearDrop < 0 && sayT <= 0 && npc_nearest() >= 0) {
      text_c(FS_GOLD, 186, "%s  %s", btn_names[S.binds[ACT_PICKUP]], npc_hint(npc_nearest()));
    }
    if (gameMode == 1 && nearDrop >= 0 && drops[nearDrop].on) {
      Drop *d = &drops[nearDrop];
      char buf[48];
      if (d->type == DROP_ITEM) item_title(&d->item, buf, sizeof buf); else snprintf(buf, sizeof buf, d->type == DROP_TOME ? "Tome of Insight" : "Healing Potion");
      text_c(d->type == DROP_ITEM ? item_style(&d->item) : d->type == DROP_TOME ? FS_GOLD : FS_RED, 186, "%s  pick up %s", btn_names[S.binds[ACT_PICKUP]], buf);
    }

    // bars: life (red) and progress to the next level (gold)
    rdpq_set_mode_standard();
    rdpq_mode_combiner(RDPQ_COMBINER_FLAT);
    if (gameMode != 0 && gameMode != 7 && gameMode != 10) {   // (not on the title)
      // the vial (painted by tools/build_icons.mjs): the empty flask, then the full one cut at the level of life
      {
        const float vs = 0.5f * hs;                       // 40x128 picture -> 20x64 units
        const int vx = 10, vy = 160, top = 15, bot = 121; // liquid rows of the picture
        float f = clampf((float)hero.hp / hero.maxHp, 0, 1);
        int cut = top + (int)((1 - f) * (bot - top));
        rdpq_set_mode_standard(); rdpq_mode_alphacompare(1); rdpq_mode_blender(RDPQ_BLENDER_MULTIPLY); rdpq_mode_filter(FILTER_BILINEAR);
        rdpq_sprite_blit(vialEmpty, vx * hs, vy * hs, &(rdpq_blitparms_t){ .scale_x = vs, .scale_y = vs });
        if (f > 0) rdpq_sprite_blit(vialFull, vx * hs, vy * hs + cut * vs, &(rdpq_blitparms_t){ .t0 = cut, .height = 128 - cut, .scale_x = vs, .scale_y = vs });
        // Stamina: the same vial, green, on the right
        const int mx = 290;
        float fm = P.maxStamina > 0 ? clampf(P.stamina / P.maxStamina, 0, 1) : 0;
        int mcut = top + (int)((1 - fm) * (bot - top));
        rdpq_sprite_blit(vialEmpty, mx * hs, vy * hs, &(rdpq_blitparms_t){ .scale_x = vs, .scale_y = vs });
        if (fm > 0) rdpq_sprite_blit(vialStamina, mx * hs, vy * hs + mcut * vs, &(rdpq_blitparms_t){ .t0 = mcut, .height = 128 - mcut, .scale_x = vs, .scale_y = vs });
        rdpq_set_mode_standard(); rdpq_mode_combiner(RDPQ_COMBINER_FLAT);
      }
      // the belt: four slots, the chosen one framed in gold
      for (int k = 0; k < BELT_SIZE; k++) {
        int bx = 122 + k * 20, by = 214;
        hud_rect(bx - 1, by - 1, 18, 18, k == beltSel ? RGBA32(220, 170, 40, 255) : RGBA32(70, 58, 40, 255));
        hud_rect(bx, by, 16, 16, RGBA32(20, 16, 12, 255));
        if (P.belt[k].used) icon_draw(&P.belt[k], bx, by, 16, 16);
      }
    }
    if (gameMode != 0 && gameMode != 7 && gameMode != 10) text(FS_GREY, 38, 220, "%d/%d", hero.hp, hero.maxHp);
    // the skill on the skill button, by the Stamina vial
    if (P.activeSkill >= 0) {
      skill_icon_draw(P.activeSkill, 238, 198, 24, 24);
      if (!skill_weapon_ok(P.activeSkill) || P.stamina < skill_stamina(P.activeSkill, P.skill[P.activeSkill])) {   // can't now: dimmed
        rdpq_set_mode_standard(); rdpq_mode_combiner(RDPQ_COMBINER_FLAT); rdpq_mode_blender(RDPQ_BLENDER_MULTIPLY);
        hud_rect(238, 198, 24, 24, RGBA32(0, 0, 0, 150)); rdpq_mode_blender(0);
      }
      text(FS_GREY, 228, 220, "%s", btn_names[S.binds[ACT_SKILL]]);
    }
    if (gameMode != 0 && gameMode != 7 && gameMode != 10) { char mb[8]; int ml = snprintf(mb, sizeof mb, "%d", (int)P.stamina); text(FS_STAMINA, 286 - ml * 6, 220, "%s", mb); }   // by its vial, as the life numbers are
    if ((P.points > 0 || P.skillPoints > 0) && gameMode == 1) {
      char pts[48];
      if (P.points && P.skillPoints) snprintf(pts, sizeof pts, "%d STAT + %d SKILL POINTS (%s)", P.points, P.skillPoints, btn_names[S.binds[ACT_BAG]]);
      else if (P.points) snprintf(pts, sizeof pts, "%d STAT POINT%s (%s)", P.points, P.points > 1 ? "S" : "", btn_names[S.binds[ACT_BAG]]);
      else snprintf(pts, sizeof pts, "%d SKILL POINT%s (%s)", P.skillPoints, P.skillPoints > 1 ? "S" : "", btn_names[S.binds[ACT_BAG]]);
      text_c(FS_GOLD, 204, "%s", pts);
    }
    if (bdFlash > 0.01f) { rdpq_set_mode_standard(); rdpq_mode_combiner(RDPQ_COMBINER_FLAT); rdpq_mode_blender(RDPQ_BLENDER_MULTIPLY); hud_rect(0, 0, 320, 240, RGBA32(bdFlashCol.r, bdFlashCol.g, bdFlashCol.b, (uint8_t)(clampf(bdFlash, 0, 1) * 220))); rdpq_mode_blender(0); }   // (a lord's death: its flash)
    if (gameMode == 1) minimap_draw();
    text(FS_GREY, 252, 20, "%.0f FPS", fpsShown);
#ifdef WALK_TEST
    text(FS_GOLD, 200, 32, "%.1f %.1f", hero.x, hero.z);   // (test: where he is)
#endif
#ifdef SHEET_DEBUG
    text(FS_GOLD, 120, 32, "area %d act %d sheets %d", areaId, act_of(areaId), monsterSheetsOf);   // (test)
#endif

    if (areaBanner > 0 && gameMode == 1) text_c(FS_GOLD, 60, "%s", A->name);
    for (int i = 0; i < ghoulCount && gameMode == 1; i++) if ((ghouls[i].boss || ghouls[i].questFoe) && alive(&ghouls[i]) && ghouls[i].alert) {
      rdpq_set_mode_standard(); rdpq_mode_combiner(RDPQ_COMBINER_FLAT);
      int x = (int)(100 * hs), y = (int)(22 * hs), w = (int)(120 * hs), h = (int)(4 * hs);
      rdpq_set_prim_color(RGBA32(20, 16, 14, 220)); rdpq_fill_rectangle(x - 1, y - 1, x + w + 1, y + h + 1);
      rdpq_set_prim_color(RGBA32(170, 24, 20, 255)); rdpq_fill_rectangle(x, y, x + w * ghouls[i].hp / ghouls[i].maxHp, y + h);
      text_c(FS_RED, 18, "%s", ghouls[i].questFoe ? quests[ghouls[i].questFoe - 1].foe : act_of(areaId) == 6 ? "THE PALE KING" : act_of(areaId) == 5 ? "THE BELLRINGER" : act_of(areaId) == 4 ? "THE CINDER SMITH" : act_of(areaId) == 3 ? "THE HOARFROST JARL" : act_of(areaId) == 2 ? "THE BRAMBLE MOTHER" : act_of(areaId) == 1 ? "THE NAMELESS PHARAOH" : "THE CARRION WARDEN");
    }
    if (sayT > 0 && gameMode == 1) { text_c(FS_GOLD, 150, "%s", sayText[0]); if (sayText[1][0]) text_c(FS_WHITE, 164, "%s", sayText[1]); }
    if (gameMode == 1 && nearDrop < 0 && sayT <= 0) {
      int pn = prop_near();
      if (pn >= 0) text_c(FS_GOLD, 186, "%s  %s", btn_names[S.binds[ACT_PICKUP]], props[pn].type == PROP_DOOR ? "open the door" : props[pn].type == PROP_CHEST_LOCKED ? (key_in_bag() >= 0 ? "unlock the chest" : "locked chest") : "open the chest");
      else if (wp_near(1.3f) && (P.waypoints & wp_mask(areaId))) text_c(FS_GOLD, 186, "%s  waypoint", btn_names[S.binds[ACT_PICKUP]]);
      else if (trav_near()) text_c(FS_GOLD, 186, "%s  talk to the Traveler", btn_names[S.binds[ACT_PICKUP]]);
    }
    if (gameMode == 4) { menuGold = gold; menu_draw(); }
    if (gameMode == 5) pause_draw();
    if (gameMode == 6) wp_draw();
    if (gameMode == 8) slots_draw();
    if (gameMode == 9) hire_draw();
    if (gameMode == 11) choice_draw();
    if (fade > 0.001f) {   // the black of a change of place
      rdpq_set_mode_standard();
      rdpq_mode_combiner(RDPQ_COMBINER_FLAT);
      rdpq_mode_blender(RDPQ_BLENDER_MULTIPLY);
      rdpq_set_prim_color(RGBA32(0, 0, 0, (uint8_t)(clampf(fade, 0, 1) * 255)));
      rdpq_fill_rectangle(0, 0, display_get_width(), display_get_height());
      rdpq_mode_blender(0);
    }
    if (gameMode == 0) {
      static const char *const items[4] = {"NEW GAME", "CONTINUE", "OPTIONS", "SOUND TEST"};
      title_draw(hs / 2, hudFontPtr, hudFont, FS_DYN, hasSave, titleCur, items, 4);
      if (IS_DEMO) text(FS_GOLD, 276, 14, "DEMO");
#ifdef MEM_TEST
      { heap_stats_t h; sys_get_heap_stats(&h); text(FS_GOLD, 16, 30, "used %d free %d frag %d KB", h.used / 1024, h.free / 1024, h.fragmented / 1024); }   // test: memory on the title
#endif
      if (cheatNoteT > 0) text_c(FS_GOLD, 218, "CHEAT UNLOCKED: %s", cheat_names[cheatNote]);
#ifdef TITLE_TEST
      text(FS_GREY, 252, 20, "%.0f FPS", fpsShown);   // (test: how fast the title runs)
#endif
    } else if (gameMode == 12) {                         // the credits, rolling up over black
      rdpq_set_mode_fill(RGBA32(4, 3, 3, 255)); rdpq_fill_rectangle(0, 0, display_get_width(), display_get_height());
      rdpq_set_mode_standard(); rdpq_mode_combiner(RDPQ_COMBINER_FLAT);
      for (int i = 0; i < CREDITS_N; i++) {
        float y = 250 + i * 15 - creditsT * 16;
        if (y < 6 || y > 236 || !credits[i][0]) continue;
        text_c(credits[i][0] == '*' ? FS_GOLD : FS_WHITE, (int)y, "%s", credits[i] + (credits[i][0] == '*'));
      }
    } else if (gameMode == 10) {
      splash_draw(hs / 2);
    } else if (gameMode == 7) {
      rdpq_set_mode_fill(RGBA32(4, 3, 3, 255)); rdpq_fill_rectangle(0, 0, display_get_width(), display_get_height());
      rdpq_set_mode_standard(); rdpq_mode_combiner(RDPQ_COMBINER_FLAT);
      if (warnT > 0.3f && warnT < 8.6f) {
        text_c(FS_RED, 58, "W A R N I N G");
#ifdef MEM_TEST
        { heap_stats_t h; sys_get_heap_stats(&h); text(FS_GOLD, 16, 20, "total %d used %d free %d frag %d KB", h.total / 1024, h.used / 1024, h.free / 1024, h.fragmented / 1024);
          text(FS_GOLD, 16, 32, "at %d %d %d %d %d %d %d %d", memAt[0], memAt[1], memAt[2], memAt[3], memAt[4], memAt[5], memAt[6], memAt[7]); }
#endif
        text_c(FS_WHITE, 86, "This game contains");
        text_c(FS_GOLD, 108, "graphic violence and blood");
        text_c(FS_GOLD, 124, "nudity");
        text_c(FS_GOLD, 140, "crude medieval language");
        text_c(FS_WHITE, 166, "It is meant for mature players.");
        text_c(FS_GREY, 214, "A / START to continue");
      }
    } else if (gameMode == 2 && hero.stateTime > 2.5f) {
      text_c(FS_RED, 100, "YOU HAVE DIED");
      text_c(FS_GREY, 116, "press START to rise again");
    }

#ifdef AUTOPLAY_DIRS
    { static const char *names[4] = {"RIGHT", "LEFT", "UP", "DOWN"};
      text(FS_WHITE, 140, 40, "STICK %s", names[((int)(time / 2.5f)) & 3]); }
#endif
#ifdef PROFILE
    // CPU update / CPU draw submit / RSP+RDP finishing after submit (ms, smoothed). The wait serialises CPU and GPU,
    // so the sum is roughly the frame time without overlap.
    static float pUpd, pSub, pGpu;
    uint64_t tSub = get_ticks();
    text(FS_WHITE, 16, 20, "upd %.1f sub %.1f gpu %.1f", pUpd, pSub, pGpu);
#ifdef STAGES
    STAGE(6);
    for (int k = 0; k < 6; k++) stageMs[k] = stageMs[k] * 0.9f + TICKS_TO_US(stageT[k + 1] - stageT[k]) / 1000.0f * 0.1f;
    text(FS_YELLOW, 16, 40, "area %.1f loot+hero %.1f ghouls %.1f", stageMs[0], stageMs[1], stageMs[2]);
    text(FS_YELLOW, 16, 50, "shadows %.1f parts %.1f 2d %.1f", stageMs[3], stageMs[4], stageMs[5]);
#endif
    rdpq_set_mode_standard(); rdpq_mode_combiner(RDPQ_COMBINER_FLAT);
    hud_rect(16, 8, 120, 5, RGBA32(40, 40, 40, 255));                        // the frame rate as a bar: full = 30 FPS
    hud_rect(16, 8, (int)(fpsShown * 4), 5, fpsShown >= 24 ? RGBA32(80, 220, 80, 255) : RGBA32(230, 60, 40, 255));
    hud_rect(16 + 24 * 4, 6, 1, 9, RGBA32(255, 255, 255, 255));              // the 24 FPS mark
    { int voices = 0; for (int c = 0; c < MUSIC_VOICES; c++) voices += mixer_ch_playing(c);
      heap_stats_t hst; sys_get_heap_stats(&hst);
      text(FS_WHITE, 16, 30, "lights %d aa %d  free %dK of %dK", POINT_LIGHTS, (int)AA_MODE, (hst.total - hst.used) / 1024, hst.total / 1024); (void)voices; }
    rspq_wait();
    uint64_t tGpu = get_ticks();
    pUpd = pUpd * 0.9f + TICKS_TO_US(tUpd - tFrame) / 1000.0f * 0.1f;
    pSub = pSub * 0.9f + TICKS_TO_US(tSub - tUpd) / 1000.0f * 0.1f;
    pGpu = pGpu * 0.9f + TICKS_TO_US(tGpu - tSub) / 1000.0f * 0.1f;
#endif

    rdpq_detach_show();
    mixer_try_play();
  }
  return 0;
}
