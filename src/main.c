// Anaroch 64: first playable slice.
// Low-poly 3D, fixed Diablo-style camera, one area (the graveyard), the hero and ghouls.
#include <libdragon.h>
#include <t3d/t3d.h>
#include <t3d/t3dmath.h>
#include <t3d/t3dmodel.h>
#include <t3d/t3dskeleton.h>
#include <t3d/t3danim.h>
#include "area_graveyard.h"

#define FB_COUNT 3
#define U 64.0f              // model units per metre (gltf_to_t3d --base-scale)
#define MAX_GHOULS 6
#define CAM_YAW   0.62f      // radians, camera sits south-south-east of the hero
#define CAM_PITCH 0.88f
#define CAM_DIST  11.5f
#ifndef POINT_LIGHTS
#define POINT_LIGHTS 2       // nearest braziers lit per frame (each costs RSP time on every vertex)
#endif
#ifndef AA_MODE
#define AA_MODE AA_REDUCED
#endif

// ---------------------------------------------------------------- helpers
static float clampf(float v, float lo, float hi) { return v < lo ? lo : v > hi ? hi : v; }
static float frand(void) { return (float)(rand() & 0xFFFF) / 65535.0f; }
static float wrap_angle(float a) { while (a > T3D_PI) a -= 2 * T3D_PI; while (a < -T3D_PI) a += 2 * T3D_PI; return a; }

static bool solid_cell(int cx, int cz) {
  if (cx < 0 || cz < 0 || cx >= AREA_W || cz >= AREA_H) return true;
  return area_grid[cz * AREA_W + cx] != 0;
}
static bool solid_at(float x, float z, float r) {
  for (int i = 0; i < 4; i++) {
    float px = x + ((i & 1) ? r : -r), pz = z + ((i & 2) ? r : -r);
    if (solid_cell((int)floorf(px + AREA_W / 2), (int)floorf(pz + AREA_H / 2))) return true;
  }
  return false;
}
static void move_slide(float *x, float *z, float dx, float dz, float r) {
  if (!solid_at(*x + dx, *z, r)) *x += dx;
  if (!solid_at(*x, *z + dz, r)) *z += dz;
}

// ---------------------------------------------------------------- characters
enum { ST_IDLE, ST_MOVE, ST_ATTACK, ST_HIT, ST_DEAD, ST_GONE };

typedef struct {
  T3DSkeleton skel, skelLoco;
  T3DAnim idle, walk, run, attack, hit, death;
  bool hasRun;
} Rig;

typedef struct {
  float x, z, rot, speed;
  int state;
  float stateTime;
  int hp, maxHp;
  bool dealt;          // attack already landed this swing
  float cooldown;
  Rig rig;
  T3DMat4FP *mat, *shadowMat;
} Actor;

static void rig_init(Rig *r, T3DModel *m, const char *walk, const char *run, const char *attack, const char *hit) {
  r->skel = t3d_skeleton_create_buffered(m, FB_COUNT);
  r->skelLoco = t3d_skeleton_clone(&r->skel, false);
  r->idle = t3d_anim_create(m, "Idle_Loop");      t3d_anim_attach(&r->idle, &r->skel);
  r->walk = t3d_anim_create(m, walk);             t3d_anim_attach(&r->walk, &r->skelLoco);
  r->hasRun = run != NULL;
  if (run) { r->run = t3d_anim_create(m, run);    t3d_anim_attach(&r->run, &r->skelLoco); }
  r->attack = t3d_anim_create(m, attack);         t3d_anim_attach(&r->attack, &r->skel);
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
  a->state = st; a->stateTime = 0; a->dealt = false;
  Rig *r = &a->rig;
  T3DAnim *an = st == ST_ATTACK ? &r->attack : st == ST_HIT ? &r->hit : st == ST_DEAD ? &r->death : NULL;
  if (an) { t3d_anim_set_time(an, 0); t3d_anim_set_playing(an, true); }
}

