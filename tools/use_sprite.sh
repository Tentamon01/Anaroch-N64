#!/bin/sh
# Puts a model of the sprite library into the game: its sheets into assets/ (the Makefile turns them into .sprite files
# in the ROM) and its header into src/. usage: sh tools/use_sprite.sh <name> [more names]
#   e.g. sh tools/use_sprite.sh m_wolf c_knight
set -e
cd "$(dirname "$0")/.."
for n in "$@"; do
  d="library/sprites/$n"
  [ -f "$d/spr_$n.h" ] || { echo "no $n in library/sprites (see library/README.md)"; exit 1; }
  cp "$d"/spr_"$n"_*.png assets/
  cp "$d/spr_$n.h" src/
  echo "$n: $(ls "$d"/spr_"$n"_*.png | wc -l) sheets into assets/, spr_$n.h into src/"
done
