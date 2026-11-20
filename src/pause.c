#include <string.h>
#include "pause.h"
#include "hud.h"
#include "settings.h"

enum { PG_MAIN, PG_OPTIONS, PG_CONTROLS, PG_QUESTS, PG_CHEATS, PG_DEBUG, PG_MAP };
void map_draw_page(void);                                   // (main.c: the map page)
extern bool miniMapOn;
// the debug page: rows of a choice (left / right) and an action (A), done by main.c
int debug_rows(void);
const char *debug_name(int row);
int debug_count(int row);                                  // how many choices the row has (1: just an action)
void debug_value(int row, int v, char *buf, int n);        // the choice's words
static int dbgRow, dbgVal[24], dbgTop;
int pause_debug(int *v) { *v = dbgVal[dbgRow]; return dbgRow; }
static int cheatUse = -1;
int pause_cheat(void) { return cheatUse; }
int quest_log(char lines[][64], uint8_t *gold, int max);   // (main.c: the quests given, a title and a line each)
static int page, cur, waiting = -1;     // waiting: the action that takes the next button pressed (-1: none)
static float repeat, noteTime;
static char note[48];

#ifdef DEMO
static const char *const mainItems[] = {"Resume", "Map", "Quests", "Cheats", "Save", "Load", "Options", "Quit to title"};
static const int8_t mainDo[] = {0, 8, 1, 2, 4, 5, 6, 7};   // (the demo: no Debug page)
#define MAIN_N 8
#else
static const char *const mainItems[] = {"Resume", "Map", "Quests", "Cheats", "Debug", "Save", "Load", "Options", "Quit to title"};
static const int8_t mainDo[] = {0, 8, 1, 2, 3, 4, 5, 6, 7};
#define MAIN_N 9
#endif
static int main_at(int act) { for (int i = 0; i < MAIN_N; i++) if (mainDo[i] == act) return i; return 0; }
#define OPT_N 5                          // music, effects, blood, controls, back
#define CTRL_N (ACT_COUNT + 2)           // the actions, defaults, back

static bool optionsOnly;           // opened from the title: leaving the options leaves the menu
void pause_open(void) { page = PG_MAIN; cur = 0; waiting = -1; repeat = 0.25f; noteTime = 0; optionsOnly = false; }
void pause_open_options(void) { pause_open(); page = PG_OPTIONS; optionsOnly = true; }
void pause_say(const char *s) { strncpy(note, s, sizeof note - 1); note[sizeof note - 1] = 0; noteTime = 2.0f; }

