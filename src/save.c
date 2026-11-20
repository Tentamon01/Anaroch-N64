#include <string.h>
#include <stdio.h>
#include <stddef.h>
#include <libdragon.h>
#include "save.h"
#include "settings.h"
#include "items.h"
#include "sram.h"

// Three saved games on the cartridge's SRAM (32 KiB, battery-backed): the hero (stats, level, experience, gear, bag,
// belt, skills, waypoints, the acts done, the mercenary) and gold. Loading puts the hero back in the town. The settings
// are on the SRAM too (settings.c). Games saved on a Controller Pak before (controller 1, a note each "ANAROCH" A, B, C,
// game code NANR) are still read: a slot empty on the cartridge shows the pak's, and saving puts it on the cartridge.

// what is kept: only what the player made; everything else is worked out again by stats_recalc
typedef struct {
  char tag[2]; uint8_t version, sum;
  int32_t gold;
  int16_t hp, str, def, dex, ene, level, points, skillPoints;
  uint8_t skill[SKILL_COUNT]; int8_t activeSkill;
  int32_t xp;
  uint64_t waypoints;
  uint8_t merc, actDone, mercName, mercSkills, mercClass; int8_t mercVar;
  Item bag[BAG_SIZE], equip[SLOT_COUNT], belt[BELT_SIZE];
  uint32_t quests;                       // (from version 11: the games saved before load with none)
  uint32_t quests2;                      // (from version 12: the quests past the eighth)
  uint32_t flags;                        // (from version 13: the marks that sat above the quests before)
  uint32_t ngPlus;                       // (from version 14: New Game+)
} SaveData;
#define SAVE_VERSION 14
#define V10_SIZE ((offsetof(SaveData, quests) + 7) & ~(size_t)7)   // (the old structs ended there, padded to their 8-byte alignment)
#define V11_SIZE ((offsetof(SaveData, quests) + 4 + 7) & ~(size_t)7)
#define V12_SIZE ((offsetof(SaveData, flags) + 7) & ~(size_t)7)
#define V13_SIZE ((offsetof(SaveData, ngPlus) + 7) & ~(size_t)7)

static uint8_t sum_n(const SaveData *d, unsigned size) {
  const uint8_t *b = (const uint8_t *)d + 4; uint8_t s = 0xA5;
  for (unsigned i = 0; i < size - 4; i++) s = (uint8_t)(s * 31 + b[i]);
  return s;
}
static uint8_t sum_of(const SaveData *d) { return sum_n(d, sizeof *d); }

// ---- the cartridge's SRAM: a slot every 4 KiB from 4 KiB (the settings sit at 0)
#define SLOT_AT(slot) (0x1000 + (slot) * 0x1000)
_Static_assert(sizeof(SaveData) <= 0x1000, "a saved game must fit its 4 KiB");
static int sramState;                                    // 0 not looked at, 1 there, -1 missing
bool save_sram_ok(void) {
  if (!sramState) { sram_init(); sramState = sram_detect() > 0 ? 1 : -1; }
  return sramState > 0;
}
#define SLOT_BYTES ((sizeof(SaveData) + 15) & ~(size_t)15)   // (DMA: whole 16-byte lines, from an aligned buffer)
static union { SaveData d; uint8_t raw[SLOT_BYTES]; } io __attribute__((aligned(16)));
static bool valid(const SaveData *d) { return d->tag[0] == 'A' && d->tag[1] == 'G' && d->version == SAVE_VERSION && d->sum == sum_of(d); }

// ---- the pak (only read: the games saved there before the cartridge kept them)
static bool mounted;
static int lastError;
static bool pak_ready(void) {
  if (joypad_get_accessory_type(JOYPAD_PORT_1) != JOYPAD_ACCESSORY_TYPE_CONTROLLER_PAK) {
    if (mounted) { cpakfs_unmount(JOYPAD_PORT_1); mounted = false; }
    lastError = SAVE_NO_PAK; return false;
  }
  if (!mounted) {
    if (cpakfs_mount(JOYPAD_PORT_1, "cpak1:/") < 0) { lastError = SAVE_PAK_BAD; return false; }
    mounted = true;
  }
  return true;
}
#ifdef DEMO
static void note_name(int slot, char *buf, int n) { snprintf(buf, n, "cpak1:/NANR.AN-ANARODEMO.%c", 'A' + slot); }   // (the demo's saves apart: a full game's would lead past Act I)
#else
static void note_name(int slot, char *buf, int n) { snprintf(buf, n, "cpak1:/NANR.AN-ANAROCH.%c", 'A' + slot); }
#endif
static bool read_pak_slot(int slot, SaveData *d) {
  if (!pak_ready()) return false;
  char fn[48]; note_name(slot, fn, sizeof fn);
  FILE *f = fopen(fn, "rb");
  if (!f) { lastError = SAVE_EMPTY; return false; }
  memset(d, 0, sizeof *d);
  int got = fread(d, 1, sizeof *d, f);
  fclose(f);
  bool v10 = got == (int)V10_SIZE && d->version == 10 && d->sum == sum_n(d, V10_SIZE);   // (saved before the quests: none)
  bool v11 = got == (int)V11_SIZE && d->version == 11 && d->sum == sum_n(d, V11_SIZE);   // (saved with eight quests at most)
  bool v12 = got == (int)V12_SIZE && d->version == 12 && d->sum == sum_n(d, V12_SIZE);   // (its marks in the quests' top bits)
  if (v11) d->quests2 = 0;
  if (v12) {                                  // the marks move to their own field: the hire 63, cutscenes 62 61 59, the Winds 60
    uint32_t q = d->quests2; d->flags = (q >> 31 & 1) | (q >> 30 & 1) << 1 | (q >> 29 & 1) << 2 | (q >> 28 & 1) << 3 | (q >> 27 & 1) << 4;
    d->quests2 = q & 0x07ffffff;
  }
  bool v13 = got == (int)V13_SIZE && d->version == 13 && d->sum == sum_n(d, V13_SIZE);   // (before New Game+)
  if (v13) d->ngPlus = 0;
  if (!v10 && !v11 && !v12 && !v13 && (got != (int)sizeof *d || d->version != SAVE_VERSION || d->sum != sum_of(d))) { lastError = SAVE_EMPTY; return false; }
  if (d->tag[0] != 'A' || d->tag[1] != 'G') { lastError = SAVE_EMPTY; return false; }
  if (v10) d->quests = 0;
  return true;
}

