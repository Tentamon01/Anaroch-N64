// The skill trees (adapted from the original game's skills.js): MELEE, RANGED and SPELLS, twelve skills each in four tiers
// of three. The third column of each tree is its passives: always at work once learned, stronger with every rank.
// A level gives a skill point; a skill is learned with a point once the hero's level and the skill above it allow, and every
// further point is a rank (up to 20) that makes it stronger. Skills cost Stamina (the original's); melee skills need a melee weapon, ranged
// skills a bow, spells nothing. One learned skill is on the skill button (Z); the next-skill button (L) changes it.
#pragma once
#include <stdint.h>
#include <stdbool.h>

enum { TREE_MELEE, TREE_RANGED, TREE_SPELLS, TREE_COUNT };
enum { W_ANY, W_MELEE, W_BOW };
// what a skill does (main.c casts them)
enum { SK_SLAM, SK_CONE, SK_CRY, SK_SPIN, SK_LINE, SK_LEAP, SK_FAN, SK_PIERCE, SK_FIREARROW, SK_STRAFE, SK_EXPLODE,
       SK_FIREBOLT, SK_NOVA, SK_HEAL, SK_FIREBALL, SK_CHAIN, SK_TELEPORT, SK_STOMP, SK_ICEARROW, SK_METEOR, SK_PASSIVE };
// what a passive gives (its `a`), `mult` a rank: percents unless said
enum { PV_MELEE_DAMAGE, PV_DEFENSE, PV_LIFESTEAL, PV_MELEE_SPEED, PV_LIFE, PV_BOW_DAMAGE, PV_CRIT, PV_EVADE, PV_BOW_SPEED, PV_MOVE,
       PV_SPELL, PV_STAMINA_REGEN, PV_BLOCK, PV_FIRE /* flat fire damage to every blow */, PV_REGEN /* tenths of a percent of life a second */ };
enum { S_BASH, S_CLEAVE, S_BATTLECRY, S_WHIRLWIND, S_SHOCKWAVE, S_LEAPSLAM,
       S_MULTISHOT, S_POWERSHOT, S_VOLLEY, S_FIREARROW, S_STRAFE, S_EXPLOSIVE,
       S_FIREBOLT, S_FROSTNOVA, S_SECONDWIND, S_FIREBALL, S_CHAIN, S_TELEPORT,
       // (the second half: added later, so the first eighteen keep their numbers and pictures)
       S_WEAPONMASTERY, S_IRONSKIN, S_BLOODLUST, S_BERSERKER, S_UNDYING, S_STOMP,
       S_BOWMASTERY, S_EAGLEEYE, S_EVASION, S_QUICKDRAW, S_FLEETFOOT, S_ICEARROW,
       S_ARCANEMIND, S_DEEPBREATH, S_WARDING, S_INNERFIRE, S_REGENERATION, S_METEOR, SKILL_COUNT };
#define SKILL_MAX_RANK 20

typedef struct {
  const char *name;
  uint8_t tree, tier, col;   // where it stands in its tree (tier 0..3 from the top, column 0..2)
  int8_t need;               // the skill that must be known first (-1: none)
  uint8_t level;             // the hero's level it needs
  uint8_t weapon;            // W_*
  uint8_t type;              // SK_*
  float cost;                // Stamina at rank 1, before STAMINA_SCALE (a little more each rank)
  float mult;                // damage: times a blow of the weapon, or of the spell base for spells
  float a, b;                // its own numbers (radius, count, seconds...), see skills.c
  float cooldown;            // seconds between two casts (only Teleport has one)
  const char *text;          // what it does, in a few words
} SkillDef;
extern const SkillDef skills[SKILL_COUNT];

float skill_stamina(int s, int rank);
float skill_power(int s, int rank);       // the damage multiplier at this rank (or the strength of a heal or a cry)
float spell_base(int level);              // the damage of a spell before its multiplier
bool  skill_can_learn(int s, const char **why);   // a point to spend, the level, the skill above
bool  skill_learn(int s);
bool  skill_weapon_ok(int s);             // the weapon worn allows it
static inline bool skill_passive(int s) { return skills[s].type == SK_PASSIVE; }
int   skill_next_known(int from);         // the next learned skill after `from` (-1 if none)
