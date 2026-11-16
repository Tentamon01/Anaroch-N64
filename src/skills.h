// The skill trees (adapted from the original game's skills.js): MELEE, RANGED and SPELLS, six skills each in three tiers.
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
       SK_FIREBOLT, SK_NOVA, SK_HEAL, SK_FIREBALL, SK_CHAIN, SK_TELEPORT };
enum { S_BASH, S_CLEAVE, S_BATTLECRY, S_WHIRLWIND, S_SHOCKWAVE, S_LEAPSLAM,
       S_MULTISHOT, S_POWERSHOT, S_VOLLEY, S_FIREARROW, S_STRAFE, S_EXPLOSIVE,
       S_FIREBOLT, S_FROSTNOVA, S_SECONDWIND, S_FIREBALL, S_CHAIN, S_TELEPORT, SKILL_COUNT };
#define SKILL_MAX_RANK 20

typedef struct {
  const char *name;
  uint8_t tree, tier, col;   // where it stands in its tree (tier 0..2 from the top, column 0..1)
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
int   skill_next_known(int from);         // the next learned skill after `from` (-1 if none)
