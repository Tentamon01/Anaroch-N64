#!/bin/sh
# The pictures between the acts: three frames of each act's staged scene (rendered by the studio: ?render=act2 ... into
# out/cs_<act>/), at 256x192 (the game stretches them: a little crusty), into assets/st_<act>_<k>.png. The game shows
# them in turn under the act's subtitles (tools/cutscene/<act>.srt). Only the intro and the ending are videos.
#   sh tools/cutscene/stills.sh
set -e
cd "$(dirname "$0")/../.."
pick() { case $1 in act5) echo "0045 0135 0330";; *) echo "0045 0225 0330";; esac; }   # (the bell, the road or the land, the town)
for a in act2 act3 act4 act5 act6 act7; do
  k=0; for f in $(pick $a); do magick out/cs_$a/f$f.png -resize 256x192 assets/st_${a}_$k.png; k=$((k+1)); done
done
node tools/cutscene/subs.mjs
ls assets/st_*
