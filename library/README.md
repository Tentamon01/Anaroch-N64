# The sprite library

Every 3D model there is, pre-rendered as the game's sprites (tools/build_sprite_library.mjs), kept out of the ROM until the
game needs one. To put one in the game: `sh tools/use_sprite.sh <name>` (copies its sheets into assets/ and its header
into src/), then `#include "spr_<name>.h"` and `spr_load(&sprX, "<name>", SPR_<NAME>_W, SPR_<NAME>_H, SPR_<NAME>_ANCHOR_Y, spr_<name>_anim, spr_<name>_cell)`.

Animations, in the order the game's sprites use (SA_IDLE, SA_MOVE, SA_ATTACK, SA_HIT, SA_DEATH):
- people (c_): Idle_Loop:6,Walk_Loop:12,Punch_Cross:12,Hit_Chest:3,Death01:12
- creatures (m_): Idle:4,Walk:8,Lunge:8,Recoil:3,Fall:8 (Walk is the hover for the fliers; Lunge, Recoil and Fall are made from the idle pose)

KB: the memory the sheets take when loaded (8 directions, 256 colours). Free memory in the game is about 1 MB: the
big ones would want fewer frames or directions before they go in.

| name | kind | height (m) | frame | KB | source |
|---|---|---|---|---|---|
| c_archer | person | 1.7 | 48x60 | 401 | Models/VRM/archer.vrm |
| c_bard | person | 1.7 | 48x60 | 378 | Models/VRM/bard.vrm |
| c_beggar | person | 1.7 | 48x60 | 396 | Models/VRM/beggar.vrm |
| c_blacksmith | person | 1.7 | 48x60 | 389 | Models/VRM/blacksmith.vrm |
| c_captain_closed_helm | person | 1.7 | 48x60 | 432 | Models/VRM/captain_closed_helm.vrm |
| c_executioner | person | 1.7 | 48x60 | 387 | Models/VRM/executioner.vrm |
| c_farmer | person | 1.7 | 48x60 | 405 | Models/VRM/farmer.vrm |
| c_fishwife | person | 1.7 | 48x60 | 339 | Models/VRM/fishwife.vrm |
| c_guard_1_morion | person | 1.7 | 48x60 | 383 | Models/VRM/guard_1_morion.vrm |
| c_guard_2_crested_helm | person | 1.7 | 48x60 | 401 | Models/VRM/guard_2_crested_helm.vrm |
| c_guard_3_morion_red_cloth | person | 1.7 | 48x60 | 357 | Models/VRM/guard_3_morion_red_cloth.vrm |
| c_guard_4_wide_brim_morion | person | 1.7 | 48x60 | 378 | Models/VRM/guard_4_wide_brim_morion.vrm |
| c_guard_5_morion_plume | person | 1.7 | 48x60 | 366 | Models/VRM/guard_5_morion_plume.vrm |
| c_guard_landsknecht | person | 1.7 | 48x60 | 390 | Models/VRM/guard_landsknecht.vrm |
| c_guard_woman | person | 1.7 | 48x60 | 339 | Models/VRM/guard_woman.vrm |
| c_hunter | person | 1.7 | 48x60 | 437 | Models/VRM/hunter.vrm |
| c_innkeeper | person | 1.7 | 48x60 | 412 | Models/VRM/innkeeper.vrm |
| c_knight | person | 1.7 | 48x60 | 412 | Models/VRM/knight.vrm |
| c_merchant | person | 1.7 | 48x60 | 449 | Models/VRM/merchant.vrm |
| c_militia_gambeson | person | 1.7 | 48x60 | 374 | Models/VRM/militia_gambeson.vrm |
| c_miller | person | 1.7 | 48x60 | 382 | Models/VRM/miller.vrm |
| c_monk_1 | person | 1.7 | 48x60 | 379 | Models/VRM/monk_1.vrm |
| c_monk_2 | person | 1.7 | 48x60 | 418 | Models/VRM/monk_2.vrm |
| c_noblewoman | person | 1.7 | 48x60 | 414 | Models/VRM/noblewoman.vrm |
| c_old_woman | person | 1.7 | 48x60 | 330 | Models/VRM/old_woman.vrm |
| c_peasant_woman_1 | person | 1.7 | 48x60 | 335 | Models/VRM/peasant_woman_1.vrm |
| c_peasant_woman_2 | person | 1.7 | 48x60 | 325 | Models/VRM/peasant_woman_2.vrm |
| c_priest | person | 1.7 | 48x60 | 396 | Models/VRM/priest.vrm |
| c_squire | person | 1.7 | 48x60 | 382 | Models/VRM/squire.vrm |
| c_villager_1_beard | person | 1.7 | 48x60 | 379 | Models/VRM/villager_1_beard.vrm |
| c_villager_2_short_beard | person | 1.7 | 48x60 | 368 | Models/VRM/villager_2_short_beard.vrm |
| c_villager_3_strap | person | 1.7 | 48x60 | 359 | Models/VRM/villager_3_strap.vrm |
| c_villager_4_strap | person | 1.7 | 48x60 | 389 | Models/VRM/villager_4_strap.vrm |
| c_woodcutter | person | 1.7 | 48x60 | 405 | Models/VRM/woodcutter.vrm |
| m_wolf | creature | 0.86 | 84x77 | 290 | public/models/creatures/wolf.glb |
| m_deer | creature | 1.15 | 90x70 | 255 | public/models/creatures/deer.glb |
| m_fox | creature | 0.52 | 58x57 | 127 | public/models/creatures/fox.glb |
| m_stag | creature | 1.26 | 96x71 | 266 | public/models/creatures/stag.glb |
| m_horse | creature | 1.72 | 134x100 | 603 | public/models/creatures/horse.glb |
| m_horse_white | creature | 1.72 | 134x100 | 603 | public/models/creatures/horse_white.glb |
| m_donkey | creature | 1.38 | 110x85 | 407 | public/models/creatures/donkey.glb |
| m_cow | creature | 1.49 | 132x109 | 872 | public/models/creatures/cow.glb |
| m_bull | creature | 1.61 | 142x116 | 1022 | public/models/creatures/bull.glb |
| m_alpaca | creature | 1.26 | 94x69 | 223 | public/models/creatures/alpaca.glb |
| m_husky | creature | 0.69 | 62x54 | 125 | public/models/creatures/husky.glb |
| m_shiba | creature | 0.46 | 46x45 | 67 | public/models/creatures/shiba.glb |
| m_big_orc | creature | 2.07 | 154x110 | 795 | public/models/creatures/big_orc.glb |
| m_big_yeti | creature | 2.42 | 184x133 | 1165 | public/models/creatures/big_yeti.glb |
| m_big_orc_skull | creature | 2.07 | 154x108 | 753 | public/models/creatures/big_orc_skull.glb |
| m_big_ninja | creature | 1.95 | 146x106 | 886 | public/models/creatures/big_ninja.glb |
| m_big_demon | creature | 2.07 | 160x118 | 1079 | public/models/creatures/big_demon.glb |
| m_big_dino | creature | 1.61 | 122x91 | 463 | public/models/creatures/big_dino.glb |
| m_big_cactoro | creature | 1.15 | 88x66 | 232 | public/models/creatures/big_cactoro.glb |
| m_big_monkroose | creature | 1.61 | 126x94 | 538 | public/models/creatures/big_monkroose.glb |
| m_big_birb | creature | 1.38 | 106x80 | 357 | public/models/creatures/big_birb.glb |
| m_big_frog | creature | 1.03 | 88x71 | 260 | public/models/creatures/big_frog.glb |
| m_big_mushroom_king | creature | 1.84 | 136x97 | 625 | public/models/creatures/big_mushroom_king.glb |
| m_big_tribal | creature | 2.3 | 162x110 | 706 | public/models/creatures/big_tribal.glb |
| m_big_fish | creature | 1.15 | 88x67 | 209 | public/models/creatures/big_fish.glb |
| m_big_alien | creature | 1.38 | 104x78 | 327 | public/models/creatures/big_alien.glb |
| m_big_bunny | creature | 0.69 | 58x50 | 88 | public/models/creatures/big_bunny.glb |
| m_big_blue_demon | creature | 1.95 | 150x110 | 890 | public/models/creatures/big_blue_demon.glb |
| m_big_dino2 | creature | 1.61 | 122x91 | 463 | public/models/creatures/big_dino2.glb |
| m_blob_green | creature | 0.8 | 70x59 | 200 | public/models/creatures/blob_green.glb |
| m_blob_spiky | creature | 0.92 | 74x60 | 193 | public/models/creatures/blob_spiky.glb |
| m_blob_pink | creature | 0.8 | 66x54 | 156 | public/models/creatures/blob_pink.glb |
| m_blob_orc | creature | 1.61 | 124x92 | 519 | public/models/creatures/blob_orc.glb |
| m_blob_wizard | creature | 1.72 | 126x89 | 546 | public/models/creatures/blob_wizard.glb |
| m_blob_mushnub | creature | 0.8 | 64x52 | 136 | public/models/creatures/blob_mushnub.glb |
| m_blob_mushnub_evolved | creature | 1.03 | 80x60 | 206 | public/models/creatures/blob_mushnub_evolved.glb |
| m_blob_cat | creature | 0.57 | 52x47 | 96 | public/models/creatures/blob_cat.glb |
| m_blob_dog | creature | 0.69 | 62x53 | 148 | public/models/creatures/blob_dog.glb |
| m_blob_chicken | creature | 0.46 | 44x41 | 50 | public/models/creatures/blob_chicken.glb |
| m_blob_pigeon | creature | 0.46 | 46x45 | 72 | public/models/creatures/blob_pigeon.glb |
| m_blob_yeti | creature | 1.84 | 140x103 | 872 | public/models/creatures/blob_yeti.glb |
| m_blob_ninja | creature | 1.38 | 104x77 | 430 | public/models/creatures/blob_ninja.glb |
| m_blob_alien | creature | 1.03 | 86x70 | 247 | public/models/creatures/blob_alien.glb |
| m_blob_birb | creature | 0.69 | 60x51 | 131 | public/models/creatures/blob_birb.glb |
| m_blob_fish | creature | 0.92 | 74x60 | 160 | public/models/creatures/blob_fish.glb |
| m_blob_cactoro | creature | 1.03 | 86x68 | 286 | public/models/creatures/blob_cactoro.glb |
| m_fly_pigeon | creature | 0.57 | 70x72 | 346 | public/models/creatures/fly_pigeon.glb |
| m_fly_ghost | creature | 1.95 | 142x101 | 675 | public/models/creatures/fly_ghost.glb |
| m_fly_ghost_skull | creature | 1.95 | 144x101 | 698 | public/models/creatures/fly_ghost_skull.glb |
| m_fly_demon | creature | 1.84 | 168x140 | 1840 | public/models/creatures/fly_demon.glb |
| m_fly_dragon | creature | 3.45 | 356x313 | 10460 | public/models/creatures/fly_dragon.glb |
| m_fly_dragon_evolved | creature | 4.83 | 382x280 | 7556 | public/models/creatures/fly_dragon_evolved.glb |
| m_fly_goleling | creature | 1.72 | 182x165 | 2475 | public/models/creatures/fly_goleling.glb |
| m_fly_hywirl | creature | 1.38 | 108x81 | 429 | public/models/creatures/fly_hywirl.glb |
| m_fly_squidle | creature | 1.15 | 106x92 | 641 | public/models/creatures/fly_squidle.glb |
| m_fly_glub | creature | 0.92 | 88x78 | 339 | public/models/creatures/fly_glub.glb |
| m_fly_armabee | creature | 0.69 | 74x71 | 284 | public/models/creatures/fly_armabee.glb |
| m_fly_alpaking | creature | 1.38 | 130x111 | 888 | public/models/creatures/fly_alpaking.glb |
| m_fly_tribal | creature | 1.84 | 130x88 | 456 | public/models/creatures/fly_tribal.glb |
| m_boss_lich | creature | 2.99 | 212x142 | 1559 | public/models/creatures/boss_lich.glb |
| m_boss_titan | creature | 3.45 | 240x156 | 1681 | public/models/creatures/boss_titan.glb |
| m_boss_hydra | creature | 3.22 | 232x159 | 1710 | public/models/creatures/boss_hydra.glb |
| m_boss_colossus | creature | 3.22 | 242x170 | 2004 | public/models/creatures/boss_colossus.glb |

library/sprites/<name>/preview.png shows every frame of its five animations (three times their size); library/contact.png
shows every model standing.
