#include <math.h>
#include "splash.h"
#include "splash_guy.h"

#define GROUND 330.0f                  // the floor's line on the 640x480 layout
#define WALK_X0 610.0f                 // where he walks in from, and how fast (his walk played at 0.6: 60 px/s)
#define WALK_V 60.0f
#define WALK_RATE 0.6f
// the story, in seconds
#define T_CREEP 1.0f                   // the tentacle's tip slides out of the dark along the floor
#define T_LUNGE 2.3f                   // it strikes at his ankle
#define T_GRAB 2.55f                   // it has him: he is struck
#define T_FALL (T_GRAB + 0.33f)        // he falls (his feet pulled from under him)
#define FALL_RATE 1.7f
#define T_DRAG 3.3f                    // he is dragged off into the dark, faster and faster
#define DRAG_ACC 520.0f
#define T_GLEAM 5.3f                   // the words left behind: a gleam across them
#define T_OUT 6.9f                     // the fade out
#define T_END 7.6f

static sprite_t *guy[3], *tent, *sucker, *logo, *glowSpr;
static float T;
static bool thud;
static float clampf_(float v, float lo, float hi) { return v < lo ? lo : v > hi ? hi : v; }
static float S_;

void splash_start(void) {
  char fn[32];
  for (int i = 0; i < 3; i++) { snprintf(fn, sizeof fn, "rom:/sg_%d.sprite", i); guy[i] = sprite_load(fn); }
  tent = sprite_load("rom:/title_tent.sprite");
  sucker = sprite_load("rom:/title_sucker.sprite");
  logo = sprite_load("rom:/title_tenta.sprite");
  glowSpr = sprite_load("rom:/tg_spot.sprite");
  T = 0; thud = false;
}
static void splash_free(void) {
  rspq_wait();
  for (int i = 0; i < 3; i++) sprite_free(guy[i]);
  sprite_free(tent); sprite_free(sucker); sprite_free(logo); sprite_free(glowSpr);
}

// where he is (his feet), which picture (anim, frame), now
static float guy_x(void) {
  if (T < T_GRAB) return WALK_X0 - WALK_V * T;
  float x = WALK_X0 - WALK_V * T_GRAB;
  if (T > T_DRAG) x -= 0.5f * DRAG_ACC * (T - T_DRAG) * (T - T_DRAG) + 12 * (T - T_DRAG);
  return x;
}
static void guy_frame(int *a, int *f) {
  if (T < T_GRAB) { *a = 0; *f = (int)(T * WALK_RATE / sgAnim[0].secs * sgAnim[0].frames) % sgAnim[0].frames; }
  else if (T < T_FALL) { *a = 1; *f = (int)clampf_((T - T_GRAB) / sgAnim[1].secs * sgAnim[1].frames, 0, sgAnim[1].frames - 1); }
  else { *a = 2; *f = (int)clampf_((T - T_FALL) * FALL_RATE / sgAnim[2].secs * (sgAnim[2].frames - 1), 0, sgAnim[2].frames - 1); }
}

int splash_update(float dt, bool skip) {
  float was = T; T += dt;
  int ev = 0;
  if (was < T_LUNGE && T >= T_LUNGE) ev |= SPLASH_GROWL;
  if (was < T_GRAB && T >= T_GRAB) ev |= SPLASH_GRAB;
  if (was < T_FALL && T >= T_FALL) ev |= SPLASH_SCREAM;     // (his feet go: he screams as he is pulled)
  if (!thud && T > T_FALL) { int a, f; guy_frame(&a, &f); if (f >= 6) { thud = true; ev |= SPLASH_THUD; } }
  if (T >= T_END || (skip && T > 0.6f)) { splash_free(); ev |= SPLASH_DONE; }
  return ev;
}

