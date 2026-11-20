#include <math.h>
#include "splash.h"
#include "splash_guy.h"

// The studio's splash, in the game's own mood: a man of today walks in under a cold light; a tentacle creeps out of the
// dark on the left, rears and drives through his stomach (its tip out of his back), lifts him off the floor while his
// blood runs and pools and the light turns red, then yanks him back into the dark, leaving a trail. The studio's mark
// fades in over the red.

#define GROUND 330.0f                  // the floor's line on the 640x480 layout
#define WALK_X0 610.0f                 // where he walks in from, and how fast (his walk played at 0.6: 60 px/s)
#define WALK_V 60.0f
#define WALK_RATE 0.6f
#define BELLY_Y 76.0f                  // his stomach above his feet, and in front of his middle (he faces left)
#define BELLY_DX -12.0f
// the story, in seconds
#define T_CREEP 1.0f                   // the tentacle's tip slides out of the dark along the floor
#define T_REAR 2.2f                    // it rears up, coiling back
#define T_STAB 2.75f                   // it strikes: through him
#define T_LIFT (T_STAB + 0.35f)        // it lifts him off his feet, his blood running
#define T_PULL 4.4f                    // it yanks him back into the dark
#define PULL_ACC 900.0f
#define T_FIGHT 2.0f                   // he fights it, held up: four times it drags him, four times he strikes at it
#define T_GLEAM 7.4f                   // the words left behind: a gleam across them
#define T_OUT 9.0f                     // the fade out
#define T_END 9.7f

static sprite_t *guy[5], *tent, *sucker, *logo, *glowSpr;
static float T;
static float clampf_(float v, float lo, float hi) { return v < lo ? lo : v > hi ? hi : v; }
static float S_;
// his blood: drops flying and falling; spots where they land (the pool under him, the trail he leaves)
#define DROPS 90
#define SPOTS 48
static struct { float x, y, vx, vy; bool on; } drop[DROPS];
static struct { float x, r; } spot[SPOTS];
static int nSpots;
static unsigned seed = 12345;
static float rnd(void) { seed = seed * 1103515245u + 12345u; return ((seed >> 8) & 0xFFFF) / 65535.0f; }

void splash_start(void) {
  char fn[32];
  for (int i = 0; i < 5; i++) { snprintf(fn, sizeof fn, "rom:/sg_%d.sprite", i); guy[i] = sprite_load(fn); }
  tent = sprite_load("rom:/title_tent.sprite");
  sucker = sprite_load("rom:/title_sucker.sprite");
  logo = sprite_load("rom:/title_tenta.sprite");
  glowSpr = sprite_load("rom:/tg_spot.sprite");
  T = 0; nSpots = 0;
  for (int i = 0; i < DROPS; i++) drop[i].on = false;
}
static void splash_free(void) {
  rspq_wait();
  for (int i = 0; i < 5; i++) sprite_free(guy[i]);
  sprite_free(tent); sprite_free(sucker); sprite_free(logo); sprite_free(glowSpr);
}

// where his feet are, how high he is held, which picture (anim, frame), now
static float guy_x(void) {
  if (T < T_STAB) return WALK_X0 - WALK_V * T;
  float x = WALK_X0 - WALK_V * T_STAB;
  if (T > T_PULL) {
    float d = T - T_PULL;
    if (d < T_FIGHT) {                                   // four jerks, a half second each: a yank, then he holds and strikes
      int k = (int)(d / 0.5f); float u = clampf_((d / 0.5f - k) / 0.3f, 0, 1); u = u * u * (3 - 2 * u);
      x -= 62.5f * (k + u);
    } else x -= 250 + 0.5f * PULL_ACC * 1.6f * (d - T_FIGHT) * (d - T_FIGHT);   // (then it has him: dragged off, still fighting)
  }
  return x;
}
static float guy_lift(void) {
  if (T < T_LIFT) return 0;
  float k = clampf_((T - T_LIFT) / 0.6f, 0, 1); k = k * k * (3 - 2 * k);
  float jolt = 0;
  if (T > T_PULL && T < T_PULL + T_FIGHT) { float d = T - T_PULL, u = d / 0.5f - (int)(d / 0.5f); jolt = u < 0.3f ? sinf(u / 0.3f * 3.14159f) * 6 : 0; }   // (each yank jolts him)
  return 34 * k + (T < T_PULL ? sinf(T * 31) * 1.5f : sinf(T * 23) * 2.5f) - jolt;   // (held up, twitching; then thrashing)
}
static void guy_frame(int *a, int *f) {
  if (T < T_STAB) { *a = 0; *f = (int)(T * WALK_RATE / sgAnim[0].secs * sgAnim[0].frames) % sgAnim[0].frames; }
  else if (T < T_PULL) { *a = 1; *f = (int)clampf_((T - T_STAB) / sgAnim[1].secs * sgAnim[1].frames, 0, sgAnim[1].frames - 1); }   // (held on it)
  else {                                                 // dragged: he strikes at it, jab, cross, jab, cross, and on as it takes him
    float d = T - T_PULL; int k = (int)(d / 0.5f); float u = d / 0.5f - k;
    if (d < T_FIGHT && u < 0.3f) { *a = 1; *f = sgAnim[1].frames - 1; }   // (yanked: struck again)
    else { *a = 3 + (k & 1); float v = d < T_FIGHT ? (u - 0.3f) / 0.7f : fmodf(d * 2.2f, 1.0f); *f = (int)clampf_(v * sgAnim[*a].frames, 0, sgAnim[*a].frames - 1); }
  }
}
static void wound(float *x, float *y) { *x = guy_x() + BELLY_DX; *y = GROUND - BELLY_Y - guy_lift(); }

