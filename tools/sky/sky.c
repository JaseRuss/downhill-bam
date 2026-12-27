/*
 * Paints the two skies of the game: volumetric cloud over a scattering atmosphere, as a panorama.
 *   gcc -O3 -march=native -ffast-math -fopenmp sky.c -o sky -lm
 *   ./sky <day|dusk> <width> <samples> out.raw      (width x width/4, float RGBA; see pack.py)
 * Directions are the game's own: +z down the Royal Mile (east), +x to its left (north), y up.
 * RGB is light arriving, A is how much of what lies beyond the air (stars, moon) shows through.
 */
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct { float x, y, z; } V;
static inline V v(float x, float y, float z) { V r = {x, y, z}; return r; }
static inline V add(V a, V b) { return v(a.x + b.x, a.y + b.y, a.z + b.z); }
static inline V mul(V a, float k) { return v(a.x * k, a.y * k, a.z * k); }
static inline V had(V a, V b) { return v(a.x * b.x, a.y * b.y, a.z * b.z); }
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V norm(V a) { return mul(a, 1.f / sqrtf(dot(a, a))); }
static inline V vexp(V a) { return v(expf(a.x), expf(a.y), expf(a.z)); }
static inline V lerp(V a, V b, float t) { return add(mul(a, 1 - t), mul(b, t)); }
static inline float clamp(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
static inline float sstep(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
static inline float remap(float x, float a, float b, float c, float d) { return c + (x - a) / (b - a) * (d - c); }
static inline float mixf(float a, float b, float t) { return a + (b - a) * t; }

/* ------------------------------------------------------------------ noise */
static uint32_t h3(int x, int y, int z, int s) {
  uint32_t h = (uint32_t)x * 374761393u + (uint32_t)y * 668265263u + (uint32_t)z * 2147483647u + (uint32_t)s * 1274126177u;
  h = (h ^ (h >> 13)) * 1274126177u;
  h ^= h >> 16;
  h *= 2246822519u;
  return h ^ (h >> 13);
}
static inline float r3(int x, int y, int z, int s) { return (h3(x, y, z, s) & 0xffffff) / 16777216.f; }
static inline int md(int a, int n) { a %= n; return a < 0 ? a + n : a; }

static float worley(float x, float y, float z, int n, int seed) {
  x *= n; y *= n; z *= n;
  int ix = (int)floorf(x), iy = (int)floorf(y), iz = (int)floorf(z);
  float best = 9;
  for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    int cx = md(ix + i, n), cy = md(iy + j, n), cz = md(iz + k, n);
    float dx = ix + i + r3(cx, cy, cz, seed) - x, dy = iy + j + r3(cx, cy, cz, seed + 1) - y, dz = iz + k + r3(cx, cy, cz, seed + 2) - z;
    float d = dx * dx + dy * dy + dz * dz;
    if (d < best) best = d;
  }
  return 1 - clamp(sqrtf(best), 0, 1);
}
static float grad(int x, int y, int z, int s, float dx, float dy, float dz) {
  uint32_t h = h3(x, y, z, s) & 15;
  float u = h < 8 ? dx : dy, w = h < 4 ? dy : (h == 12 || h == 14) ? dx : dz;
  return ((h & 1) ? -u : u) + ((h & 2) ? -w : w);
}
static float perlin(float x, float y, float z, int n, int seed) {
  x *= n; y *= n; z *= n;
  int ix = (int)floorf(x), iy = (int)floorf(y), iz = (int)floorf(z);
  float fx = x - ix, fy = y - iy, fz = z - iz;
  float u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), w = fy * fy * fy * (fy * (fy * 6 - 15) + 10), t = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  float c[8];
  for (int k = 0; k < 8; k++) {
    int a = k & 1, b = (k >> 1) & 1, d = k >> 2;
    c[k] = grad(md(ix + a, n), md(iy + b, n), md(iz + d, n), seed, fx - a, fy - b, fz - d);
  }
  float x0 = mixf(mixf(c[0], c[1], u), mixf(c[2], c[3], u), w), x1 = mixf(mixf(c[4], c[5], u), mixf(c[6], c[7], u), w);
  return mixf(x0, x1, t);
}

