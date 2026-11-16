#include <string.h>
#include "menu.h"
#include "hud.h"
#include "items.h"
#include "settings.h"

// cursor: 0..6 the equipment slots, 7..26 the bag (5 x 4), 27..30 the belt; on the character page 0..2 the stats
static int tab = 0, cur = 0, ccur = 0;
static float repeat = 0;
static char note[48]; static float noteTime = 0;   // a short message ("level 3!", "the bag is full")

#define BAG_COLS 5
#define BAG_ROWS 4
#define BELT_AT (SLOT_COUNT + BAG_SIZE)
int menuGold;                                        // shown on the inventory page (the game sets it)

void menu_open(void) { repeat = 0.25f; noteTime = 0; }

static void say(const char *s) { strncpy(note, s, sizeof note - 1); note[sizeof note - 1] = 0; noteTime = 2.0f; }

int menu_input(joypad_inputs_t in, joypad_buttons_t pressed, joypad_buttons_t held, float dt, int *dropIndex) {
  if (noteTime > 0) noteTime -= dt;
  if (pressed.b || pressed.start || act_in(pressed, ACT_BAG)) return MENU_CLOSE;
  if (pressed.l || pressed.r) { tab ^= 1; return MENU_STAY; }

  // direction with key repeat (stick or D-pad)
  repeat -= dt;
  int dx = 0, dy = 0;
  bool up = held.d_up || in.stick_y > 45, down = held.d_down || in.stick_y < -45;
  bool left = held.d_left || in.stick_x < -45, right = held.d_right || in.stick_x > 45;
  if ((up || down || left || right) && repeat <= 0) {
    dy = up ? -1 : down ? 1 : 0; dx = left ? -1 : right ? 1 : 0;
    repeat = 0.16f;
  }
  if (!up && !down && !left && !right) repeat = 0;

  if (tab == 1) {                                       // CHARACTER: choose a stat, A spends a point on it
    ccur = (ccur + dy + 3) % 3;
    if (pressed.a && !spend_point(ccur)) say("no stat points: gain a level");
    return MENU_STAY;
  }

  // INVENTORY
  if (dx || dy) {
    if (cur < SLOT_COUNT) {                              // in the equipment list
      if (dy) cur = (cur + dy + SLOT_COUNT) % SLOT_COUNT;
      if (dx > 0) cur = SLOT_COUNT + (cur < BAG_ROWS ? cur : BAG_ROWS - 1) * BAG_COLS;
    } else if (cur >= BELT_AT) {                         // on the belt
      int k = cur - BELT_AT;
      if (dy < 0) cur = SLOT_COUNT + (BAG_ROWS - 1) * BAG_COLS + k;
      else if (dx < 0 && k == 0) cur = SLOT_COUNT - 1;
      else if (dx) cur = BELT_AT + (k + dx + BELT_SIZE) % BELT_SIZE;
    } else {
      int b = cur - SLOT_COUNT, r = b / BAG_COLS, c = b % BAG_COLS;
      if (dx < 0 && c == 0) cur = r * 2 < SLOT_COUNT ? r * 2 : SLOT_COUNT - 1;   // back to the equipment
      else if (dy > 0 && r == BAG_ROWS - 1) cur = BELT_AT + (c < BELT_SIZE ? c : BELT_SIZE - 1);   // down to the belt
      else {
        c = (c + dx + BAG_COLS) % BAG_COLS; r = (r + dy + BAG_ROWS) % BAG_ROWS;
        cur = SLOT_COUNT + r * BAG_COLS + c;
      }
    }
  }
  if (pressed.a) {
    if (cur < SLOT_COUNT) { if (P.equip[cur].used && !unequip(cur)) say("the bag is full"); }
    else if (cur >= BELT_AT) { if (P.belt[cur - BELT_AT].used && !belt_take(cur - BELT_AT)) say("the bag is full"); }
    else {
      int b = cur - SLOT_COUNT;
      if (P.bag[b].used && P.bag[b].kind == KIND_POTION) { if (!belt_put(b)) say("the belt is full"); }
      else if (P.bag[b].used && !equip_from_bag(b)) { char m[48]; snprintf(m, sizeof m, "needs level %d", item_req(&P.bag[b])); say(m); }
    }
  }
  if (pressed.z && cur >= SLOT_COUNT && cur < BELT_AT && P.bag[cur - SLOT_COUNT].used) { *dropIndex = cur - SLOT_COUNT; return MENU_DROP; }
  return MENU_STAY;
}