// Advances the animations and poses the skeleton. moveBlend 0 = idle, 1 = full walk/run.
static void actor_animate(Actor *a, float dt, float moveBlend, float runBlend) {
  Rig *r = &a->rig;
  switch (a->state) {
    case ST_ATTACK: t3d_anim_update(&r->attack, dt); break;
    case ST_HIT:    t3d_anim_update(&r->hit, dt); break;
    case ST_DEAD: case ST_GONE: t3d_anim_update(&r->death, dt); break;
    default:
      t3d_anim_update(&r->idle, dt);
      if (moveBlend > 0.01f) {
        if (r->hasRun && runBlend > 0.5f) { t3d_anim_set_speed(&r->run, 0.6f + runBlend * 0.5f); t3d_anim_update(&r->run, dt); }
        else { t3d_anim_set_speed(&r->walk, 0.7f + moveBlend * 0.6f); t3d_anim_update(&r->walk, dt); }
        t3d_skeleton_blend(&r->skel, &r->skel, &r->skelLoco, clampf(moveBlend * 1.5f, 0, 1));
      }
  }
  t3d_skeleton_update(&r->skel);
}

static void actor_matrix(Actor *a, int fb, float sink) {
  // rot is the heading as atan2(x, z) (model forward = +Z); tiny3d's Euler Y turns the other way, hence -rot
  t3d_mat4fp_from_srt_euler(&a->mat[fb], (float[3]){1, 1, 1}, (float[3]){0, -a->rot, 0},
                            (float[3]){a->x * U, -sink * U, a->z * U});
  t3d_mat4fp_from_srt_euler(&a->shadowMat[fb], (float[3]){1, 1, 1}, (float[3]){0, 0, 0},
                            (float[3]){a->x * U, 0.03f * U, a->z * U});
}


// ---------------------------------------------------------------- game state
static Actor hero;
static Actor ghouls[MAX_GHOULS];
static int kills = 0;
static int gameMode = 0; // 0 title, 1 play, 2 dead
static float regenTimer = 0;

static __attribute__((unused)) float dist2(const Actor *a, const Actor *b) { float dx = a->x - b->x, dz = a->z - b->z; return dx * dx + dz * dz; }

static void ghoul_spawn(Actor *g) {
  // pick a spawn point that is not close to the hero
  for (int tries = 0; tries < 16; tries++) {
    int i = rand() % AREA_SPAWNS;
    float dx = area_spawns[i][0] - hero.x, dz = area_spawns[i][1] - hero.z;
    if (dx * dx + dz * dz > 64.0f || tries == 15) { g->x = area_spawns[i][0]; g->z = area_spawns[i][1]; break; }
  }
  g->rot = frand() * 6.28f; g->hp = g->maxHp = 30; g->cooldown = 1.0f;
  actor_set_state(g, ST_IDLE);
  t3d_skeleton_reset(&g->rig.skel);
}

static void hero_reset(void) {
  hero.x = area_start[0]; hero.z = area_start[1]; hero.rot = T3D_PI; // facing north
  hero.hp = hero.maxHp = 100; hero.speed = 0;
  actor_set_state(&hero, ST_IDLE);
  t3d_skeleton_reset(&hero.rig.skel);
  for (int i = 0; i < MAX_GHOULS; i++) ghoul_spawn(&ghouls[i]);
  kills = 0;
}

static void hurt(Actor *a, int dmg, float fromX, float fromZ) {
  if (a->state == ST_DEAD || a->state == ST_GONE) return;
  a->hp -= dmg;
  float dx = a->x - fromX, dz = a->z - fromZ, l = sqrtf(dx * dx + dz * dz) + 0.001f;
  move_slide(&a->x, &a->z, dx / l * 0.25f, dz / l * 0.25f, 0.3f); // knockback
  if (a->hp <= 0) { a->hp = 0; actor_set_state(a, ST_DEAD); }
  else if (a->state != ST_ATTACK || a != &hero) actor_set_state(a, ST_HIT);
}

