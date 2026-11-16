// The saved game on the cartridge's EEPROM (one slot): the hero (stats, level, experience, gear, bag, belt) and gold.
// Loading puts the hero back in the town.
#pragma once
#include <stdbool.h>

bool save_exists(void);
bool save_game(int gold);
bool load_game(int *gold);
