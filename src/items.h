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
#include "skills.h"

enum { RAR_POOR, RAR_NORMAL, RAR_MAGIC, RAR_RARE, RAR_UNIQUE, RAR_COUNT };
enum { SRC_NORMAL, SRC_CHAMPION, SRC_BOSS };
enum { STAT_HP, STAT_STR, STAT_DEF, STAT_DEX, STAT_ENE, STAT_COUNT };
// Dexterity: a bow's damage grows with it (as a melee weapon's with Strength); each point above 10 adds 0.5 % attack
// speed (at most +50 %), 0.1 % critical chance and 0.1 % evade. Energy: each point above 10 adds 2 Stamina and 2 % spell damage.
#define DEX_SPEED 0.005f
#define DEX_CRIT  0.001f
#define DEX_EVADE 0.001f
#define ENE_STAMINA  2
#define ENE_SPELL 0.02f
#define MAX_MODS 6
// the bag is a grid, as in Diablo: every piece covers w x h cells (a sword 1x3, an armor 2x3, a ring 1x1)
#define BAG_COLS 10
#define BAG_ROWS 4
#define BAG_SIZE (BAG_COLS * BAG_ROWS)   // at most this many pieces (all 1x1)
#define BELT_SIZE 4                      // one potion or scroll in each slot
enum { KIND_GEAR, KIND_POTION, KIND_SCROLL, KIND_KEY };   // (a key opens one locked chest)   // what an Item is (potions and scrolls use no base and no affixes)
enum { SCROLL_PORTAL, SCROLL_IDENTIFY, SCROLL_SKILLBOOK, SCROLL_WINDS };   // (the Scroll of the Four Winds: +10 % to all resistances)   // the `base` of a scroll (the Book of Skill: one skill point)
enum { POTION_HEALING, POTION_STAMINA, POTION_ELIXIR };      // the `base` of a potion (the Elixir: three stat points)

typedef struct { uint8_t key; int16_t value; } Mod;
typedef struct {
  uint8_t used, rarity;
  uint8_t kind;            // KIND_*
  uint8_t ident;           // 0: Magic, Rare and Unique pieces drop unidentified (their name and properties hidden)
  uint8_t gx, gy;          // where it lies in the bag (top-left cell)
  uint8_t base;            // index in item_bases (in uniques for a Unique)
  uint8_t ilvl;
  uint8_t nmods; Mod mods[MAX_MODS];
  uint8_t prefix, suffix;  // affixes that name a Magic piece (0xFF: none)
  uint8_t w1, w2;          // words of a Rare name; w1 is the adjective of a Poor piece
} Item;

typedef struct {
  // what the player chose
  int hp, str, def, dex, ene;   // allocated stats
  int level;               // starts at 1
  int xp;                  // experience gathered towards the next level
  int points;              // stat points not spent yet
  int skillPoints;         // skill points not spent yet (one a level)
  uint8_t skill[SKILL_COUNT];   // the rank of each skill (0: not learned)
  int8_t activeSkill;      // the skill on the skill button (-1: none)
  uint64_t waypoints;      // the waypoints found (a bit per place, as main.c numbers them)
  uint8_t actDone;         // the acts finished (a bit each: Act I = 1)
  int16_t res[4];          // resistances to fire, cold, lightning, poison (percent, at most 75): stats_recalc
  uint64_t quests;         // the optional quests: four bits each (main.c Q_GIVEN ...), fifteen at most
  uint32_t flags;          // marks: the free hire spent, cutscenes seen, the Four Winds read (main.c FL_...)
  uint8_t ngPlus;          // New Game+: how many times the game has been finished (monsters stronger, gear finer)
  uint8_t mercClass;       // which act's hirelings he is of (main.c mercClasses)
  uint8_t mercName, mercSkills;   // the hired one: his name (main.c mercNames), his two skills (2 bits each)
  int8_t mercVar;          // and how much stronger or weaker than the usual he is (percent)
  uint8_t merc;            // the mercenary: 0 none hired, 1 hired (with the hero), 2 hired but fallen (revived in town)
  float stamina;           // spent by skills (the original's Stamina); comes back slowly, fills up in town
  Item bag[BAG_SIZE];      // the pieces in the bag; each has its own place (gx, gy)
  Item equip[SLOT_COUNT];
  Item belt[BELT_SIZE];    // potions and scrolls put there by hand from the bag; the belt button uses the chosen one
  // worked out from the above (stats_recalc)
  int maxLife, maxStamina, Str, Def, Dex, Ene, wMin, wMax, mod[K_COUNT];
  float speedBonus, critBonus, evadeBonus, spellBonus;   // from Dexterity and Energy (fractions)
  float staminaRegen;      // more Stamina coming back (a fraction: the Deep Breath passive)
  float swing, reach;      // seconds per swing (before attack speed), reach in metres (a bow: its range)
  bool ranged;             // a bow is worn: attacks shoot arrows
} Player;
extern Player P;

void items_new_player(void);
void stats_recalc(void);
extern int itemLevelBonus;        // added to the item level of what drops (New Game+)
#define MAX_LEVEL 99
#define STAT_POINTS_PER_LEVEL 2
int  xp_to_next(int level);                          // experience a level needs to reach the next one
int  xp_for_kill(int monsterLevel, int heroLevel, bool champion);   // less for monsters below the hero's level
int  gain_xp(int amount);                            // adds experience; returns how many levels were gained
bool spend_point(int stat);                          // true if a stat point was spent

// a piece of gear for a kill of a monster of this level: false if nothing drops
bool item_roll_drop(Item *out, int monsterLevel, int source, int magicFind);
void item_roll_rare(Item *out, int level, int uniquePercent);   // a Rare piece at once (or now and then a Unique): no re-rolling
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

Item item_make_potion(void);            // healing (red)
Item item_make_stamina_potion(void);
Item item_make_key(void);    // Stamina (green)
Item item_make_scroll(int which);
Item item_make_elixir(void);
bool item_imbue(Item *it, int level);     // a plain (white) piece made Rare, its properties rolled for `level`        // SCROLL_*
int  item_value(const Item *it);         // what it costs to buy from a merchant
int  item_sell_value(const Item *it);    // what a merchant pays for it (a quarter; less for an unidentified piece)
int  item_identify_cost(const Item *it); // what the appraiser asks to identify it
bool item_roll_shop(Item *out, int level);   // a Normal or Magic piece for a merchant's table, identified
void item_size(const Item *it, int *w, int *h);      // cells it covers in the bag
int  bag_at(int x, int y);                           // the bag index of the piece covering this cell, -1 if none
bool bag_fits(int w, int h, int x, int y, int ignore); // a w x h piece could lie with its corner here (ignore: one bag index not counted)
bool bag_place(const Item *it, int x, int y);        // puts it there if the cells are free
bool bag_add(const Item *it);                        // puts it in the first place it fits (top to bottom, left to right)
void bag_remove(int bagIndex);
bool belt_put(int bagIndex);             // a potion or scroll from the bag to a free belt slot
bool belt_take(int beltIndex);           // a belt slot back into the bag
bool bag_full(void);
bool equip_from_bag(int bagIndex);       // swaps with what is worn; false if the level is too low
bool unequip(int slot);                  // false if the bag is full

// the original combat formula (combat.cjs): an attack with strength and weapon damage (wMax < 0: a plain strength hit, as monsters do)
typedef struct { int dmg; bool crit, blocked, evaded; } Hit;
Hit calc_damage(int str, int wMin, int wMax, int enhancePct, float critChance, int defenderDef, float evade, float block);
int  roll_chance_int(float x);           // a whole number whose average is x