#define NB 128
#define ND 64
static float *base, *detail;
static void makeNoise(void) {
  base = malloc(sizeof(float) * NB * NB * NB);
  detail = malloc(sizeof(float) * ND * ND * ND);
#pragma omp parallel for schedule(dynamic)
  for (int k = 0; k < NB; k++) for (int j = 0; j < NB; j++) for (int i = 0; i < NB; i++) {
    float x = i / (float)NB, y = j / (float)NB, z = k / (float)NB;
    float p = 0, a = 1, s = 0;
    for (int o = 0, f = 4; o < 5; o++, f *= 2, a *= .52f) { p += a * perlin(x, y, z, f, 11 + o); s += a; }
    p = clamp(p / s * 1.1f + .5f, 0, 1);
    float w = worley(x, y, z, 4, 40) * .625f + worley(x, y, z, 8, 50) * .25f + worley(x, y, z, 16, 60) * .125f;
    float w2 = worley(x, y, z, 8, 70) * .55f + worley(x, y, z, 16, 80) * .3f + worley(x, y, z, 32, 90) * .15f;
    float pw = remap(p, 0, 1, w, 1);
    base[(k * NB + j) * NB + i] = clamp(remap(pw, (w2 - 1) * .55f, 1, 0, 1), 0, 1);
  }
#pragma omp parallel for schedule(dynamic)
  for (int k = 0; k < ND; k++) for (int j = 0; j < ND; j++) for (int i = 0; i < ND; i++) {
    float x = i / (float)ND, y = j / (float)ND, z = k / (float)ND;
    detail[(k * ND + j) * ND + i] = worley(x, y, z, 4, 110) * .55f + worley(x, y, z, 8, 120) * .3f + worley(x, y, z, 16, 130) * .15f;
  }
}
static inline float tri(const float *t, int n, float x, float y, float z) {
  x = (x - floorf(x)) * n; y = (y - floorf(y)) * n; z = (z - floorf(z)) * n;
  int i = (int)x, j = (int)y, k = (int)z;
  float fx = x - i, fy = y - j, fz = z - k;
  int i1 = (i + 1) & (n - 1), j1 = (j + 1) & (n - 1), k1 = (k + 1) & (n - 1);
  i &= n - 1; j &= n - 1; k &= n - 1;
  const float *p = t + k * n * n, *q = t + k1 * n * n;
  float a = mixf(mixf(p[j * n + i], p[j * n + i1], fx), mixf(p[j1 * n + i], p[j1 * n + i1], fx), fy);
  float b = mixf(mixf(q[j * n + i], q[j * n + i1], fx), mixf(q[j1 * n + i], q[j1 * n + i1], fx), fy);
  return mixf(a, b, fz);
}
static float fbm2(float x, float y, int seed, int oct) {
  float s = 0, a = .5f, t = 0;
  for (int o = 0; o < oct; o++) {
    s += a * (perlin(x / 64, y / 64, .5f + seed * .013f, 64, seed + o) * .7f + .5f);
    t += a;
    x = x * 2.03f + 17.1f; y = y * 2.03f + 9.7f; a *= .5f;
  }
  return s / t;
}

/* ------------------------------------------------------------------ the air */
#define RE 6360.f /* km */
#define RT 6440.f
static const V BR = {5.8e-3f, 13.5e-3f, 33.1e-3f}; /* per km */
static float MIE = 5e-3f;
static const V OZ = {.65e-3f, 1.88e-3f, .085e-3f};
static V SUN, MOON;
static int DUSKY;