int pause_input(joypad_inputs_t in, joypad_buttons_t pressed, joypad_buttons_t held, float dt) {
  if (noteTime > 0) noteTime -= dt;

  // rebinding: the next button pressed goes to the action (Start cancels)
  if (waiting >= 0) {
    if (pressed.start) { waiting = -1; return PAUSE_STAY; }
    int b = first_button(pressed);
    if (b >= 0) { bind_action(waiting, b); waiting = -1; settings_save(); }
    return PAUSE_STAY;
  }

  repeat -= dt;
  int dx = 0, dy = 0;
  bool up = held.d_up || in.stick_y > 25, down = held.d_down || in.stick_y < -25;
  bool left = held.d_left || in.stick_x < -25, right = held.d_right || in.stick_x > 25;
  if ((up || down || left || right) && repeat <= 0) { dy = up ? -1 : down ? 1 : 0; dx = left ? -1 : right ? 1 : 0; repeat = 0.16f; }
  if (!up && !down && !left && !right) repeat = 0;

  if (page == PG_QUESTS) { if (pressed.a || pressed.b || pressed.start) { page = PG_MAIN; cur = main_at(1); } return PAUSE_STAY; }
  if (page == PG_MAP) {
    if (pressed.z) { miniMapOn = !miniMapOn; pause_say(miniMapOn ? "mini-map on" : "mini-map off"); }
    if (pressed.a || pressed.b || pressed.start) { page = PG_MAIN; cur = main_at(8); }
    return PAUSE_STAY;
  }
  if (page == PG_CHEATS) {
    cur = (cur + dy + CH_COUNT) % CH_COUNT;
    if (pressed.b || pressed.start) { settings_save(); page = PG_MAIN; cur = main_at(2); return PAUSE_STAY; }
    if (pressed.a) {
      if (!(S.cheats & (1 << cur))) pause_say("locked: its code is entered on the title screen");
      else if (cur < CH_TOGGLES) S.cheatOn ^= 1 << cur;
      else { cheatUse = cur; return PAUSE_CHEAT; }
    }
    return PAUSE_STAY;
  }
  if (page == PG_DEBUG) {
    int rows = debug_rows();
    dbgRow = (dbgRow + dy + rows) % rows;
    if (dbgRow < dbgTop) dbgTop = dbgRow;
    if (dbgRow >= dbgTop + 11) dbgTop = dbgRow - 10;
    int c = debug_count(dbgRow);
    if (dx && c > 1) dbgVal[dbgRow] = (dbgVal[dbgRow] + dx + c) % c;
    if (pressed.r && c > 1) dbgVal[dbgRow] = (dbgVal[dbgRow] + 10) % c;   // (R: ten at a time)
    if (pressed.z && c > 1) dbgVal[dbgRow] = (dbgVal[dbgRow] - 10 + c * 10) % c;
    if (pressed.b || pressed.start) { page = PG_MAIN; cur = main_at(3); return PAUSE_STAY; }
    if (pressed.a) return PAUSE_DEBUG;
    return PAUSE_STAY;
  }
  int n = page == PG_MAIN ? MAIN_N : page == PG_OPTIONS ? OPT_N : CTRL_N;
  cur = (cur + dy + n) % n;
  bool back = pressed.b || (pressed.start && page != PG_MAIN);

  if (page == PG_MAIN) {
    if (pressed.start || pressed.b) return PAUSE_RESUME;
    if (pressed.a) {
      switch (mainDo[cur]) {
        case 0: return PAUSE_RESUME;
        case 1: page = PG_QUESTS; cur = 0; break;
        case 2: page = PG_CHEATS; cur = 0; break;
        case 3: page = PG_DEBUG; break;
        case 8: page = PG_MAP; break;
        case 4: return PAUSE_SAVE;
        case 5: return PAUSE_LOAD;
        case 6: page = PG_OPTIONS; cur = 0; break;
        case 7: return PAUSE_QUIT;
      }
    }
  } else if (page == PG_OPTIONS) {
    if (cur < 2 && dx) {
      uint8_t *v = cur == 0 ? &S.music : &S.sfx;
      int nv = *v + dx; *v = (uint8_t)(nv < 0 ? 0 : nv > 10 ? 10 : nv);
    }
    if (cur == 2 && (dx || pressed.a)) S.gore ^= 1;
    if (pressed.a && cur == 3) { page = PG_CONTROLS; cur = 0; }
    else if ((pressed.a && cur == 4) || back) { settings_save(); page = PG_MAIN; cur = main_at(6); if (optionsOnly) return PAUSE_RESUME; }
  } else {
    if (pressed.a) {
      if (cur < ACT_COUNT) waiting = cur;
      else if (cur == ACT_COUNT) { uint8_t m = S.music, s = S.sfx; settings_default(); S.music = m; S.sfx = s; settings_save(); pause_say("default controls"); }
      else { page = PG_OPTIONS; cur = 3; }
    } else if (back) { page = PG_OPTIONS; cur = 3; }
  }
  return PAUSE_STAY;
}

static const color_t PANEL = {22, 19, 17, 235}, PANEL_EDGE = {96, 74, 40, 255}, SEL = {150, 115, 50, 255};
static void panel(int x, int y, int w, int h) { hud_rect(x - 1, y - 1, w + 2, h + 2, PANEL_EDGE); hud_rect(x, y, w, h, PANEL); }

