// Pictures of the pieces in the bag, on the paper doll and on the belt: painted offline from detailed models of every weapon
// family, armor slot and tier (tools/build_icons.mjs -> filesystem/icons/i<id>.sprite). Loaded when first drawn, freed with
// icons_release() when the bag closes.
#pragma once
#include "items.h"

int  icon_id(const Item *it);                                 // which picture a piece shows
void icon_draw(const Item *it, int x, int y, int w, int h);    // into a box (320x240 units), keeping its proportions
void icons_release(void);
void skill_icon_draw(int skill, int x, int y, int w, int h);   // a skill's picture (stays loaded)