static float exitDist(float r, float mu, float R) { return -r * mu + sqrtf(fmaxf(0, r * r * (mu * mu - 1) + R * R)); }
static int hitsEarth(float r, float mu) { return mu < 0 && r * r * (mu * mu - 1) + RE * RE > 0; }
static void dens(float h, float *a, float *b, float *c) {
  *a = expf(-h / 8.f); *b = expf(-h / 1.2f); *c = fmaxf(0, 1 - fabsf(h - 25) / 15);
}
/** How much light gets here from a direction, through the air. */
static V airTo(float r, float mu) {
  if (hitsEarth(r, mu)) return v(0, 0, 0);
  float d = exitDist(r, mu, RT), od[3] = {0, 0, 0};
  int n = 24;
  float prev = 0;
  for (int i = 1; i <= n; i++) {
    float t = d * powf(i / (float)n, 1.6f), dt = t - prev, m = prev + dt * .5f;
    float rr = sqrtf(r * r + m * m + 2 * r * mu * m), a, b, c;
    dens(rr - RE, &a, &b, &c);
    od[0] += a * dt; od[1] += b * dt; od[2] += c * dt;
    prev = t;
  }
  return vexp(v(-BR.x * od[0] - MIE * 1.1f * od[1] - OZ.x * od[2], -BR.y * od[0] - MIE * 1.1f * od[1] - OZ.y * od[2], -BR.z * od[0] - MIE * 1.1f * od[1] - OZ.z * od[2]));
}
static float hg(float c, float g) { return (1 - g * g) / (4 * M_PI * powf(1 + g * g - 2 * g * c, 1.5f)); }
/** Light scattered towards the ground along a clear line of sight, and what gets through from beyond. */
static V clearSky(V d, V *through) {
  float r = RE + .08f, mu = fmaxf(d.y, .0015f);
  float L = exitDist(r, mu, RT), c = dot(d, SUN);
  V od = v(0, 0, 0), sum = v(0, 0, 0), ms = v(0, 0, 0);
  float pr = 3 / (16 * M_PI) * (1 + c * c), pm = .85f * hg(c, .76f) + .15f * hg(c, -.2f);
  int n = 40;
  float prev = 0;
  for (int i = 1; i <= n; i++) {
    float t = L * powf(i / (float)n, 2.f), dt = t - prev, m = prev + dt * .5f;
    V p = add(v(0, r, 0), mul(v(d.x, mu, d.z), m));
    float rr = sqrtf(dot(p, p)), a, b, o;
    dens(rr - RE, &a, &b, &o);
    V ext = v(BR.x * a + MIE * 1.1f * b + OZ.x * o, BR.y * a + MIE * 1.1f * b + OZ.y * o, BR.z * a + MIE * 1.1f * b + OZ.z * o);
    V T = vexp(mul(add(od, mul(ext, dt * .5f)), -1));
    V sun = airTo(rr, dot(p, SUN) / rr);
    V sc = v(BR.x * a * pr + MIE * b * pm, BR.y * a * pr + MIE * b * pm, BR.z * a * pr + MIE * b * pm);
    sum = add(sum, mul(had(had(T, sun), sc), dt));
    /* light that has bounced about more than once: much the same from everywhere */
    V hi = airTo(RE + rr - RE + 6, fmaxf(.02f, dot(p, SUN) / rr + .12f));
    ms = add(ms, mul(had(had(T, hi), v(BR.x * a + MIE * b * .6f, BR.y * a + MIE * b * .6f, BR.z * a + MIE * b * .6f)), dt / (4 * M_PI)));
    od = add(od, mul(ext, dt));
    prev = t;
  }
  *through = vexp(mul(od, -1));
  if (DUSKY) {
    /* after sunset what's left overhead is blue, and it lingers */
    float up = powf(1 - mu, 3.f), hz = sqrtf(d.x * d.x + d.z * d.z) + 1e-5f;
    float az = fmaxf(0, (d.x * SUN.x + d.z * SUN.z) / hz / sqrtf(SUN.x * SUN.x + SUN.z * SUN.z));
    float gl = az * az * az * expf(-mu * 8.5f), gl2 = az * az * expf(-mu * 3.6f);
    sum = add(sum, add(v(.0200f * gl, .0074f * gl, .0022f * gl), v(.0036f * gl2, .0014f * gl2, .0012f * gl2)));
    return add(mul(sum, 2.6f), v(.0016f + .0030f * up, .0030f + .0042f * up, .0078f + .0068f * up));
  }
  return add(sum, mul(ms, .55f));
}
#define SW 720
#define SH 181
static V skyT[SH][SW], thrT[SH][SW];
static void makeAir(void) {
#pragma omp parallel for schedule(dynamic)
  for (int j = 0; j < SH; j++) for (int i = 0; i < SW; i++) {
    float e = powf(j / (float)(SH - 1), 2.f) * M_PI / 2, a = (i / (float)SW * 2 - 1) * M_PI;
    skyT[j][i] = clearSky(v(cosf(e) * sinf(a), sinf(e), cosf(e) * cosf(a)), &thrT[j][i]);
  }
}
static V look(V t[SH][SW], V d) {
  float e = asinf(clamp(d.y, 0, 1)), a = atan2f(d.x, d.z);
  float y = sqrtf(e / (M_PI / 2)) * (SH - 1), x = (a / M_PI + 1) * .5f * SW;
  int j = (int)fminf(y, SH - 2), i = (int)floorf(x);
  float fy = y - j, fx = x - i;
  int i0 = md(i, SW), i1 = md(i + 1, SW);
  return lerp(lerp(t[j][i0], t[j][i1], fx), lerp(t[j + 1][i0], t[j + 1][i1], fx), fy);
}