void pause_draw(void) {
  hud_dim(160);
  rdpq_set_mode_standard();
  rdpq_mode_combiner(RDPQ_COMBINER_FLAT);
  if (page == PG_CHEATS) {
    panel(40, 50, 240, 20 + CH_COUNT * 18);
    hud_rect(44, 58 + cur * 18, 232, 16, SEL);
    text_c(FS_GOLD, 40, "CHEATS");
    for (int c = 0; c < CH_COUNT; c++) {
      bool open = S.cheats & (1 << c);
      text(open ? FS_WHITE : FS_GREY, 52, 70 + c * 18, "%s", open ? cheat_names[c] : "? ? ? ? ?");
      if (open) text(c < CH_TOGGLES ? (cheat_on(c) ? FS_GOLD : FS_GREY) : FS_GREY, 196, 70 + c * 18, "%s", c < CH_TOGGLES ? (cheat_on(c) ? "On" : "Off") : "use");
    }
    if (S.cheats & (1 << cur)) text_c(FS_GREY, 70 + CH_COUNT * 18 + 6, "%s", cheat_texts[cur]);
    text_c(FS_GREY, 230, "A switch    B back");
  } else if (page == PG_QUESTS) {
    static char lines[12][64]; static uint8_t gold[12];
    int n = quest_log(lines, gold, 12);                  // (six at most: the open ones first)
    panel(20, 50, 280, 172);
    text_c(FS_GOLD, 40, "QUESTS");
    if (!n) { text_c(FS_GREY, 110, "No quests yet."); text_c(FS_GREY, 126, "The townsfolk may need a hand."); }
    for (int i = 0; i < n; i++) text(gold[i] ? FS_GOLD : FS_WHITE, 30, 64 + i * 13 + (i / 2) * 3, "%s", lines[i]);
    text_c(FS_GREY, 230, "B back");
  } else if (page == PG_DEBUG) {
    int rows = debug_rows(); char v[40];
    panel(16, 34, 288, 14 + 11 * 16);
    text_c(FS_GOLD, 26, "DEBUG");
    for (int i = 0; i < 11 && dbgTop + i < rows; i++) {
      int r = dbgTop + i;
      if (r == dbgRow) hud_rect(20, 40 + i * 16, 280, 14, SEL);
      text(FS_WHITE, 26, 51 + i * 16, "%s", debug_name(r));
      debug_value(r, dbgVal[r], v, sizeof v);
      if (v[0]) text(debug_count(r) > 1 ? FS_GOLD : FS_GREY, 118, 51 + i * 16, "%s%s%s", debug_count(r) > 1 ? "< " : "", v, debug_count(r) > 1 ? " >" : "");
    }
    if (dbgTop > 0) text(FS_GREY, 290, 51, "^");
    if (dbgTop + 11 < rows) text(FS_GREY, 290, 51 + 10 * 16, "v");
    text_c(FS_GREY, 230, "left / right: choose (Z / R: by ten)    A do    B back");
  } else if (page == PG_MAP) {
    map_draw_page();
    text_c(FS_GREY, 230, "Z mini-map %s    B back", miniMapOn ? "off" : "on");
  } else if (page == PG_MAIN) {
    panel(100, 52, 120, 16 * MAIN_N + 14);
    hud_rect(104, 60 + cur * 16, 112, 15, SEL);
    text_c(FS_GOLD, 44, "PAUSED");
    for (int i = 0; i < MAIN_N; i++) text_c(FS_WHITE, 71 + i * 16, "%s", mainItems[i]);
  } else if (page == PG_OPTIONS) {
    panel(70, 60, 180, 104);
    hud_rect(74, 72 + cur * 18, 172, 16, SEL);
    // volume bars
    for (int i = 0; i < 2; i++) {
      int v = i == 0 ? S.music : S.sfx;
      hud_rect(170, 77 + i * 18, 66, 6, (color_t){12, 10, 9, 255});
      hud_rect(171, 78 + i * 18, v * 64 / 10, 4, (color_t){220, 170, 40, 255});
    }
    text_c(FS_GOLD, 50, "OPTIONS");
    text(FS_WHITE, 82, 84, "Music");
    text(FS_WHITE, 82, 102, "Effects");
    text(FS_WHITE, 82, 120, "Blood");
    text(S.gore ? FS_RED : FS_GREY, 176, 120, "%s", S.gore ? "On" : "Off");
    text(FS_WHITE, 82, 138, "Controls");
    text(FS_WHITE, 82, 156, "Back");
    text_c(FS_GREY, 230, "left / right: volume    A choose    B back");
  } else {
    panel(50, 34, 220, 14 + CTRL_N * 16);
    hud_rect(54, 40 + cur * 16, 212, 14, waiting >= 0 ? (color_t){170, 60, 40, 255} : SEL);
    text_c(FS_GOLD, 26, "CONTROLS");
    for (int a = 0; a < ACT_COUNT; a++) {
      text(FS_WHITE, 62, 51 + a * 16, "%s", act_names[a]);
      text(a == waiting ? FS_RED : FS_GOLD, 196, 51 + a * 16, "%s", a == waiting ? "press..." : btn_names[S.binds[a]]);
    }
    text(FS_WHITE, 62, 51 + ACT_COUNT * 16, "Default controls");
    text(FS_WHITE, 62, 51 + (ACT_COUNT + 1) * 16, "Back");
    text(FS_GREY, 62, 51 + (ACT_COUNT + 2) * 16 + 4, "Start");
    text(FS_GREY, 196, 51 + (ACT_COUNT + 2) * 16 + 4, "Pause (fixed)");
    text_c(FS_GREY, 230, waiting >= 0 ? "press the new button    START cancel" : "A change    B back");
  }
  if (noteTime > 0) text_c(FS_GOLD, 214, "%s", note);
}
void pause_open_debug(void) { pause_open(); page = PG_DEBUG; dbgRow = 1; }   // (a test: straight to the debug page)
void pause_open_map(void) { pause_open(); page = PG_MAP; }   // (a test: straight to the map)
