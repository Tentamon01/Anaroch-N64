#include <libdragon.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <ctype.h>
#include "items.h"
#include "skills.h"
#include "hud.h"

Player P;

const char *const slot_names[SLOT_COUNT] = {"Weapon", "Head", "Chest", "Legs", "Shield", "Ring", "Amulet"};
const char slot_letters[SLOT_COUNT] = {'W', 'H', 'C', 'L', 'S', 'R', 'A'};

#define GEAR_CHANCE 0.05f   // a plain monster drops a piece in this share of the kills (loot is a find, not a shower)

static float frand01(void) { return (float)(rand() & 0xFFFF) / 65536.0f; }
static int clampi(int v, int a, int b) { return v < a ? a : v > b ? b : v; }
int roll_chance_int(float x) { int f = (int)floorf(x); return f + (frand01() < x - f ? 1 : 0); }

// ---------------------------------------------------------------- the pieces
void item_size(const Item *it, int *w, int *h) {
  if (it->kind != KIND_GEAR) { *w = *h = 1; return; }
  int s = item_slot(it), f = item_family(it);
  if (s == SLOT_WEAPON && f >= 0) { *w = families[f].w; *h = families[f].h; }
  else { *w = slot_grid[s][0]; *h = slot_grid[s][1]; }
}
int item_slot(const Item *it) { if (it->kind != KIND_GEAR) return -1; return it->rarity == RAR_UNIQUE ? uniques[it->base].slot : item_bases[it->base].slot; }
int item_family(const Item *it) { if (it->kind != KIND_GEAR) return -1; return it->rarity == RAR_UNIQUE ? uniques[it->base].family : item_bases[it->base].family; }
int item_req(const Item *it) { if (it->kind != KIND_GEAR) return 0; return it->rarity == RAR_UNIQUE ? uniques[it->base].req : item_bases[it->base].req; }
const char *item_base_name(const Item *it) {
  if (it->kind == KIND_POTION) return it->base == POTION_ELIXIR ? "Elixir of the Mire" : it->base ? "Stamina Potion" : "Healing Potion";
  if (it->kind == KIND_SCROLL) return it->base == SCROLL_WINDS ? "Scroll of the Four Winds" : it->base == SCROLL_SKILLBOOK ? "Book of Skill" : it->base == SCROLL_PORTAL ? "Scroll of Town Portal" : "Scroll of Identify";
  if (it->kind == KIND_KEY) return "Key";
  if (it->rarity == RAR_UNIQUE && !it->ident) {                // its plain base until identified
    const Unique *u = &uniques[it->base];
    int t = 0; while (t + 1 < TIER_COUNT && tier_levels[t + 1] <= u->level) t++;
    return item_bases[t * BASES_PER_TIER + (u->family >= 0 ? u->family : FAMILY_COUNT + u->slot - 1)].name;
  }
  return it->rarity == RAR_UNIQUE ? uniques[it->base].name : item_bases[it->base].name; }

void item_numbers(const Item *it, int *wMin, int *wMax, int *str, int *hp, int *def) {
  if (it->kind != KIND_GEAR) { *wMin = *wMax = *str = *hp = *def = 0; return; }
  if (it->rarity == RAR_UNIQUE) {
    const Unique *u = &uniques[it->base];
    *wMin = u->wMin; *wMax = u->wMax; *str = u->str; *hp = u->hp; *def = u->def;
    return;
  }
  const Base *b = &item_bases[it->base];
  float k = it->rarity == RAR_POOR ? 0.75f : 1.0f;            // a Poor piece has 75 % of the numbers
  *wMin = (int)(b->wMin * k); *wMax = (int)(b->wMax * k); *str = (int)(b->str * k); *hp = (int)(b->hp * k); *def = (int)(b->def * k);
  for (int i = 0; i < it->nmods; i++) {                         // properties that add to the plain numbers
    if (it->mods[i].key == K_HP) *hp += it->mods[i].value;
    if (it->mods[i].key == K_STR) *str += it->mods[i].value;
    if (it->mods[i].key == K_DEF) *def += it->mods[i].value;
  }
}

static int group_of(int slot) { return slot == SLOT_WEAPON ? 0 : (slot == SLOT_RING || slot == SLOT_AMULET) ? 2 : 1; }
static int name_tier(int ilvl) { return ilvl < 27 ? 0 : ilvl < 54 ? 1 : 2; }

