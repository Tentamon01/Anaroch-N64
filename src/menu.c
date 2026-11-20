#include <string.h>
#include "menu.h"
#include "hud.h"
#include "items.h"
#include "settings.h"
#include "icons.h"
#include "skills.h"
#include "weapon_kinds.h"

// ---------------------------------------------------------------- layout (320 x 240 units)
#define CELL 15                          // a bag cell
#define GRID_X 158
#define GRID_Y 30
#define BELT_X 188
#define BELT_Y 98
#define DCELL 14                         // a cell of the paper doll's boxes
// the boxes of the paper doll, in slot order: weapon head chest legs shield ring amulet (x, y, w, h in cells)
static const uint8_t doll[SLOT_COUNT][4] = {{16, 46, 2, 4}, {62, 26, 2, 2}, {62, 60, 2, 3}, {62, 106, 2, 2}, {108, 46, 2, 4}, {36, 112, 1, 1}, {98, 32, 1, 1}};
// where the cursor goes from a doll box: up, down, left, right (-1: into the bag on the right / stay)
static const int8_t dollNext[SLOT_COUNT][4] = {
  /* weapon */ {SLOT_HEAD, SLOT_RING, SLOT_WEAPON, SLOT_CHEST}, /* head */ {SLOT_HEAD, SLOT_CHEST, SLOT_WEAPON, SLOT_AMULET},
  /* chest */ {SLOT_HEAD, SLOT_LEGS, SLOT_WEAPON, SLOT_SHIELD}, /* legs */ {SLOT_CHEST, SLOT_LEGS, SLOT_RING, SLOT_SHIELD},
  /* shield */ {SLOT_AMULET, SLOT_LEGS, SLOT_CHEST, -1}, /* ring */ {SLOT_WEAPON, SLOT_RING, SLOT_RING, SLOT_LEGS},
  /* amulet */ {SLOT_AMULET, SLOT_SHIELD, SLOT_HEAD, -1}};

enum { Z_DOLL, Z_GRID, Z_BELT, Z_SHOP };
static bool shopMode;                    // the bag page opened by a merchant (his table where the doll is)

static int tab, zone = Z_GRID, dslot, cx, cy, bx, ccur, scur;   // scur: the skill under the cursor on the SKILLS page
static Item hand;                        // the piece being carried (hand.used = 0: nothing)
static int handFrom, handA, handB;       // where it came from (zone, then slot / cell / belt index), to put it back
static int identifyFrom = -2;            // reading a Scroll of Identify: -1 from the bag (already taken), 0..3 a belt slot; -2 no
static float repeat, noteTime;
static char note[48];
Item menu_item;
int menuGold;

static void tabs(void);
static void say(const char *s) { strncpy(note, s, sizeof note - 1); note[sizeof note - 1] = 0; noteTime = 2.0f; }
#ifndef TEST_TAB
#define TEST_TAB 0      // (a test build may open the bag on another page)
#endif
void menu_open(void) { repeat = 0.25f; noteTime = 0; identifyFrom = -2; tab = TEST_TAB; shopMode = false; if (zone == Z_SHOP) zone = Z_GRID; }
void menu_open_identify(int b) { menu_open(); identifyFrom = b; say("choose a piece to identify"); }

// ---------------------------------------------------------------- the merchant's table (the bag page, opened by a merchant)
// His wares lie on a grid where the paper doll is: the first row is what he never runs out of (potions, scrolls, keys),
// the rest gear; what the hero sells him lies there too and can be bought back. A buys; on the bag, A twice sells.
#define SHOP_COLS 9
#define SHOP_ROWS 8
#define SHOP_X 11
#define SHOP_Y 27
#define SHOP_SIZE (SHOP_COLS * SHOP_ROWS)
static Item shop[SHOP_SIZE];
static bool shopEndless[SHOP_SIZE];      // never runs out (the first row)
static char shopName[32];
static int sx_, sy_, sellArm = -1;       // the cursor on his table; the bag piece A was pressed on once (to sell)
static int shop_at(int x, int y) {
  for (int i = 0; i < SHOP_SIZE; i++) if (shop[i].used) { int w, h; item_size(&shop[i], &w, &h); if (x >= shop[i].gx && x < shop[i].gx + w && y >= shop[i].gy && y < shop[i].gy + h) return i; }
  return -1;
}
static bool shop_place(const Item *it, int x, int y, bool endless) {
  int w, h; item_size(it, &w, &h);
  if (x < 0 || y < 0 || x + w > SHOP_COLS || y + h > SHOP_ROWS) return false;
  for (int yy = y; yy < y + h; yy++) for (int xx = x; xx < x + w; xx++) if (shop_at(xx, yy) >= 0) return false;
  for (int i = 0; i < SHOP_SIZE; i++) if (!shop[i].used) { shop[i] = *it; shop[i].gx = x; shop[i].gy = y; shopEndless[i] = endless; return true; }
  return false;
}
static bool shop_add(const Item *it, int row0) {         // the first place it fits, from row0 down
  for (int y = row0; y < SHOP_ROWS; y++) for (int x = 0; x < SHOP_COLS; x++) if (shop_place(it, x, y, false)) return true;
  return false;
}
void shop_stock(const char *name, int level) {
  memset(shop, 0, sizeof shop); memset(shopEndless, 0, sizeof shopEndless);
  strncpy(shopName, name, sizeof shopName - 1);
  Item c[5] = { item_make_potion(), item_make_stamina_potion(), item_make_scroll(SCROLL_PORTAL), item_make_scroll(SCROLL_IDENTIFY), item_make_key() };
  for (int k = 0; k < 5; k++) shop_place(&c[k], k, 0, true);
  for (int k = 0, made = 0; k < 40 && made < 12; k++) { Item g; if (item_roll_shop(&g, level) && shop_add(&g, 1)) made++; }
}
void menu_open_shop(void) { menu_open(); shopMode = true; zone = Z_SHOP; sx_ = 0; sy_ = 0; sellArm = -1; tab = 0; }