// ---------------------------------------------------------------- drawing
static const color_t PANEL = {22, 19, 17, 235}, PANEL_EDGE = {96, 74, 40, 255}, SEL = {150, 115, 50, 255};
static color_t rarity_color(const Item *it) {
  static const color_t c[RAR_COUNT] = {{70, 70, 70, 255}, {90, 88, 84, 255}, {40, 52, 120, 255}, {120, 104, 30, 255}, {130, 70, 20, 255}};
  return c[it->rarity];
}
static void panel(int x, int y, int w, int h) { hud_rect(x - 1, y - 1, w + 2, h + 2, PANEL_EDGE); hud_rect(x, y, w, h, PANEL); }

static void trunc_copy(char *dst, const char *src, int n) { strncpy(dst, src, n); dst[n] = 0; }

// the tooltip of a piece, from line y down
static void tooltip(const Item *it, int y) {
  char buf[64], line[64];
  if (it->kind == KIND_POTION) {
    text(FS_RED, 16, y, "Healing Potion  x%d", it->qty); y += 10;
    text(FS_WHITE, 16, y, "Heals 45%% of life"); y += 10;
    text(FS_GREY, 16, y, "on the belt, %s drinks it", btn_names[S.binds[ACT_BELT_USE]]);
    return;
  }
  text(item_style(it), 16, y, "%s", item_title(it, buf, sizeof buf)); y += 10;
  if (it->rarity == RAR_MAGIC || it->rarity == RAR_RARE || it->rarity == RAR_POOR) { text(FS_GREY, 16, y, "%s", item_base_name(it)); y += 10; }
  int wMin, wMax, str, hp, def;
  item_numbers(it, &wMin, &wMax, &str, &hp, &def);
  int f = item_family(it);
  if (item_slot(it) == SLOT_WEAPON && f >= 0) {
    text(FS_WHITE, 16, y, "Damage %d-%d   %s   %.2f s   reach %.1f", wMin, wMax, families[f].name, families[f].swing, families[f].reach); y += 10;
  }
  line[0] = 0;
  if (def) { snprintf(buf, sizeof buf, "Defense +%d   ", def); strcat(line, buf); }
  if (hp) { snprintf(buf, sizeof buf, "Life +%d   ", hp); strcat(line, buf); }
  if (str) { snprintf(buf, sizeof buf, "Strength +%d", str); strcat(line, buf); }
  if (line[0]) { text(FS_WHITE, 16, y, "%s", line); y += 10; }
  int req = item_req(it);
  if (req > 0) { text(req > P.level ? FS_RED : FS_GREY, 16, y, "Requires level %d", req); y += 10; }
  // properties in two columns
  int col = 0, ny = y;
  for (int m = 0; m < it->nmods; m++) {
    if (it->mods[m].key == K_HP || it->mods[m].key == K_STR || it->mods[m].key == K_DEF) continue;
    mod_text(it->mods[m].key, it->mods[m].value, buf, sizeof buf);
    text(FS_BLUE, col ? 166 : 16, ny, "%s", buf);
    if (col) ny += 10;
    col ^= 1;
  }
}