/* ------------------------------------------------------------------ cloud */
static float C0 = 1.0f, C1 = 2.35f; /* km up */
static float COVER = .5f, OPEN_AT = 0, ERODE = .30f, SHARP = 5.f, TALL = 1.f;
static float weather(float x, float z) {
  float c = fbm2(x * .40f + 3.1f, z * .40f + 8.2f, 200, 4), b = fbm2(x * .075f + 1.7f, z * .075f - 3.3f, 230, 3);
  float k = (c - .5f) * 2.2f + (b - .5f) * 2.0f + COVER;
  /* a clearing round the sun, or there'd be no sunshine */
  float dx = x - SUN.x / SUN.y * 1.6f, dz = z - SUN.z / SUN.y * 1.6f;
  if (OPEN_AT > 0) k -= OPEN_AT * expf(-(dx * dx + dz * dz) / (2 * 1.3f * 1.3f));
  return clamp(k, 0, 1);
}
static float cloud(V p, int fine) {
  float h = sqrtf(p.x * p.x + (p.y + RE) * (p.y + RE) + p.z * p.z) - RE;
  h = (h - C0) / (C1 - C0);
  if (h <= -.05f || h >= 1) return 0;
  float w = weather(p.x, p.z);
  if (w < .02f) return 0;
  float b0 = tri(base, NB, p.x / 9.1f + .13f, .37f, p.z / 9.1f + .4f);
  h += (b0 - .5f) * .16f;
  if (h <= 0) return 0;
  /* taller where there's more of it, flat underneath */
  float top = mixf(.22f, 1.f, w * w) * TALL;
  float shape = sstep(0, .07f, h) * (1 - sstep(top * .30f, top, h));
  float b = tri(base, NB, p.x / 5.3f + .13f, p.y / 5.3f, p.z / 5.3f + .4f);
  float b2 = tri(base, NB, p.x / 1.7f + .5f, p.y / 1.7f + .2f, p.z / 1.7f);
  b = b * .62f + b2 * .38f;
  float d = remap(b * shape, 1 - w * .80f, 1, 0, 1);
  if (d <= 0) return 0;
  if (fine) {
    /* billows on top, wisps underneath */
    float e = tri(detail, ND, p.x / .71f + .1f, p.y / .71f, p.z / .71f), f = tri(detail, ND, p.x / .21f, p.y / .21f + .3f, p.z / .21f);
    e = e * .62f + f * .38f;
    e = clamp((e - .30f) * 2.1f, 0, 1);
    e = mixf(e, 1 - e, clamp(h * 5, 0, 1));
    d -= e * ERODE * (1 - .6f * d);
    if (d <= 0) return 0;
  } else d -= .35f * ERODE;
  return clamp(d * SHARP, 0, 1);
}
/** High ice cloud: brushed out by the wind. */
static float cirrus(float x, float z) {
  float a = .5f, wx = x * cosf(a) + z * sinf(a), wz = -x * sinf(a) + z * cosf(a);
  float bx = fbm2(wx * .07f, wz * .07f, 300, 4) - .5f, bz = fbm2(wx * .07f + 31, wz * .07f, 305, 4) - .5f;
  wx += bx * 14; wz += bz * 9;
  float n = fbm2(wx * .13f, wz * .55f, 320, 7) * .5f + fbm2(wx * .5f + 7, wz * .9f, 330, 6) * .5f;
  float m = fbm2(x * .09f + 5, z * .09f, 340, 3);
  float k = clamp((n - .43f) * 3.0f, 0, 1);
  return k * k * sstep(.44f, .66f, m);
}
static V sunAt, moonAt, ambTop, ambBot;
static float AMB = 1.15f;
static float SIG = 62.f; /* extinction per km at full density */