// puts the carried piece back where it was taken from (or anywhere in the bag); false if there is no room
static bool hand_return(void) {
  if (!hand.used) return true;
  bool ok = false;
  if (handFrom == Z_DOLL && !P.equip[handA].used) { P.equip[handA] = hand; ok = true; }
  else if (handFrom == Z_GRID) ok = bag_place(&hand, handA, handB);
  else if (handFrom == Z_BELT && !P.belt[handA].used) { P.belt[handA] = hand; ok = true; }
  if (!ok) ok = bag_add(&hand);
  if (ok) { memset(&hand, 0, sizeof hand); stats_recalc(); }
  return ok;
}
static void take(Item *src, int from, int a, int b) { hand = *src; memset(src, 0, sizeof(Item)); handFrom = from; handA = a; handB = b; stats_recalc(); }

// the piece the cursor points at (NULL: an empty place)
static Item *pointed(void) {
  if (zone == Z_SHOP) { int k = shop_at(sx_, sy_); return k >= 0 ? &shop[k] : NULL; }
  if (zone == Z_DOLL) return P.equip[dslot].used ? &P.equip[dslot] : NULL;
  if (zone == Z_BELT) return P.belt[bx].used ? &P.belt[bx] : NULL;
  int k = bag_at(cx, cy); return k >= 0 ? &P.bag[k] : NULL;
}

static void identify_with(Item *it) {
  if (!it || it->kind != KIND_GEAR || it->ident) { say("choose an unidentified piece"); return; }
  it->ident = 1;
  if (identifyFrom >= 0) memset(&P.belt[identifyFrom], 0, sizeof(Item));   // the scroll is read (from the bag it was taken already)
  identifyFrom = -2;
  char b[48]; say(item_title(it, b, sizeof b));
}

static void move_cursor(int dx, int dy) {
  int w = 1, h = 1;
  if (hand.used) item_size(&hand, &w, &h);
  if (zone == Z_SHOP) {
    sx_ += dx; sy_ += dy;
    if (sy_ < 0) sy_ = 0; else if (sy_ >= SHOP_ROWS) sy_ = SHOP_ROWS - 1;
    if (sx_ < 0) sx_ = 0;
    else if (sx_ >= SHOP_COLS) { zone = Z_GRID; cx = 0; cy = sy_ * BAG_ROWS / SHOP_ROWS; }
    return;
  }
  if (zone == Z_DOLL) {
    int d = dy < 0 ? 0 : dy > 0 ? 1 : dx < 0 ? 2 : 3, n = dollNext[dslot][d];
    if (n < 0) { zone = Z_GRID; cx = 0; cy = dslot == SLOT_AMULET ? 0 : 1; }
    else dslot = n;
  } else if (zone == Z_BELT) {
    if (dy < 0) { zone = Z_GRID; cy = BAG_ROWS - h; cx = 2 + bx; }
    else if (dx) { bx += dx; if (bx < 0) { if (shopMode) { zone = Z_SHOP; sx_ = SHOP_COLS - 1; sy_ = SHOP_ROWS - 1; } else { zone = Z_DOLL; dslot = SLOT_SHIELD; } bx = 0; } else if (bx >= BELT_SIZE) bx = BELT_SIZE - 1; }
  } else {
    cx += dx; cy += dy;
    if (cx < 0 && shopMode) { zone = Z_SHOP; sx_ = SHOP_COLS - 1; sy_ = cy * SHOP_ROWS / BAG_ROWS; cx = 0; }
    else if (cx < 0) { zone = Z_DOLL; dslot = cy < 2 ? SLOT_AMULET : SLOT_SHIELD; cx = 0; }
    else if (cx > BAG_COLS - w) cx = BAG_COLS - w;
    if (cy < 0) cy = 0;
    else if (cy > BAG_ROWS - h) { zone = Z_BELT; bx = cx - 2 < 0 ? 0 : cx - 2 >= BELT_SIZE ? BELT_SIZE - 1 : cx - 2; cy = BAG_ROWS - h; }
  }
  if (zone == Z_GRID && !hand.used) {                     // over a piece, the cursor sits on all of it
    int k = bag_at(cx, cy); (void)k;
  }
}

