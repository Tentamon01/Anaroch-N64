// The pause menu (Start): Resume, Save, Load, Options (music and effects volume, controls), Quit to title.
#pragma once
#include <libdragon.h>

enum { PAUSE_STAY, PAUSE_RESUME, PAUSE_SAVE, PAUSE_LOAD, PAUSE_QUIT, PAUSE_CHEAT, PAUSE_DEBUG };   // (PAUSE_DEBUG: use pause_debug())   // (PAUSE_CHEAT: use pause_cheat())

void pause_open(void);
void pause_open_options(void);           // the options page alone (from the title)
// one frame of input; the game does what the answer asks (and may show a note with pause_say)
int  pause_input(joypad_inputs_t in, joypad_buttons_t pressed, joypad_buttons_t held, float dt);
void pause_draw(void);
void pause_say(const char *s);
int  pause_cheat(void);                  // the cheat to use, after PAUSE_CHEAT
int  pause_debug(int *value);            // the debug row to do and its choice, after PAUSE_DEBUG
void pause_open_debug(void);
void pause_open_map(void);
