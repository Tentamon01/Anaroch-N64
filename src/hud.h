// Screen text and bars. Everything is laid out for a 320x240 screen and scaled by `hs` to the real resolution.
#pragma once
#include <libdragon.h>

// font styles (registered in main.c)
enum { FS_WHITE, FS_RED, FS_GOLD, FS_GREEN, FS_GREY, FS_BLUE, FS_ORANGE, FS_YELLOW, FS_STAMINA, FS_DYN, FS_BLACK };   // (FS_DYN: recoloured as it is used; FS_BLACK: outlines)
#define FONT_HUD 2

extern float hs;          // screen width / 320
extern int hudFont;

void hud_bar(int x, int y, int w, int h, float f, color_t c);
void hud_rect(int x, int y, int w, int h, color_t c);           // a filled box (320x240 units)
void hud_dim(uint8_t alpha);                                      // darkens the whole screen
void text_raw(int style, int x, int y, const char *fmt, ...);     // real screen pixels
void text_c(int style, int y, const char *fmt, ...);              // centred, y in 240-line units
void text_c_outlined(int style, int y, const char *s);           // centred, a dark outline round it (the subtitles)
#define text(style, x, y, ...) text_raw(style, (int)((x) * hs), (int)((y) * hs), __VA_ARGS__)