const char *item_title(const Item *it, char *buf, int n) {
  const char *base = item_base_name(it);
  if (it->kind == KIND_GEAR && !it->ident && it->rarity >= RAR_MAGIC) { snprintf(buf, n, "%s", base); return buf; }   // unidentified
  switch (it->kind != KIND_GEAR ? RAR_NORMAL : it->rarity) {
    case RAR_POOR: snprintf(buf, n, "%s %s", poor_words[it->w1 % 6], base); break;
    case RAR_MAGIC: {
      int t = name_tier(it->ilvl);
      snprintf(buf, n, "%s%s%s%s%s", it->prefix != 0xFF ? affixes[it->prefix].names[t] : "", it->prefix != 0xFF ? " " : "",
               base, it->suffix != 0xFF ? " " : "", it->suffix != 0xFF ? affixes[it->suffix].names[t] : "");
      break;
    }
    case RAR_RARE: {
      int g = group_of(item_slot(it));
      const char *const (*w)[12] = g == 0 ? rare_words_weapon : g == 1 ? rare_words_armor : rare_words_jewelry;
      char second[16]; snprintf(second, sizeof second, "%s", w[1][it->w2 % 12]);
      for (char *c = second; *c; c++) *c = (char)tolower((unsigned char)*c);
      snprintf(buf, n, "%s%s", w[0][it->w1 % 12], second);          // "Gloomfang", "Ironshell"
      break;
    }
    default: snprintf(buf, n, "%s", base);
  }
  return buf;
}

int item_style(const Item *it) {
  static const int styles[RAR_COUNT] = {FS_GREY, FS_WHITE, FS_BLUE, FS_YELLOW, FS_ORANGE};
  if (it->kind == KIND_POTION) return it->base == POTION_ELIXIR ? FS_GOLD : it->base ? FS_GREEN : FS_RED;
  if (it->kind == KIND_SCROLL) return it->base >= SCROLL_SKILLBOOK ? FS_GOLD : FS_WHITE;
  if (it->kind == KIND_KEY) return FS_GOLD;
  return styles[it->rarity];
}

// how a property reads in a tooltip
void mod_text(uint8_t key, int value, char *buf, int n) {
  switch (key) {
    case K_ENHANCE_DAMAGE_PERCENT: snprintf(buf, n, "+%d%% enhanced damage", value); break;
    case K_FIRE_DAMAGE: snprintf(buf, n, "+%d fire damage", value); break;
    case K_COLD_DAMAGE: snprintf(buf, n, "+%d cold damage", value); break;
    case K_LIGHTNING_DAMAGE: snprintf(buf, n, "+%d lightning damage", value); break;
    case K_POISON_DAMAGE: snprintf(buf, n, "+%d poison damage", value); break;
    case K_DEADLY_STRIKE_PERCENT: snprintf(buf, n, "%d%% deadly strike", value); break;
    case K_ATTACK_SPEED_PERCENT: snprintf(buf, n, "+%d%% attack speed", value); break;
    case K_CRIT_CHANCE_PERCENT: snprintf(buf, n, "+%d%% critical chance", value); break;
    case K_LIFESTEAL_PERCENT: snprintf(buf, n, "%d%% life stolen per hit", value); break;
    case K_KNOCKBACK_PERCENT: snprintf(buf, n, "%d%% knockback", value); break;
    case K_DAMAGE_VS_UNDEAD_PERCENT: snprintf(buf, n, "+%d%% damage to undead", value); break;
    case K_CULLING_STRIKE_PERCENT: snprintf(buf, n, "culling strike below %d%% life", value); break;
    case K_DEF: snprintf(buf, n, "+%d defense", value); break;
    case K_HP: snprintf(buf, n, "+%d life", value); break;
    case K_STR: snprintf(buf, n, "+%d strength", value); break;
    case K_MAX_LIFE_PERCENT: snprintf(buf, n, "+%d%% maximum life", value); break;
    case K_DAMAGE_REDUCTION: snprintf(buf, n, "damage reduced by %d", value); break;
    case K_THORNS: snprintf(buf, n, "attackers take %d damage", value); break;
    case K_EVADE_CHANCE_PERCENT: snprintf(buf, n, "%d%% chance to evade", value); break;
    case K_BLOCK_CHANCE_PERCENT: snprintf(buf, n, "%d%% chance to block", value); break;
    case K_LIFE_REGEN_PERCENT: snprintf(buf, n, "regenerate %d.%d%% life/s", value / 10, value % 10); break;
    case K_MOVE_SPEED_PERCENT: snprintf(buf, n, "+%d%% movement speed", value); break;
    case K_POTION_EFFECT_PERCENT: snprintf(buf, n, "potions heal %d%% more", value); break;
    case K_STRENGTH_PERCENT: snprintf(buf, n, "+%d%% strength", value); break;
    case K_DEFENSE_PERCENT: snprintf(buf, n, "+%d%% defense", value); break;
    case K_GOLD_FIND_PERCENT: snprintf(buf, n, "+%d%% gold found", value); break;
    case K_MAGIC_FIND_PERCENT: snprintf(buf, n, "+%d%% magic find", value); break;
    case K_LIFE_PER_KILL: snprintf(buf, n, "+%d life per kill", value); break;
    case K_FIRE_RESIST_PERCENT: snprintf(buf, n, "+%d%% fire resistance", value); break;
    case K_COLD_RESIST_PERCENT: snprintf(buf, n, "+%d%% cold resistance", value); break;
    case K_LIGHTNING_RESIST_PERCENT: snprintf(buf, n, "+%d%% lightning resistance", value); break;
    case K_POISON_RESIST_PERCENT: snprintf(buf, n, "+%d%% poison resistance", value); break;
    case K_RESIST_ALL_PERCENT: snprintf(buf, n, "+%d%% to all resistances", value); break;
    default: snprintf(buf, n, "?");
  }
}

