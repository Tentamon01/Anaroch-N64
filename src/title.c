#include <math.h>
#include <string.h>
#include "title.h"
#include "title_layers.h"

#define LOOP 24.0f                   // seconds: everything in the scene repeats after this (all its periods divide it)
#define TAU 6.2831853f
#define PX 36.0f                     // pixels the nearest layer (depth 1) drifts sideways, and up and down
#define PY 10.0f
// the intro, in seconds: the underline drawn out, the logo summoned, the scene unveiled, PRESS START
#define UL_T0 0.35f
#define UL_T1 0.67f
#define LOGO_T 0.67f
#define VEIL_T0 1.0f
#define VEIL_T1 2.6f
#define PRESS_T 2.4f
// a choice: the chime and the flash, then the dither eats the screen
#define CHOSEN_FADE0 0.35f
#define CHOSEN_FADE1 1.15f
#define CHOSEN_END 1.25f

static sprite_t *lay[TL_COUNT], *glo[TG_COUNT], *cursorSpr, *bayerSpr;
static bool loaded;
static float t;                      // the scene's clock (it loops)
static float introT;                 // since the title came (the intro's clock); large when it is skipped
static int phase;                    // 0 the intro and PRESS START, 1 the menu, 2 a choice made
static float phaseT;                 // since the phase began
static float veilT = 9;              // since coming back to the menu (the scene unveiled again)
static float spikeT = -1, nextSpike = 5;   // the bright shimmer: since it began (-1: none), until the next
static float curX, curY, curVX, curVY, curTY;
static int chosen;
static float itemW[8];
static bool measured;
static uint32_t rng = 20261116u;
static float frnd(void) { rng = rng * 1103515245u + 12345u; return ((rng >> 8) & 0xFFFF) / 65535.0f; }
static float clampf_(float v, float lo, float hi) { return v < lo ? lo : v > hi ? hi : v; }
static float ease_out(float k) { k = clampf_(k, 0, 1); return 1 - (1 - k) * (1 - k) * (1 - k); }

void title_load(void) {
  if (loaded) return;
  char fn[40];
  for (int i = 0; i < TL_COUNT; i++) { snprintf(fn, sizeof fn, "rom:/%s.sprite", titleLayers[i].file); lay[i] = sprite_load(fn); }
  for (int i = 0; i < TG_COUNT; i++) { snprintf(fn, sizeof fn, "rom:/%s.sprite", titleGlows[i].file); glo[i] = sprite_load(fn); }
  cursorSpr = sprite_load("rom:/tl_cursor.sprite");
  bayerSpr = sprite_load("rom:/tg_bayer.sprite");
  loaded = true;
}
void title_free(void) {
  if (!loaded) return;
  rspq_wait();
  for (int i = 0; i < TL_COUNT; i++) sprite_free(lay[i]);
  for (int i = 0; i < TG_COUNT; i++) sprite_free(glo[i]);
  sprite_free(cursorSpr); sprite_free(bayerSpr);
  loaded = false;
}

void title_enter(bool intro) {
  title_load();
  if (intro) { introT = 0; phase = 0; phaseT = 0; veilT = 9; }
  else { introT = 99; phase = 1; phaseT = 0; veilT = 0; }
  curX = -60; curVX = curVY = 0; curY = curTY = -1;
  spikeT = -1; nextSpike = 5 + frnd() * 4;
}

int title_update(float dt, int dy, bool go, bool back, bool hasSave, int *cur) {
  t = fmodf(t + dt, LOOP); introT += dt; phaseT += dt; veilT += dt;
  // the bright shimmer, now and then
  if (spikeT >= 0) { spikeT += dt; if (spikeT > 0.55f) spikeT = -1; }
  else if (introT > VEIL_T1 && (nextSpike -= dt) <= 0) { spikeT = 0; nextSpike = 5 + frnd() * 7; }
  if (phase == 0) {
    if (go && introT < VEIL_T1) { introT = VEIL_T1; return TITLE_NONE; }   // (the intro hurried on)
    if (go) { phase = 1; phaseT = 0; return TITLE_CHIME; }
  } else if (phase == 1) {
    int n = 4;
    if (dy) { *cur = (*cur + dy + n) % n; if (*cur == 1 && !hasSave) *cur = (*cur + dy + n) % n; }
    if (go) { phase = 2; phaseT = 0; chosen = *cur; curVX += 420; return TITLE_CHIME; }   // (the blade jabs at it)
    if (back) { phase = 0; phaseT = 0; }
  } else if (phase == 2 && phaseT >= CHOSEN_END) { phase = 3; return chosen; }
  return TITLE_NONE;
}

