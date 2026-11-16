#include <stddef.h>
#include "skills.h"
#include "items.h"

// a: radius / count / range / seconds as the type reads it; b: a second number (stun seconds, spread, chill...)
const SkillDef skills[SKILL_COUNT] = {
  // MELEE
  {"Bash",            TREE_MELEE, 0, 0, -1,           1,  W_MELEE, SK_SLAM,      4, 1.9f, 1.5f, 1.8f, 0, "A heavy blow that stuns what it hits"},
  {"Cleave",          TREE_MELEE, 0, 1, -1,           1,  W_MELEE, SK_CONE,      4, 1.4f, 2.1f, 0.9f, 0, "A wide swing that cuts all in front"},
  {"Battle Cry",      TREE_MELEE, 1, 0, S_BASH,       6,  W_ANY,   SK_CRY,      10, 0.35f, 10, 0.15f, 0, "A shout: more damage and speed for a while"},
  {"Whirlwind",       TREE_MELEE, 1, 1, S_CLEAVE,     6,  W_MELEE, SK_SPIN,     12, 0.75f, 2.1f, 4,   0, "Spin, striking all around four times"},
  {"Shockwave",       TREE_MELEE, 2, 0, S_BATTLECRY, 12,  W_MELEE, SK_LINE,     14, 1.6f, 6.0f, 1.5f, 0, "Slam the ground: a wave runs ahead"},
  {"Leap Slam",       TREE_MELEE, 2, 1, S_WHIRLWIND, 12,  W_MELEE, SK_LEAP,     12, 1.8f, 7.0f, 2.2f, 0, "Leap onto the foe and crash down"},
  // RANGED
  {"Multishot",       TREE_RANGED, 0, 0, -1,          1,  W_BOW,   SK_FAN,       6, 0.7f, 5,    0.5f, 0, "Five arrows in a fan"},
  {"Power Shot",      TREE_RANGED, 0, 1, -1,          1,  W_BOW,   SK_PIERCE,    5, 2.1f, 0,    0,   0, "A heavy arrow that goes through"},
  {"Arrow Volley",    TREE_RANGED, 1, 0, S_MULTISHOT, 6,  W_BOW,   SK_FAN,      12, 0.45f, 9,   1.2f, 0, "Nine arrows over a wide arc"},
  {"Fire Arrow",      TREE_RANGED, 1, 1, S_POWERSHOT, 6,  W_BOW,   SK_FIREARROW, 8, 1.3f, 1.2f, 0,   0, "An arrow aflame that bursts on hitting"},
  {"Strafe",          TREE_RANGED, 2, 0, S_VOLLEY,   12,  W_BOW,   SK_STRAFE,   14, 0.9f, 6,    0,   0, "An arrow at each foe near, up to six"},
  {"Explosive Arrow", TREE_RANGED, 2, 1, S_FIREARROW,12,  W_BOW,   SK_EXPLODE,  14, 1.8f, 2.5f, 0,   0, "An arrow that explodes among them"},
  // SPELLS
  {"Fire Bolt",       TREE_SPELLS, 0, 0, -1,          1,  W_ANY,   SK_FIREBOLT,  5, 1.0f, 0,    0,   0, "A bolt of fire"},
  {"Frost Nova",      TREE_SPELLS, 0, 1, -1,          1,  W_ANY,   SK_NOVA,      9, 0.8f, 4.2f, 3.0f, 0, "A ring of frost: hurts and slows"},
  {"Second Wind",     TREE_SPELLS, 1, 0, S_FROSTNOVA, 6,  W_ANY,   SK_HEAL,     14, 0.30f, 3,   0,   0, "Heals over a few seconds"},
  {"Fireball",        TREE_SPELLS, 1, 1, S_FIREBOLT,  6,  W_ANY,   SK_FIREBALL, 10, 1.6f, 2.0f, 0,   0, "A ball of fire that bursts"},
  {"Chain Lightning", TREE_SPELLS, 2, 0, S_FIREBALL, 12,  W_ANY,   SK_CHAIN,    14, 0.9f, 5,    5.0f, 0, "Lightning that leaps from foe to foe"},
  {"Teleport",        TREE_SPELLS, 2, 1, S_SECONDWIND,18, W_ANY,   SK_TELEPORT, 20, 0,    8.0f, 0,   2.0f, "Vanish and appear further ahead"},
};

// the costs in the table are for a pool of 15; Stamina is 100 and more (the original's), so they are scaled
#define STAMINA_SCALE 3.0f
float skill_stamina(int s, int rank) { float c = skills[s].cost * STAMINA_SCALE; return c + (rank > 1 ? (rank - 1) * c * 0.06f : 0); }
float skill_power(int s, int rank) { return skills[s].mult * (1 + (rank > 1 ? (rank - 1) * 0.12f : 0)); }
float spell_base(int level) { return 5 + level * 2.5f; }

bool skill_weapon_ok(int s) {
  switch (skills[s].weapon) {
    case W_MELEE: return !P.ranged;
    case W_BOW: return P.ranged;
    default: return true;
  }
}

bool skill_can_learn(int s, const char **why) {
  const char *w = NULL;
  if (P.skill[s] >= SKILL_MAX_RANK) w = "highest rank";
  else if (P.skillPoints <= 0) w = "no skill points: gain a level";
  else if (P.level < skills[s].level) w = "level too low";
  else if (skills[s].need >= 0 && P.skill[skills[s].need] == 0) w = "learn the skill above first";
  if (why) *why = w;
  return w == NULL;
}
bool skill_learn(int s) {
  if (!skill_can_learn(s, NULL)) return false;
  P.skill[s]++; P.skillPoints--;
  if (P.activeSkill < 0) P.activeSkill = (int8_t)s;
  return true;
}
int skill_next_known(int from) {
  for (int k = 1; k <= SKILL_COUNT; k++) { int s = (from + k + SKILL_COUNT) % SKILL_COUNT; if (P.skill[s]) return s; }
  return -1;
}