static void draw_inventory(void) {
  // boxes first (text switches the RDP mode)
  panel(8, 24, 146, 132); panel(160, 24, 152, 132); panel(8, 162, 304, 68);
  for (int s = 0; s < SLOT_COUNT; s++) if (cur == s) hud_rect(10, 27 + s * 16, 142, 15, SEL);
  static const color_t POTION = {120, 24, 20, 255};
  for (int r = 0; r < BAG_ROWS; r++) for (int c = 0; c < BAG_COLS; c++) {
    int i = r * BAG_COLS + c, x = 165 + c * 29, y = 28 + r * 25;
    if (cur == SLOT_COUNT + i) hud_rect(x - 2, y - 2, 28, 27, SEL);
    hud_rect(x, y, 24, 23, (color_t){12, 10, 9, 255});
    if (P.bag[i].used) hud_rect(x + 2, y + 2, 20, 19, P.bag[i].kind == KIND_POTION ? POTION : rarity_color(&P.bag[i]));
  }
  for (int k = 0; k < BELT_SIZE; k++) {                 // the belt
    int x = 194 + k * 29, y = 130;
    if (cur == BELT_AT + k) hud_rect(x - 2, y - 2, 28, 27, SEL);
    hud_rect(x, y, 24, 23, (color_t){30, 22, 14, 255});
    if (P.belt[k].used) hud_rect(x + 2, y + 2, 20, 19, POTION);
  }
  // text
  char buf[64], shortName[24];
  text(tab == 0 ? FS_GOLD : FS_GREY, 70, 16, "INVENTORY");
  text(tab == 1 ? FS_GOLD : FS_GREY, 190, 16, "CHARACTER");
  for (int s = 0; s < SLOT_COUNT; s++) {
    int y = 37 + s * 16;
    text(FS_GREY, 13, y, "%s", slot_names[s]);
    if (P.equip[s].used) { trunc_copy(shortName, item_title(&P.equip[s], buf, sizeof buf), 17); text(item_style(&P.equip[s]), 56, y, "%s", shortName); }
    else text(FS_GREY, 56, y, "-");
  }
  for (int i = 0; i < BAG_SIZE; i++) if (P.bag[i].used) {
    int r = i / BAG_COLS, c = i % BAG_COLS;
    if (P.bag[i].kind == KIND_POTION) text(FS_WHITE, 169 + c * 29, 44 + r * 25, "%d", P.bag[i].qty);
    else text(item_style(&P.bag[i]), 173 + c * 29, 44 + r * 25, "%c", slot_letters[item_slot(&P.bag[i])]);
  }
  text(FS_GREY, 164, 146, "BELT");
  for (int k = 0; k < BELT_SIZE; k++) if (P.belt[k].used) text(FS_WHITE, 198 + k * 29, 146, "%d", P.belt[k].qty);
  text(FS_GOLD, 252, 16, "GOLD %d", menuGold);
  const Item *sel = cur < SLOT_COUNT ? &P.equip[cur] : cur >= BELT_AT ? &P.belt[cur - BELT_AT] : &P.bag[cur - SLOT_COUNT];
  if (sel->used) tooltip(sel, 172);
  else text(FS_GREY, 16, 172, cur < SLOT_COUNT ? "nothing worn here" : cur >= BELT_AT ? "an empty belt slot: put potions here from the bag" : "an empty place in the bag");
  text(FS_GREY, 12, 238, cur < SLOT_COUNT ? "A take off   L/R pages   B close" : cur >= BELT_AT ? "A back to the bag   L/R pages   B close"
       : sel->used && sel->kind == KIND_POTION ? "A put on the belt   Z drop   L/R pages   B close" : "A wear   Z drop   L/R pages   B close");
}