// ---------------------------------------------------------------- rolling a piece (lib/loot.js and lib/affixes.js of the original)
static int tier_of(int level) {
  int best = 0;
  for (int t = 0; t < TIER_COUNT; t++) if (abs(tier_levels[t] - level) < abs(tier_levels[best] - level)) best = t;
  return best;
}
static int roll_tier(int level) {
  int t = tier_of(level);
  if (level > tier_levels[t] + 3 && t < TIER_COUNT - 1 && frand01() < 0.35f) t++;
  else if (level < tier_levels[t] - 3 && t > 0 && frand01() < 0.35f) t--;
  return t;
}
static int roll_quality(int source, int magicFind) {
  float mf = magicFind > 0 ? magicFind / 100.0f : 0, w[4];
  for (int i = 0; i < 4; i++) w[i] = quality_weights[source][i];
  w[0] /= 1 + mf; w[2] *= 1 + mf * 0.5f; w[3] *= 1 + mf * 1.2f;
  float r = frand01() * (w[0] + w[1] + w[2] + w[3]);
  for (int i = 0; i < 4; i++) { r -= w[i]; if (r <= 0) return RAR_POOR + i; }
  return RAR_NORMAL;
}
// which piece: every weapon family 5 %, the armor slots share the rest
static int roll_base(int tier) {
  int r = rand() % 100;
  if (r < 5 * FAMILY_COUNT) return tier * BASES_PER_TIER + r / 5;
  return tier * BASES_PER_TIER + FAMILY_COUNT + (r - 5 * FAMILY_COUNT) * 6 / (100 - 5 * FAMILY_COUNT);
}
static int item_tags(int slot, int family) {
  switch (slot) {
    case SLOT_WEAPON: return TAG_WEAPON | (family >= 0 && families[family].ranged ? TAG_RANGED : TAG_MELEE);
    case SLOT_SHIELD: return TAG_ARMOR | TAG_SHIELD;
    case SLOT_LEGS: return TAG_ARMOR | TAG_LEGS;
    case SLOT_HEAD: case SLOT_CHEST: return TAG_ARMOR;
    default: return TAG_JEWELRY;
  }
}
// item level: the level a piece was made at (the monster's, and New Game+ adds to it). Its properties grow with it, past
// the old cap of 80 too: a piece of item level 100 has a quarter more than one of 80, one of 120 half again as much
int itemLevelBonus;                                        // (main.c: New Game+'s)
static int ilvl_of(int level) { return clampi(level + itemLevelBonus, 0, 120); }
static int affix_value(const Affix *a, int ilvl) {
  float t = ilvl / 80.0f; t = t < 0.08f ? 0.08f : t > 1.5f ? 1.5f : t;
  float f = a->lo + (a->hi - a->lo) * t * (0.7f + 0.3f * frand01());
  if (a->base) { float v = base_stats[clampi(ilvl, 0, 100)][a->base - 1] * fmaxf(a->lo, f) / 100.0f; return v < 1 ? 1 : (int)lroundf(v); }
  if (a->isInt) { int v = (int)lroundf(f); return v < (int)ceilf(a->lo) ? (int)ceilf(a->lo) : v; }
  if (key_tenths[a->key]) return (int)lroundf(f * 10);
  int v = (int)lroundf(f); return v < 1 ? 1 : v;
}
// adds one affix of the kind (0 prefix, 1 suffix) that fits; returns its index or 0xFF
static uint8_t add_affix(Item *it, int suffix, int tags) {
  int total = 0, ok[AFFIX_COUNT], n = 0;
  for (int i = 0; i < AFFIX_COUNT; i++) {
    const Affix *a = &affixes[i];
    if (a->suffix != suffix || a->minLevel > it->ilvl || !(a->tags & tags)) continue;
    bool dup = false; for (int m = 0; m < it->nmods; m++) if (it->mods[m].key == a->key) dup = true;
    if (dup) continue;
    ok[n++] = i; total += a->weight;
  }
  if (!n || it->nmods >= MAX_MODS) return 0xFF;
  int r = rand() % total;
  for (int j = 0; j < n; j++) {
    r -= affixes[ok[j]].weight;
    if (r < 0) {
      it->mods[it->nmods++] = (Mod){ affixes[ok[j]].key, (int16_t)affix_value(&affixes[ok[j]], it->ilvl) };
      return (uint8_t)ok[j];
    }
  }
  return 0xFF;
}

