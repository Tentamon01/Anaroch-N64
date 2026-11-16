// Particles for the look of skills and magic (fire, frost, lightning, dust, healing motes, portal swirls), drawn by
// tiny3d's particle microcode (tpx) as soft glowing sprites that face the camera. Positions and speeds in metres.
#pragma once
#include <libdragon.h>
#include <stdbool.h>

void parts_init(int fbCount);
void parts_clear(void);
// one particle: from (x, y, z) at (vx, vy, vz) m/s, falling with `grav` (m/s2, negative rises), living `life` seconds
// (after `delay`), its size (metres) and colour going from the first to the second
void parts_emit(float x, float y, float z, float vx, float vy, float vz, float life, float delay,
                float size0, float size1, color_t c0, color_t c1, float grav);
void parts_update(float dt);
void parts_draw(int fb);               // inside the 3D pass, after the models

// shapes of effects made of many particles
void parts_burst(float x, float y, float z, int n, float speed, float up, float life, float size, color_t c0, color_t c1, float grav);
void parts_ring(float x, float z, float r0, float r1, float time, int n, float size, color_t c0, color_t c1, float delay);
void parts_line(float x0, float z0, float x1, float z1, float y, int n, float size, color_t c0, color_t c1, float jitter, float life);
