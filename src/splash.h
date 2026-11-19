// The studio's splash: a man of today walks in from the right; a tentacle comes out of the dark on the left, drives
// through his stomach, lifts him bleeding and yanks him into the dark; the light turns red; TENTA GAMES fades in.
#pragma once
#include <libdragon.h>

enum { SPLASH_GROWL = 1, SPLASH_GRAB = 2, SPLASH_THUD = 4, SPLASH_DONE = 8, SPLASH_SCREAM = 16 };   // what splash_update says happened
void splash_start(void);                  // loads its pictures
// skip: A or Start (after the first moment). Returns SPLASH_* bits: sounds to play now, and SPLASH_DONE (its pictures freed)
int splash_update(float dt, bool skip);
void splash_draw(float S);                // S: screen pixels per pixel of the 640x480 layout
