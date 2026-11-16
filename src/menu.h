// The pause menu (Start): INVENTORY (equipment, bag, tooltips) and CHARACTER (stats, stat points to spend, everything the gear gives).
#pragma once
#include <libdragon.h>

enum { MENU_STAY, MENU_CLOSE, MENU_DROP };

void menu_open(void);
// input for one frame; MENU_DROP asks the game to put the item of bag cell *dropIndex on the ground
int  menu_input(joypad_inputs_t in, joypad_buttons_t pressed, joypad_buttons_t held, float dt, int *dropIndex);
void menu_draw(void);
extern int menuGold;                             // shown on the inventory page
