#include <string.h>
#include "settings.h"
#include "save.h"
#include "sram.h"

Settings S;

const char *const act_names[ACT_COUNT] = {"Attack", "Pick up", "Skill", "Next skill", "Bag", "Use belt slot", "Belt slot left", "Belt slot right"};
const char *const btn_names[BTN_COUNT] = {"A", "B", "Z", "L", "R", "C-Up", "C-Down", "C-Left", "C-Right", "D-Up", "D-Down", "D-Left", "D-Right"};

void settings_default(void) {
  static const uint8_t def[ACT_COUNT] = {BTN_B, BTN_A, BTN_Z, BTN_L, BTN_CU, BTN_CD, BTN_CL, BTN_CR};
  memcpy(S.binds, def, sizeof def);
  S.music = 8; S.sfx = 8; S.gore = 1;
}

bool btn_in(joypad_buttons_t b, int btn) {
  switch (btn) {
    case BTN_A: return b.a;        case BTN_B: return b.b;        case BTN_Z: return b.z;
    case BTN_L: return b.l;        case BTN_R: return b.r;
    case BTN_CU: return b.c_up;    case BTN_CD: return b.c_down;  case BTN_CL: return b.c_left;  case BTN_CR: return b.c_right;
    case BTN_DU: return b.d_up;    case BTN_DD: return b.d_down;  case BTN_DL: return b.d_left;  case BTN_DR: return b.d_right;
  }
  return false;
}
bool act_in(joypad_buttons_t b, int act) { return btn_in(b, S.binds[act]); }
int first_button(joypad_buttons_t b) { for (int i = 0; i < BTN_COUNT; i++) if (btn_in(b, i)) return i; return -1; }

void bind_action(int act, int btn) {
  for (int a = 0; a < ACT_COUNT; a++) if (a != act && S.binds[a] == btn) S.binds[a] = S.binds[act];   // swap
  S.binds[act] = (uint8_t)btn;
}

// ---- the cheats' codes
const char *const cheat_names[CH_COUNT] = {"God Mode", "Midas", "One Hit", "Giant", "Wayfarer", "Scholar"};
const char *const cheat_texts[CH_COUNT] = {"no harm comes to you", "gold falls ten times as thick", "every foe falls to one blow",
  "you stand half again as tall", "every waypoint known (once)", "one level gained (once)"};
static const uint8_t codes[CH_COUNT][8] = {
  {BTN_DU, BTN_DU, BTN_DD, BTN_DD, BTN_CU, BTN_CU, BTN_CD, BTN_CD},   // God Mode
  {BTN_R, BTN_Z, BTN_R, BTN_Z, BTN_DL, BTN_DR, BTN_DL, BTN_DR},       // Midas
  {BTN_Z, BTN_Z, BTN_Z, BTN_CL, BTN_CR, BTN_CL, BTN_CR, BTN_R},       // One Hit
  {BTN_CU, BTN_CD, BTN_CU, BTN_CD, BTN_DU, BTN_DU, BTN_DU, BTN_DU},   // Giant
  {BTN_DL, BTN_DL, BTN_DR, BTN_DR, BTN_CL, BTN_CL, BTN_CR, BTN_CR},   // Wayfarer
  {BTN_DU, BTN_CU, BTN_DD, BTN_CD, BTN_DL, BTN_CL, BTN_DR, BTN_CR},   // Scholar
};
int cheat_feed(int btn) {
  static uint8_t last[8]; static int n;
  if (btn == BTN_A || btn == BTN_B || btn == BTN_L) return -1;   // (the title's own buttons: not in any code)
  memmove(last, last + 1, 7); last[7] = (uint8_t)btn; if (n < 8) n++;
  if (n < 8) return -1;
  for (int c = 0; c < CH_COUNT; c++) if (!memcmp(last, codes[c], 8)) {
    n = 0;
    if (S.cheats & (1 << c)) return -1;                // (already)
    S.cheats |= 1 << c; settings_save();
    return c;
  }
  return -1;
}

// ---- on the cartridge's SRAM, at its start (save.c keeps the games from 4 KiB): "AS" + version + the settings + a
// checksum byte
typedef struct { char tag[2]; uint8_t version; Settings s; uint8_t sum; } SettingsBlock;
#define SETTINGS_VERSION 4          // (4: the cheats)
#define SETTINGS_BYTES ((sizeof(SettingsBlock) + 15) & ~(size_t)15)   // (DMA: whole 16-byte lines, aligned)
_Static_assert(SETTINGS_BYTES <= 0x1000, "settings too big");
static union { SettingsBlock b; uint8_t raw[SETTINGS_BYTES]; } sio __attribute__((aligned(16)));
static uint8_t sum_of(const void *p, int n) { const uint8_t *b = p; uint8_t s = 0x5A; for (int i = 0; i < n; i++) s = (uint8_t)(s * 31 + b[i]); return s; }

void settings_load(void) {
  settings_default();
  if (!save_sram_ok()) return;
  sram_read(sio.raw, SAVE_SETTINGS_AT, SETTINGS_BYTES);
  SettingsBlock b = sio.b;
  if (b.tag[0] != 'A' || b.tag[1] != 'S' || b.version != SETTINGS_VERSION || b.sum != sum_of(&b.s, sizeof b.s)) return;
  for (int a = 0; a < ACT_COUNT; a++) if (b.s.binds[a] >= BTN_COUNT) return;
  S = b.s;
  if (S.music > 10) S.music = 8;
  if (S.sfx > 10) S.sfx = 8;
  if (S.gore > 1) S.gore = 1;
  S.cheatOn &= S.cheats;
}

void settings_save(void) {
  if (!save_sram_ok()) return;
  memset(sio.raw, 0, SETTINGS_BYTES);
  sio.b = (SettingsBlock){{'A', 'S'}, SETTINGS_VERSION, S, 0};
  sio.b.sum = sum_of(&sio.b.s, sizeof sio.b.s);
  sram_write(sio.raw, SAVE_SETTINGS_AT, SETTINGS_BYTES);
}