static void draw_character(void) {
  panel(8, 24, 146, 206); panel(160, 24, 152, 206);
  for (int s = 0; s < 3; s++) if (ccur == s) hud_rect(10, 84 + s * 18, 142, 16, SEL);
  hud_bar(16, 50, 128, 4, (float)P.xp / xp_to_next(P.level), RGBA32(220, 170, 40, 255));

  text(tab == 0 ? FS_GOLD : FS_GREY, 70, 16, "INVENTORY");
  text(tab == 1 ? FS_GOLD : FS_GREY, 190, 16, "CHARACTER");
  text(FS_WHITE, 16, 40, "Level %d", P.level);
  text(P.points ? FS_GOLD : FS_GREY, 16, 68, "Stat points: %d", P.points);
  // the three stats: what was spent, and what the gear adds
  int gear[3] = {0, 0, 0};
  for (int s = 0; s < SLOT_COUNT; s++) if (P.equip[s].used) {
    int a, b, str, hp, def; item_numbers(&P.equip[s], &a, &b, &str, &hp, &def);
    gear[STAT_HP] += hp; gear[STAT_STR] += str; gear[STAT_DEF] += def;
  }
  const char *names[3] = {"HP", "STR", "DEF"};
  int base[3] = {P.hp, P.str, P.def};
  for (int s = 0; s < 3; s++) {
    int y = 95 + s * 18;
    text(FS_WHITE, 16, y, "%s", names[s]);
    text(FS_WHITE, 52, y, "%d", base[s]);
    if (gear[s]) text(FS_BLUE, 84, y, "+%d", gear[s]);
  }
  text(FS_GREY, 16, 158, "A: spend a point");
  text(FS_GREY, 16, 170, "XP %d / %d", P.xp, xp_to_next(P.level));

  // what it all comes to
  float strScale = 1 + P.Str / 100.0f;
  int enh = P.mod[K_ENHANCE_DAMAGE_PERCENT];
  int dmin = (int)(P.wMin * strScale) * (100 + enh) / 100, dmax = (P.Str + (int)(P.wMax * strScale)) * (100 + enh) / 100;
  int elem = P.mod[K_FIRE_DAMAGE] + P.mod[K_COLD_DAMAGE] + P.mod[K_LIGHTNING_DAMAGE] + P.mod[K_POISON_DAMAGE];
  float dr = P.Def / (P.Def + DR_BASE); if (dr > DR_CAP) dr = DR_CAP;
  float swing = P.swing / (1 + P.mod[K_ATTACK_SPEED_PERCENT] / 100.0f);
  int y = 38, x = 166;
  #define ROW(style, ...) do { text(style, x, y, __VA_ARGS__); y += 10; } while (0)
  ROW(FS_WHITE, "Life %d", P.maxLife);
  ROW(FS_WHITE, "Strength %d   Defense %d", P.Str, P.Def);
  ROW(FS_WHITE, "Damage %d-%d%s", dmin, dmax, elem ? " +elem." : "");
  if (elem) ROW(FS_BLUE, "  +%d elemental", elem);
  ROW(FS_WHITE, "Damage taken -%d%%", (int)(dr * 100));
  ROW(FS_WHITE, "Critical %d%% (x1.6)", (int)(CRIT_BASE_CHANCE * 100) + P.mod[K_CRIT_CHANCE_PERCENT] + P.mod[K_DEADLY_STRIKE_PERCENT]);
  ROW(FS_WHITE, "Swing %.2f s   reach %.1f", swing, P.reach);
  if (P.mod[K_LIFESTEAL_PERCENT]) ROW(FS_BLUE, "Life stolen %d%%", P.mod[K_LIFESTEAL_PERCENT]);
  if (P.mod[K_LIFE_PER_KILL]) ROW(FS_BLUE, "Life per kill +%d", P.mod[K_LIFE_PER_KILL]);
  if (P.mod[K_LIFE_REGEN_PERCENT]) ROW(FS_BLUE, "Regenerate %d.%d%%/s", P.mod[K_LIFE_REGEN_PERCENT] / 10, P.mod[K_LIFE_REGEN_PERCENT] % 10);
  if (P.mod[K_EVADE_CHANCE_PERCENT]) ROW(FS_BLUE, "Evade %d%%", P.mod[K_EVADE_CHANCE_PERCENT]);
  if (P.mod[K_BLOCK_CHANCE_PERCENT]) ROW(FS_BLUE, "Block %d%%", P.mod[K_BLOCK_CHANCE_PERCENT]);
  if (P.mod[K_DAMAGE_REDUCTION]) ROW(FS_BLUE, "Damage reduced by %d", P.mod[K_DAMAGE_REDUCTION]);
  if (P.mod[K_THORNS]) ROW(FS_BLUE, "Thorns %d", P.mod[K_THORNS]);
  if (P.mod[K_DAMAGE_VS_UNDEAD_PERCENT]) ROW(FS_BLUE, "+%d%% vs undead", P.mod[K_DAMAGE_VS_UNDEAD_PERCENT]);
  if (P.mod[K_CULLING_STRIKE_PERCENT]) ROW(FS_BLUE, "Culling below %d%%", P.mod[K_CULLING_STRIKE_PERCENT]);
  if (P.mod[K_MOVE_SPEED_PERCENT]) ROW(FS_BLUE, "Move speed +%d%%", P.mod[K_MOVE_SPEED_PERCENT]);
  if (P.mod[K_POTION_EFFECT_PERCENT]) ROW(FS_BLUE, "Potions +%d%%", P.mod[K_POTION_EFFECT_PERCENT]);
  if (P.mod[K_MAGIC_FIND_PERCENT]) ROW(FS_BLUE, "Magic find +%d%%", P.mod[K_MAGIC_FIND_PERCENT]);
  if (P.mod[K_GOLD_FIND_PERCENT]) ROW(FS_BLUE, "Gold find +%d%%", P.mod[K_GOLD_FIND_PERCENT]);
  #undef ROW
  text(FS_GREY, 12, 238, "A spend   L/R pages   B close");
}

void menu_draw(void) {
  hud_dim(160);
  rdpq_set_mode_standard();
  rdpq_mode_combiner(RDPQ_COMBINER_FLAT);
  if (tab == 0) draw_inventory(); else draw_character();
  if (noteTime > 0) text_c(FS_GOLD, 140, "%s", note);
}