// ---------------------------------------------------------------- update
static void hero_update(float dt, joypad_inputs_t in, joypad_buttons_t pressed) {
  hero.stateTime += dt;
  float moveBlend = 0, runBlend = 0;

  if (hero.state == ST_DEAD) { actor_animate(&hero, dt, 0, 0); return; }

  // stick -> world direction relative to the camera
  float sx = in.stick_x / 80.0f, sy = in.stick_y / 80.0f;
  float mag = clampf(sqrtf(sx * sx + sy * sy), 0, 1);
  if (mag < 0.15f) mag = 0;
  float fwdX = -sinf(CAM_YAW), fwdZ = -cosf(CAM_YAW), rightX = cosf(CAM_YAW), rightZ = -sinf(CAM_YAW);
  float dirX = rightX * sx + fwdX * sy, dirZ = rightZ * sx + fwdZ * sy;
  float dl = sqrtf(dirX * dirX + dirZ * dirZ);

  if (hero.state == ST_IDLE || hero.state == ST_MOVE) {
    if (pressed.a || pressed.b) {
      if (mag > 0) hero.rot = atan2f(dirX, dirZ);
      actor_set_state(&hero, ST_ATTACK);
    } else if (mag > 0 && dl > 0.001f) {
      float target = atan2f(dirX, dirZ);
      hero.rot += wrap_angle(target - hero.rot) * clampf(dt * 14.0f, 0, 1);
      float spd = mag * 4.2f; // m/s
      move_slide(&hero.x, &hero.z, dirX / dl * spd * dt, dirZ / dl * spd * dt, 0.28f);
      hero.state = ST_MOVE;
      moveBlend = mag; runBlend = mag;
    } else hero.state = ST_IDLE;
  } else if (hero.state == ST_ATTACK) {
    float t = t3d_anim_get_time(&hero.rig.attack);
    if (!hero.dealt && t > 0.5f) {
      hero.dealt = true;
      float fx = sinf(hero.rot), fz = cosf(hero.rot);
      for (int i = 0; i < MAX_GHOULS; i++) {
        Actor *g = &ghouls[i];
        if (g->state == ST_DEAD || g->state == ST_GONE) continue;
        float dx = g->x - hero.x, dz = g->z - hero.z, d = sqrtf(dx * dx + dz * dz);
        if (d < 1.7f && (dx * fx + dz * fz) / (d + 0.001f) > 0.2f) {
          hurt(g, 10 + rand() % 6, hero.x, hero.z);
          if (g->state == ST_DEAD) kills++;
        }
      }
    }
    // allow chaining a new swing late in the animation, and cancel into movement after the hit
    if (t > 1.0f && (pressed.a || pressed.b)) { if (mag > 0) hero.rot = atan2f(dirX, dirZ); actor_set_state(&hero, ST_ATTACK); }
    else if (!t3d_anim_is_playing(&hero.rig.attack) || (t > 0.95f && mag > 0)) hero.state = ST_IDLE;
  } else if (hero.state == ST_HIT) {
    if (!t3d_anim_is_playing(&hero.rig.hit)) hero.state = ST_IDLE;
  }

  regenTimer += dt;
  if (regenTimer > 1.5f) { regenTimer = 0; if (hero.hp < hero.maxHp) hero.hp++; }
  actor_animate(&hero, dt, moveBlend, runBlend);
}