// A: pick up, put down, swap, wear
static void shop_a(void) {
  char m[48];
  if (zone == Z_SHOP) {
    int k = shop_at(sx_, sy_);
    if (k < 0) return;
    int price = item_value(&shop[k]);
    if (menuGold < price) { snprintf(m, sizeof m, "not enough gold (%d)", price); say(m); return; }
    Item it = shop[k];
    if (!bag_add(&it)) { say("no room in the bag"); return; }
    menuGold -= price;
    if (!shopEndless[k]) memset(&shop[k], 0, sizeof(Item));
    snprintf(m, sizeof m, "bought for %d gold", price); say(m);
    return;
  }
  if (zone == Z_BELT) { say("take it to the bag to sell it"); return; }
  int k = bag_at(cx, cy);
  if (k < 0) return;
  int price = item_sell_value(&P.bag[k]);
  if (sellArm != k) { sellArm = k; snprintf(m, sizeof m, "A again: sell for %d gold", price); say(m); return; }
  Item it = P.bag[k];
  bag_remove(k); sellArm = -1;
  menuGold += price;
  shop_add(&it, 1);                                     // (he puts it on his table: it can be bought back)
  snprintf(m, sizeof m, "sold for %d gold", price); say(m);
}
static void press_a(void) {
  if (shopMode) { shop_a(); return; }
  if (identifyFrom != -2) { identify_with(pointed()); return; }
  if (zone == Z_GRID) {
    if (!hand.used) { int k = bag_at(cx, cy); if (k >= 0) take(&P.bag[k], Z_GRID, P.bag[k].gx, P.bag[k].gy); return; }
    int w, h; item_size(&hand, &w, &h);
    int under = -1, n = 0;                               // the pieces the carried one would lie on
    for (int y = cy; y < cy + h; y++) for (int x = cx; x < cx + w; x++) { int k = bag_at(x, y); if (k >= 0 && k != under) { if (under >= 0 && k != under) n = 2; else { under = k; n = n ? n : 1; } } }
    if (n > 1) { say("no room: more than one piece there"); return; }
    Item swap; swap.used = 0;
    if (under >= 0) { swap = P.bag[under]; bag_remove(under); }
    if (!bag_place(&hand, cx, cy)) { if (swap.used) bag_place(&swap, swap.gx, swap.gy); say("no room"); return; }
    memset(&hand, 0, sizeof hand);
    if (swap.used) { hand = swap; handFrom = Z_GRID; handA = swap.gx; handB = swap.gy; }
  } else if (zone == Z_DOLL) {
    if (!hand.used) { if (P.equip[dslot].used) take(&P.equip[dslot], Z_DOLL, dslot, 0); return; }
    if (hand.kind != KIND_GEAR || item_slot(&hand) != dslot) { say("it is not worn there"); return; }
    if (item_req(&hand) > P.level) { char m[32]; snprintf(m, sizeof m, "needs level %d", item_req(&hand)); say(m); return; }
    Item old = P.equip[dslot];
    P.equip[dslot] = hand; memset(&hand, 0, sizeof hand);
    if (old.used) { hand = old; handFrom = Z_DOLL; handA = dslot; }
    stats_recalc();
  } else {
    if (!hand.used) { if (P.belt[bx].used) take(&P.belt[bx], Z_BELT, bx, 0); return; }
    if (hand.kind == KIND_GEAR) { say("only potions and scrolls go on the belt"); return; }
    Item old = P.belt[bx];
    P.belt[bx] = hand; memset(&hand, 0, sizeof hand);
    if (old.used) { hand = old; handFrom = Z_BELT; handA = bx; }
  }
}

int menu_input(joypad_inputs_t in, joypad_buttons_t pressed, joypad_buttons_t held, float dt) {
  if (noteTime > 0) noteTime -= dt;
  bool closing = pressed.b || pressed.start || act_in(pressed, ACT_BAG);
  if (closing) {
    if (identifyFrom != -2) {                            // not reading after all: a scroll from the bag goes back
      if (identifyFrom == -1) { Item s = item_make_scroll(SCROLL_IDENTIFY); bag_add(&s); }
      identifyFrom = -2; say("not identified"); return MENU_STAY;
    }
    if (hand.used) { if (!hand_return()) say("no room to put it back"); if (pressed.b) return MENU_STAY; }
    if (!hand.used) return MENU_CLOSE;
    return MENU_STAY;
  }
  if (shopMode) {                                       // the merchant's table: move, A buys or sells
    repeat -= dt;
    int dx = 0, dy = 0;
    bool up = held.d_up || in.stick_y > 25, down = held.d_down || in.stick_y < -25;
    bool left = held.d_left || in.stick_x < -25, right = held.d_right || in.stick_x > 25;
    if ((up || down || left || right) && repeat <= 0) { dy = up ? -1 : down ? 1 : 0; dx = left ? -1 : right ? 1 : 0; repeat = 0.14f; }
    if (!up && !down && !left && !right) repeat = 0;
    if (dx || dy) { move_cursor(dx, dy); if (!(zone == Z_GRID && bag_at(cx, cy) == sellArm)) sellArm = -1; }
    if (pressed.a) shop_a();
    return MENU_STAY;
  }
  if ((pressed.l || pressed.r) && !hand.used && identifyFrom == -2) { tab = (tab + (pressed.r ? 1 : 2)) % 3; return MENU_STAY; }

  // direction with key repeat (stick or D-pad)
  repeat -= dt;
  int dx = 0, dy = 0;
  bool up = held.d_up || in.stick_y > 25, down = held.d_down || in.stick_y < -25;
  bool left = held.d_left || in.stick_x < -25, right = held.d_right || in.stick_x > 25;
  if ((up || down || left || right) && repeat <= 0) { dy = up ? -1 : down ? 1 : 0; dx = left ? -1 : right ? 1 : 0; repeat = 0.14f; }
  if (!up && !down && !left && !right) repeat = 0;

  if (tab == 2) {                                        // SKILLS: move over the trees, A learns a rank, Z puts it on the skill button
    if (dx || dy) {
      const SkillDef *k = &skills[scur];
      int col = k->tree * 3 + k->col + dx, tier = k->tier + dy;   // (the trees side by side: columns 0..8)
      col = (col + 9) % 9;
      tier = (tier + 4) % 4;
      for (int i = 0; i < SKILL_COUNT; i++) if (skills[i].tree * 3 + skills[i].col == col && skills[i].tier == tier) scur = i;
    }
    if (pressed.a) {
      const char *why;
      if (skill_learn(scur)) { char b[48]; snprintf(b, sizeof b, "%s rank %d", skills[scur].name, P.skill[scur]); say(b); }
      else if (skill_can_learn(scur, &why), why) say(why);
    }
    if (pressed.z) {
      if (skill_passive(scur)) say("a passive: always at work");
      else if (P.skill[scur]) { P.activeSkill = (int8_t)scur; char b[48]; snprintf(b, sizeof b, "%s on the skill button", skills[scur].name); say(b); }
      else say("learn it first");
    }
    return MENU_STAY;
  }
  if (tab == 1) {                                        // CHARACTER: choose a stat, A spends a point on it
    ccur = (ccur + dy + STAT_COUNT) % STAT_COUNT;
    if (pressed.a && !spend_point(ccur)) say("no stat points: gain a level");
    return MENU_STAY;
  }

  if (dx || dy) move_cursor(dx, dy);
  if (pressed.a) press_a();

  // Z: drop what is carried, or the piece under the cursor
  if (pressed.z && identifyFrom == -2) {
    if (hand.used) { menu_item = hand; memset(&hand, 0, sizeof hand); return MENU_DROP; }
    Item *p = pointed();
    if (p) { menu_item = *p; memset(p, 0, sizeof(Item)); stats_recalc(); return MENU_DROP; }
  }
  // the use button (C-Down by default): drink, read, or wear at once
  if (act_in(pressed, ACT_BELT_USE) && !hand.used && identifyFrom == -2) {
    Item *p = pointed();
    if (!p) return MENU_STAY;
    if (p->kind == KIND_SCROLL && p->base == SCROLL_IDENTIFY) {
      if (zone == Z_BELT) identifyFrom = bx; else { memset(p, 0, sizeof(Item)); identifyFrom = -1; }
      say("choose a piece to identify");
    } else if (p->kind != KIND_GEAR) { menu_item = *p; memset(p, 0, sizeof(Item)); return MENU_USE; }
    else if (zone == Z_GRID) { int k = bag_at(cx, cy); if (!equip_from_bag(k)) say(item_req(p) > P.level ? "level too low" : "no room for what is worn"); }
  }
  return MENU_STAY;
}

