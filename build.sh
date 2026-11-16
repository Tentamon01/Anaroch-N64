#!/bin/sh
# Builds anaroch64.z64. Run from Git Bash or any shell: it re-enters MSYS2 UCRT64 with the toolchain set up.
#   ./build.sh          regenerate assets that changed + build the ROM
#   ./build.sh assets   rebuild every converted asset (characters, area) first
set -e
cd "$(dirname "$0")"
if [ "$1" = "assets" ]; then
  node tools/convert_char.mjs hero --model squire --tris 1300 --clips Idle_Loop,Walk_Loop,Jog_Fwd_Loop,Sword_Idle,Hit_Chest,Death01,Spell_Simple_Shoot --poses sword,dagger,axe,mace,spear,hammer,whip,bow,fist --hand
  node tools/convert_char.mjs ghoul --model beggar --tris 340 --atlas --clips Idle_Loop,Walk_Loop,Punch_Cross,Hit_Head,Death01
  python tools/build_textures.py
  node tools/build_area.mjs
  node tools/build_town.mjs
  node tools/build_loot_models.mjs
  node tools/build_sfx.mjs
  node tools/build_ost.mjs
  node tools/build_items.mjs
  node tools/build_icons.mjs
  node tools/build_gear_models.mjs
  python tools/build_skill_icons.py
fi
export MSYSTEM=UCRT64 CHERE_INVOKING=1
exec /c/msys64/usr/bin/bash.exe -lc "export N64_INST=/g/GitHub/Anaroch_N64_SDK/toolchain; cd '$(pwd)' && make -j8"