static void ghoul_update(Actor *g, float dt) {
  g->stateTime += dt;
  g->cooldown -= dt;
  float moveBlend = 0;
  float dx = hero.x - g->x, dz = hero.z - g->z, d = sqrtf(dx * dx + dz * dz);
  bool heroAlive = hero.state != ST_DEAD;

  switch (g->state) {
    case ST_IDLE: case ST_MOVE:
      if (heroAlive && d < 9.0f) {
        float target = atan2f(dx, dz);
        g->rot += wrap_angle(target - g->rot) * clampf(dt * 6.0f, 0, 1);
        if (d > 1.15f) {
          float spd = 1.7f;
          move_slide(&g->x, &g->z, dx / d * spd * dt, dz / d * spd * dt, 0.28f);
          g->state = ST_MOVE; moveBlend = 1;
        } else {
          g->state = ST_IDLE;
          if (g->cooldown <= 0) actor_set_state(g, ST_ATTACK);
        }
      } else g->state = ST_IDLE;
      break;
    case ST_ATTACK: {
      float t = t3d_anim_get_time(&g->rig.attack);
      if (!g->dealt && t > 0.42f) {
        g->dealt = true;
        float fx = sinf(g->rot), fz = cosf(g->rot);
        if (heroAlive && d < 1.6f && (dx * fx + dz * fz) / (d + 0.001f) > 0.3f) {
          hurt(&hero, 5 + rand() % 4, g->x, g->z);
          if (hero.state == ST_DEAD) gameMode = 2;
        }
      }
      if (!t3d_anim_is_playing(&g->rig.attack)) { g->state = ST_IDLE; g->cooldown = 0.8f + frand() * 0.8f; }
      break;
    }
    case ST_HIT:
      if (!t3d_anim_is_playing(&g->rig.hit)) { g->state = ST_IDLE; g->cooldown = 0.5f; }
      break;
    case ST_DEAD:
      if (g->stateTime > 3.5f) g->state = ST_GONE;
      break;
    case ST_GONE:
      if (g->stateTime > 6.0f) ghoul_spawn(g);
      break;
  }
  actor_animate(g, dt, moveBlend, 0);
}

// keep everybody from standing inside each other
static void separate(void) {
  Actor *all[MAX_GHOULS + 1]; int n = 0;
  all[n++] = &hero;
  for (int i = 0; i < MAX_GHOULS; i++) if (ghouls[i].state != ST_DEAD && ghouls[i].state != ST_GONE) all[n++] = &ghouls[i];
  for (int i = 0; i < n; i++) for (int j = i + 1; j < n; j++) {
    float dx = all[j]->x - all[i]->x, dz = all[j]->z - all[i]->z, d2 = dx * dx + dz * dz;
    if (d2 < 0.6f * 0.6f && d2 > 1e-6f) {
      float d = sqrtf(d2), push = (0.6f - d) * 0.5f;
      move_slide(&all[i]->x, &all[i]->z, -dx / d * push, -dz / d * push, 0.28f);
      move_slide(&all[j]->x, &all[j]->z, dx / d * push, dz / d * push, 0.28f);
    }
  }
}