// ---------------------------------------------------------------- drawing
static const color_t PANEL = {22, 19, 17, 235}, PANEL_EDGE = {96, 74, 40, 255}, SEL = {170, 130, 55, 255};
static void panel(int x, int y, int w, int h) { hud_rect(x - 1, y - 1, w + 2, h + 2, PANEL_EDGE); hud_rect(x, y, w, h, PANEL); }

// the tooltip of a piece, from line y down
static void tooltip(const Item *it, int y) {
  char buf[64], line[64];
  if (it->kind == KIND_POTION && it->base == POTION_ELIXIR) {
    text(FS_GOLD, 16, y, "Elixir of the Mire"); y += 10;
    text(FS_WHITE, 16, y, "Three stat points, to spend on any stat"); y += 10;
    text(FS_GREY, 16, y, "%s: drink", btn_names[S.binds[ACT_BELT_USE]]);
    return;
  }
  if (it->kind == KIND_SCROLL && it->base == SCROLL_WINDS) {
    text(FS_GOLD, 16, y, "Scroll of the Four Winds"); y += 10;
    text(FS_WHITE, 16, y, "+10%% to all resistances, for good"); y += 10;
    text(FS_GREY, 16, y, "%s: read", btn_names[S.binds[ACT_BELT_USE]]);
    return;
  }
  if (it->kind == KIND_SCROLL && it->base == SCROLL_SKILLBOOK) {
    text(FS_GOLD, 16, y, "Book of Skill"); y += 10;
    text(FS_WHITE, 16, y, "One skill point"); y += 10;
    text(FS_GREY, 16, y, "%s: read", btn_names[S.binds[ACT_BELT_USE]]);
    return;
  }
  if (it->kind == KIND_POTION && it->base == 1) {
    text(FS_STAMINA, 16, y, "Stamina Potion"); y += 10;
    text(FS_WHITE, 16, y, "Restores Stamina"); y += 10;
    text(FS_GREY, 16, y, "%s: drink", btn_names[S.binds[ACT_BELT_USE]]);
    return;
  }
  if (it->kind == KIND_POTION) {
    text(FS_RED, 16, y, "Healing Potion"); y += 10;
    text(FS_WHITE, 16, y, "Heals 45%% of life"); y += 10;
    text(FS_GREY, 16, y, "%s: drink", btn_names[S.binds[ACT_BELT_USE]]);
    return;
  }
  if (it->kind == KIND_KEY) {
    text(FS_GOLD, 16, y, "Key"); y += 10;
    text(FS_WHITE, 16, y, "Opens one locked chest");
    return;
  }
  if (it->kind == KIND_SCROLL) {
    text(FS_WHITE, 16, y, "%s", item_base_name(it)); y += 10;
    text(FS_WHITE, 16, y, "%s", it->base == SCROLL_PORTAL ? "Opens a portal to the town; walk back through it to return" : "Reveals the properties of a piece of gear"); y += 10;
    text(FS_GREY, 16, y, "%s: read", btn_names[S.binds[ACT_BELT_USE]]);
    return;
  }
  bool unknown = !it->ident && it->rarity >= RAR_MAGIC;
  text(item_style(it), 16, y, "%s", item_title(it, buf, sizeof buf)); y += 10;
  if (!unknown && (it->rarity == RAR_MAGIC || it->rarity == RAR_RARE || it->rarity == RAR_POOR)) { text(FS_GREY, 16, y, "%s", item_base_name(it)); y += 10; }
  int wMin, wMax, str, hp, def;
  item_numbers(it, &wMin, &wMax, &str, &hp, &def);
  if (unknown) {                                         // only what any piece of its kind has
    const Base *b = &item_bases[0]; (void)b;
  }
  int f = item_family(it);
  if (item_slot(it) == SLOT_WEAPON && f >= 0) {
    text(FS_WHITE, 16, y, "Damage %d-%d   %s   %.2f s   %s %.1f", wMin, wMax, families[f].name, families[f].swing, families[f].ranged ? "range" : "reach", families[f].reach); y += 10;
    text(FS_GREY, 16, y, "%s.  %s", dtNames[weaponKinds[f].dtype], weaponKinds[f].about); y += 10;
  }
  line[0] = 0;
  if (def) { snprintf(buf, sizeof buf, "Defense +%d   ", def); strcat(line, buf); }
  if (hp) { snprintf(buf, sizeof buf, "Life +%d   ", hp); strcat(line, buf); }
  if (str) { snprintf(buf, sizeof buf, "Strength +%d", str); strcat(line, buf); }
  if (line[0] && !unknown) { text(FS_WHITE, 16, y, "%s", line); y += 10; }
  int req = item_req(it);
  if (req > 0) { text(req > P.level ? FS_RED : FS_GREY, 16, y, "Requires level %d", req); y += 10; }
  if (unknown) { text(FS_RED, 16, y, "Unidentified"); return; }
  int col = 0, ny = y;                                   // properties in two columns
  for (int m = 0; m < it->nmods; m++) {
    if (it->mods[m].key == K_HP || it->mods[m].key == K_STR || it->mods[m].key == K_DEF) continue;
    mod_text(it->mods[m].key, it->mods[m].value, buf, sizeof buf);
    text(FS_BLUE, col ? 166 : 16, ny, "%s", buf);
    if (col) ny += 10;
    col ^= 1;
  }
}