Item item_make_normal(int baseIndex) {
  Item it = {0};
  it.used = 1; it.rarity = RAR_NORMAL; it.base = (uint8_t)baseIndex; it.ilvl = tier_levels[item_bases[baseIndex].tier];
  it.prefix = it.suffix = 0xFF; it.ident = 1;
  return it;
}

bool item_roll_drop(Item *out, int level, int source, int magicFind) {
  float chance = source == SRC_NORMAL ? GEAR_CHANCE : 1.0f;
  if (frand01() >= chance) return false;
  Item it = {0};
  it.used = 1; it.ilvl = (uint8_t)ilvl_of(level); it.prefix = it.suffix = 0xFF;

  // a Unique: from champions and bosses, when one is made for a level the monster has reached
  if (frand01() < unique_chance[source] * (1 + magicFind / 300.0f)) {
    int ok[UNIQUE_COUNT], n = 0;
    for (int u = 0; u < UNIQUE_COUNT; u++) if (uniques[u].level <= level + 3) ok[n++] = u;
    if (n) {
      it.rarity = RAR_UNIQUE; it.base = (uint8_t)ok[rand() % n];
      const Unique *u = &uniques[it.base];
      for (int m = 0; m < u->nmods; m++) it.mods[it.nmods++] = (Mod){ u->keys[m], u->values[m] };
      it.ident = 0;
      *out = it; return true;
    }
  }
  it.rarity = (uint8_t)roll_quality(source, magicFind);
  it.base = (uint8_t)roll_base(roll_tier(level));
  int tags = item_tags(item_bases[it.base].slot, item_bases[it.base].family);
  if (it.rarity == RAR_POOR) it.w1 = (uint8_t)(rand() % 6);
  else if (it.rarity == RAR_MAGIC) {
    bool both = frand01() < 0.45f, first = frand01() < 0.5f;
    if (both || first) it.prefix = add_affix(&it, 0, tags);
    if (both || !first) it.suffix = add_affix(&it, 1, tags);
    if (it.nmods == 0) it.rarity = RAR_NORMAL;
  } else if (it.rarity == RAR_RARE) {
    int count = 3 + rand() % 4;                                 // three to six, at most three of each kind
    int np = clampi(count - 3 + rand() % (7 - count), 0, 3), ns = count - np; if (ns > 3) { np += ns - 3; ns = 3; }
    for (int i = 0; i < np; i++) add_affix(&it, 0, tags);
    for (int i = 0; i < ns; i++) add_affix(&it, 1, tags);
    it.w1 = (uint8_t)(rand() % 12); it.w2 = (uint8_t)(rand() % 12);
  }
  it.ident = it.rarity <= RAR_NORMAL;            // Magic and Rare pieces must be identified
  *out = it;
  return true;
}