#ifdef AUTOPLAY
// Test driver: press start, then walk to the nearest ghoul and fight it; wander between waypoints otherwise.
static void autoplay(float t, joypad_inputs_t *in, joypad_buttons_t *pressed) {
  static const float wp[][2] = {{0, 10}, {-8, 4}, {-9, -6}, {0, -6}, {8, -5}, {9, 6}};
  static int w = 0;
  memset(pressed, 0, sizeof(*pressed));
  in->stick_x = in->stick_y = 0;
  if (gameMode != 1) { if (fmodf(t, 1.0f) < 0.05f && t > 2.0f) pressed->start = 1; return; }
#ifdef AUTOPLAY_DIRS
  // stick test: right, left, up, down for 2.5 s each (label drawn on screen)
  static const int8_t sticks[4][2] = {{80, 0}, {-80, 0}, {0, 80}, {0, -80}};
  int phase = ((int)(t / 2.5f)) & 3;
  in->stick_x = sticks[phase][0]; in->stick_y = sticks[phase][1];
  return;
#endif
  Actor *best = NULL; float bd = 1e9f;
  for (int i = 0; i < MAX_GHOULS; i++) {
    Actor *g = &ghouls[i];
    if (g->state == ST_DEAD || g->state == ST_GONE) continue;
    float d = dist2(g, &hero); if (d < bd) { bd = d; best = g; }
  }
  float tx, tz;
  if (best && bd < 10.0f * 10.0f) { tx = best->x; tz = best->z; }
  else { tx = wp[w][0]; tz = wp[w][1]; float dx = tx - hero.x, dz = tz - hero.z; if (dx * dx + dz * dz < 1.0f) w = (w + 1) % 6; }
  float dx = tx - hero.x, dz = tz - hero.z, d = sqrtf(dx * dx + dz * dz) + 1e-4f;
  if (best && bd < 1.3f * 1.3f) { if (hero.state != ST_ATTACK) { pressed->a = 1; in->stick_x = 0; } }
  else {
    // world direction -> stick (inverse of the camera-relative mapping in hero_update)
    float fwdX = -sinf(CAM_YAW), fwdZ = -cosf(CAM_YAW), rightX = cosf(CAM_YAW), rightZ = -sinf(CAM_YAW);
    float sx = (dx * rightX + dz * rightZ) / d, sy = (dx * fwdX + dz * fwdZ) / d;
    in->stick_x = (int8_t)(sx * 80); in->stick_y = (int8_t)(sy * 80);
  }
}
#endif

// ---------------------------------------------------------------- HUD
static void hud_bar(int x, int y, int w, int h, float f, color_t c) {
  rdpq_set_prim_color(RGBA32(10, 8, 8, 255));
  rdpq_fill_rectangle(x - 1, y - 1, x + w + 1, y + h + 1);
  rdpq_set_prim_color(RGBA32(60, 20, 20, 255));
  rdpq_fill_rectangle(x, y, x + w, y + h);
  rdpq_set_prim_color(c);
  rdpq_fill_rectangle(x, y, x + (int)(w * clampf(f, 0, 1)), y + h);
}