static void draw_inventory(void) {
  panel(8, 22, 140, 128); panel(154, 22, 158, 128); panel(8, 156, 304, 76);
  if (shopMode) {                                        // the merchant's table
    for (int y = 0; y < SHOP_ROWS; y++) for (int x = 0; x < SHOP_COLS; x++)
      hud_rect(SHOP_X + x * CELL, SHOP_Y + y * CELL, CELL - 1, CELL - 1, y == 0 ? (color_t){26, 20, 13, 255} : (color_t){12, 10, 9, 255});
    for (int i = 0; i < SHOP_SIZE; i++) if (shop[i].used) {
      int w, h; item_size(&shop[i], &w, &h);
      int x = SHOP_X + shop[i].gx * CELL, y = SHOP_Y + shop[i].gy * CELL;
      if (item_req(&shop[i]) > P.level) hud_rect(x, y, w * CELL - 1, h * CELL - 1, (color_t){70, 14, 14, 255});
      if (item_value(&shop[i]) > menuGold) hud_rect(x, y + h * CELL - 3, w * CELL - 1, 2, (color_t){150, 30, 20, 255});   // (a red line: too dear)
      icon_draw(&shop[i], x, y, w * CELL - 1, h * CELL - 1);
    }
    if (zone == Z_SHOP) {
      int fx = sx_, fy = sy_, fw = 1, fh = 1, k = shop_at(sx_, sy_);
      if (k >= 0) { fx = shop[k].gx; fy = shop[k].gy; item_size(&shop[k], &fw, &fh); }
      int x = SHOP_X + fx * CELL, y = SHOP_Y + fy * CELL, w = fw * CELL - 1, h = fh * CELL - 1;
      hud_rect(x - 1, y - 1, w + 2, 1, SEL); hud_rect(x - 1, y + h, w + 2, 1, SEL); hud_rect(x - 1, y, 1, h, SEL); hud_rect(x + w, y, 1, h, SEL);
    }
  } else
  // the paper doll: boxes, worn pieces, the cursor
  for (int s = 0; s < SLOT_COUNT; s++) {
    int x = doll[s][0], y = doll[s][1], w = doll[s][2] * DCELL, h = doll[s][3] * DCELL;
    bool on = zone == Z_DOLL && dslot == s;
    hud_rect(x - 1, y - 1, w + 2, h + 2, on ? SEL : (color_t){60, 48, 32, 255});
    hud_rect(x, y, w, h, (color_t){10, 9, 8, 255});
    if (P.equip[s].used) icon_draw(&P.equip[s], x, y, w, h);
  }
  // the bag
  for (int y = 0; y < BAG_ROWS; y++) for (int x = 0; x < BAG_COLS; x++)
    hud_rect(GRID_X + x * CELL, GRID_Y + y * CELL, CELL - 1, CELL - 1, (color_t){12, 10, 9, 255});
  for (int i = 0; i < BAG_SIZE; i++) if (P.bag[i].used) {
    int w, h; item_size(&P.bag[i], &w, &h);
    int x = GRID_X + P.bag[i].gx * CELL, y = GRID_Y + P.bag[i].gy * CELL;
    if (item_req(&P.bag[i]) > P.level) hud_rect(x, y, w * CELL - 1, h * CELL - 1, (color_t){70, 14, 14, 255});   // red: a level too low to use it, as in Diablo
    icon_draw(&P.bag[i], x, y, w * CELL - 1, h * CELL - 1);
  }
  // the belt
  for (int k = 0; k < BELT_SIZE; k++) {
    int x = BELT_X + k * (CELL + 3);
    bool on = zone == Z_BELT && bx == k;
    hud_rect(x - 1, BELT_Y - 1, CELL + 1, CELL + 1, on ? SEL : (color_t){90, 70, 40, 255});
    hud_rect(x, BELT_Y, CELL - 1, CELL - 1, (color_t){26, 20, 13, 255});
    if (P.belt[k].used) icon_draw(&P.belt[k], x, BELT_Y, CELL - 1, CELL - 1);
  }
  // the cursor in the bag: a frame round the piece under it, or round the place the carried piece would take
  if (zone == Z_GRID) {
    int fx = cx, fy = cy, fw = 1, fh = 1;
    if (hand.used) item_size(&hand, &fw, &fh);
    else { int k = bag_at(cx, cy); if (k >= 0) { fx = P.bag[k].gx; fy = P.bag[k].gy; item_size(&P.bag[k], &fw, &fh); } }
    int x = GRID_X + fx * CELL, y = GRID_Y + fy * CELL, w = fw * CELL - 1, h = fh * CELL - 1;
    color_t c = identifyFrom != -2 ? (color_t){90, 140, 255, 255} : SEL;
    hud_rect(x - 1, y - 1, w + 2, 1, c); hud_rect(x - 1, y + h, w + 2, 1, c); hud_rect(x - 1, y, 1, h, c); hud_rect(x + w, y, 1, h, c);
  }
  // the carried piece, drawn over the cursor
  if (hand.used) {
    int w, h; item_size(&hand, &w, &h);
    int x, y;
    if (zone == Z_GRID) { x = GRID_X + cx * CELL + 3; y = GRID_Y + cy * CELL + 3; }
    else if (zone == Z_BELT) { x = BELT_X + bx * (CELL + 3) + 3; y = BELT_Y - 6; }
    else { x = doll[dslot][0] + 4; y = doll[dslot][1] + 4; }
    icon_draw(&hand, x, y, w * CELL - 1, h * CELL - 1);
  }

  // text
  char buf[64];
  if (shopMode) text(FS_GOLD, 12, 18, "%s", shopName); else tabs();
  text(FS_GOLD, 158, 124, "GOLD %d", menuGold);
  text(FS_GREY, 158, 107, "BELT");
  const Item *sel = hand.used ? &hand : pointed();
  if (sel) tooltip(sel, 166);
  if (sel && shopMode && zone != Z_BELT) {
    bool buying = zone == Z_SHOP;
    int price = buying ? item_value(sel) : item_sell_value(sel);
    text(buying && price > menuGold ? FS_RED : FS_GOLD, 232, 166, "%s %d", buying ? "BUY" : "SELL", price);
  }
  else if (zone == Z_DOLL) text(FS_GREY, 16, 166, "%s: nothing worn", slot_names[dslot]);
  (void)buf;
  const char *help = shopMode ? (zone == Z_SHOP ? "A buy   B leave" : "A sell (twice)   B leave")
    : identifyFrom != -2 ? "A identify   B cancel"
    : hand.used ? "A put down   Z drop   B put back"
    : "A pick up   C-Down use or wear   Z drop   L/R pages   B close";
  text(FS_GREY, 12, 238, "%s", help);
}