// ---------------------------------------------------------------- drawing
static float S_;
// (blended: the filtered edges of a silhouette come out soft, not stepped; the sky, opaque, is not)
static void layer_mode_b(bool blend) {
  rdpq_set_mode_standard();
  rdpq_mode_filter(FILTER_BILINEAR);
  if (blend) rdpq_mode_blender(RDPQ_BLENDER_MULTIPLY); else rdpq_mode_alphacompare(128);
  rdpq_mode_combiner(RDPQ_COMBINER1((TEX0, 0, PRIM, 0), (TEX0, 0, PRIM, 0)));
}
static void layer_mode(void) { layer_mode_b(true); }
static void layer_draw(int i, float bright, float sx, float sy) {
  const TitleLayer *L = &titleLayers[i];
  uint8_t v = (uint8_t)(clampf_(bright, 0, 1) * 255);
  rdpq_set_prim_color(RGBA32(v, v, v, 255));
  rdpq_sprite_blit(lay[i], (L->x + sx * L->depth) * S_, (L->y + sy * L->depth) * S_, &(rdpq_blitparms_t){ .scale_x = L->scale * S_, .scale_y = L->scale * S_ });
}
// a tree: its trunk and boughs leaning by `lean`, its twigs by more (both from its root)
static void tree_draw(int k, float bright, float sx, float sy, float lean) {
  for (int p = 0; p < 2; p++) {
    int i = TL_TREE0A + k * 2 + p;
    const TitleLayer *L = &titleLayers[i];
    const float *r = titleTreeRoot[k * 2 + p];
    uint8_t v = (uint8_t)(clampf_(bright, 0, 1) * 255);
    rdpq_set_prim_color(RGBA32(v, v, v, 255));
    // bent, not turned: thin rows, each moved aside by its height over the root (a turned picture is drawn in tiles that
    // part at their seams; rows moved sideways meet edge to edge)
    // (the trunk and the twigs are two pictures: both bend by the same curve of the height over the root, more toward
    // the top, so the twigs sway most and still meet their boughs)
    float x0 = L->x + sx * L->depth, y0 = L->y + sy * L->depth;
    int hgt = lay[i]->height;
    for (int t = 0; t < hgt; t += 4) {
      int h = t + 4 > hgt ? hgt - t : 4;
      float up = r[1] - (t + h * 0.5f); if (up < 0) up = 0;
      float dx = lean * up * (1.0f + 1.6f * up / 120.0f);
      rdpq_sprite_blit(lay[i], (x0 + dx) * S_, (y0 + t) * S_, &(rdpq_blitparms_t){ .t0 = t, .height = h, .scale_x = S_, .scale_y = S_ });
    }
  }
}
static void glow_mode(void) {
  rdpq_set_mode_standard();
  rdpq_mode_filter(FILTER_BILINEAR);
  rdpq_mode_blender(RDPQ_BLENDER_MULTIPLY);
  rdpq_mode_combiner(RDPQ_COMBINER1((0, 0, 0, PRIM), (TEX0, 0, PRIM, 0)));
}
static void glow_draw(int i, color_t c, float a, float sx, float sy) {
  const TitleLayer *L = &titleGlows[i];
  if (a <= 0.004f) return;
  c.a = (uint8_t)(clampf_(a, 0, 1) * 255);
  rdpq_set_prim_color(c);
  rdpq_sprite_blit(glo[i], (L->x + sx * L->depth) * S_, (L->y + sy * L->depth) * S_, &(rdpq_blitparms_t){ .scale_x = L->scale * S_, .scale_y = L->scale * S_ });
}
// black eating the screen in layers of ordered dither, coarse first, then finer: p 0 (none) .. 1 (all black)
static void dither(float p) {
  if (p <= 0) return;
  float W = display_get_width(), H = display_get_height();
  rdpq_set_mode_standard();
  rdpq_mode_filter(FILTER_POINT);
  rdpq_mode_combiner(RDPQ_COMBINER1((0, 0, 0, 0), (1, TEX0, PRIM, 0)));   // black; alpha: 1 - the pattern
  rdpq_set_prim_color(RGBA32(0, 0, 0, 255));
  rdpq_sprite_upload(TILE0, bayerSpr, &(rdpq_texparms_t){ .s.repeats = REPEAT_INFINITE, .t.repeats = REPEAT_INFINITE });
  const struct { float block, cover, off; } pass[3] = {
    { 24 * S_, clampf_(p * 1.6f, 0, 1) * 0.5f, 0 },
    { 6 * S_, clampf_(p * 1.4f - 0.2f, 0, 1) * 0.8f, 3 * S_ },
    { 2 * S_, clampf_(p * 1.3f - 0.3f, 0, 1), 0 },
  };
  for (int k = 0; k < 3; k++) {
    if (pass[k].cover <= 0) continue;
    int thr = (int)(256 - pass[k].cover * 256);
    rdpq_mode_alphacompare(thr < 1 ? 1 : thr > 255 ? 255 : thr);   // (a pixel goes black once its pattern value is under the cover)
    float s0 = pass[k].off / pass[k].block;
    rdpq_texture_rectangle_scaled(TILE0, 0, 0, W, H, s0, s0, s0 + W / pass[k].block, s0 + H / pass[k].block);
  }
}
static void flat_mode(void) {
  rdpq_set_mode_standard();
  rdpq_mode_combiner(RDPQ_COMBINER_FLAT);
  rdpq_mode_blender(RDPQ_BLENDER_MULTIPLY);
}
static void rect(float x0, float y0, float x1, float y1, color_t c) {
  rdpq_set_prim_color(c);
  rdpq_fill_rectangle(x0 * S_, y0 * S_, x1 * S_, y1 * S_);
}
static void text_at(rdpq_font_t *font, int fontId, int style, float y, color_t c, const char *s) {
  if (c.a < 3) return;
  rdpq_font_style(font, style, &(rdpq_fontstyle_t){ .color = c });
  rdpq_text_print(&(rdpq_textparms_t){ .style_id = style, .width = (int16_t)display_get_width(), .align = ALIGN_CENTER }, fontId, 0, y * S_, s);
}