static float shade(V p, V l, float reach, float jit) {
  float od = 0, t = 0;
  const int n = 9;
  for (int i = 0; i < n; i++) {
    float t1 = reach * powf((i + 1) / (float)n, 1.9f), dt = t1 - t;
    od += cloud(add(p, mul(l, t + dt * jit)), i < 4) * dt;
    t = t1;
  }
  return od * SIG;
}
/** Light through cloud, counting several bounces: each one spreads wider and gets further in. */
static float lit(float od, float c, float d) {
  float s = 0, a = 1, b = 1, g = 1;
  for (int i = 0; i < 4; i++) {
    float ph = .72f * hg(c, .78f * g) + .28f * hg(c, -.28f * g);
    s += a * ph * expf(-od * b);
    a *= .62f; b *= .34f; g *= .5f;
  }
  return s * mixf(1, 1 - expf(-d * 14), .35f);
}

static void trace(V d, float jit, float *out) {
  V thr, bg = look(skyT, d);
  thr = look(thrT, d);
  V col = bg;
  float T = 1, jl = jit;
  /* the high cloud first */
  if (d.y > .02f) {
    float t = 7.5f / (d.y + .02f), k = cirrus(d.x * t, d.z * t) * sstep(.02f, .16f, d.y) * (DUSKY ? .5f : .62f);
    float cs = dot(d, SUN);
    V c = add(mul(sunAt, (.55f * hg(cs, .7f) + .45f / (4 * M_PI)) * 2.0f), mul(ambTop, .5f));
    if (DUSKY) c = add(mul(sunAt, .10f), add(mul(moonAt, .9f * hg(dot(d, MOON), .55f) + .02f), mul(ambTop, .55f)));
    c = add(had(c, thr), mul(bg, .55f));
    col = lerp(col, c, k);
    T *= 1 - k * .8f;
  }
  if (d.y > -.02f) {
    float r = RE + .08f, mu = d.y;
    float t0 = exitDist(r, mu, RE + C0), t1 = exitDist(r, mu, RE + C1);
    if (t0 < 130) {
      t1 = fminf(t1, 150);
      float span = t1 - t0, big = clamp(span / 40, .05f, .5f), small = clamp(span / 260, .009f, .10f);
      float Tr = 1, w = 0, dist = 0, t = t0 + jit * small, dry = 1e3f;
      V sum = v(0, 0, 0);
      float cs = dot(d, SUN), cm = dot(d, MOON);
      while (t < t1 && Tr > .01f) {
        int searching = dry > big * 1.01f;
        float dt = searching ? big : small;
        V p = add(v(0, .08f, 0), mul(d, t));
        float q = cloud(p, !searching && t < 60);
        if (searching) {
          if (cloud(p, 0) > 0 || q > 0) { t = fmaxf(t0, t - big + small * jit); dry = 0; } else t += big;
          continue;
        }
        t += dt;
        if (q <= 0) { dry += dt; continue; }
        dry = 0;
        jl = jl + .618034f - floorf(jl + .618034f);
        float h = clamp((sqrtf(p.x * p.x + (p.y + RE) * (p.y + RE) + p.z * p.z) - RE - C0) / (C1 - C0), 0, 1);
        float step = expf(-q * SIG * dt);
        /* at dusk the sky is all the light there is: let the billows shade each other from it */
        float sky = DUSKY ? .22f + 1.25f * expf(-shade(p, v(.25f, .96f, .1f), .55f, jl) * .11f) : 1;
        V L = add(mul(ambTop, (.40f + .85f * h) * sky), mul(ambBot, (1 - h) * AMB));
        L = mul(L, 1 / (4 * M_PI) * 4.2f * mixf(DUSKY ? .50f : 1.15f, DUSKY ? .56f : .62f, q));
        if (!DUSKY) L = add(L, mul(sunAt, lit(shade(p, SUN, 1.6f, jl), cs, q)));
        else {
          L = add(L, mul(moonAt, mixf(.25f, 1.f, q) * lit(shade(p, MOON, 1.6f, jl), cm, q)));
          /* the last of the sun comes in almost level and catches the undersides in the west */
          V low = norm(v(SUN.x, -.05f, SUN.z));
          float far = sstep(-6, 34, p.x * low.x + p.z * low.z);
          L = add(L, mul(sunAt, 1.05f * far * mixf(.4f, 1.f, q) * lit(shade(p, low, 2.5f, jl) * .6f, dot(d, low), q)));
        }
        sum = add(sum, mul(L, Tr * (1 - step)));
        w += Tr * (1 - step);
        dist += Tr * (1 - step) * t;
        Tr *= step;
      }
      if (w > 1e-4f) {
        dist /= w;
        /* the air between here and there */
        V a = vexp(mul(v(BR.x + MIE * 1.4f, BR.y + MIE * 1.4f, BR.z + MIE * 1.4f), -dist * .62f));
        V air = had(bg, add(v(1, 1, 1), mul(a, -1)));
        sum = add(had(sum, a), mul(air, w));
        float fade = 1 - sstep(80, 128, dist);
        sum = lerp(mul(bg, w), sum, fade);
        col = add(mul(col, 1 - w), sum);
        T *= Tr + (1 - Tr) * 0;
      }
    }
  }
  out[0] = col.x; out[1] = col.y; out[2] = col.z; out[3] = T * thr.y;
}