static void bleed(float x, float y, int n, float spread, float push) {
  for (int k = 0; k < n; k++) for (int i = 0; i < DROPS; i++) if (!drop[i].on) {
    drop[i].on = true; drop[i].x = x + (rnd() - 0.5f) * 6; drop[i].y = y + (rnd() - 0.5f) * 6;
    drop[i].vx = (rnd() - 0.5f) * spread + push; drop[i].vy = -rnd() * spread * 0.8f;
    break;
  }
}

int splash_update(float dt, bool skip) {
  float was = T; T += dt;
  int ev = 0;
  if (was < T_REAR && T >= T_REAR) ev |= SPLASH_GROWL;
  if (was < T_STAB && T >= T_STAB) {                  // through him: a burst of blood both ways
    float x, y; wound(&x, &y);
    bleed(x, y, 26, 260, -40); bleed(x + 30, y, 18, 200, 120);
    ev |= SPLASH_GRAB;
  }
  if (was < T_STAB + 0.15f && T >= T_STAB + 0.15f) ev |= SPLASH_SCREAM;
  if (was < T_PULL && T >= T_PULL) ev |= SPLASH_THUD;
  if (T > T_STAB && T < T_PULL + T_FIGHT + 0.6f && rnd() < (T < T_PULL ? 0.55f : 0.9f)) {   // it runs from him, onto the floor (and as he is pulled)
    float x, y; wound(&x, &y); bleed(x + 4, y + 6, 1, 40, T > T_PULL ? 60 : 0);
  }
  for (int i = 0; i < DROPS; i++) if (drop[i].on) {   // the drops fall; where they land, the floor is red
    drop[i].vy += 900 * dt; drop[i].x += drop[i].vx * dt; drop[i].y += drop[i].vy * dt;
    if (drop[i].y >= GROUND + 4) {
      drop[i].on = false;
      int best = -1;
      for (int k = 0; k < nSpots; k++) if (fabsf(spot[k].x - drop[i].x) < spot[k].r * 0.6f) best = k;
      if (best >= 0) { if (spot[best].r < 70) spot[best].r += 1.6f; }
      else if (nSpots < SPOTS) { spot[nSpots].x = drop[i].x; spot[nSpots].r = 5 + rnd() * 4; nSpots++; }
    }
  }
  if (T >= T_END || (skip && T > 0.6f)) { splash_free(); ev |= SPLASH_DONE; }
  return ev;
}

// ---------------------------------------------------------------- drawing
// how lit a place is: the light falls on the right; the left is the dark the tentacle lives in. After the blow, red.
static float lit_at(float x) { return 0.22f + 0.78f * expf(-(x - 470) * (x - 470) / (2 * 150.0f * 150.0f)); }
static float red_k(void) { return clampf_((T - T_STAB) / 0.9f, 0, 1); }
static color_t light_col(int r0, int g0, int b0, int r1, int g1, int b1, float a) {
  float k = red_k();
  return RGBA32((uint8_t)(r0 + (r1 - r0) * k), (uint8_t)(g0 + (g1 - g0) * k), (uint8_t)(b0 + (b1 - b0) * k), (uint8_t)a);
}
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
  float rk = red_k();
  rdpq_set_prim_color(RGBA32(v, (uint8_t)(v * (1 - 0.35f * rk)), (uint8_t)(v * (1 - 0.45f * rk)), (uint8_t)(255 * a)));
  float sc = r / (s->width / 2.0f);
  rdpq_sprite_blit(s, (x - r) * S_, (y - r) * S_, &(rdpq_blitparms_t){ .scale_x = sc * S_, .scale_y = sc * S_ });
}

