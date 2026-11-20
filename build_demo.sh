#!/bin/sh
# Builds the demo, anaroch64_demo.z64: all of Act I (Stormreach, its fields, dungeons, side quests, the Golden Revel),
# nothing past it. The game is compiled with -DDEMO (the Traveler goes no further, no Debug page, saves of its own), and
# its filesystem is a copy of filesystem/ without the later acts' places, monsters, townsfolk, hirelings and cutscenes.
# Build the full game (./build.sh) first: the converted assets come from it.
#   ./build_demo.sh
set -e
cd "$(dirname "$0")"
FS=build_demo_fs
rm -rf "$FS"; mkdir -p "$FS"
cp -r filesystem/. "$FS"/
cd "$FS"
# the later acts' places (the Golden Revel stays: a Gildling can open it in Act I), Act II's side places
for p in a2_ a3_ a4_ a5_ a6_ a7_; do for f in $p*; do case "$f" in a3_revel*) ;; *) rm -f "$f" ;; esac; done; done
rm -f sd_i_bazaar* sd_i_nefer* sd_i_cistern* sd_i_rowan* sd_i_sallow* sd_i_leech* sd_i_sigrun* sd_i_halvard* sd_i_mead* \
      sd_i_brann* sd_i_ulla* sd_i_gorm* sd_i_marin* sd_i_osric* sd_i_bess* sd_caravan* sd_flats* sd_well1* sd_well2*
# the cutscenes after the intro
rm -f cs_act* cs_ending* st_act*
# their monsters, hirelings, townsfolk and captains
rm -f spr_mummy_* spr_m_big_frog_* spr_m_wolf_* spr_m_big_demon_* spr_m_big_fish_* spr_m_fly_ghost_skull_* \
      spr_merc1_* spr_merc2_* spr_merc3_* spr_merc4_* spr_merc5_* spr_merc6_* spr_npcm2_* spr_npca2_* \
      spr_tf_cap2_* spr_tf_cap3_* spr_tf_cap4_* spr_tf_cap5_* spr_tf_cap6_*
for n in water naila sefu pilgrim rowan sallow barnaby kester veyne toms sigrun halvard torvald einar thorkel brann ulla gorm hild dagr marin osric bess corwin ysolde; do rm -f spr_tf_${n}_*; done
cd ..
du -sh "$FS"
export MSYSTEM=UCRT64 CHERE_INVOKING=1
exec /c/msys64/usr/bin/bash.exe -lc "export N64_INST=/g/GitHub/Anaroch_N64_SDK/toolchain; cd '$(pwd)' && make -j8 PROJECT_NAME=anaroch64_demo BUILD_DIR=build_demo GAME_FLAGS='-DDEMO' N64_MKDFS_ROOT='$FS' && ls -la anaroch64_demo.z64"
