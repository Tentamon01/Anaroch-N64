#!/bin/sh
# Builds and runs the PC test of the item system.
cd "$(dirname "$0")"
export MSYSTEM=UCRT64 CHERE_INVOKING=1
/c/msys64/usr/bin/bash.exe -lc "cd '$(pwd)' && gcc -O1 -g -I. -I../../src ../../src/items.c items_test.c -lm -o items_test.exe && ./items_test.exe"
