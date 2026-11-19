// Settings the player chooses (Start > Options): music and effects volume, and which button does what.
// Every action can be put on any button except Start (which always opens the pause menu). Kept on the cartridge's
// EEPROM apart from the saved game, so they survive a new game.
#pragma once
#include <libdragon.h>
#include <stdbool.h>

enum { ACT_ATTACK, ACT_PICKUP, ACT_SKILL, ACT_SKILL_NEXT, ACT_BAG, ACT_BELT_USE, ACT_BELT_PREV, ACT_BELT_NEXT, ACT_COUNT };
enum { BTN_A, BTN_B, BTN_Z, BTN_L, BTN_R, BTN_CU, BTN_CD, BTN_CL, BTN_CR, BTN_DU, BTN_DD, BTN_DL, BTN_DR, BTN_COUNT };

typedef struct {
  uint8_t binds[ACT_COUNT];   // BTN_* of each action
  uint8_t music, sfx;         // volume 0..10
  uint8_t gore;               // blood on hits and deaths (1) or none (0)
  uint8_t cheats, cheatOn;    // the cheats unlocked (a code entered on the title screen), and those switched on (a bit each)
} Settings;
extern Settings S;
extern const char *const act_names[ACT_COUNT];
extern const char *const btn_names[BTN_COUNT];

void settings_default(void);
bool btn_in(joypad_buttons_t b, int btn);                 // is this button set in b
bool act_in(joypad_buttons_t b, int act);                 // is the action's button set in b (pressed or held)
int  first_button(joypad_buttons_t b);                   // the first BTN_* set in b, -1 if none (Start is not one)
void bind_action(int act, int btn);                      // an action already on that button takes the old button

// the cartridge's EEPROM (16 kbit): settings in the first 32 bytes, the saved game after them
#define SAVE_SETTINGS_AT 0
#define SAVE_GAME_AT     32   // (no longer used: the games are on the Controller Pak)
bool eeprom_ok(void);
void settings_load(void);                                // defaults when nothing valid is there
void settings_save(void);

// ---- the cheats: each unlocked for good by its code (eight buttons on the title screen: the D-pad, the C buttons, R and
// Z), then switched on and off (or used, the last two) on the pause menu's Cheats page
enum { CH_GOD, CH_MIDAS, CH_ONEHIT, CH_GIANT, CH_WAYFARER, CH_SCHOLAR, CH_COUNT };
#define CH_TOGGLES 4                                   // (the first four are switched on and off; the others act once)
extern const char *const cheat_names[CH_COUNT];
extern const char *const cheat_texts[CH_COUNT];
int  cheat_feed(int btn);                                // a button pressed on the title screen: a cheat unlocked (-1: none)
static inline bool cheat_on(int c) { return (S.cheatOn >> c) & 1; }