int main(int argc, char **argv) {
  DUSKY = !strcmp(argv[1], "dusk");
  int W = atoi(argv[2]), H = W / 4, SS = atoi(argv[3]);
  if (DUSKY) {
    SUN = norm(v(-.42f, -.085f, -.9f));
    MOON = norm(v(.16f, .37f, 1));
    MIE = 6e-3f;
    COVER = .30f; OPEN_AT = 0; AMB = .8f; C0 = 1.3f; C1 = 2.3f;
  } else {
    SUN = norm(v(-.3f, .6f, -.78f));
    MOON = v(0, 1, 0);
    COVER = argc > 5 ? atof(argv[5]) : .47f; OPEN_AT = .75f;
  }
  makeNoise();
  makeAir();
  V t;
  float mr = RE + (C0 + C1) * .5f;
  sunAt = DUSKY ? mul(airTo(RE + 5, .012f), 1.f) : airTo(mr, SUN.y);
  moonAt = v(.0085f, .0098f, .0125f);
  /* the light of the whole sky, from above and off the ground */
  V up = v(0, 0, 0);
  float ws = 0;
  for (int j = 0; j < 40; j++) for (int i = 0; i < 80; i++) {
    float y = (j + .5f) / 40, c = sqrtf(1 - y * y), a = i / 80.f * 2 * M_PI;
    up = add(up, mul(look(skyT, v(c * sinf(a), y, c * cosf(a))), 1));
    ws += 1;
  }
  up = mul(up, 1 / ws);
  ambTop = mul(up, 4 * M_PI * .30f);
  ambBot = DUSKY ? mul(up, 4 * M_PI * .16f) : add(mul(up, 4 * M_PI * .10f), mul(sunAt, SUN.y * .17f));
  (void)t;
  fprintf(stderr, "sun %.4f %.4f %.4f  mean sky %.5f %.5f %.5f\n", sunAt.x, sunAt.y, sunAt.z, up.x, up.y, up.z);
  float *img = calloc((size_t)W * H * 4, sizeof(float));
#pragma omp parallel for schedule(dynamic, 4)
  for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
    float acc[4] = {0, 0, 0, 0};
    for (int s = 0; s < SS; s++) {
      float jx = (r3(x, y, s, 1) + s) / SS, jy = r3(x, y, s, 2), o[4];
      /* the top row is straight up, the bottom one just below the horizon */
      float e = (1 - (y + jy) / H) * (M_PI / 2 + .035f) - .035f, a = ((x + jx) / W * 2 - 1) * M_PI;
      V d = v(cosf(e) * sinf(a), sinf(e), cosf(e) * cosf(a));
      trace(d, r3(x, y, s, 3), o);
      for (int k = 0; k < 4; k++) acc[k] += o[k] / SS;
    }
    memcpy(img + (size_t)(y * W + x) * 4, acc, sizeof acc);
  }
  FILE *f = fopen(argv[4], "wb");
  fwrite(img, sizeof(float) * 4, (size_t)W * H, f);
  fclose(f);
  return 0;
}
