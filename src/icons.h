// Pictures of the pieces in the bag, on the paper doll and on the belt: painted offline from detailed models of every weapon
// family, armor slot and tier (tools/build_icons.mjs -> filesystem/icons/i<id>.sprite). Loaded when first drawn, freed with
// icons_release() when the bag closes.
#pragma once
#include "items.h"

// ids: weapon family x tier, then armor slot x tier, then potion, portal scroll, identify scroll
#define ICON_WEAPONS 0
#define ICON_ARMOR (FAMILY_COUNT * TIER_COUNT)
#define ICON_POTION (ICON_ARMOR + 6 * TIER_COUNT)
#define ICON_SCROLL_PORTAL (ICON_POTION + 1)
#define ICON_SCROLL_IDENTIFY (ICON_POTION + 2)
#define ICON_POTION_STAMINA (ICON_POTION + 3)
// the unique weapons (the first UNIQUE_WEAPONS of items_data.h's uniques): a picture and a model each
#define UNIQUE_WEAPONS 7
#define ICON_UNIQUE (ICON_POTION + 4)
#define ICON_KEY (ICON_UNIQUE + UNIQUE_WEAPONS)
#define ICON_BOOK (ICON_KEY + 1)     // the Book of Skill
#define ICON_ELIXIR (ICON_KEY + 2)   // the Elixir of the Mire
#define ICON_COUNT (ICON_KEY + 3)

int  icon_id(const Item *it);                                 // which picture a piece shows
void icon_draw(const Item *it, int x, int y, int w, int h);    // into a box (320x240 units), keeping its proportions
void icons_release(void);
void skill_icon_draw(int skill, int x, int y, int w, int h);   // a skill's picture (stays loaded)