// the tentacle: from out of the dark (left, low) to (tx, ty), waving; drawn from s0 to s1 of its length (the part in
// front of him, the part behind)
#define TN 120
static void tentacle(float tx, float ty, float arch, float amp, float fade, float s0, float s1) {
  float bx = -90, by = GROUND + 14;
  float dx = tx - bx, dy = ty - by, len = sqrtf(dx * dx + dy * dy) + 1e-3f, nx = -dy / len, ny = dx / len;
  for (int i = (int)(s0 * TN); i <= (int)(s1 * TN); i++) {
    float s = (float)i / TN;
    float w = amp * sinf(3.14159f * s) * sinf(6.2832f * (1.3f * s - 1.4f * T)) * (1 - 0.4f * s);
    float x = bx + dx * s + nx * w, y = by + dy * s + ny * w - arch * sinf(3.14159f * s);
    float r = 30 * (1 - 0.8f * s) + 3.0f;
    disc(tent, x, y, r, 0.35f + lit_at(x) * 0.9f, fade);
    if (i % 7 == 3 && s > 0.12f && s < 0.92f) disc(sucker, x + 0.2f * r, y + 0.55f * r, r * 0.38f, 0.3f + lit_at(x) * 0.8f, fade);   // (along its underside)
  }
}

void splash_draw(float S) {
  S_ = S;
  float W = display_get_width(), H = display_get_height();
  rdpq_set_mode_fill(RGBA32(2, 2, 4, 255)); rdpq_fill_rectangle(0, 0, W, H);
  float fade = clampf_(T / 0.6f, 0, 1) * (1 - clampf_((T - T_OUT) / (T_END - T_OUT), 0, 1));
  float rk = red_k();

  // the floor and the light: cold from above on the right, dark to the left; after the blow, a red light
  rdpq_set_mode_standard(); rdpq_mode_combiner(RDPQ_COMBINER_FLAT); rdpq_mode_blender(RDPQ_BLENDER_MULTIPLY);
  for (int k = 0; k < 12; k++) {
    rdpq_set_prim_color(light_col(14, 16, 22, 34, 8, 8, fade * (110 - k * 8)));
    rdpq_fill_rectangle(0, (GROUND + k * 12) * S, W, (GROUND + k * 12 + 12) * S);
  }
  glow_mode();
  glow(470, GROUND - 120, 26, 18, light_col(120, 140, 175, 190, 30, 24, fade * (60 + 40 * rk)));
  glow(470, GROUND + 4, 30, 4.5f, light_col(150, 165, 200, 200, 40, 30, fade * 110));
  glow(-20, GROUND - 20, 18, 10, RGBA32(60, 10, 40, (uint8_t)(fade * 90)));          // something living in the dark, left
  // the blood on the floor: dark red rounds, flattened
  for (int k = 0; k < nSpots; k++) glow(spot[k].x, GROUND + 5, spot[k].r / 16.0f, spot[k].r / 70.0f + 0.25f, RGBA32(110, 4, 6, (uint8_t)(fade * 230)));

  // the red: a wash over the scene once he is struck, deepest as he is pulled away
  float wash = rk * (0.18f + 0.22f * clampf_((T - T_PULL) / 0.8f, 0, 1));
  if (wash > 0.01f) {
    rdpq_set_mode_standard(); rdpq_mode_combiner(RDPQ_COMBINER_FLAT); rdpq_mode_blender(RDPQ_BLENDER_MULTIPLY);
    rdpq_set_prim_color(RGBA32(120, 0, 0, (uint8_t)(255 * wash * fade)));
    rdpq_fill_rectangle(0, 0, W, H);
  }
  // the studio's mark, behind him: uncovered where he is dragged from (to the right of him), a soft edge, a red glow at it
  {
    float lx = 320 - logo->width / 2.0f, ly = GROUND - 196;
    float rx = T < T_PULL ? 9999 : guy_x() + 70;
    if (rx < lx + logo->width) {
      pic_mode();
      int s0 = (int)clampf_(rx - lx, 0, logo->width);
      float gl = T > T_GLEAM && T < T_GLEAM + 0.9f ? sinf((T - T_GLEAM) / 0.9f * 3.14159f) : 0;
      uint8_t v = (uint8_t)(225 + 30 * gl);
      rdpq_set_prim_color(RGBA32(v, v, v, (uint8_t)(255 * fade)));
      if (s0 < logo->width) rdpq_sprite_blit(logo, (lx + s0) * S, ly * S, &(rdpq_blitparms_t){ .s0 = s0, .width = logo->width - s0, .scale_x = S, .scale_y = S });
      for (int k = 1; k <= 4; k++) {                   // the soft edge: four strips fainter toward him
        int a0 = s0 - k * 6; if (a0 + 6 <= 0 || a0 >= logo->width) continue;
        int c0 = a0 < 0 ? 0 : a0, wv = a0 + 6 - c0;
        rdpq_set_prim_color(RGBA32(v, v, v, (uint8_t)(255 * fade * (1 - k / 5.0f))));
        rdpq_sprite_blit(logo, (lx + c0) * S, ly * S, &(rdpq_blitparms_t){ .s0 = c0, .width = wv, .scale_x = S, .scale_y = S });
      }
      if (s0 > 0) { glow_mode(); glow(rx - 4, ly + 120, 3, 9, RGBA32(220, 40, 30, (uint8_t)(fade * 120 * clampf_((lx + logo->width - rx) / 60, 0, 1)))); }
    }
  }

  // the tentacle: creeping, rearing, through him, holding him up, pulling him into the dark
  int a, f; guy_frame(&a, &f);
  float gx = guy_x(), lift = guy_lift(), wx, wy; wound(&wx, &wy);
  float tx, ty, arch, amp; bool through = T >= T_STAB;
  if (T < T_CREEP) { tx = -60; ty = GROUND + 4; arch = 0; amp = 4; }
  else if (T < T_REAR) { float k = (T - T_CREEP) / (T_REAR - T_CREEP); tx = -60 + k * 170; ty = GROUND + 2 - 3 * sinf(T * 9); arch = 4; amp = 10; }
  else if (!through) { float k = (T - T_REAR) / (T_STAB - T_REAR); float e = k * k * k; tx = 110 + (wx + 46 - 110) * e - 30 * (1 - k) * sinf(k * 3.14159f); ty = GROUND - 120 * sinf(k * 3.14159f) + (wy - GROUND) * e; arch = 50 * (1 - e) + 6; amp = 6; }
  else { tx = wx + 46; ty = wy - 4; arch = 6; amp = 3; }   // (taut, its tip out of his back)
  float sIn = 1.0f;                                    // the length up to where it enters him: drawn over him
  if (through) { float bx = -90, dxx = tx - bx; sIn = clampf_((wx - bx) / dxx, 0, 1); }
  glow_mode(); glow(gx, GROUND + 2, 4.2f * (1 - lift / 80), 0.9f, RGBA32(0, 0, 0, (uint8_t)(fade * 140)));   // his shadow
  pic_mode();
  if (T >= T_CREEP) tentacle(tx, ty, arch, amp, fade, through ? sIn : 0, 1);   // (the tip behind him, out of his back)

  // him: lit by where he is, held up, then flung into the dark
  if (gx > -140) {
    const typeof(sgAnim[0]) *an = &sgAnim[a];
    float k = lit_at(gx);
    uint8_t v = (uint8_t)(clampf_(k, 0, 1) * 255);
    rdpq_set_prim_color(RGBA32(v, (uint8_t)(v * (1 - 0.3f * rk)), (uint8_t)(v * (1 - 0.35f * rk)), (uint8_t)(255 * fade)));
    rdpq_sprite_blit(guy[a], (gx - SG_W / 2.0f + an->x0) * S, (GROUND - SG_ANCHOR_Y + an->y0 - lift) * S,
                     &(rdpq_blitparms_t){ .s0 = (f % an->cols) * an->cw, .t0 = (f / an->cols) * an->ch, .width = an->cw, .height = an->ch, .scale_x = S, .scale_y = S });
  }
  if (T >= T_CREEP && through) tentacle(tx, ty, arch, amp, fade, 0, sIn);   // (the length in front of him, into his stomach)
  if (through) { glow_mode(); glow(wx, wy, 0.6f, 0.6f, RGBA32(150, 0, 0, (uint8_t)(fade * 220))); }   // the wound

  // his blood in the air
  rdpq_set_mode_standard(); rdpq_mode_combiner(RDPQ_COMBINER_FLAT);
  rdpq_set_prim_color(RGBA32(150, 6, 8, 255));
  for (int i = 0; i < DROPS; i++) if (drop[i].on) rdpq_fill_rectangle((drop[i].x - 1.5f) * S, (drop[i].y - 1.5f) * S, (drop[i].x + 1.5f) * S, (drop[i].y + 2.5f) * S);

  rdpq_set_mode_standard();
  rdpq_mode_combiner(RDPQ_COMBINER_FLAT);
}
