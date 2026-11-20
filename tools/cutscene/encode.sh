#!/bin/sh
# Makes the N64's video of a rendered cutscene: its frames (out/cs_<name>/, from the studio's ?render=<name>), its
# music (a song of the game, cut to length, faded out) into an MP4, then
# libdragon's videoconv64 turns it into assets/cs/cs_<name>.m1v (the build copies it into the ROM) (MPEG-1, 320 wide) and .wav64; its subtitles
# (tools/cutscene/<name>.srt) go to src/cs_subs.h, drawn by the game over the video.
#   sh tools/cutscene/encode.sh intro graveyard
set -e
cd "$(dirname "$0")/../.."
NAME=$1; SONG=${2:-graveyard}
FF=/c/Users/toxic/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-9.0.2-full_build/bin
N=$(ls out/cs_$NAME/*.png | wc -l); SECS=$(awk "BEGIN{print $N/15}")
"$FF/ffmpeg" -y -loglevel error -framerate 15 -i "out/cs_$NAME/f%04d.png" -i "assets/music/$SONG.mp3" -t "$SECS" \
  -af "afade=t=in:d=1,afade=t=out:st=$(awk "BEGIN{print $SECS-2}"):d=2" -c:v libx264 -crf 14 -pix_fmt yuv420p -c:a aac -b:a 128k "out/cs_$NAME.mp4"
export MSYSTEM=UCRT64 CHERE_INVOKING=1
/c/msys64/usr/bin/bash.exe -lc "export N64_INST=/g/GitHub/Anaroch_N64_SDK/toolchain PATH=$FF:\$PATH; cd '$(pwd)' && /g/GitHub/Anaroch_N64_SDK/toolchain/bin/videoconv64 --codec mpeg1 -w 320 -r 30 -q ${Q:-45} --profile film --no-progress --no-audio -o assets/cs out/cs_$NAME.mp4 && ffmpeg -y -loglevel error -i out/cs_$NAME.mp4 -vn -ar 32000 -ac 1 out/cs_$NAME.wav && /g/GitHub/Anaroch_N64_SDK/toolchain/bin/audioconv64 --wav-compress opus -o assets/cs out/cs_$NAME.wav"
# (its sound made apart: videoconv64 does not find audioconv64 from here; the MPEG-1 at 30 frames a second: it has no 15;
#  quality 45 of 100 (Q=.. to change it): nine cutscenes have to fit the 64 MB cartridge with the game)
node tools/cutscene/subs.mjs   # (its subtitles: drawn by the game, src/cs_subs.h)
ls -la assets/cs/cs_$NAME.*
