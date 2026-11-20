#!/bin/sh
# Builds anaroch64_bizhawk.z64: the game for BizHawk (the RTCV build) on its Ares64 core. Build the normal ROM
# (./build.sh) first: the converted assets come from it.
#
# BizHawk's Ares64 is an older ares: it has no MI repeat mode, which libdragon's hardware memset needs (it stops with
# "Your emulator is not accurate enough"). So this ROM links a copy of libdragon (out/libdragon_bh, made from the SDK's
# with tools/bizhawk_libdragon.patch) that fills memory with the CPU there. The patch also has what an attempt on the
# Mupen64Plus core needed (32-bit uncached PI addresses, no LLD/SCD, no DMFC0); that core still can't run libdragon's
# RSP queue, so Mupen64Plus is not supported. The EMUX instructions are made NOPs (tools/bizhawk_rom.py).
# 320x240 without AA: BizHawk draws the N64 picture in software, and 640x480 runs at under half speed there.
#   ./build_bizhawk.sh            (GAME_FLAGS="..." to build another variant)
set -e
cd "$(dirname "$0")"
GAME_FLAGS=${GAME_FLAGS:--DLOWRES -DAA_MODE=AA_NONE}
SDK=/g/GitHub/Anaroch_N64_SDK
LD=out/libdragon_bh
export MSYSTEM=UCRT64 CHERE_INVOKING=1
if [ ! -f $LD/libdragon.a ] || [ tools/bizhawk_libdragon.patch -nt $LD/libdragon.a ]; then
  rm -rf $LD && mkdir -p $LD
  cp -r $SDK/libdragon/Makefile $SDK/libdragon/src $SDK/libdragon/include $SDK/libdragon/n64.mk $SDK/libdragon/n64.ld \
        $SDK/libdragon/rsp.ld $SDK/libdragon/dso.ld $SDK/libdragon/libdragon.version $LD/
  (cd $LD && patch -p1 -s < ../../tools/bizhawk_libdragon.patch)
  /c/msys64/usr/bin/bash.exe -lc "export N64_INST=$SDK/toolchain; cd '$(pwd)/$LD' && make -j8 libdragon >/dev/null"
fi
L=$(pwd)/$LD
/c/msys64/usr/bin/bash.exe -lc "export N64_INST=$SDK/toolchain; cd '$(pwd)' && make -j8 PROJECT_NAME=anaroch64_bhraw BUILD_DIR=build_bh N64_ROM_ELFCOMPRESS=0 GAME_FLAGS='$GAME_FLAGS' N64_LDFLAGS=\"$SDK/tiny3d/build/libt3d.a -g -L$SDK/toolchain/mips64-elf/lib $L/libdragon.a -lm $L/libdragonsys.a -T$L/n64.ld --gc-sections --wrap __do_global_ctors\" >/dev/null"
python tools/bizhawk_rom.py anaroch64_bhraw.z64 anaroch64_bizhawk.z64 build_bh/anaroch64_bhraw.elf
rm -f anaroch64_bhraw.z64
ls -la anaroch64_bizhawk.z64
