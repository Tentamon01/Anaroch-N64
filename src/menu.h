// The bag (C-Up by default), as in Diablo: INVENTORY (a paper doll of what is worn, the bag's 10 x 4 grid where each piece
// covers its own size, the 4-slot belt, gold, tooltips) and CHARACTER (stats, stat points to spend, everything the gear gives).
// A piece is picked up into the hand, moved, and put down (swapping with a single piece under it) in the bag, on the doll
// or on the belt.
#pragma once
#include <libdragon.h>
#include "items.h"

enum { MENU_STAY, MENU_CLOSE, MENU_DROP, MENU_USE };

void menu_open(void);
void menu_open_identify(int beltIndex);
void menu_open_shop(void);               // the bag page with a merchant's table beside it (shop_stock first)
void shop_stock(const char *name, int level);   // a merchant's wares: what he never runs out of, gear around this level  // opened by reading a Scroll of Identify from the belt: choose what to identify
// input for one frame. MENU_DROP: put menu_item on the ground. MENU_USE: the game uses menu_item (a potion or a portal
// scroll); the menu has already taken it out of the bag
int  menu_input(joypad_inputs_t in, joypad_buttons_t pressed, joypad_buttons_t held, float dt);
void menu_draw(void);
extern Item menu_item;
extern int menuGold;                     // shown on the inventory page (the game sets it)
