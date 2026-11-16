// Items, the hero's stats and the combat formula, after the original game's rules (tools/build_items.mjs makes the tables).
//
// Qualities: Poor (grey, 75 % of the numbers), Normal (white), Magic (blue: a prefix and/or a suffix), Rare (yellow: three to
// six properties and a name of its own), Unique (orange: fixed pieces, from champions and bosses of a high enough level).
// Stats: HP, STR and DEF start at 10. Kills give experience; every level up gives STAT_POINTS_PER_LEVEL points to put into the
// stats (one for one), and Tomes found on the ground give one more. Monsters below the hero's level give less experience.
#pragma once
#include <stdint.h>
#include <stdbool.h>
#include "items_data.h"

enum { RAR_POOR, RAR_NORMAL, RAR_MAGIC, RAR_RARE, RAR_UNIQUE, RAR_COUNT };
enum { SRC_NORMAL, SRC_CHAMPION, SRC_BOSS };
enum { STAT_HP, STAT_STR, STAT_DEF };
#define MAX_MODS 6
#define BAG_SIZE 20
#define BELT_SIZE 4
#define STACK_MAX 10             // potions of one kind in one bag cell or belt slot
enum { KIND_GEAR, KIND_POTION }; // what an Item is (a Potion uses no base, no affixes)

typedef struct { uint8_t key; int16_t value; } Mod;
typedef struct {
  uint8_t used, rarity;
  uint8_t kind, qty;       // KIND_GEAR (qty 1) or KIND_POTION (how many in the stack)
  uint8_t base;            // index in item_bases (in uniques for a Unique)
  uint8_t ilvl;
  uint8_t nmods; Mod mods[MAX_MODS];
  uint8_t prefix, suffix;  // affixes that name a Magic piece (0xFF: none)
  uint8_t w1, w2;          // words of a Rare name; w1 is the adjective of a Poor piece
} Item;

typedef struct {
  // what the player chose
  int hp, str, def;        // allocated stats
  int level;               // starts at 1
  int xp;                  // experience gathered towards the next level
  int points;              // stat points not spent yet
  Item bag[BAG_SIZE];
  Item equip[SLOT_COUNT];
  Item belt[BELT_SIZE];    // potions put there by hand from the bag; C-down drinks from the chosen one
  // worked out from the above (stats_recalc)
  int maxLife, Str, Def, wMin, wMax, mod[K_COUNT];
  float swing, reach;      // seconds per swing (before attack speed), reach in metres
} Player;
extern Player P;

void items_new_player(void);
void stats_recalc(void);
#define MAX_LEVEL 99
#define STAT_POINTS_PER_LEVEL 2
int  xp_to_next(int level);                          // experience a level needs to reach the next one
int  xp_for_kill(int monsterLevel, int heroLevel, bool champion);   // less for monsters below the hero's level
int  gain_xp(int amount);                            // adds experience; returns how many levels were gained
bool spend_point(int stat);                          // true if a stat point was spent

// a piece of gear for a kill of a monster of this level: false if nothing drops
bool item_roll_drop(Item *out, int monsterLevel, int source, int magicFind);
Item item_make_normal(int baseIndex);

int  item_slot(const Item *it);
int  item_family(const Item *it);       // weapon family, -1 for everything else
int  item_req(const Item *it);
void item_numbers(const Item *it, int *wMin, int *wMax, int *str, int *hp, int *def);
const char *item_title(const Item *it, char *buf, int n);
const char *item_base_name(const Item *it);
int  item_style(const Item *it);         // the font style of its quality (FS_*)
void mod_text(uint8_t key, int value, char *buf, int n);
extern const char *const slot_names[SLOT_COUNT];
extern const char slot_letters[SLOT_COUNT];

Item item_make_potion(int qty);
bool bag_add(const Item *it);            // potions join a stack of their kind first
bool belt_put(int bagIndex);             // a potion stack from the bag to the belt (joins one of its kind or takes a free slot)
bool belt_take(int beltIndex);           // a belt slot back into the bag
bool bag_full(void);
bool equip_from_bag(int bagIndex);       // swaps with what is worn; false if the level is too low
bool unequip(int slot);                  // false if the bag is full

// the original combat formula (combat.cjs): an attack with strength and weapon damage (wMax < 0: a plain strength hit, as monsters do)
typedef struct { int dmg; bool crit, blocked, evaded; } Hit;
Hit calc_damage(int str, int wMin, int wMax, int enhancePct, float critChance, int defenderDef, float evade, float block);
int  roll_chance_int(float x);           // a whole number whose average is x
