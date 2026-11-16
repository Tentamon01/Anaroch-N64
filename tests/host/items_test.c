// PC test of the item system: rolls many drops, equips them, checks names, numbers and the damage formula.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <assert.h>
#include <time.h>
#include "../../src/items.h"

int main(void) {
  srand(12345);
  items_new_player();
  printf("start: level %d life %d str %d def %d weapon %d-%d swing %.2f reach %.1f\n", P.level, P.maxLife, P.Str, P.Def, P.wMin, P.wMax, P.swing, P.reach);
  assert(P.maxLife == 15 && P.Str == 13 && P.Def == 14);   // 10 + Wooden Armor (+5 life, +4 def), Wooden Sword (+3 str)

  // drops of every source and many levels
  int count[RAR_COUNT] = {0}, drops = 0, kills = 0;
  char buf[96];
  for (int lv = 0; lv <= 80; lv += 5) for (int src = 0; src < 3; src++) for (int k = 0; k < 2000; k++) {
    Item it; kills++;
    if (!item_roll_drop(&it, lv, src, 0)) continue;
    drops++; count[it.rarity]++;
    item_title(&it, buf, sizeof buf);
    assert(strlen(buf) > 3);
    assert(item_slot(&it) >= 0 && item_slot(&it) < SLOT_COUNT);
    assert(it.nmods <= MAX_MODS);
    if (it.rarity == RAR_RARE) assert(it.nmods >= 1);
    for (int m = 0; m < it.nmods; m++) assert(it.mods[m].key < K_COUNT);
  }
  printf("%d kills, %d drops: poor %d normal %d magic %d rare %d unique %d\n", kills, drops, count[0], count[1], count[2], count[3], count[4]);

  // a few examples with their properties
  srand(7);
  for (int i = 0, shown = 0; shown < 8 && i < 1000; i++) {
    Item it; if (!item_roll_drop(&it, 30, SRC_CHAMPION, 100)) continue;
    if (it.rarity < RAR_MAGIC) continue;
    shown++;
    int a, b, s, h, d; item_numbers(&it, &a, &b, &s, &h, &d);
    printf("  [%d] %-32s (%s, req %d) dmg %d-%d str %d life %d def %d\n", it.rarity, item_title(&it, buf, sizeof buf), item_base_name(&it), item_req(&it), a, b, s, h, d);
    for (int m = 0; m < it.nmods; m++) { char t[64]; mod_text(it.mods[m].key, it.mods[m].value, t, sizeof t); printf("        %s\n", t); }
  }

  // bag and equipment
  Item ring; do { item_roll_drop(&ring, 2, SRC_CHAMPION, 0); } while (item_slot(&ring) == SLOT_WEAPON || item_req(&ring) > 0);
  assert(bag_add(&ring));
  int before = P.maxLife; assert(equip_from_bag(0)); printf("equipped %s: life %d -> %d\n", item_title(&ring, buf, sizeof buf), before, P.maxLife);
  assert(unequip(item_slot(&ring)) && P.maxLife == before);
  Item high; high = item_make_normal(BASES_PER_TIER * 7 + 1);   // a Runite Sword needs level 68
  memset(P.bag, 0, sizeof P.bag);                           // an empty bag for the grid checks
  assert(bag_add(&high)); assert(!equip_from_bag(bag_at(0, 0)));
  // the grid: a 1x3 sword lies at the top left, so cells (0,0)..(0,2) are taken and (0,3) is free
  assert(bag_at(0, 0) >= 0 && bag_at(0, 2) == bag_at(0, 0) && bag_at(0, 3) < 0);
  Item armor = item_make_normal(FAMILY_COUNT + 1);           // 2x3
  assert(bag_add(&armor) && bag_at(1, 0) >= 0 && bag_at(2, 2) == bag_at(1, 0));
  int swords = 0; while (bag_add(&high)) swords++;
  Item pot = item_make_potion(); int pots = 0; while (bag_add(&pot)) pots++;
  printf("grid: then %d more swords and %d potions fit\n", swords, pots);
  assert(bag_full());

  // levels from experience: 2 stat points each; low monsters give less
  int lv0 = P.level; kills = 0;
  assert(lv0 == 1);
  while (P.level < 4) { gain_xp(xp_for_kill(3, P.level, false)); kills++; }
  printf("level 1 -> 4 on level-3 monsters: %d kills, %d points\n", kills, P.points);
  assert(P.points == 6);
  for (int l = 1; l <= 10; l++) printf("  level %d needs %d XP; a level-1 monster gives %d, level-3 %d\n", l, xp_to_next(l), xp_for_kill(1, l, false), xp_for_kill(3, l, false));
  for (int i = 0; i < 6; i++) spend_point(i % STAT_COUNT);
  assert(P.points == 0 && !spend_point(0));
  printf("after spending: life %d, str %d, def %d\n", P.maxLife, P.Str, P.Def);

  // the damage formula: the hero at the start against a level 0 and a level 2 ghoul, and a ghoul against the hero
  items_new_player();
  for (int gl = 0; gl <= 2; gl += 2) {
    int sp = (int)sp_total[gl], gdef = 10 + (int)(sp * GHOUL_DEF_SHARE), ghp = 10 + (int)(sp * GHOUL_HP_SHARE), gstr = 10 + (int)(sp * GHOUL_STR_SHARE);
    long sum = 0, taken = 0; int n = 20000;
    for (int i = 0; i < n; i++) { sum += calc_damage(P.Str, P.wMin, P.wMax, 0, CRIT_BASE_CHANCE, gdef, 0, 0).dmg; taken += calc_damage(gstr, 0, -1, 0, CRIT_BASE_CHANCE, P.Def, 0, 0).dmg; }
    printf("ghoul level %d (life %d, str %d, def %d): the hero hits for %.1f on average (%.1f hits to kill); it hits back for %.1f of %d life\n",
           gl, ghp, gstr, gdef, (double)sum / n, ghp / ((double)sum / n), (double)taken / n, P.maxLife);
  }
  printf("all checks passed\n");
  return 0;
}
