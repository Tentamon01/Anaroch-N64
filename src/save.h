// Three saved games on the cartridge's SRAM (old ones on a Controller Pak are still read): the hero (stats, level, experience, gear, bag, belt, skills,
// waypoints, acts done, the mercenary) and gold. Loading puts the hero back in the town.
#pragma once
#include <stdbool.h>
#include <stdint.h>

#define SAVE_SLOTS 3
typedef struct { bool used; int level, gold, waypoints, ngPlus; uint8_t actDone; } SlotInfo;
enum { SAVE_OK, SAVE_NO_PAK, SAVE_PAK_BAD, SAVE_PAK_FULL, SAVE_EMPTY, SAVE_NO_SRAM };   // (the pak ones: only when reading old games)

bool save_slot_info(int slot, SlotInfo *out);   // false: empty (or no pak: see save_error)
bool save_any(void);                            // a saved game in any slot
bool save_game(int slot, int gold);
bool load_game(int slot, int *gold);
int  save_error(void);                          // SAVE_* of the last failure
bool save_sram_ok(void);                        // the cartridge has its SRAM (saves and settings)