int main(void) {
  debug_init_isviewer();
  debug_init_usblog();
  asset_init_compression(2);
  dfs_init(DFS_DEFAULT_LOCATION);

  display_init(RESOLUTION_320x240, DEPTH_16_BPP, FB_COUNT, GAMMA_NONE, FILTERS_RESAMPLE_ANTIALIAS_DEDITHER);
  display_set_fps_limit(30); // steady 30 like most N64 games, instead of wobbling between 28 and 40
  rdpq_init();
  joypad_init();
  audio_init(32000, 4);
  mixer_init(4);

  t3d_init((T3DInitParams){});
  rdpq_text_register_font(FONT_BUILTIN_DEBUG_MONO, rdpq_font_load_builtin(FONT_BUILTIN_DEBUG_MONO));
  T3DViewport viewport = t3d_viewport_create_buffered(FB_COUNT);

  wav64_t music;
  wav64_open(&music, "rom:/graveyard.wav64");
  wav64_set_loop(&music, true);
  wav64_play(&music, 0);
  mixer_ch_set_vol(0, 0.55f, 0.55f);

  // ---- models
  T3DModel *mArea = t3d_model_load("rom:/graveyard.t3dm");
  T3DModel *mHero = t3d_model_load("rom:/hero.t3dm");
  T3DModel *mGhoul = t3d_model_load("rom:/ghoul.t3dm");
  T3DModel *mShadow = t3d_model_load("rom:/shadow.t3dm");

  // the area is drawn per object (chunk) so off-screen chunks are skipped
  T3DModelIter it = t3d_model_iter_create(mArea, T3D_CHUNK_TYPE_OBJECT);
  while (t3d_model_iter_next(&it)) {
    rspq_block_begin();
    t3d_model_draw_object(it.object, NULL);
    it.object->userBlock = rspq_block_end();
  }

  actor_alloc(&hero);
  rig_init(&hero.rig, mHero, "Walk_Loop", "Jog_Fwd_Loop", "Sword_Attack", "Hit_Chest");
  for (int i = 0; i < MAX_GHOULS; i++) {
    actor_alloc(&ghouls[i]);
    rig_init(&ghouls[i].rig, mGhoul, "Walk_Loop", NULL, "Punch_Cross", "Hit_Head");
  }

  rspq_block_begin(); t3d_model_draw_skinned(mHero, &hero.rig.skel); rspq_block_t *dplHero = rspq_block_end();
  rspq_block_begin(); t3d_model_draw_skinned(mGhoul, &ghouls[0].rig.skel); rspq_block_t *dplGhoul = rspq_block_end();
  rspq_block_begin(); t3d_model_draw(mShadow); rspq_block_t *dplShadow = rspq_block_end();

  T3DMat4FP *areaMat = malloc_uncached(sizeof(T3DMat4FP));
  t3d_mat4fp_identity(areaMat);

  hero_reset();

  uint8_t colAmbient[4] = {46, 50, 74, 0xFF};
  uint8_t colMoon[4] = {120, 130, 175, 0xFF};
  T3DVec3 moonDir = {{-0.45f, 0.8f, 0.4f}};
  t3d_vec3_norm(&moonDir);
  const color_t fogColor = RGBA32(14, 15, 24, 0xFF);

  float lastTime = (float)get_ticks_us() / 1e6f;
  float time = 0;
  int fb = 0;
  T3DVec3 camTarget = {{hero.x * U, 0, hero.z * U}};

  for (;;) {
    fb = (fb + 1) % FB_COUNT;
    float now = (float)get_ticks_us() / 1e6f;
    float dt = clampf(now - lastTime, 0, 0.1f);
    lastTime = now; time += dt;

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

    if (gameMode == 0) {
      if (pressed.start || pressed.a) gameMode = 1;
      in.stick_x = in.stick_y = 0; pressed = (joypad_buttons_t){0};
    } else if (gameMode == 2) {
      if (hero.stateTime > 2.5f && (pressed.start || pressed.a)) { hero_reset(); gameMode = 1; }
      pressed = (joypad_buttons_t){0};
    }

    hero_update(dt, in, pressed);
    for (int i = 0; i < MAX_GHOULS; i++) ghoul_update(&ghouls[i], gameMode == 0 ? 0 : dt);
    separate();
#ifdef PROFILE
    uint64_t tUpd = get_ticks();
#endif

    // ---- camera: follows the hero smoothly from a fixed angle
    T3DVec3 want = {{hero.x * U, 0.8f * U, hero.z * U}};
    t3d_vec3_lerp(&camTarget, &camTarget, &want, clampf(dt * 5.0f, 0, 1));
    float cd = CAM_DIST * U;
    T3DVec3 camPos = {{
      camTarget.v[0] + sinf(CAM_YAW) * cosf(CAM_PITCH) * cd,
      camTarget.v[1] + sinf(CAM_PITCH) * cd,
      camTarget.v[2] + cosf(CAM_YAW) * cosf(CAM_PITCH) * cd,
    }};
    t3d_viewport_set_projection(&viewport, T3D_DEG_TO_RAD(42.0f), 0.5f * U, 30.0f * U);
    t3d_viewport_look_at(&viewport, &camPos, &camTarget, &(T3DVec3){{0, 1, 0}});

    actor_matrix(&hero, fb, 0);
    for (int i = 0; i < MAX_GHOULS; i++) {
      Actor *g = &ghouls[i];
      float sink = g->state == ST_GONE ? clampf(g->stateTime * 0.4f, 0, 2.0f) : 0; // the dead sink into the earth
      actor_matrix(g, fb, sink);
    }

    // ---- draw 3D
    rdpq_attach(display_get(), display_get_zbuf());
    t3d_frame_start();
    t3d_viewport_attach(&viewport);

    rdpq_mode_antialias(AA_MODE);
    rdpq_mode_fog(RDPQ_FOG_STANDARD);
    rdpq_set_fog_color(fogColor);
    t3d_screen_clear_color(fogColor);
    t3d_screen_clear_depth();
    t3d_fog_set_range(9.0f * U, 19.0f * U);
    t3d_fog_set_enabled(true);

    // area, culled per chunk. Its lighting is baked into the vertex colours (tools/build_area.mjs),
    // so it is drawn with a white ambient and no lights: much cheaper on the RSP.
    t3d_light_set_ambient((uint8_t[]){0xFF, 0xFF, 0xFF, 0xFF});
    t3d_light_set_count(0);
    rdpq_set_prim_color(RGBA32(255, 255, 255, 255));
    t3d_matrix_push(areaMat);
    {
      T3DFrustum frustum = viewport.viewFrustum;
      T3DModelState state = t3d_model_state_create();
      T3DModelIter iter = t3d_model_iter_create(mArea, T3D_CHUNK_TYPE_OBJECT);
      while (t3d_model_iter_next(&iter)) {
        if (!t3d_frustum_vs_aabb_s16(&frustum, iter.object->aabbMin, iter.object->aabbMax)) continue;
        t3d_model_draw_material(iter.object->material, &state);
        rspq_block_run(iter.object->userBlock);
      }
    }
    t3d_matrix_pop(1);

    // characters are lit live: ambient, moonlight and the nearest braziers, flickering
    t3d_light_set_ambient(colAmbient);
    t3d_light_set_directional(0, colMoon, &moonDir);
    int order[AREA_LIGHTS]; float dist[AREA_LIGHTS];
    for (int i = 0; i < AREA_LIGHTS; i++) {
      float dx = area_lights[i][0] - hero.x, dz = area_lights[i][2] - hero.z;
      dist[i] = dx * dx + dz * dz; order[i] = i;
    }
    for (int i = 0; i < AREA_LIGHTS; i++) for (int j = i + 1; j < AREA_LIGHTS; j++)
      if (dist[order[j]] < dist[order[i]]) { int t = order[i]; order[i] = order[j]; order[j] = t; }
    int nl = AREA_LIGHTS < POINT_LIGHTS ? AREA_LIGHTS : POINT_LIGHTS;
    for (int i = 0; i < nl; i++) {
      const float *l = area_lights[order[i]];
      float fl = 0.85f + 0.15f * sinf(time * 13.0f + order[i] * 2.1f) * sinf(time * 7.3f + order[i]);
      uint8_t c[4] = {255, (uint8_t)(150 * fl), (uint8_t)(60 * fl), 0xFF};
      t3d_light_set_point(1 + i, c, &(T3DVec3){{l[0] * U, l[1] * U, l[2] * U}}, 6.5f * U * fl, false);
    }
    t3d_light_set_count(1 + nl);

    // characters (skipped when outside the view)
    T3DFrustum charFrustum = viewport.viewFrustum;
    #define ON_SCREEN(a) t3d_frustum_vs_sphere(&charFrustum, &(T3DVec3){{(a)->x * U, 0.9f * U, (a)->z * U}}, 1.1f * U)
    rdpq_set_prim_color(RGBA32(255, 255, 255, 255));
    t3d_skeleton_use(&hero.rig.skel);
    t3d_matrix_push(&hero.mat[fb]);
    rspq_block_run(dplHero);
    t3d_matrix_pop(1);

    for (int i = 0; i < MAX_GHOULS; i++) {
      Actor *g = &ghouls[i];
      if (g->state == ST_GONE && g->stateTime > 5.0f) continue;
      if (!ON_SCREEN(g)) continue;
      // ghouls: pale, greenish dead skin; flash red when struck
      bool flash = g->state == ST_HIT && g->stateTime < 0.12f;
      rdpq_set_prim_color(flash ? RGBA32(255, 90, 80, 255) : RGBA32(170, 200, 160, 255));
      t3d_skeleton_use(&g->rig.skel);
      t3d_matrix_push(&g->mat[fb]);
      rspq_block_run(dplGhoul);
      t3d_matrix_pop(1);
    }

    // blob shadows (blended, drawn last)
    rdpq_set_prim_color(RGBA32(0, 0, 0, 110));
    t3d_matrix_push(&hero.shadowMat[fb]); rspq_block_run(dplShadow); t3d_matrix_pop(1);
    for (int i = 0; i < MAX_GHOULS; i++) {
      if (ghouls[i].state == ST_GONE || !ON_SCREEN(&ghouls[i])) continue;
      t3d_matrix_push(&ghouls[i].shadowMat[fb]); rspq_block_run(dplShadow); t3d_matrix_pop(1);
    }

    // ---- 2D
    rdpq_sync_pipe();
    rdpq_set_mode_standard();
    rdpq_mode_combiner(RDPQ_COMBINER_FLAT);
    hud_bar(16, 212, 96, 7, (float)hero.hp / hero.maxHp, RGBA32(200, 30, 30, 255));
    rdpq_text_printf(NULL, FONT_BUILTIN_DEBUG_MONO, 16, 206, "LIFE %d/%d", hero.hp, hero.maxHp);
    rdpq_text_printf(NULL, FONT_BUILTIN_DEBUG_MONO, 232, 206, "SLAIN %d", kills);
    rdpq_text_printf(NULL, FONT_BUILTIN_DEBUG_MONO, 252, 20, "%.0f FPS", display_get_fps());

    if (gameMode == 0) {
      rdpq_text_printf(NULL, FONT_BUILTIN_DEBUG_MONO, 124, 92, "A N A R O C H");
      rdpq_text_printf(NULL, FONT_BUILTIN_DEBUG_MONO, 108, 106, "the graveyard gate");
      if (((int)(time * 2)) & 1) rdpq_text_printf(NULL, FONT_BUILTIN_DEBUG_MONO, 120, 140, "PRESS START");
    } else if (gameMode == 2 && hero.stateTime > 2.5f) {
      rdpq_text_printf(NULL, FONT_BUILTIN_DEBUG_MONO, 128, 100, "YOU HAVE DIED");
      rdpq_text_printf(NULL, FONT_BUILTIN_DEBUG_MONO, 92, 116, "press START to rise again");
    }

#ifdef AUTOPLAY_DIRS
    { static const char *names[4] = {"RIGHT", "LEFT", "UP", "DOWN"};
      rdpq_text_printf(NULL, FONT_BUILTIN_DEBUG_MONO, 140, 40, "STICK %s", names[((int)(time / 2.5f)) & 3]); }
#endif
#ifdef PROFILE
    // CPU update / CPU draw submit / RSP+RDP finishing after submit (ms, smoothed). The wait serialises CPU and GPU,
    // so the sum is roughly the frame time without overlap.
    static float pUpd, pSub, pGpu;
    uint64_t tSub = get_ticks();
    rdpq_text_printf(NULL, FONT_BUILTIN_DEBUG_MONO, 16, 20, "upd %.1f sub %.1f gpu %.1f", pUpd, pSub, pGpu);
    rdpq_text_printf(NULL, FONT_BUILTIN_DEBUG_MONO, 16, 30, "lights %d aa %d", POINT_LIGHTS, (int)AA_MODE);
    rspq_wait();
    uint64_t tGpu = get_ticks();
    pUpd = pUpd * 0.9f + TICKS_TO_US(tUpd - tFrame) / 1000.0f * 0.1f;
    pSub = pSub * 0.9f + TICKS_TO_US(tSub - tUpd) / 1000.0f * 0.1f;
    pGpu = pGpu * 0.9f + TICKS_TO_US(tGpu - tSub) / 1000.0f * 0.1f;
#endif

    rdpq_detach_show();
  }
  return 0;
}
