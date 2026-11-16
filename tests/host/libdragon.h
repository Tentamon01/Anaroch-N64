// Stand-in for libdragon.h, so items.c can be built and tested on the PC (tests/host/run.sh).
#pragma once
#include <stdio.h>
#include <stdarg.h>
#include <stdint.h>
typedef struct { uint8_t r, g, b, a; } color_t;
