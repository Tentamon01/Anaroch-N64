// The title screen: the scene in layers (parallax, trees in the wind, the light on the horizon swelling and ebbing, all
// looping every 24 s), the logo (its underline drawn out from the middle, a shimmer, now and then a bright one), "PRESS
// START", then the menu with its floating cursor; a choice chimes, flashes and the screen breaks into dither to black.
#pragma once
#include <libdragon.h>

enum { TITLE_NONE = -1, TITLE_CHIME = -2 };   // title_update: nothing / a chime to play now / else the item chosen
void title_load(void);
void title_free(void);
// intro: from black (the underline, the logo, the scene unveiled, PRESS START); else back to the menu at once
void title_enter(bool intro);
// dy: -1 / 0 / 1 (the menu's up and down); go: A or Start; back: B. *cur: the item under the cursor (skips item 1, the
// game to continue, when there is none). Returns the item chosen once its fade has ended, TITLE_CHIME when a choice is
// made (the caller plays it), else TITLE_NONE.
int title_update(float dt, int dy, bool go, bool back, bool hasSave, int *cur);
// S: screen pixels per pixel of the 640x480 layout; fontId / style: the menu's font and a style this may recolour
void title_draw(float S, rdpq_font_t *font, int fontId, int style, bool hasSave, int cur, const char *const *items, int nItems);