static void draw_character(void) {
  panel(8, 24, 146, 206); panel(160, 24, 152, 206);
  for (int s = 0; s < STAT_COUNT; s++) if (ccur == s) hud_rect(10, 84 + s * 18, 142, 16, SEL);
  hud_bar(16, 50, 128, 4, (float)P.xp / xp_to_next(P.level), RGBA32(220, 170, 40, 255));

  tabs();
  text(FS_WHITE, 16, 40, "Level %d", P.level);
  text(P.points ? FS_GOLD : FS_GREY, 16, 68, "Stat points: %d", P.points);
  // the three stats: what was spent, and what the gear adds
  int gear[STAT_COUNT] = {0};
  for (int s = 0; s < SLOT_COUNT; s++) if (P.equip[s].used) {
    int a, b, str, hp, def; item_numbers(&P.equip[s], &a, &b, &str, &hp, &def);
    gear[STAT_HP] += hp; gear[STAT_STR] += str; gear[STAT_DEF] += def;
  }
  const char *names[STAT_COUNT] = {"HP", "STR", "DEF", "DEX", "ENE"};
  int base[STAT_COUNT] = {P.hp, P.str, P.def, P.dex, P.ene};
  for (int s = 0; s < STAT_COUNT; s++) {
    int y = 95 + s * 18;
    text(FS_WHITE, 16, y, "%s", names[s]);
    text(FS_WHITE, 52, y, "%d", base[s]);
    if (gear[s]) text(FS_BLUE, 84, y, "+%d", gear[s]);
  }
  static const char *const what[STAT_COUNT] = {"life", "melee damage", "less damage taken", "bows, speed, crits, evade", "stamina, spell damage"};
  text(FS_GREY, 16, 182, "%s", what[ccur]);
  text(FS_GREY, 16, 202, "A: spend a point");
  text(FS_GREY, 16, 214, "XP %d / %d", P.xp, xp_to_next(P.level));

  // what it all comes to
  int might = P.ranged ? P.Dex : P.Str;                 // a bow's damage grows with Dexterity
  float strScale = 1 + might / 100.0f;
  int enh = P.mod[K_ENHANCE_DAMAGE_PERCENT];
  int dmin = (int)(P.wMin * strScale) * (100 + enh) / 100, dmax = (might + (int)(P.wMax * strScale)) * (100 + enh) / 100;
  int elem = P.mod[K_FIRE_DAMAGE] + P.mod[K_COLD_DAMAGE] + P.mod[K_LIGHTNING_DAMAGE] + P.mod[K_POISON_DAMAGE];
  float dr = P.Def / (P.Def + DR_BASE); if (dr > DR_CAP) dr = DR_CAP;
  float swing = P.swing / (1 + P.mod[K_ATTACK_SPEED_PERCENT] / 100.0f + P.speedBonus);
  int y = 38, x = 166;
  #define ROW(style, ...) do { text(style, x, y, __VA_ARGS__); y += 10; } while (0)
  ROW(FS_WHITE, "Life %d", P.maxLife);
  ROW(FS_WHITE, "Strength %d   Defense %d", P.Str, P.Def);
  ROW(FS_WHITE, "Dexterity %d   Energy %d", P.Dex, P.Ene);
  ROW(FS_WHITE, "Stamina %d   spells +%d%%", P.maxStamina, (int)(P.spellBonus * 100));
  ROW(FS_WHITE, "Damage %d-%d%s", dmin, dmax, elem ? " +elem." : "");
  if (elem) ROW(FS_BLUE, "  +%d elemental", elem);
  ROW(FS_WHITE, "Damage taken -%d%%", (int)(dr * 100));
  ROW(FS_WHITE, "Resist  fire %d  cold %d  light %d  pois %d", P.res[0], P.res[1], P.res[2], P.res[3]);
  ROW(FS_WHITE, "Critical %d%% (x1.6)", (int)((CRIT_BASE_CHANCE + P.critBonus) * 100) + P.mod[K_CRIT_CHANCE_PERCENT] + P.mod[K_DEADLY_STRIKE_PERCENT]);
  ROW(FS_WHITE, "Swing %.2f s   %s %.1f", swing, P.ranged ? "range" : "reach", P.reach);
  if (P.mod[K_LIFESTEAL_PERCENT]) ROW(FS_BLUE, "Life stolen %d%%", P.mod[K_LIFESTEAL_PERCENT]);
  if (P.mod[K_LIFE_PER_KILL]) ROW(FS_BLUE, "Life per kill +%d", P.mod[K_LIFE_PER_KILL]);
  if (P.mod[K_LIFE_REGEN_PERCENT]) ROW(FS_BLUE, "Regenerate %d.%d%%/s", P.mod[K_LIFE_REGEN_PERCENT] / 10, P.mod[K_LIFE_REGEN_PERCENT] % 10);
  if (P.mod[K_EVADE_CHANCE_PERCENT] || P.evadeBonus > 0) ROW(FS_BLUE, "Evade %d%%", P.mod[K_EVADE_CHANCE_PERCENT] + (int)(P.evadeBonus * 100));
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


// ---------------------------------------------------------------- the SKILLS page: one tree at a time
static void tabs(void) {
  text(tab == 0 ? FS_GOLD : FS_GREY, 30, 16, "INVENTORY");
  text(tab == 1 ? FS_GOLD : FS_GREY, 130, 16, "CHARACTER");
  text(tab == 2 ? FS_GOLD : FS_GREY, 236, 16, "SKILLS");
}
#define SK_BOX 26
static void skill_box_pos(int i, int *x, int *y) { *x = 64 + skills[i].col * 84; *y = 46 + skills[i].tier * 28; }
// what a passive gives at a rank, in words
static void passive_text(int s, int rank, char *buf, int n) {
  int v = (int)(rank * skills[s].mult);
  static const char *const what[] = {"melee damage", "defense", "life stolen", "melee speed", "life", "bow damage", "critical chance",
                                     "chance to evade", "bow speed", "speed on foot", "spell damage", "Stamina coming back", "chance to block", "fire damage", "life a second"};
  int kind = (int)skills[s].a;
  if (kind == PV_FIRE) snprintf(buf, n, "+%d %s to every blow", v, what[kind]);
  else if (kind == PV_REGEN) snprintf(buf, n, "+%d.%d%% %s", v / 10, v % 10, what[kind]);
  else snprintf(buf, n, "+%d%% %s", v, what[kind]);
}

static void draw_skills(void) {
  static const char *const treeNames[TREE_COUNT] = {"MELEE", "RANGED", "SPELLS"};
  int tree = skills[scur].tree;
  panel(8, 22, 304, 136);
  panel(8, 162, 304, 70);
  // the lines from each skill of the tree to the one it needs
  for (int i = 0; i < SKILL_COUNT; i++) {
    if (skills[i].tree != tree || skills[i].need < 0) continue;
    int x0, y0, x1, y1; skill_box_pos(skills[i].need, &x0, &y0); skill_box_pos(i, &x1, &y1);
    color_t c = P.skill[skills[i].need] ? (color_t){170, 130, 55, 255} : (color_t){70, 56, 36, 255};
    int ax = x0 + SK_BOX / 2, bx2 = x1 + SK_BOX / 2, my = y0 + SK_BOX + 1;
    hud_rect(ax - 1, y0 + SK_BOX, 2, my - y0 - SK_BOX + 1, c);
    hud_rect(ax < bx2 ? ax - 1 : bx2 - 1, my - 1, (ax < bx2 ? bx2 - ax : ax - bx2) + 2, 2, c);
    hud_rect(bx2 - 1, my, 2, y1 - my, c);
  }
  // the boxes: the picture, darkened while not learned; the cursor; the skill on the button framed; passives' frames green
  for (int i = 0; i < SKILL_COUNT; i++) {
    if (skills[i].tree != tree) continue;
    int x, y; skill_box_pos(i, &x, &y);
    if (i == scur) hud_rect(x - 2, y - 2, SK_BOX + 4, SK_BOX + 4, SEL);
    else if (i == P.activeSkill) hud_rect(x - 2, y - 2, SK_BOX + 4, SK_BOX + 4, (color_t){90, 140, 255, 255});
    else if (skill_passive(i)) hud_rect(x - 1, y - 1, SK_BOX + 2, SK_BOX + 2, (color_t){60, 110, 60, 255});
    skill_icon_draw(i, x, y, SK_BOX, SK_BOX);
    if (!P.skill[i]) {
      const char *why; bool can = skill_can_learn(i, &why);
      rdpq_set_mode_standard(); rdpq_mode_combiner(RDPQ_COMBINER_FLAT); rdpq_mode_blender(RDPQ_BLENDER_MULTIPLY);
      hud_rect(x, y, SK_BOX, SK_BOX, (color_t){0, 0, 0, (uint8_t)(can ? 90 : 170)});
      rdpq_mode_blender(0);
    }
  }
  tabs();
  for (int t = 0; t < TREE_COUNT; t++) text(t == tree ? FS_GOLD : FS_GREY, 40 + t * 100, 34, t == tree ? "- %s -" : "%s", treeNames[t]);
  for (int i = 0; i < SKILL_COUNT; i++) if (P.skill[i] && skills[i].tree == tree) { int x, y; skill_box_pos(i, &x, &y); text(FS_WHITE, x + SK_BOX + 3, y + SK_BOX - 1, "%d", P.skill[i]); }
  // the chosen skill, in full
  const SkillDef *k = &skills[scur];
  int r = P.skill[scur], y = 172;
  text(FS_GOLD, 16, y, "%s%s", k->name, skill_passive(scur) ? "  (passive)" : "");
  text(P.skillPoints ? FS_GOLD : FS_GREY, 200, y, "Skill points: %d", P.skillPoints); y += 10;
  text(FS_WHITE, 16, y, "%s", k->text); y += 10;
  int shown = r ? r : 1;
  if (skill_passive(scur)) {
    char b[48]; passive_text(scur, shown, b, sizeof b);
    text(FS_GREY, 16, y, "Rank %d / %d    always at work", r, SKILL_MAX_RANK); y += 10;
    text(FS_BLUE, 16, y, "%s%s", b, r ? "" : " (rank 1)");
  } else {
    text(FS_GREY, 16, y, "Rank %d / %d    Stamina %.0f    %s", r, SKILL_MAX_RANK, skill_stamina(scur, shown), k->weapon == W_MELEE ? "needs a melee weapon" : k->weapon == W_BOW ? "needs a bow" : "any weapon"); y += 10;
    if (k->type == SK_HEAL) text(FS_BLUE, 16, y, "Heals %d%% of life over %.0f s%s", (int)(skill_power(scur, shown) * 100), k->a, r ? "" : " (rank 1)");
    else if (k->type == SK_CRY) text(FS_BLUE, 16, y, "+%d%% damage for %.0f s%s", (int)(skill_power(scur, shown) * 100), k->a, r ? "" : " (rank 1)");
    else if (k->type == SK_TELEPORT) text(FS_BLUE, 16, y, "Up to %.0f m ahead, every %.0f s", k->a, k->cooldown);
    else if (k->tree == TREE_SPELLS) text(FS_BLUE, 16, y, "Damage about %d%s", (int)(spell_base(P.level) * skill_power(scur, shown)), r ? "" : " (rank 1)");
    else text(FS_BLUE, 16, y, "Damage %d%% of the weapon's%s", (int)(skill_power(scur, shown) * 100), r ? "" : " (rank 1)");
  }
  y += 10;
  if (!r) {
    text(P.level >= k->level ? FS_GREY : FS_RED, 16, y, "Needs level %d", k->level);
    if (k->need >= 0) text(P.skill[k->need] ? FS_GREY : FS_RED, 110, y, "and %s", skills[k->need].name);
  } else if (r < SKILL_MAX_RANK) {
    if (skill_passive(scur)) { char b[48]; passive_text(scur, r + 1, b, sizeof b); text(FS_GREY, 16, y, "Next rank: %s", b); }
    else text(FS_GREY, 16, y, "Next rank: %d%%", (int)(skill_power(scur, r + 1) * 100));
  }
  text(FS_GREY, 12, 238, "A learn   Z skill button   left/right trees   L/R pages");
}

void menu_draw(void) {
  hud_dim(160);
  rdpq_set_mode_standard();
  rdpq_mode_combiner(RDPQ_COMBINER_FLAT);
  if (tab == 0) draw_inventory(); else if (tab == 1) draw_character(); else draw_skills();
  if (noteTime > 0) text_c(FS_GOLD, 146, "%s", note);
}
