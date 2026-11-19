#include <math.h>
#include <t3d/t3d.h>
#include <t3d/t3dmath.h>
#include <t3d/tpx.h>
#include "particles.h"

#define MAX_PARTS 384                  // even (tpx draws them in pairs)
#define U 64.0f                         // model units per metre (as main.c)
#define PU 256.0f                       // particle position units per metre (s16: +-128 m)

typedef struct { float x, y, z, vx, vy, vz, t, life, s0, s1, grav; color_t c0, c1; } Part;
static Part parts[MAX_PARTS];
static int count;
static TPXParticleS16 *buf[4];
static T3DMat4FP *mat;
static sprite_t *glow;

static float frnd(void) { return (float)(rand() & 0xFFFF) / 65535.0f; }

void parts_init(int fbCount) {
  tpx_init((TPXInitParams){});
  for (int i = 0; i < fbCount && i < 4; i++) buf[i] = malloc_uncached(sizeof(TPXParticleS16) * MAX_PARTS / 2);
  mat = malloc_uncached(sizeof(T3DMat4FP));
  t3d_mat4fp_from_srt_euler(mat, (float[3]){U / PU, U / PU, U / PU}, (float[3]){0, 0, 0}, (float[3]){0, 0, 0});
  glow = sprite_load("rom:/fx_glow.sprite");
}
void parts_clear(void) { count = 0; }

void parts_emit(float x, float y, float z, float vx, float vy, float vz, float life, float delay,
                float size0, float size1, color_t c0, color_t c1, float grav) {
  if (count >= MAX_PARTS) return;
  parts[count++] = (Part){ x, y, z, vx, vy, vz, -delay, life, size0, size1, grav, c0, c1 };
}

void parts_update(float dt) {
  for (int i = 0; i < count; ) {
    Part *p = &parts[i];
    p->t += dt;
    if (p->t >= p->life) { parts[i] = parts[--count]; continue; }
    if (p->t > 0) {
      p->vy -= p->grav * dt;
      p->x += p->vx * dt; p->y += p->vy * dt; p->z += p->vz * dt;
      p->vx *= 1 - 1.5f * dt; p->vz *= 1 - 1.5f * dt;   // a little drag
    }
    i++;
  }
}

static uint8_t lerp8(uint8_t a, uint8_t b, float k) { return (uint8_t)(a + (b - a) * k); }

void parts_draw(int fb) {
  if (!count) return;
  TPXParticleS16 *b = buf[fb];
  int n = 0;
  for (int i = 0; i < count; i++) {
    Part *p = &parts[i];
    if (p->t < 0) continue;
    float k = p->t / p->life;
    int slot = n >> 1;
    int16_t *pos = (n & 1) ? b[slot].posB : b[slot].posA;
    pos[0] = (int16_t)(p->x * PU); pos[1] = (int16_t)(p->y * PU); pos[2] = (int16_t)(p->z * PU);
    float s = (p->s0 + (p->s1 - p->s0) * k) * 110.0f;
    int8_t sz = (int8_t)(s > 127 ? 127 : s < 1 ? 1 : s);
    uint8_t *c = (n & 1) ? b[slot].colorB : b[slot].colorA;
    c[0] = lerp8(p->c0.r, p->c1.r, k); c[1] = lerp8(p->c0.g, p->c1.g, k); c[2] = lerp8(p->c0.b, p->c1.b, k);
    c[3] = (uint8_t)(lerp8(p->c0.a, p->c1.a, k) * (k > 0.7f ? (1 - k) / 0.3f : 1));   // fades at the end
    if (n & 1) { b[slot].sizeB = sz; b[slot].texOffsetB = 0; } else { b[slot].sizeA = sz; b[slot].texOffsetA = 0; }
    n++;
  }
  if (n & 1) { int slot = n >> 1; b[slot].sizeB = 0; b[slot].colorB[3] = 0; n++; }   // an even count
  if (!n) return;

  rdpq_sync_pipe();
  rdpq_set_mode_standard();
  rdpq_mode_zbuf(true, false);                     // behind walls, but they do not hide each other
  rdpq_mode_zoverride(true, 0, 0);                 // (the ucode sets each particle's depth as its primitive depth: without
                                                   // this the RDP tests nothing, and fires show through roofs)
  rdpq_mode_blender(RDPQ_BLENDER_MULTIPLY);        // alpha blending (the RDP's additive mode overflows)
  rdpq_mode_filter(FILTER_BILINEAR);
  rdpq_mode_combiner(RDPQ_COMBINER1((0, 0, 0, PRIM), (TEX0, 0, PRIM, 0)));
  rdpq_texparms_t tp = {};
  tp.s.repeats = REPEAT_INFINITE; tp.t.repeats = REPEAT_INFINITE;
  int logScale = -__builtin_ctz(glow->height / 8);
  tp.s.scale_log = logScale; tp.t.scale_log = logScale;
  rdpq_sprite_upload(TILE0, glow, &tp);
  tpx_state_from_t3d();
  tpx_matrix_push(mat);
  tpx_state_set_base_size(400);                    // (sizes: 48 per metre of `size`, about right on screen at this base)
  tpx_state_set_scale(1.0f, 1.0f);
  tpx_state_set_tex_params(0, 0);
  tpx_particle_draw_tex_s16(b, n);
  tpx_matrix_pop(1);
  rdpq_mode_zoverride(false, 0, 0);
  rdpq_mode_zbuf(true, true);                      // what is drawn next writes depth again
}

// ---------------------------------------------------------------- shapes
void parts_burst(float x, float y, float z, int n, float speed, float up, float life, float size, color_t c0, color_t c1, float grav) {
  for (int i = 0; i < n; i++) {
    float a = frnd() * 6.2832f, e = frnd() * 2 - 1, v = speed * (0.4f + 0.6f * frnd());
    float h = sqrtf(1 - e * e);
    parts_emit(x, y, z, cosf(a) * h * v, e * v * 0.6f + up * (0.5f + frnd()), sinf(a) * h * v, life * (0.6f + 0.6f * frnd()), 0,
               size * (0.7f + 0.6f * frnd()), size * 0.2f, c0, c1, grav);
  }
}
void parts_ring(float x, float z, float r0, float r1, float time, int n, float size, color_t c0, color_t c1, float delay) {
  float v = (r1 - r0) / time;
  for (int i = 0; i < n; i++) {
    float a = (i + frnd() * 0.5f) / n * 6.2832f, c = cosf(a), s = sinf(a);
    parts_emit(x + c * r0, 0.15f + frnd() * 0.25f, z + s * r0, c * v, 0.4f + frnd() * 0.6f, s * v, time * (0.8f + 0.4f * frnd()), delay,
               size, size * 0.6f, c0, c1, 0);
  }
}
void parts_line(float x0, float z0, float x1, float z1, float y, int n, float size, color_t c0, color_t c1, float jitter, float life) {
  for (int i = 0; i < n; i++) {
    float k = (i + 0.5f) / n;
    parts_emit(x0 + (x1 - x0) * k + (frnd() - 0.5f) * jitter, y + (frnd() - 0.5f) * jitter, z0 + (z1 - z0) * k + (frnd() - 0.5f) * jitter,
               0, 0.3f, 0, life * (0.7f + 0.6f * frnd()), 0, size, size * 0.4f, c0, c1, 0);
  }
}
