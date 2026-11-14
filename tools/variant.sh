#!/bin/sh
# Builds a test variant of the ROM: tools/variant.sh <name> "<-D flags>"  ->  out/<name>.z64
set -e
cd "$(dirname "$0")/.."
export MSYSTEM=UCRT64 CHERE_INVOKING=1
/c/msys64/usr/bin/bash.exe -lc "export N64_INST=/g/GitHub/Anaroch_N64_SDK/toolchain; cd '$(pwd)' && rm -f build/src/main.o anaroch64.z64 && make -j8 GAME_FLAGS='$2' >/dev/null"
mkdir -p out && cp anaroch64.z64 "out/$1.z64"
# leave the normal build in place again
/c/msys64/usr/bin/bash.exe -lc "export N64_INST=/g/GitHub/Anaroch_N64_SDK/toolchain; cd '$(pwd)' && rm -f build/src/main.o anaroch64.z64 && make -j8 >/dev/null"
echo "out/$1.z64"