// a plain piece reforged: Rare, three to six properties for its level (Sergeant Bram's armorer, the Forsworn's reward)
bool item_imbue(Item *it, int level) {
  if (it->kind != KIND_GEAR || it->rarity != RAR_NORMAL) return false;
  it->rarity = RAR_RARE; it->nmods = 0; it->prefix = it->suffix = 0xFF;
  if (it->ilvl < ilvl_of(level)) it->ilvl = (uint8_t)ilvl_of(level);
  int tags = item_tags(item_bases[it->base].slot, item_bases[it->base].family);
  int count = 4 + rand() % 3, np = count / 2 + (rand() & 1) * (count & 1), ns = count - np;   // (four to six: the armorer is good)
  np = np > 3 ? 3 : np; ns = ns > 3 ? 3 : ns;
  for (int i = 0; i < np; i++) add_affix(it, 0, tags);
  for (int i = 0; i < ns; i++) add_affix(it, 1, tags);
  it->w1 = (uint8_t)(rand() % 12); it->w2 = (uint8_t)(rand() % 12);
  it->ident = 1;
  return true;
}

// a Rare piece for `level` straight away (the Gildling's spoils, the Revel's beasts): uniquePercent of the time a Unique
void item_roll_rare(Item *out, int level, int uniquePercent) {
  Item it = {0};
  it.used = 1; it.ilvl = (uint8_t)ilvl_of(level); it.prefix = it.suffix = 0xFF;
  if (rand() % 100 < uniquePercent) {
    int ok[UNIQUE_COUNT], n = 0;
    for (int u = 0; u < UNIQUE_COUNT; u++) if (uniques[u].level <= level + 3) ok[n++] = u;
    if (n) {
      it.rarity = RAR_UNIQUE; it.base = (uint8_t)ok[rand() % n];
      const Unique *u = &uniques[it.base];
      for (int m = 0; m < u->nmods; m++) it.mods[it.nmods++] = (Mod){ u->keys[m], u->values[m] };
      *out = it; return;
    }
  }
  it.rarity = RAR_NORMAL; it.base = (uint8_t)roll_base(roll_tier(level));
  item_imbue(&it, level); it.ident = 0;                 // (to be read, like any rare)
  *out = it;
}

// ---------------------------------------------------------------- the hero
// a slow curve: 100 for level 2, then each level needs a bit more than the last (100 * L^1.5: 283, 520, 800, 1118 ...)
int xp_to_next(int level) {
  return (int)(100.0f * powf((float)level, 1.5f) + 0.5f);
}

// a monster gives 8 + 4 per level (x3 for a champion); each level it is below the hero takes 20 % off, down to 5 %
int xp_for_kill(int monsterLevel, int heroLevel, bool champion) {
  float xp = 8 + 4 * monsterLevel;
  if (champion) xp *= 3;
  int below = heroLevel - monsterLevel;
  if (below > 0) { float k = 1.0f - 0.2f * below; xp *= k < 0.05f ? 0.05f : k; }
  int n = (int)xp;
  if ((float)rand() / RAND_MAX < xp - n) n++;      // the fraction is a chance of one more
  return n;
}

int gain_xp(int amount) {
  int ups = 0;
  if (P.level >= MAX_LEVEL) return 0;
  P.xp += amount;
  while (P.level < MAX_LEVEL && P.xp >= xp_to_next(P.level)) {
    P.xp -= xp_to_next(P.level); P.level++; P.points += STAT_POINTS_PER_LEVEL; P.skillPoints++; ups++;
  }
  if (P.level >= MAX_LEVEL) P.xp = 0;
  if (ups) stats_recalc();
  return ups;
}

