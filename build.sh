#!/bin/sh
# Builds anaroch64.z64. Run from Git Bash or any shell: it re-enters MSYS2 UCRT64 with the toolchain set up.
#   ./build.sh          regenerate assets that changed + build the ROM
#   ./build.sh assets   rebuild every converted asset (characters, area) first
set -e
cd "$(dirname "$0")"
if [ "$1" = "assets" ]; then
  node tools/convert_char.mjs hero --model squire --tris 800 --clips Idle_Loop,Walk_Loop,Jog_Fwd_Loop,Sword_Idle,Hit_Chest,Death01,Spell_Simple_Shoot --poses sword,dagger,axe,mace,spear,hammer,whip,bow,fist --hand
  node tools/convert_char.mjs ghoul --model beggar --tris 280 --atlas --clips Idle_Loop,Walk_Loop,Punch_Cross,Hit_Head,Death01
  node tools/convert_char.mjs merc --model guard_1_morion --tris 360 --atlas --clips Idle_Loop,Walk_Loop,Jog_Fwd_Loop,Hit_Chest,Death01 --poses sword --hand
  node tools/convert_char.mjs skel --model archer --tris 200 --vertex-colours --skeleton --clips Idle_Loop,Walk_Loop,Hit_Chest,Death01 --poses bow --hand   # (the skeleton archer: bones built on the rig)
  python tools/build_textures.py
  node tools/build_area.mjs
  node tools/build_acts.mjs           # Acts I and II (after build_area.mjs: reads the graveyard's gates)
  node tools/build_gore.mjs
  node tools/build_props.mjs
  node tools/build_sprites.mjs titlehero --model squire --look plate --size 220x400 --ppm 150 --pitch 0.18 --anims Idle_Loop:1 --weapon gear_w1_5 && rm -f src/spr_titlehero.h   # (the title's picture: the hero large, the dead walking toward us)
  node tools/build_sprites.mjs titleghoul --model beggar --tint ghoul --undead --size 90x140 --ppm 64 --pitch 0.25 --anims Walk_Loop:4 && rm -f src/spr_titleghoul.h
  node tools/build_sprites.mjs titleskel --model archer --glb assets/skel.glb --hold src/skel_rig.h:skel_bow_hold --size 90x140 --ppm 64 --pitch 0.25 --weapon gear_w8_1 --anims Walk_Loop:4 && rm -f src/spr_titleskel.h
  node tools/build_title.mjs
  node tools/build_sprites.mjs guy --model villager_2_short_beard --look modern --size 220x190 --ppm 80 --pitch 0.15 --anims Walk_Loop:12,Hit_Chest:4,Death01:14,Punch_Jab:8,Punch_Cross:8 --track leftFoot --track-dir 6   # (the splash's man: build_splash.mjs keeps his left-facing frames; he punches at the tentacle as it drags him)
  node tools/build_splash.mjs
  node tools/build_auras.mjs
  node tools/build_town.mjs
  node tools/build_loot_models.mjs
  node tools/build_sfx.mjs
  node tools/build_ost.mjs
  node tools/build_items.mjs
  node tools/build_icons.mjs
  node tools/build_gear_models.mjs
  node tools/build_armor_looks.mjs     # (after convert_char.mjs hero: restyles his baked clothes per body armor tier)
  python tools/build_skill_icons.py
  # the characters' pictures (8 directions, every animation): the sprite version draws these instead of the 3D models
  node tools/build_sprites.mjs hero --model squire --size 56x60 --anims Idle_Loop:6,Jog_Fwd_Loop:12,Atk_sword:12,Hit_Chest:3,Death01:12 --weapon gear_w1_3
  # the hero in body armor: leather (Wooden, Copper), mail (Bronze, Iron), plate (Steel and up)
  for L in "l1 leather" "l2 mail" "l3 plate"; do set -- $L; node tools/build_sprites.mjs hero_$1 --model squire --look $2 --size 56x60 --anims Idle_Loop:6,Jog_Fwd_Loop:12,Atk_sword:12,Hit_Chest:3,Death01:12 --weapon gear_w1_3; rm -f src/spr_hero_$1.h; done
  node tools/build_sprites.mjs ghoul --model beggar --size 48x60 --tint ghoul --undead --anims Idle_Loop:6,Walk_Loop:12,Punch_Cross:12,Hit_Head:3,Death01:12
  node tools/build_sprites.mjs mummy --model beggar --size 48x60 --tint mummy --anims Idle_Loop:6,Walk_Loop:12,Punch_Cross:12,Hit_Head:3,Death01:12   # Act II's dead: the ghoul's body, wrapped
  node tools/build_sprites.mjs merc --model guard_1_morion --size 56x60 --anims Idle_Loop:6,Jog_Fwd_Loop:12,Atk_sword:12,Hit_Chest:3,Death01:12 --weapon gear_w1_2
  node tools/build_sprites.mjs merc1 --model guard_2_crested_helm --size 64x64 --anims Idle_Loop:6,Jog_Fwd_Loop:12,Atk_spear:12,Hit_Chest:3,Death01:12 --weapon gear_w6_3   # Act II hirelings: spearmen
  node tools/build_sprites.mjs skel --model archer --glb assets/skel.glb --hold src/skel_rig.h:skel_bow_hold --size 48x60 --weapon gear_w8_1 --anims Idle_Loop:6,Walk_Loop:12,Atk_bow:12,Hit_Chest:3,Death01:12
  node tools/build_sprites.mjs trav --model hunter --size 48x60 --anims Idle_Loop:4,Walk_Loop:1,Idle_Loop:1,Hit_Chest:1,Death01:1   # the Traveler (stands)
  # the townsfolk (they stand and walk about): Gideon, Brother Ansel, Marta, Finn, Oda, Wilma, Sergeant Bram (Act I);
  # Zahra, Old Nefer, Amun, Naila, Old Sefu, Brother Idris (Act II)
  for M in "npcm1 merchant" "npca1 monk_1" "npcm2 peasant_woman_2" "npca2 old_woman" "tf_inn innkeeper" "tf_bard bard" "tf_farmer farmer"            "tf_oldw fishwife" "tf_guard guard_4_wide_brim_morion" "tf_water villager_3_strap" "tf_naila peasant_woman_1" "tf_sefu beggar" "tf_pilgrim monk_2"; do
    set -- $M; node tools/build_sprites.mjs $1 --model $2 --size 48x60 --anims Idle_Loop:4,Walk_Loop:8,Idle_Loop:1,Hit_Chest:1,Death01:1
  done
fi
export MSYSTEM=UCRT64 CHERE_INVOKING=1
exec /c/msys64/usr/bin/bash.exe -lc "export N64_INST=/g/GitHub/Anaroch_N64_SDK/toolchain; cd '$(pwd)' && make -j8"