void title_draw(float S, rdpq_font_t *font, int fontId, int style, bool hasSave, int cur, const char *const *items, int nItems) {
  if (!loaded) return;
  S_ = S;
  float dt30 = 1.0f / 30;
  rdpq_set_mode_fill(RGBA32(0, 0, 0, 255));
  rdpq_fill_rectangle(0, 0, display_get_width(), display_get_height());

  // the view drifting (a slow figure of eight), the light breathing, the wind
  float cx = sinf(TAU * t / LOOP), cy = sinf(TAU * 2 * t / LOOP) * 0.6f;
  float sx = -cx * PX, sy = -cy * PY;
  float light = 0.5f + 0.5f * sinf(TAU * 3 * t / LOOP);                       // (8 s)
  float light2 = 0.5f + 0.5f * sinf(TAU * 2 * t / LOOP + 1.3f);                // (12 s)
  float flick = 0.08f * sinf(TAU * 30 * t / LOOP) + 0.06f * sinf(TAU * 47 * t / LOOP + 0.7f);   // (the windows' fire)
  float gust = powf(fmaxf(0, sinf(TAU * 2 * t / LOOP - 0.8f)), 6);
  float rim = 0.78f + 0.22f * light;                                           // (the edges the glow lights)

  // the veil over the scene: lifted in the intro, and when coming back to the menu
  float veil = introT < 50 ? 1 - clampf_((introT - VEIL_T0) / (VEIL_T1 - VEIL_T0), 0, 1) : 1 - clampf_(veilT / 0.6f, 0, 1);
  if (veil < 1) {
    layer_mode_b(false); layer_draw(TL_SKY, 0.86f + 0.14f * light2, sx, sy);
    glow_mode(); glow_draw(TG_HORIZON, RGBA32(240, 96, 36, 0), 0.25f + 0.35f * light, sx, sy);
    layer_mode(); layer_draw(TL_HILLS, 0.8f + 0.2f * light, sx, sy);
    glow_mode(); glow_draw(TG_HAZE, RGBA32(216, 80, 28, 0), 0.45f + 0.4f * (0.6f * light + 0.4f * light2), sx, sy);
    layer_mode(); layer_draw(TL_ABBEY, rim, sx, sy);
    glow_mode(); glow_draw(TG_WINDOWS, RGBA32(255, 110, 36, 0), 0.55f + 0.25f * light + flick, sx, sy);
    layer_mode(); layer_draw(TL_GROUND, rim, sx, sy);
    for (int k = 1; k < TITLE_TREES; k++)
      tree_draw(k, rim, sx, sy, 0.012f * sinf(TAU * 8 * t / LOOP + k * 1.7f) + 0.006f * sinf(TAU * 13 * t / LOOP + k) + 0.03f * gust);
    layer_mode(); layer_draw(TL_HORDE, rim, sx, sy);
    tree_draw(0, rim, sx, sy, 0.01f * sinf(TAU * 8 * t / LOOP) + 0.005f * sinf(TAU * 13 * t / LOOP + 2.1f) + 0.025f * gust);
    layer_mode(); layer_draw(TL_HERO, 0.84f + 0.16f * light, sx, sy);
    dither(veil);
  }

  // ---- the logo: its underline drawn out from the middle, then the letters summoned in a shimmer
  float ul = ease_out((introT - UL_T0) / (UL_T1 - UL_T0)) * TITLE_UL_HALF;
  float logoA = clampf_((introT - LOGO_T) / 0.15f, 0, 1);
  if (logoA > 0) {
    glow_mode(); glow_draw(TG_LOGOGLOW, RGBA32(170, 16, 10, 0), logoA * (0.6f + 0.35f * light), 0, 0);
    const TitleLayer *L = &titleLayers[TL_LOGO];
    rdpq_set_mode_standard(); rdpq_mode_filter(FILTER_BILINEAR); rdpq_mode_blender(RDPQ_BLENDER_MULTIPLY);
    rdpq_mode_combiner(RDPQ_COMBINER1((TEX0, 0, PRIM, 0), (TEX0, 0, PRIM, 0)));
    rdpq_set_prim_color(RGBA32(255, 255, 255, (uint8_t)(255 * logoA)));
    rdpq_sprite_blit(lay[TL_LOGO], L->x * S, L->y * S, &(rdpq_blitparms_t){ .scale_x = S, .scale_y = S });
    // the shimmer: the letters lit again in thin strips, each as bright as the light passing over it there
    rdpq_mode_combiner(RDPQ_COMBINER1((0, 0, 0, PRIM), (TEX0, 0, PRIM, 0)));
    int w = lay[TL_LOGO]->width, mid = w / 2;
    float sheen = fmodf(t, 6.0f) / 6.0f * (w + 360) - 180;                       // a soft sheen crossing every 6 s
    float sum = introT - LOGO_T, summon = sum >= 0 && sum < 0.9f ? (1 - sum / 0.9f) : 0;   // the summoning flash
    float burst = ease_out(sum / 0.45f) * (mid + 60);                           // and two bright bands running out from the middle
    float sp = spikeT >= 0 ? spikeT / 0.55f : -1, spikeX = -90 + (w + 180) * ease_out(sp);
    for (int x = 0; x < w; x += 8) {
      float c = x + 4, b = 0.22f * expf(-(c - sheen) * (c - sheen) / (2 * 50.0f * 50.0f)) + 0.05f * (0.5f + 0.5f * sinf(TAU * 6 * t / LOOP + x * 0.05f));
      if (summon > 0) b += summon * summon * 0.9f + summon * (expf(-powf((c - mid - burst) / 24, 2)) + expf(-powf((c - mid + burst) / 24, 2)));
      if (sp >= 0) b += 1.1f * expf(-powf((c - spikeX) / 22, 2)) + 0.3f * powf(1 - sp, 3);
      b *= logoA;
      if (b < 0.02f) continue;
      rdpq_set_prim_color(RGBA32(255, 236, 190, (uint8_t)(255 * clampf_(b, 0, 1))));
      rdpq_sprite_blit(lay[TL_LOGO], (L->x + x) * S, L->y * S, &(rdpq_blitparms_t){ .s0 = x, .width = x + 8 <= w ? 8 : w - x, .scale_x = S, .scale_y = S });
    }
  }
  if (ul > 0.5f) {                                     // the underline: a red glow round a gold line
    flat_mode();
    float y = TITLE_UL_Y, x0 = TITLE_UL_X - ul, x1 = TITLE_UL_X + ul;
    for (int k = 3; k >= 1; k--) rect(x0 - k * 3, y - k * 2, x1 + k * 3, y + 3 + k * 2, RGBA32(200, 40, 20, (uint8_t)((22 + 14 * light) * (4 - k))));
    rect(x0, y, x1, y + 3, RGBA32(232, 176, 92, 255));
    rect(x0, y, x1, y + 1, RGBA32(255, 244, 205, 255));
    float grow = 1 - clampf_((introT - UL_T1) / 0.25f, 0, 1);                   // its two running ends, bright
    if (grow > 0) for (int s = -1; s <= 1; s += 2) { float ex = TITLE_UL_X + s * ul; rect(ex - 5, y - 2, ex + 5, y + 5, RGBA32(255, 255, 240, (uint8_t)(255 * grow))); }
  }

  // ---- PRESS START, then the menu
  float pressA = phase == 0 ? clampf_((introT - PRESS_T) / 0.4f, 0, 1) * (0.55f + 0.45f * sinf(TAU * 12 * t / LOOP))
                            : phase == 1 && introT < 99 ? 1 - clampf_(phaseT / 0.2f, 0, 1) : 0;
  if (pressA > 0) text_at(font, fontId, style, 392, RGBA32(255, 210, 70, (uint8_t)(255 * pressA)), "PRESS START");
  if (phase >= 1) {
    if (!measured) {
      for (int i = 0; i < nItems && i < 8; i++) { int nb = strlen(items[i]); rdpq_paragraph_t *p = rdpq_paragraph_build(&(rdpq_textparms_t){0}, fontId, items[i], &nb); itemW[i] = (p->bbox.x1 - p->bbox.x0) / S; rdpq_paragraph_free(p); }
      measured = true;
    }
    float menuA = phase == 1 ? clampf_((phaseT - (introT < 99 ? 0.15f : 0)) / 0.35f, 0, 1) : 1;
    {   // a soft shadow behind the words, so they read over the dead
      float ba = menuA * (phase >= 2 ? 1 - clampf_((phaseT - 0.3f) / 0.4f, 0, 1) : 1);
      flat_mode();
      for (int k = 0; k < 4; k++) rect(214 - k * 16, 312 - k * 7, 426 + k * 16, 428 + k * 7, RGBA32(0, 0, 0, (uint8_t)(ba * (40 - k * 8))));
    }
    for (int i = 0; i < nItems; i++) {
      float y = 332 + i * 30;
      color_t c = i == 1 && !hasSave ? RGBA32(150, 145, 140, 255) : i == cur ? RGBA32(255, 210, 70, 255) : RGBA32(235, 230, 220, 255);
      float a = menuA;
      if (phase >= 2) {
        if (i == chosen) { if (phaseT < 0.45f && ((int)(phaseT / 0.05f) & 1)) c = RGBA32(255, 255, 255, 255); }
        else a = 1 - clampf_(phaseT / 0.3f, 0, 1);
      }
      c.a = (uint8_t)(255 * a);
      text_at(font, fontId, style, y, c, items[i]);
    }
    // the cursor: springs after the choice, lagging, overshooting a little, and floats
    float tx = 320 - itemW[cur] / 2 - 50, ty = 332 + cur * 30 - 13;
    if (curY < 0) { curY = curTY = ty; }
    curTY += (ty - curTY) * clampf_(dt30 * 9, 0, 1);
    curVX += (55 * (tx - curX) - 8 * curVX) * dt30; curX += curVX * dt30;
    curVY += (55 * (curTY - curY) - 8 * curVY) * dt30; curY += curVY * dt30;
    float bx = curX + sinf(TAU * 8 * t / LOOP) * 3, by = curY + sinf(TAU * 12 * t / LOOP) * 2;
    rdpq_set_mode_standard(); rdpq_mode_filter(FILTER_BILINEAR); rdpq_mode_blender(RDPQ_BLENDER_MULTIPLY);
    rdpq_mode_combiner(RDPQ_COMBINER1((TEX0, 0, PRIM, 0), (TEX0, 0, PRIM, 0)));
    float ca = phase >= 2 ? 1 - clampf_((phaseT - 0.3f) / 0.3f, 0, 1) : menuA;
    rdpq_set_prim_color(RGBA32(255, 255, 255, (uint8_t)(255 * ca)));
    rdpq_sprite_blit(cursorSpr, bx * S, by * S, &(rdpq_blitparms_t){ .scale_x = S, .scale_y = S });
  }

  // ---- a choice: a white flash, then the dither to black
  if (phase >= 2) {
    float f = 1 - clampf_(phaseT / 0.15f, 0, 1);
    if (f > 0) { flat_mode(); rect(0, 0, 640, 480, RGBA32(255, 245, 225, (uint8_t)(70 * f))); }
    dither(clampf_((phaseT - CHOSEN_FADE0) / (CHOSEN_FADE1 - CHOSEN_FADE0), 0, 1));
  }
  rdpq_set_mode_standard();
  rdpq_mode_combiner(RDPQ_COMBINER_FLAT);
}
