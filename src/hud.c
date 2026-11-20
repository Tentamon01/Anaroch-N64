#include "hud.h"

float hs = 1.0f;
int hudFont = FONT_BUILTIN_DEBUG_MONO;

static float clampf01(float v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

void hud_bar(int x, int y, int w, int h, float f, color_t c) {
  x *= hs; y *= hs; w *= hs; h *= hs;
  rdpq_set_prim_color(RGBA32(10, 8, 8, 255));
  rdpq_fill_rectangle(x - 1, y - 1, x + w + 1, y + h + 1);
  rdpq_set_prim_color(RGBA32(40, 24, 20, 255));
  rdpq_fill_rectangle(x, y, x + w, y + h);
  rdpq_set_prim_color(c);
  rdpq_fill_rectangle(x, y, x + (int)(w * clampf01(f)), y + h);
}

void hud_rect(int x, int y, int w, int h, color_t c) {
  rdpq_set_prim_color(c);
  rdpq_fill_rectangle((int)(x * hs), (int)(y * hs), (int)((x + w) * hs), (int)((y + h) * hs));
}

void hud_dim(uint8_t alpha) {
  rdpq_set_mode_standard();
  rdpq_mode_combiner(RDPQ_COMBINER_FLAT);
  rdpq_mode_blender(RDPQ_BLENDER_MULTIPLY);
  rdpq_set_prim_color(RGBA32(0, 0, 0, alpha));
  rdpq_fill_rectangle(0, 0, display_get_width(), display_get_height());
  rdpq_mode_blender(0);
}

void text_raw(int style, int x, int y, const char *fmt, ...) {
#ifdef NO_TEXT
  return;   // test: the cost of the text
#endif
  char buf[96]; va_list va; va_start(va, fmt); vsnprintf(buf, sizeof buf, fmt, va); va_end(va);
  rdpq_text_print(&(rdpq_textparms_t){ .style_id = style }, hudFont, x, y, buf);
}

void text_c(int style, int y, const char *fmt, ...) {
#ifdef NO_TEXT
  return;
#endif
  char buf[96]; va_list va; va_start(va, fmt); vsnprintf(buf, sizeof buf, fmt, va); va_end(va);
  rdpq_text_print(&(rdpq_textparms_t){ .style_id = style, .width = display_get_width(), .align = ALIGN_CENTER },
                  hudFont, 0, (int)(y * hs), buf);
}

void text_c_outlined(int style, int y, const char *s) {
  int d = hs > 1.5f ? 2 : 1;                               // (two real pixels at 640 wide)
  static const int8_t o[8][2] = {{-1, -1}, {0, -1}, {1, -1}, {-1, 0}, {1, 0}, {-1, 1}, {0, 1}, {1, 1}};
  for (int k = 0; k < 8; k++)
    rdpq_text_print(&(rdpq_textparms_t){ .style_id = FS_BLACK, .width = display_get_width(), .align = ALIGN_CENTER }, hudFont, o[k][0] * d, (int)(y * hs) + o[k][1] * d, s);
  rdpq_text_print(&(rdpq_textparms_t){ .style_id = style, .width = display_get_width(), .align = ALIGN_CENTER }, hudFont, 0, (int)(y * hs), s);
}
