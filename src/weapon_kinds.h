#pragma once
// What each kind of weapon does besides its numbers (families in items_data.h, swing times from tools/build_items.mjs):
// its damage type, how many it strikes in one blow and how wide, and its own trick. Index: the item family; FAMILY_COUNT
// (the last row): bare hands.
enum { DT_SLASH, DT_BLUNT, DT_PIERCE, DT_COUNT };
static const char *const __attribute__((unused)) dtNames[DT_COUNT] = {"Slash", "Blunt", "Pierce"};
// the monsters' bodies, and how much of each damage type they take (percent)
enum { BODY_FLESH, BODY_BONE, BODY_HIDE, BODY_HARD, BODY_COUNT };
static const short __attribute__((unused)) bodyTakes[BODY_COUNT][DT_COUNT] = {
  {125, 100, 100},   // flesh (the ghouls, cultists, goblins, mummies): cut open
  { 70, 150,  50},   // bone (skeletons, the skull-ghosts): a club breaks them, a blade or a point finds little
  {100,  90, 125},   // hide (the toads, the wolves): a point goes through, a club bounces off
  { 75, 125, 100},   // hard (demons, the fish-folk's scales): a blade turns, a club cracks
};
// how a blow finds its targets: cone (cos of the half-angle: 1 straight ahead, -1 all round), targets (0: all), line (a
// thrust: everything within this many metres of the line ahead, cone ignored), then its trick
enum { WT_NONE, WT_CRIT, WT_FOCUS, WT_STUN, WT_CRUSH, WT_SLOW };
typedef struct { uint8_t dtype; float cone; uint8_t targets; float line; uint8_t trick; const char *about; } WeaponKind;
static const WeaponKind __attribute__((unused)) weaponKinds[] = {
  {DT_PIERCE, 0.50f, 1, 0, WT_CRIT,  "One foe. Quick; +20% chance to crit"},          // dagger
  {DT_SLASH,  0.30f, 1, 0, WT_FOCUS, "One foe at a time; +20% damage"},               // sword
  {DT_SLASH, -0.20f, 0, 0, WT_NONE,  "Cleaves all before him. Very slow"},             // axe
  {DT_BLUNT,  0.20f, 2, 0, WT_STUN,  "Up to two foes; 20% chance to stun"},            // mace
  {DT_BLUNT, -1.01f, 0, 0, WT_NONE,  "Whirled: strikes all around him"},              // flail
  {DT_BLUNT,  0.20f, 0, 0, WT_CRUSH, "All before him; stuns, throws back. Slowest"},   // hammer
  {DT_PIERCE, 1.00f, 0, 0.6f, WT_NONE, "Thrust: pierces every foe in a line"},         // spear
  {DT_SLASH,  0.60f, 1, 0, WT_SLOW,  "One foe, far off; the lash slows it"},          // whip
  {DT_PIERCE, 1.00f, 1, 0, WT_NONE,  "Arrows: one foe, far off"},                     // bow
  {DT_BLUNT,  0.30f, 1, 0, WT_NONE,  "Bare hands: one foe"},                          // (none)
};