void stats_recalc(void) {
  int str = P.str, def = P.def, hp = P.hp;
  memset(P.mod, 0, sizeof P.mod);
  P.wMin = P.wMax = 0;
  P.swing = BARE_SWING; P.reach = BARE_REACH; P.ranged = false;
  for (int s = 0; s < SLOT_COUNT; s++) {
    const Item *it = &P.equip[s];
    if (!it->used) continue;
    int wMin, wMax, istr, ihp, idef;
    item_numbers(it, &wMin, &wMax, &istr, &ihp, &idef);
    str += istr; hp += ihp; def += idef;
    if (s == SLOT_WEAPON) {
      P.wMin = wMin; P.wMax = wMax;
      int f = item_family(it);
      if (f >= 0) { P.swing = families[f].swing; P.reach = families[f].reach; P.ranged = families[f].ranged; }
    }
    for (int m = 0; m < it->nmods; m++) if (it->mods[m].key != K_HP && it->mods[m].key != K_STR && it->mods[m].key != K_DEF) P.mod[it->mods[m].key] += it->mods[m].value;
  }
  // the passive skills
  P.staminaRegen = 0;
  float spellPassive = 0;
  for (int k = 0; k < SKILL_COUNT; k++) {
    if (!P.skill[k] || skills[k].type != SK_PASSIVE) continue;
    int v = (int)(P.skill[k] * skills[k].mult);
    switch ((int)skills[k].a) {
      case PV_MELEE_DAMAGE: if (!P.ranged) P.mod[K_ENHANCE_DAMAGE_PERCENT] += v; break;
      case PV_BOW_DAMAGE:   if (P.ranged) P.mod[K_ENHANCE_DAMAGE_PERCENT] += v; break;
      case PV_DEFENSE:      P.mod[K_DEFENSE_PERCENT] += v; break;
      case PV_LIFESTEAL:    P.mod[K_LIFESTEAL_PERCENT] += v > 15 ? 15 : v; break;
      case PV_MELEE_SPEED:  if (!P.ranged) P.mod[K_ATTACK_SPEED_PERCENT] += v; break;
      case PV_BOW_SPEED:    if (P.ranged) P.mod[K_ATTACK_SPEED_PERCENT] += v; break;
      case PV_LIFE:         P.mod[K_MAX_LIFE_PERCENT] += v; break;
      case PV_CRIT:         P.mod[K_CRIT_CHANCE_PERCENT] += v; break;
      case PV_EVADE:        P.mod[K_EVADE_CHANCE_PERCENT] += v; break;
      case PV_MOVE:         P.mod[K_MOVE_SPEED_PERCENT] += v; break;
      case PV_BLOCK:        P.mod[K_BLOCK_CHANCE_PERCENT] += v; break;
      case PV_FIRE:         P.mod[K_FIRE_DAMAGE] += v; break;
      case PV_REGEN:        P.mod[K_LIFE_REGEN_PERCENT] += v; break;
      case PV_SPELL:        spellPassive += v / 100.0f; break;
      case PV_STAMINA_REGEN: P.staminaRegen += v / 100.0f; break;
    }
  }
  for (int e = 0; e < 4; e++) {                          // the resistances: the pieces', all of them, the Scroll of the Four Winds (+10, for good)
    int r = P.mod[K_FIRE_RESIST_PERCENT + e] + P.mod[K_RESIST_ALL_PERCENT] + (P.flags & 8 ? 10 : 0);
    P.res[e] = (int16_t)(r > 75 ? 75 : r);
  }
  P.Str = str * (100 + P.mod[K_STRENGTH_PERCENT]) / 100;
  P.Def = def * (100 + P.mod[K_DEFENSE_PERCENT]) / 100;
  P.maxLife = hp * (100 + P.mod[K_MAX_LIFE_PERCENT]) / 100;
  P.Dex = P.dex; P.Ene = P.ene;
  int dx = P.Dex > 10 ? P.Dex - 10 : 0, en = P.Ene > 10 ? P.Ene - 10 : 0;
  P.speedBonus = dx * DEX_SPEED > 0.5f ? 0.5f : dx * DEX_SPEED;
  P.critBonus = dx * DEX_CRIT; P.evadeBonus = dx * DEX_EVADE; P.spellBonus = en * ENE_SPELL + spellPassive;
  P.maxStamina = 100 + 2 * (P.level - 1) + en * ENE_STAMINA;   // the original: 100 + 2 a level
}

