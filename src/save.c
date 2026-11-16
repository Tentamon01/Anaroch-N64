#include <string.h>
#include "save.h"
#include "settings.h"
#include "items.h"

// what is kept: only what the player made; everything else is worked out again by stats_recalc
typedef struct {
  char tag[2]; uint8_t version, sum;
  int32_t gold;
  int16_t hp, str, def, dex, ene, level, points, skillPoints;
  uint8_t skill[SKILL_COUNT]; int8_t activeSkill;
  int32_t xp;
  uint32_t waypoints;
  uint8_t merc, actDone;
  Item bag[BAG_SIZE], equip[SLOT_COUNT], belt[BELT_SIZE];
} SaveData;
_Static_assert(sizeof(SaveData) <= 2048 - SAVE_GAME_AT, "the save does not fit a 16 kbit EEPROM");

static uint8_t sum_of(const SaveData *d) {
  const uint8_t *b = (const uint8_t *)d + 4; uint8_t s = 0xA5;
  for (unsigned i = 0; i < sizeof *d - 4; i++) s = (uint8_t)(s * 31 + b[i]);
  return s;
}
static bool read_save(SaveData *d) {
  if (!eeprom_ok()) return false;
  eeprom_read_bytes(d, SAVE_GAME_AT, sizeof *d);
  return d->tag[0] == 'A' && d->tag[1] == 'G' && d->version == 5 && d->sum == sum_of(d);
}

bool save_exists(void) { static SaveData d; return read_save(&d); }

bool save_game(int gold) {
  if (!eeprom_ok()) return false;
  static SaveData d; memset(&d, 0, sizeof d);
  d.tag[0] = 'A'; d.tag[1] = 'G'; d.version = 5;
  d.gold = gold; d.hp = P.hp; d.str = P.str; d.def = P.def; d.dex = P.dex; d.ene = P.ene; d.level = P.level; d.points = P.points; d.xp = P.xp;
  d.merc = P.merc; d.waypoints = P.waypoints; d.actDone = P.actDone; d.skillPoints = P.skillPoints; memcpy(d.skill, P.skill, sizeof d.skill); d.activeSkill = P.activeSkill;
  memcpy(d.bag, P.bag, sizeof d.bag); memcpy(d.equip, P.equip, sizeof d.equip); memcpy(d.belt, P.belt, sizeof d.belt);
  d.sum = sum_of(&d);
  eeprom_write_bytes(&d, SAVE_GAME_AT, sizeof d);
  return true;
}

bool load_game(int *gold) {
  static SaveData d;
  if (!read_save(&d)) return false;
  items_new_player();
  P.hp = d.hp; P.str = d.str; P.def = d.def; P.dex = d.dex; P.ene = d.ene; P.level = d.level; P.points = d.points; P.xp = d.xp;
  P.merc = d.merc; P.waypoints = d.waypoints; P.actDone = d.actDone; P.skillPoints = d.skillPoints; memcpy(P.skill, d.skill, sizeof d.skill); P.activeSkill = d.activeSkill;
  memcpy(P.bag, d.bag, sizeof d.bag); memcpy(P.equip, d.equip, sizeof d.equip); memcpy(P.belt, d.belt, sizeof d.belt);
  stats_recalc();
  P.stamina = P.maxStamina;
  *gold = d.gold;
  return true;
}
