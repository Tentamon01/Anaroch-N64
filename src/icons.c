#include <string.h>
#include "icons.h"
#include "hud.h"
#include "icons_list.h"

// ids: weapon family x tier, then armor slot x tier, then potion, portal scroll, identify scroll
#define ICON_WEAPONS 0
#define ICON_ARMOR (FAMILY_COUNT * TIER_COUNT)
#define ICON_POTION (ICON_ARMOR + 6 * TIER_COUNT)
#define ICON_SCROLL_PORTAL (ICON_POTION + 1)
#define ICON_SCROLL_IDENTIFY (ICON_POTION + 2)
#define ICON_POTION_STAMINA (ICON_POTION + 3)
#define ICON_COUNT (ICON_POTION + 4)

int icon_id(const Item *it) {
  if (it->kind == KIND_POTION) return it->base ? ICON_POTION_STAMINA : ICON_POTION;
  if (it->kind == KIND_SCROLL) return it->base == SCROLL_PORTAL ? ICON_SCROLL_PORTAL : ICON_SCROLL_IDENTIFY;
  int s = item_slot(it), f = item_family(it), t;
  if (it->rarity == RAR_UNIQUE) { t = 0; while (t + 1 < TIER_COUNT && tier_levels[t + 1] <= uniques[it->base].level) t++; }
  else t = item_bases[it->base].tier;
  if (s == SLOT_WEAPON && f >= 0) return ICON_WEAPONS + f * TIER_COUNT + t;
  return ICON_ARMOR + (s - 1) * TIER_COUNT + t;
}

static sprite_t *cache[ICON_COUNT];

static sprite_t *skillPics[SKILL_COUNT];
void skill_icon_draw(int s, int x, int y, int w, int h) {
  if (!skillPics[s]) { char fn[32]; snprintf(fn, sizeof fn, "rom:/skills/s%02d.sprite", s); skillPics[s] = sprite_load(fn); }
  sprite_t *sp = skillPics[s];
  rdpq_set_mode_standard();
  rdpq_mode_alphacompare(1);
  rdpq_mode_blender(RDPQ_BLENDER_MULTIPLY);
  rdpq_mode_filter(FILTER_BILINEAR);
  rdpq_sprite_blit(sp, x * hs, y * hs, &(rdpq_blitparms_t){ .scale_x = w * hs / sp->width, .scale_y = h * hs / sp->height });
  rdpq_set_mode_standard();
  rdpq_mode_combiner(RDPQ_COMBINER_FLAT);
}

void icons_release(void) {
  rspq_wait();
  for (int i = 0; i < ICON_COUNT; i++) if (cache[i]) { sprite_free(cache[i]); cache[i] = NULL; }
}

void icon_draw(const Item *it, int x, int y, int w, int h) {
  int id = icon_id(it);
#if ICONS_BUILT
  if (!cache[id]) { char fn[32]; snprintf(fn, sizeof fn, "rom:/icons/i%03d.sprite", id); cache[id] = sprite_load(fn); }
  sprite_t *sp = cache[id];
  // fit the picture into the box, centred, keeping its proportions
  float sx = w * hs / sp->width, sy = h * hs / sp->height, sc = sx < sy ? sx : sy;
  int px = (int)(x * hs + (w * hs - sp->width * sc) / 2), py = (int)(y * hs + (h * hs - sp->height * sc) / 2);
  rdpq_set_mode_standard();
  rdpq_mode_alphacompare(1);
  rdpq_mode_blender(RDPQ_BLENDER_MULTIPLY);
  rdpq_mode_filter(FILTER_BILINEAR);
  rdpq_sprite_blit(sp, px, py, &(rdpq_blitparms_t){ .scale_x = sc, .scale_y = sc });
  rdpq_set_mode_standard();
  rdpq_mode_combiner(RDPQ_COMBINER_FLAT);
#else
  // no pictures built yet: a plain block in the colour of its quality
  static const color_t c[RAR_COUNT] = {{80, 80, 80, 255}, {120, 116, 108, 255}, {60, 80, 170, 255}, {170, 150, 50, 255}, {170, 100, 40, 255}};
  color_t col = it->kind == KIND_POTION ? (color_t){150, 20, 20, 255} : it->kind == KIND_SCROLL ? (color_t){200, 190, 150, 255} : c[it->rarity];
  hud_rect(x + 2, y + 2, w - 4, h - 4, col);
  (void)id;
#endif
}