bool spend_point(int stat) {
  if (P.points <= 0) return false;
  P.points--;
  if (stat == STAT_HP) P.hp++; else if (stat == STAT_STR) P.str++; else if (stat == STAT_DEF) P.def++; else if (stat == STAT_DEX) P.dex++; else P.ene++;
  stats_recalc();
  return true;
}

void items_new_player(void) {
  memset(&P, 0, sizeof P);
  P.hp = P.str = P.def = P.dex = P.ene = 10;
  P.level = 1;
  P.activeSkill = -1;
  P.equip[SLOT_WEAPON] = item_make_normal(1);          // Wooden Sword
  P.equip[SLOT_CHEST] = item_make_normal(FAMILY_COUNT + 1);   // Wooden Armor
  P.belt[0] = item_make_potion(); P.belt[1] = item_make_potion();   // two potions and a way home to start with
  P.belt[2] = item_make_scroll(SCROLL_PORTAL);
  stats_recalc();
  P.stamina = P.maxStamina;
}

// ---------------------------------------------------------------- bag and equipment
Item item_make_potion(void) {
  Item it; memset(&it, 0, sizeof it);
  it.used = 1; it.kind = KIND_POTION; it.rarity = RAR_NORMAL; it.prefix = it.suffix = 0xFF; it.ident = 1;
  return it;
}
Item item_make_key(void) { Item it = item_make_potion(); it.kind = KIND_KEY; it.base = 0; return it; }
Item item_make_stamina_potion(void) { Item it = item_make_potion(); it.base = 1; return it; }
Item item_make_scroll(int which) {
  Item it = item_make_potion();
  it.kind = KIND_SCROLL; it.base = (uint8_t)which;
  return it;
}
Item item_make_elixir(void) { Item it = item_make_potion(); it.base = POTION_ELIXIR; return it; }

int bag_at(int x, int y) {
  for (int i = 0; i < BAG_SIZE; i++) {
    const Item *it = &P.bag[i];
    if (!it->used) continue;
    int w, h; item_size(it, &w, &h);
    if (x >= it->gx && x < it->gx + w && y >= it->gy && y < it->gy + h) return i;
  }
  return -1;
}
bool bag_fits(int w, int h, int x, int y, int ignore) {
  if (x < 0 || y < 0 || x + w > BAG_COLS || y + h > BAG_ROWS) return false;
  for (int yy = y; yy < y + h; yy++) for (int xx = x; xx < x + w; xx++) { int k = bag_at(xx, yy); if (k >= 0 && k != ignore) return false; }
  return true;
}
bool bag_place(const Item *it, int x, int y) {
  int w, h; item_size(it, &w, &h);
  if (!bag_fits(w, h, x, y, -1)) return false;
  for (int i = 0; i < BAG_SIZE; i++) if (!P.bag[i].used) { P.bag[i] = *it; P.bag[i].gx = (uint8_t)x; P.bag[i].gy = (uint8_t)y; return true; }
  return false;
}
bool bag_add(const Item *it) {
  int w, h; item_size(it, &w, &h);
  for (int x = 0; x <= BAG_COLS - w; x++) for (int y = 0; y <= BAG_ROWS - h; y++)   // column by column, as Diablo fills it
    if (bag_place(it, x, y)) return true;
  return false;
}
bool bag_full(void) { for (int y = 0; y < BAG_ROWS; y++) for (int x = 0; x < BAG_COLS; x++) if (bag_at(x, y) < 0) return false; return true; }
void bag_remove(int i) { if (i >= 0 && i < BAG_SIZE) memset(&P.bag[i], 0, sizeof(Item)); }

bool belt_put(int bi) {
  Item *it = &P.bag[bi];
  if (!it->used || it->kind == KIND_GEAR) return false;
  for (int b = 0; b < BELT_SIZE; b++) if (!P.belt[b].used) { P.belt[b] = *it; bag_remove(bi); return true; }
  return false;
}
bool belt_take(int b) {
  if (!P.belt[b].used || !bag_add(&P.belt[b])) return false;
  memset(&P.belt[b], 0, sizeof(Item));
  return true;
}
// wears a piece from the bag; what was worn goes into the bag (into the freed place if it fits there)
bool equip_from_bag(int bi) {
  Item *it = &P.bag[bi];
  if (!it->used || it->kind != KIND_GEAR || item_req(it) > P.level) return false;
  int s = item_slot(it);
  Item neu = *it, old = P.equip[s];
  bag_remove(bi);
  if (old.used && !bag_place(&old, neu.gx, neu.gy) && !bag_add(&old)) { bag_place(&neu, neu.gx, neu.gy); return false; }   // no room
  P.equip[s] = neu;
  stats_recalc();
  return true;
}
bool unequip(int s) {
  if (!P.equip[s].used || !bag_add(&P.equip[s])) return false;
  memset(&P.equip[s], 0, sizeof(Item));
  stats_recalc();
  return true;
}