static bool read_slot(int slot, SaveData *d) {
  if (!save_sram_ok()) { lastError = SAVE_NO_SRAM; return false; }
  sram_read(io.raw, SLOT_AT(slot), SLOT_BYTES);
  if (valid(&io.d)) { *d = io.d; return true; }
  if (read_pak_slot(slot, d)) return true;               // (an old game on the pak)
  lastError = SAVE_EMPTY; return false;
}

int save_error(void) { return lastError; }

bool save_slot_info(int slot, SlotInfo *out) {
  static SaveData d;
  memset(out, 0, sizeof *out);
  if (!read_slot(slot, &d)) return false;
  out->used = true; out->level = d.level; out->gold = d.gold; out->actDone = d.actDone; out->ngPlus = (int)d.ngPlus;
  int n = 0; for (uint64_t w = d.waypoints; w; w >>= 1) n += w & 1;
  out->waypoints = n;
  return true;
}

bool save_any(void) { SlotInfo s; for (int i = 0; i < SAVE_SLOTS; i++) if (save_slot_info(i, &s)) return true; return false; }

bool save_game(int slot, int gold) {
  if (!save_sram_ok()) { lastError = SAVE_NO_SRAM; return false; }
  static SaveData d; memset(&d, 0, sizeof d);
  d.tag[0] = 'A'; d.tag[1] = 'G'; d.version = SAVE_VERSION;
  d.gold = gold; d.hp = P.hp; d.str = P.str; d.def = P.def; d.dex = P.dex; d.ene = P.ene; d.level = P.level; d.points = P.points; d.xp = P.xp;
  d.merc = P.merc; d.mercName = P.mercName; d.mercClass = P.mercClass; d.mercSkills = P.mercSkills; d.mercVar = P.mercVar; d.waypoints = P.waypoints; d.actDone = P.actDone; d.skillPoints = P.skillPoints; memcpy(d.skill, P.skill, sizeof d.skill); d.activeSkill = P.activeSkill; d.quests = (uint32_t)P.quests; d.quests2 = (uint32_t)(P.quests >> 32); d.flags = P.flags; d.ngPlus = P.ngPlus;
  memcpy(d.bag, P.bag, sizeof d.bag); memcpy(d.equip, P.equip, sizeof d.equip); memcpy(d.belt, P.belt, sizeof d.belt);
  d.sum = sum_of(&d);
  _Static_assert(SLOT_BYTES <= 0x1000, "slot overrun");
  memset(io.raw, 0, SLOT_BYTES); io.d = d;
  sram_write(io.raw, SLOT_AT(slot), SLOT_BYTES);
  memset(io.raw, 0, SLOT_BYTES);                          // read back: a cartridge without working SRAM says so
  sram_read(io.raw, SLOT_AT(slot), SLOT_BYTES);
  if (!valid(&io.d)) { lastError = SAVE_NO_SRAM; return false; }
  return true;
}

bool load_game(int slot, int *gold) {
  static SaveData d;
  if (!read_slot(slot, &d)) return false;
  items_new_player();
  P.hp = d.hp; P.str = d.str; P.def = d.def; P.dex = d.dex; P.ene = d.ene; P.level = d.level; P.points = d.points; P.xp = d.xp;
  P.merc = d.merc; P.mercName = d.mercName; P.mercClass = d.mercClass; P.mercSkills = d.mercSkills; P.mercVar = d.mercVar; P.waypoints = d.waypoints; P.actDone = d.actDone; P.skillPoints = d.skillPoints; memcpy(P.skill, d.skill, sizeof d.skill); P.activeSkill = d.activeSkill; P.quests = d.quests | ((uint64_t)d.quests2 << 32); P.flags = d.flags; P.ngPlus = (uint8_t)d.ngPlus; itemLevelBonus = 10 * P.ngPlus;
  memcpy(P.bag, d.bag, sizeof d.bag); memcpy(P.equip, d.equip, sizeof d.equip); memcpy(P.belt, d.belt, sizeof d.belt);
  stats_recalc();
  P.stamina = P.maxStamina;
  *gold = d.gold;
  return true;
}