// ---------------------------------------------------------------- drawing
// how lit a place is: the cold light falls on the right; the left is the dark the tentacle lives in
static float lit_at(float x) { return 0.22f + 0.78f * expf(-(x - 470) * (x - 470) / (2 * 150.0f * 150.0f)); }
static void glow(float x, float y, float sx, float sy, color_t c) {   // the soft round light, stretched, centred at (x, y)
  float k = 32.0f / glowSpr->width;                   // (sx, sy: in 32-pixel rounds)
  rdpq_set_prim_color(c);
  rdpq_sprite_blit(glowSpr, (x - 16 * sx) * S_, (y - 16 * sy) * S_, &(rdpq_blitparms_t){ .scale_x = sx * k * S_, .scale_y = sy * k * S_ });
}
static void glow_mode(void) {
  rdpq_set_mode_standard(); rdpq_mode_filter(FILTER_BILINEAR); rdpq_mode_blender(RDPQ_BLENDER_MULTIPLY);
  rdpq_mode_dithering(DITHER_NOISE_NOISE);           // (the 16-bit screen bands a soft light: dithered, it does not)
  rdpq_mode_combiner(RDPQ_COMBINER1((0, 0, 0, PRIM), (TEX0, 0, PRIM, 0)));
}
static void pic_mode(void) {
  rdpq_set_mode_standard(); rdpq_mode_filter(FILTER_BILINEAR); rdpq_mode_blender(RDPQ_BLENDER_MULTIPLY);
  rdpq_mode_combiner(RDPQ_COMBINER1((TEX0, 0, PRIM, 0), (TEX0, 0, PRIM, 0)));
}
static void disc(sprite_t *s, float x, float y, float r, float k, float a) {
  uint8_t v = (uint8_t)(clampf_(k, 0, 1) * 255);
  rdpq_set_prim_color(RGBA32(v, v, v, (uint8_t)(255 * a)));
  float sc = r / (s->width / 2.0f);
  rdpq_sprite_blit(s, (x - r) * S_, (y - r) * S_, &(rdpq_blitparms_t){ .scale_x = sc * S_, .scale_y = sc * S_ });
}

// the tentacle: from out of the dark (left, low) to its tip, waving; `coil`: wound round the ankle at the tip (back half
// or front half of the turns)
#define TN 110
static void tentacle(float tx, float ty, float arch, float amp, float fade, int coil) {
  float bx = -90, by = GROUND + 14;
  float dx = tx - bx, dy = ty - by, len = sqrtf(dx * dx + dy * dy) + 1e-3f, nx = -dy / len, ny = dx / len;
  if (coil == 0) {
    for (int i = 0; i <= TN; i++) {
      float s = (float)i / TN;
      float w = amp * sinf(3.14159f * s) * sinf(6.2832f * (1.3f * s - 1.4f * T)) * (1 - 0.4f * s);
      float x = bx + dx * s + nx * w, y = by + dy * s + ny * w - arch * sinf(3.14159f * s);
      float r = 30 * (1 - 0.82f * s) + 2.5f;
      disc(tent, x, y, r, 0.35f + lit_at(x) * 0.9f, fade);
      if (i % 7 == 3 && s > 0.12f && s < 0.95f) disc(sucker, x + 0.2f * r, y + 0.55f * r, r * 0.38f, 0.3f + lit_at(x) * 0.8f, fade);   // (along its underside)
    }
  } else {                                             // the coil round the ankle: a squashed ring of turns
    for (int i = 0; i <= 26; i++) {
      float a = -1.5708f + i * 6.2832f * 1.3f / 26, back = sinf(a) < 0;
      if ((coil == 1) != back) continue;
      float x = tx + cosf(a) * 9, y = ty + sinf(a) * 4 - i * 0.12f;
      disc(tent, x, y, 4.2f, (0.35f + lit_at(x) * 0.9f) * (back ? 0.65f : 1.1f), fade);
    }
  }
}