// ---------------------------------------------------------------- combat (combat.cjs of the original)
Hit calc_damage(int str, int wMin, int wMax, int enhancePct, float critChance, int defenderDef, float evade, float block) {
  Hit h = {0};
  if (evade > 0 && frand01() < evade) { h.evaded = true; return h; }
  int atkMin, atkMax;
  if (wMax < 0) { atkMin = 0; atkMax = str; }                   // a plain strength hit: 0 .. STR
  else {                                                        // STR, plus the weapon scaled by STR (+1 % a point)
    float strScale = 1 + str / 100.0f;
    atkMin = (int)(wMin * strScale);
    atkMax = str + (int)(wMax * strScale);
  }
  if (enhancePct > 0) { if (enhancePct > 300) enhancePct = 300; atkMin = atkMin * (100 + enhancePct) / 100; atkMax = atkMax * (100 + enhancePct) / 100; }
  int def = defenderDef < 0 ? 0 : defenderDef;
  h.blocked = block > 0 && frand01() < block;
  int atkRoll = atkMin + rand() % (atkMax - atkMin + 1);
  int defRoll = rand() % (def + 1);
  int raw = atkRoll - defRoll; if (raw < 0) raw = 0;
  float dr = def / (def + DR_BASE); if (dr > DR_CAP) dr = DR_CAP;
  int dmg = (int)lroundf(raw * (1 - dr));
  h.crit = !h.blocked && frand01() < critChance;
  if (h.crit) dmg = (int)lroundf(dmg * CRIT_MULT);
  h.dmg = h.blocked ? 0 : dmg;
  return h;
}

// ---------------------------------------------------------------- prices (the merchants, the appraiser)
// What a piece costs to buy. Gear: by its level, squared a little, times its quality (and its properties); selling
// gets a quarter of it (an unidentified piece is sold as if it had no properties: the merchant takes the gamble).
int item_value(const Item *it) {
  switch (it->kind) {
    case KIND_POTION: return it->base == POTION_ELIXIR ? 3000 : 30;
    case KIND_KEY: return 75;
    case KIND_SCROLL: return it->base >= SCROLL_SKILLBOOK ? 3000 : it->base == SCROLL_PORTAL ? 60 : 45;
    default: break;
  }
  int L = it->ilvl > 0 ? it->ilvl : 1;
  int v = 20 + 6 * L + L * L / 4;
  switch (it->rarity) {
    case RAR_POOR: return v * 2 / 5;
    case RAR_MAGIC: return v * (25 + 4 * it->nmods) / 10;
    case RAR_RARE: return v * 5;
    case RAR_UNIQUE: return v * 10;
    default: return v;
  }
}
int item_sell_value(const Item *it) {
  if (it->kind == KIND_GEAR && !it->ident && it->rarity >= RAR_MAGIC) { int L = it->ilvl > 0 ? it->ilvl : 1; return (20 + 6 * L + L * L / 4) * 3 / 8; }
  int v = item_value(it) / 4;
  return v < 1 ? 1 : v;
}
// what the appraiser asks to identify it
int item_identify_cost(const Item *it) {
  int c = 40 + 4 * it->ilvl;
  return it->rarity == RAR_UNIQUE ? c * 2 : it->rarity == RAR_RARE ? c * 3 / 2 : c;
}
// a piece for a merchant's table: Normal or Magic gear around this level, identified
bool item_roll_shop(Item *out, int level) {
  for (int t = 0; t < 40; t++) {
    if (!item_roll_drop(out, level, SRC_NORMAL, 150)) continue;
    if (out->rarity != RAR_NORMAL && out->rarity != RAR_MAGIC) continue;
    out->ident = 1;
    return true;
  }
  return false;
}