void splash_draw(float S) {
  S_ = S;
  float W = display_get_width(), H = display_get_height();
  rdpq_set_mode_fill(RGBA32(2, 2, 4, 255)); rdpq_fill_rectangle(0, 0, W, H);
  float fade = clampf_(T / 0.6f, 0, 1) * (1 - clampf_((T - T_OUT) / (T_END - T_OUT), 0, 1));

  // the floor and the light: a cold light from above on the right, dark to the left
  rdpq_set_mode_standard(); rdpq_mode_combiner(RDPQ_COMBINER_FLAT); rdpq_mode_blender(RDPQ_BLENDER_MULTIPLY);
  for (int k = 0; k < 12; k++) {
    rdpq_set_prim_color(RGBA32(14, 16, 22, (uint8_t)(fade * (110 - k * 8))));
    rdpq_fill_rectangle(0, (GROUND + k * 12) * S, W, (GROUND + k * 12 + 12) * S);
  }
  glow_mode();
  glow(470, GROUND - 120, 26, 18, RGBA32(120, 140, 175, (uint8_t)(fade * 60)));
  glow(470, GROUND + 4, 30, 4.5f, RGBA32(150, 165, 200, (uint8_t)(fade * 110)));
  glow(-20, GROUND - 20, 18, 10, RGBA32(60, 10, 40, (uint8_t)(fade * 90)));          // something living in the dark, left

  // the words, uncovered where he has been dragged (to the right of him), a soft edge, a cold glow at the edge
  float gx = guy_x();
  float lx = 320 - logo->width / 2.0f, ly = GROUND - 186;
  float rx = T < T_DRAG ? 9999 : gx + 70;
  if (rx < lx + logo->width) {
    pic_mode();
    int s0 = (int)clampf_(rx - lx, 0, logo->width);
    float gl = T > T_GLEAM && T < T_GLEAM + 0.9f ? sinf((T - T_GLEAM) / 0.9f * 3.14159f) : 0;
    uint8_t v = (uint8_t)(225 + 30 * gl);
    rdpq_set_prim_color(RGBA32(v, v, v, (uint8_t)(255 * fade)));
    if (s0 < logo->width) rdpq_sprite_blit(logo, (lx + s0) * S, ly * S, &(rdpq_blitparms_t){ .s0 = s0, .width = logo->width - s0, .scale_x = S, .scale_y = S });
    for (int k = 1; k <= 4; k++) {                     // the soft edge: four strips fainter toward him
      int a0 = s0 - k * 6; if (a0 + 6 <= 0 || a0 >= logo->width) continue;
      int c0 = a0 < 0 ? 0 : a0, wv = a0 + 6 - c0;
      rdpq_set_prim_color(RGBA32(v, v, v, (uint8_t)(255 * fade * (1 - k / 5.0f))));
      rdpq_sprite_blit(logo, (lx + c0) * S, ly * S, &(rdpq_blitparms_t){ .s0 = c0, .width = wv, .scale_x = S, .scale_y = S });
    }
    if (T < T_GLEAM) { glow_mode(); glow(rx - 4, ly + 140, 3, 9, RGBA32(110, 150, 255, (uint8_t)(fade * 120 * clampf_((lx + logo->width - rx) / 60, 0, 1)))); }
  }

  // the tentacle: creeping, striking, holding (wound round his ankle) and pulling
  int a, f; guy_frame(&a, &f);
  float ax = gx + sgAnkle[a][f][0], ay = GROUND + sgAnkle[a][f][1];
  float tx, ty, arch, amp; bool held = T >= T_GRAB;
  if (T < T_CREEP) { tx = -60; ty = GROUND + 4; arch = 0; amp = 4; }
  else if (T < T_LUNGE) { float k = (T - T_CREEP) / (T_LUNGE - T_CREEP); tx = -60 + k * 150; ty = GROUND + 2 - 3 * sinf(T * 9); arch = 4; amp = 10; }
  else if (!held) { float k = (T - T_LUNGE) / (T_GRAB - T_LUNGE); k = k * k * (3 - 2 * k); tx = 90 + (ax - 90) * k; ty = GROUND + (ay - GROUND) * k - 50 * sinf(k * 3.14159f); arch = 30 * (1 - k) + 8; amp = 8; }
  else { tx = ax; ty = ay; arch = T < T_DRAG ? 10 : 4; amp = T < T_DRAG ? 7 : 4; }   // (taut while it pulls)
  glow_mode(); glow(gx, GROUND + 2, 4.2f, 0.9f, RGBA32(0, 0, 0, (uint8_t)(fade * 140)));   // his shadow
  pic_mode();
  if (T >= T_CREEP) tentacle(tx, ty, arch, amp, fade, 0);
  if (held) tentacle(tx, ty, 0, 0, fade, 1);

  // him: lit by where he is (dragged off into the dark)
  if (gx > -120) {
    const typeof(sgAnim[0]) *an = &sgAnim[a];
    float k = lit_at(gx);
    float bob = T > T_DRAG ? sinf(T * 23) * 1.2f : 0;
    uint8_t v = (uint8_t)(clampf_(k, 0, 1) * 255);
    rdpq_set_prim_color(RGBA32(v, v, (uint8_t)(v * 0.95f + 12 > 255 ? 255 : v * 0.95f + 12), (uint8_t)(255 * fade)));
    rdpq_sprite_blit(guy[a], (gx - SG_W / 2.0f + an->x0) * S, (GROUND - SG_ANCHOR_Y + an->y0 + bob) * S,
                     &(rdpq_blitparms_t){ .s0 = (f % an->cols) * an->cw, .t0 = (f / an->cols) * an->ch, .width = an->cw, .height = an->ch, .scale_x = S, .scale_y = S });
  }
  if (held) tentacle(tx, ty, 0, 0, fade, 2);           // the coil's front turns, over his leg

  rdpq_set_mode_standard();
  rdpq_mode_combiner(RDPQ_COMBINER_FLAT);
}
