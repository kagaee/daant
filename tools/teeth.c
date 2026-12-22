// Sculpts every tooth, both gums, the palate and the tongue as signed distance
// fields, then meshes them. Units are millimetres. Crown and root sizes follow
// published averages (Wheeler's Dental Anatomy).
//   gcc -O3 -march=native -ffast-math -fopenmp teeth.c -o teeth -lm && ./teeth out/
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct { float x, y, z; } v3;
static inline v3 V(float x, float y, float z) { v3 r = {x, y, z}; return r; }
static inline v3 add(v3 a, v3 b) { return V(a.x + b.x, a.y + b.y, a.z + b.z); }
static inline v3 sub(v3 a, v3 b) { return V(a.x - b.x, a.y - b.y, a.z - b.z); }
static inline v3 mul(v3 a, float s) { return V(a.x * s, a.y * s, a.z * s); }
static inline float dot(v3 a, v3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline float len(v3 a) { return sqrtf(dot(a, a)); }
static inline v3 norm(v3 a) { return mul(a, 1.f / (len(a) + 1e-9f)); }
static inline v3 cross(v3 a, v3 b) { return V(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
static inline float cl(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
static inline float ss(float a, float b, float x) { float t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
static inline float mix(float a, float b, float t) { return a + (b - a) * t; }
static inline float smin(float a, float b, float k) { float h = fmaxf(k - fabsf(a - b), 0) / k; return fminf(a, b) - h * h * k * .25f; }
static inline float smax(float a, float b, float k) { return -smin(-a, -b, k); }
static inline float sq(float x) { return x * x; }
static inline float gauss(float x, float s) { return expf(-sq(x / s)); }

// superellipse, distance estimate from the gradient of its radius function
static float se(float x, float z, float a, float b, float n) {
  a = fmaxf(a, .03f); b = fmaxf(b, .03f);
  float ax = fabsf(x) / a, az = fabsf(z) / b;
  float r = powf(powf(ax, n) + powf(az, n) + 1e-9f, 1 / n);
  if (r < 1e-2f) return -fminf(a, b);
  float gx = powf(ax / r, n - 1) / a, gz = powf(az / r, n - 1) / b;
  float d = (r - 1) / (sqrtf(gx * gx + gz * gz) + 1e-6f);
  return fmaxf(d, -fminf(a, b));
}

enum { INC, CAN, PRE, MOL };
typedef struct { float x, z, h, s; } Cusp;
typedef struct { float bx, bz, ax, az, len, rx, rz; } Root;
typedef struct {
  const char *name; int upper, kind;
  float H, R, W, Wc, D, Dc, skew, tap;
  int nc; Cusp c[5];
  int nr; Root r[3];
  float tip, torque, edge, rad; // degrees, degrees, height of the edge vs the bite plane, radial shift
} Tooth;

static Tooth T[16] = {
  {"u1", 1, INC, 10.6, 13, 8.8, 7.0, 7.0, 6.0, 0, 0, 0, {{0}}, 0, {{0}}, 2, 7, -1.9, 0},
  {"u2", 1, INC, 9.3, 13, 7.1, 5.3, 6.0, 5.2, 0, 0, 0, {{0}}, 0, {{0}}, 4, 5, -1.35, -.15},
  {"u3", 1, CAN, 10.4, 15.5, 7.6, 5.6, 7.8, 7.0, 0, 0, 0, {{0}}, 0, {{0}}, 5, -4, -1.9, .3},
  {"u4", 1, PRE, 8.6, 14, 7.1, 5.0, 9.0, 8.0, 0, 0, 2, {{-.1, 2.5, 8.6, .95}, {-.4, -2.4, 7.7, .85}}, 2, {{0, 1.9, .2, 2.6, 13.5, 2.0, 2.1}, {0, -1.8, .3, -2.3, 13, 1.9, 1.9}}, 2, -5, -1.0, .1},
  {"u5", 1, PRE, 8.1, 14, 6.9, 5.0, 9.0, 8.0, 0, 0, 2, {{0, 2.4, 8.1, .9}, {-.3, -2.4, 7.6, .85}}, 1, {{0, 0, .9, .1, 14, 2.4, 3.8}}, 2, -5, -.8, 0},
  {"u6", 1, MOL, 7.6, 12.5, 10.3, 8.0, 11.0, 10.0, .16, 0, 4, {{-2.5, 3.0, 7.3, .78}, {2.2, 3.1, 7.0, .8}, {-1.5, -2.8, 7.6, .72}, {3.2, -3.1, 6.5, .85}}, 3, {{-2.2, 2.4, -3.3, 3.9, 12, 1.7, 2.3}, {2.4, 2.2, 3.4, 3.2, 11.5, 1.6, 1.9}, {.1, -2.4, .6, -4.3, 12.5, 2.5, 2.0}}, 4, -7, -.7, 0},
  {"u7", 1, MOL, 7.2, 11.5, 9.4, 7.2, 10.8, 9.8, .2, 0, 4, {{-2.2, 2.9, 7.0, .8}, {2.0, 2.9, 6.6, .85}, {-1.2, -2.7, 7.2, .75}, {2.8, -2.9, 5.7, .95}}, 3, {{-1.8, 2.2, -2.2, 3.1, 11, 1.6, 2.1}, {2.0, 2.0, 2.8, 2.5, 10.5, 1.5, 1.8}, {.1, -2.3, .8, -3.4, 11, 2.3, 1.9}}, 3, -7, -.5, -.2},
  {"u8", 1, MOL, 6.5, 10, 8.6, 6.6, 10.0, 9.2, .22, 0, 3, {{-1.9, 2.6, 6.5, .85}, {1.9, 2.4, 6.0, .9}, {-.4, -2.4, 6.6, .8}}, 1, {{0, 0, 1.6, .2, 10, 2.8, 3.7}}, 0, -6, 0, 0},
  {"l1", 0, INC, 9.0, 12.5, 5.2, 3.7, 6.0, 5.4, 0, 0, 0, {{0}}, 0, {{0}}, 1, 1, .9, 0},
  {"l2", 0, INC, 9.3, 13.5, 5.8, 4.1, 6.4, 5.8, 0, 0, 0, {{0}}, 0, {{0}}, 2, 0, .9, .05},
  {"l3", 0, CAN, 10.8, 13.8, 6.9, 5.4, 7.6, 7.0, 0, 0, 0, {{0}}, 0, {{0}}, 5, -5, 1.6, .3},
  {"l4", 0, PRE, 8.7, 14, 7.0, 4.9, 7.6, 6.6, 0, 0, 2, {{-.2, 1.1, 8.7, .85}, {.1, -2.3, 6.0, .8}}, 1, {{0, 0, .7, 0, 14, 2.3, 3.1}}, 2, -9, .9, .1},
  {"l5", 0, PRE, 8.1, 14.3, 7.1, 5.1, 8.2, 7.1, 0, 0, 3, {{-.1, 1.7, 8.1, .85}, {-1.4, -2.2, 7.3, .85}, {1.5, -2.2, 6.9, .9}}, 1, {{0, 0, .9, 0, 14.3, 2.4, 3.3}}, 2, -11, .7, 0},
  {"l6", 0, MOL, 7.7, 13.5, 11.3, 9.1, 10.6, 9.2, 0, .05, 5, {{-3.1, 2.7, 7.3, .78}, {.7, 3.1, 7.1, .85}, {3.8, 1.7, 6.4, .95}, {-2.6, -2.7, 7.7, .75}, {2.2, -2.8, 7.5, .78}}, 2, {{-2.5, 0, -3.7, 0, 13.3, 1.95, 3.7}, {2.4, 0, 3.6, 0, 12.6, 1.9, 3.2}}, 2, -13, .7, 0},
  {"l7", 0, MOL, 7.2, 12.5, 10.6, 8.2, 10.2, 9.0, 0, .02, 4, {{-2.5, 2.6, 7.1, .8}, {2.4, 2.6, 6.8, .85}, {-2.4, -2.6, 7.2, .78}, {2.3, -2.6, 7.0, .8}}, 2, {{-2.0, 0, -2.5, 0, 12.2, 1.85, 3.4}, {2.0, 0, 2.9, 0, 11.6, 1.75, 3.0}}, 2, -15, .8, -.1},
  {"l8", 0, MOL, 7.0, 10.5, 10.0, 7.6, 9.6, 8.8, 0, .03, 4, {{-2.3, 2.4, 6.8, .85}, {2.2, 2.4, 6.5, .9}, {-2.2, -2.4, 7.0, .85}, {2.1, -2.4, 6.6, .9}}, 2, {{-1.7, 0, -.8, 0, 10, 1.8, 3.1}, {1.7, 0, 1.9, 0, 9.5, 1.7, 2.8}}, 0, 0, 0, 0},
};

static float occl(const Tooth *t, float x, float z, float *cusp2) {
  float h1 = -9, h2 = -9;
  float h = -9;
  for (int i = 0; i < t->nc; i++) {
    Cusp c = t->c[i];
    float dx = x - c.x, dz = z - c.z, d = sqrtf(dx * dx + dz * dz);
    float th = atan2f(dz, dx);
    float hi = c.h - c.s * (sqrtf(d * d + .8f) - .894f);
    hi += .13f * cosf(5 * th + i * 1.7f) * ss(.5f, 2.2f, d) * ss(5.f, 3.f, d);
    if (hi > h1) { h2 = h1; h1 = hi; } else if (hi > h2) h2 = hi;
    h = i ? smax(h, hi, .28f) : hi;
  }
  *cusp2 = h1 - h2;
  return h;
}

// out: [0] outside of the tooth, [1] dentine, [2] pulp
static void tooth(const Tooth *t, v3 p, float *o, int inner) {
  float y = p.y, H = t->H, R = t->R, f, dent, pulp = 9;
  if (t->kind <= CAN) {
    float tt = y / H, a, zl, zg, n, cx = 0;
    if (y >= 0) {
      float q = cl(tt / .78f, 0, 1.4f);
      a = t->Wc / 2 + (t->W - t->Wc) / 2 * sinf(1.5708f * fminf(q, 1)) - .035f * t->W * sq(fmaxf(tt - .78f, 0) / .22f);
      float th = t->kind == CAN ? 1.15f : .72f, ec = t->kind == CAN ? .55f : .5f;
      zl = t->Dc / 2 + .28f * sinf(3.14f * cl(tt / .5f, 0, 1));
      zl = mix(zl, ec + th, powf(ss(.12f, 1.12f, tt), 1.15f));
      zg = -(t->Dc / 2 + (t->D - t->Dc) * .55f * sinf(3.14f * cl(tt / .42f, 0, 1)));
      zg = mix(zg, ec - th, powf(ss(.1f, .92f, tt), .8f));
      n = mix(2.1f, t->kind == CAN ? 2.35f : 2.75f, ss(0, .75f, tt));
    } else {
      float u = -y / R, tp = (1 - .62f * u) * sqrtf(fmaxf(1 - powf(u, 6), 0));
      a = t->Wc / 2 * tp; zl = t->Dc / 2 * tp; zg = -zl; n = 2.15f; cx = .9f * u * u;
      zl -= .5f * u; zg -= .5f * u;
    }
    float zc = (zl + zg) / 2, b = (zl - zg) / 2, x = p.x - cx, z = p.z;
    f = se(x, z - zc, a, b, n);
    float s1 = ss(.2f, .85f, tt), xa = x / a;
    if (y > -1) {
      if (z > zc) { // labial face
        if (t->kind == INC) {
          float k = a * .36f, w = a * .2f;
          f += .13f * s1 * (gauss(x - k, w) + gauss(x + k, w));
          f += .05f * sq(xa) * s1;
        } else f -= .32f * gauss(x + .3f, 1.0f) * s1 * ss(1.05f, .8f, tt);
      } else { // lingual fossa between marginal ridges
        float bump = ss(.28f, .5f, tt) * ss(1.02f, .75f, tt);
        f += (t->kind == INC ? .5f : .3f) * bump * gauss(xa, .55f);
        if (t->kind == CAN) f -= .4f * bump * gauss(xa, .16f);
      }
      float h;
      if (t->kind == INC) {
        h = H - .22f * sq(xa) - .07f * cosf(xa * 7.5f);
        h -= .75f * powf(ss(.45f, 1.15f, xa), 1.6f) + .3f * powf(ss(.6f, 1.15f, -xa), 2);
        f = smax(f, (y - h) * .97f, .62f);
      } else {
        float d = x + .35f;
        h = H - (d > 0 ? .62f : .5f) * (sqrtf(d * d + .35f) - .59f) - .16f * d * d;
        f = smax(f, (y - h) * .86f, .9f);
      }
    }
    f = smax(f, -(y + R * .995f), .5f);
    if (!inner) { o[0] = f; return; }
    float te = (y > 0 ? .3f + .9f * ss(0, .55f * H, y) + .9f * ss(.7f * H, H, y) : .3f * ss(-.14f, -.05f, y));
    dent = f + te;
    float u = y > 0 ? y / (H * .62f) : -y / (R * .95f);
    float w = y > 0 ? (1 - u) * .9f + .12f : (1 - .8f * u);
    pulp = se(x, z - zc * .8f, a * .27f * w, b * .25f * w, 2);
    pulp = smax(pulp, y > 0 ? y - H * .58f : -(y + R * .95f), .3f);
  } else {
    float tt = y / H, Wc = t->Wc, W = t->W, Dc = t->Dc, D = t->D, a, b, c, n;
    float ty = fmaxf(tt, 0);
    float s = fmaxf(ty - .6f, 0) / .4f, sb = fmaxf(ty - .36f, 0) / .64f;
    a = Wc / 2 + (W - Wc) / 2 * sinf(1.5708f * fminf(ty / .6f, 1)) - W / 2 * .13f * s * s;
    b = Dc / 2 + (D - Dc) / 2 * sinf(1.5708f * fminf(ty / .36f, 1)) - D / 2 * .27f * powf(sb, 1.35f);
    c = t->upper ? .1f * ty : -.55f * ty * ty;
    n = mix(2.2f, t->kind == MOL ? 2.9f : 2.35f, ss(0, .5f, tt));
    if (y < 0) { float u = cl(-y / 4, 0, 1.5f); a *= 1 - .05f * u; b *= 1 - .05f * u; }
    float x = p.x - t->skew * p.z * ss(-.2f, .5f, tt), z = p.z - c;
    a *= 1 + t->tap * z / b;
    f = se(x, z, a, b, n);
    float g2, h = occl(t, x, p.z, &g2);
    float rr = powf(powf(fabsf(x) / a, 2.6f) + powf(fabsf(z) / b, 2.6f) + 1e-9f, 1 / 2.6f);
    float rim = (t->kind == MOL ? 6.05f / 7.5f : 6.4f / 8.3f) * H * (t->nc == 2 && !t->upper ? .9f : 1) - 2.6f * fabsf(rr - .84f);
    h = smax(h, rim, .5f);
    if (t->kind == MOL && t->upper && t->nc == 4) { // oblique ridge
      Cusp A = t->c[2], B = t->c[1];
      float bx = B.x - A.x, bz = B.z - A.z, q = cl(((x - A.x) * bx + (p.z - A.z) * bz) / (bx * bx + bz * bz), 0, 1);
      float d = hypotf(x - A.x - bx * q, p.z - A.z - bz * q);
      h = smax(h, H * .73f - .8f * d, .3f);
    }
    h -= .5f * gauss(g2, .3f) * ss(1.02f, .7f, rr) + .1f * gauss(g2, 1.1f) * ss(.9f, .5f, rr);
    if (t->kind == MOL) { // grooves running down the cheek and tongue sides
      float gb = t->upper ? -.1f : -1.0f, gl = t->upper ? 1.2f : -.1f, v = ss(.32f, .95f, tt);
      if (z > 0) { f += .42f * gauss(x - gb, .55f) * v; if (t->nc == 5) f += .34f * gauss(x - 2.5f, .5f) * v; }
      else f += .4f * gauss(x - gl, .55f) * v;
    }
    f = smax(f, (y - h) * .82f, 1.05f);
    float tr = t->kind == MOL ? 3.0f : 1.2f;
    f = smax(f, -(y + tr), 1.6f);
    float roots = 99, can = 99;
    for (int i = 0; i < t->nr; i++) {
      Root r = t->r[i];
      float u = cl((.6f - y) / r.len, -.2f, 1.2f), uu = fmaxf(u, 0);
      float cx = mix(r.bx, r.ax, powf(uu, .75f)) + .9f * uu * uu * uu, cz = mix(r.bz, r.az, powf(uu, .8f));
      float tp = (1 - .56f * uu) * sqrtf(fmaxf(1 - powf(uu, 7), 0));
      float q = se(p.x - cx, p.z - cz, r.rx * tp, r.rz * tp, 2.3f);
      if (r.rz > 2.8f) q += .22f * gauss(p.z - cz, r.rz * .3f) * ss(.05f, .3f, uu); // developmental depression
      q = smax(q, y - 1.0f, .8f);
      q = smax(q, -(y - .6f + r.len * .995f), .4f);
      roots = smin(roots, q, .7f);
      if (inner) {
        float w = 1 - .62f * uu;
        float k = se(p.x - cx, p.z - cz, r.rx * .26f * w, fminf(r.rz * .36f, 1.1f) * w, 2);
        k = smax(k, y - 1.6f, .5f);
        k = smax(k, -(y - .6f + r.len * .97f), .2f);
        can = smin(can, k, .3f);
      }
    }
    f = smin(f, roots, 1.5f);
    if (!inner) { o[0] = f; return; }
    float te = y > 0 ? .32f + 1.75f * ss(0, .72f * H, y) : .32f * ss(-.14f, -.05f, y);
    dent = f + te;
    if (t->kind == MOL) {
      float top = 1.5f; // chamber roof, with a horn reaching toward each cusp
      for (int i = 0; i < t->nc; i++) top = smax(top, 2.9f - .95f * hypotf(p.x - t->c[i].x * .72f, p.z - t->c[i].z * .62f), .3f);
      pulp = se(p.x, p.z, a * .56f, b * .44f, 2.5f);
      pulp = smax(pulp, (y - top) * .8f, .5f);
      pulp = smax(pulp, -(y + 1.1f), .8f);
      pulp = smin(pulp, can, .9f);
    } else {
      pulp = smin(smax(se(p.x, p.z, a * .3f, b * .42f, 2), smax(y - H * .55f, -(y + 1.5f), .3f), .4f), can, .8f);
    }
  }
  pulp = fmaxf(pulp, dent + .3f);
  o[0] = f; o[1] = dent; o[2] = pulp;
}

// ---------------------------------------------------------------- the two jaws
typedef struct { v3 X, Y, Z, O; const Tooth *t; int n; } Placed;
static Placed P[2][8];

static void place(int up) {
  float A = up ? 27.8f : 25.0f, B = up ? 50.f : 47.f, z0 = up ? 0 : -3.4f;
  int base = up ? 0 : 8;
  float s = 0, th = 0, want = 0; // walk the ellipse by arc length
  for (int i = 0; i < 8; i++) {
    Tooth *t = &T[base + i];
    float w = t->W * (i < 3 ? .945f : .97f);
    float mid = want + w / 2; want += w;
    while (s < mid) { float d = .0002f; s += hypotf(A * cosf(th), B * sinf(th)) * d; th += d; }
    float x = A * sinf(th), z = z0 - B + B * cosf(th);
    v3 X = norm(V(A * cosf(th), 0, -B * sinf(th))), Y = V(0, up ? -1 : 1, 0), N = norm(V(-X.z, 0, X.x));
    float tp = t->tip * M_PI / 180, tq = t->torque * M_PI / 180;
    // tip: crowns lean toward the midline
    v3 Y1 = add(mul(Y, cosf(tp)), mul(X, -sinf(tp))), X1 = add(mul(X, cosf(tp)), mul(Y, sinf(tp)));
    // torque: crown tilts outward when positive
    v3 Y2 = add(mul(Y1, cosf(tq)), mul(N, sinf(tq))), Z2 = add(mul(N, cosf(tq)), mul(Y1, -sinf(tq)));
    float r = t->rad, edge = t->edge;
    v3 top = add(V(x, 0, z), mul(N, r));
    top.y = up ? edge : edge;
    float hh = t->kind <= CAN ? t->H : t->H * .98f;
    // the point (0,hh,0) of the tooth lands on `top`, except it stays centred over the arch
    v3 O = sub(top, mul(Y2, hh));
    if (t->kind > CAN) { v3 off = sub(O, V(top.x, O.y, top.z)); O = sub(O, mul(off, .55f)); O.y = top.y - Y2.y * hh; }
    Placed pl = {X1, Y2, Z2, O, t, i};
    P[up][i] = pl;
  }
}
static inline v3 toLocal(const Placed *pl, v3 p) { v3 q = sub(p, pl->O); return V(dot(q, pl->X), dot(q, pl->Y), dot(q, pl->Z)); }

static float archZ(int up, float x) {
  float A = up ? 27.8f : 25.0f, B = up ? 50.f : 47.f, z0 = up ? 0 : -3.4f;
  float q = cl(fabsf(x) / A, 0, .9f);
  return z0 - B + B * sqrtf(1 - q * q);
}

static int HERO = 0;
// skin: nearest tooth indices (0..13, right side then left) and weights
static float gum(int up, v3 p, float *skin, float *marg) {
  float col = 99, ridge = 99, sd[14];
  float ax = fabsf(p.x);
  float yy = up ? p.y : -p.y; // distance away from the bite, same sense for both jaws
  for (int i = 0; i < 14; i++) sd[i] = 99;
  float mg = 99;
  for (int side = 0; side < 2; side++) for (int i = 0; i < 7; i++) {
    if (side == 1 && (i > 0 || ax > 9) && !skin) continue;
    v3 w = V(side ? -ax : ax, p.y, p.z);
    const Placed *pl = &P[up][i];
    v3 q = toLocal(pl, w);
    float hw = pl->t->W / 2;
    if (fabsf(q.x) > hw + 9 || fabsf(q.z) > 18) continue;
    float o[3]; tooth(pl->t, q, o, 0);
    int ant = pl->t->kind <= CAN;
    float wx = fminf(fabsf(q.x) / hw, 1.25f);
    float ym = (ant ? .55f : .5f) + (ant ? 3.7f : 2.3f) * powf(wx, 2.5f);
    float dep = cl(ym - q.y, 0, 12);
    float off = .62f + .2f * fminf(dep, 5) + (q.z > 0 ? 0 : .05f * dep);
    float c = smax(o[0] - off, (q.y - ym) * .8f, .95f);
    float rx = fmaxf(fabsf(q.x) - hw + 1, 0), ry = fmaxf(fabsf(q.y + 10) - 5.5f, 0), bz = ant ? 2.2f : 3.6f, rz = fmaxf(fabsf(q.z + (ant ? .8f : .3f)) - bz, 0);
    float rd = sqrtf(rx * rx + ry * ry + rz * rz) - 2.6f;
    col = smin(col, c, 1.3f);
    ridge = smin(ridge, rd, 4.f);
    if (skin) { int id = (p.x >= 0) == (side == 0) ? 7 + i : i; sd[id] = fminf(sd[id], o[0]); }
    float mm = fmaxf(ym - q.y, 0) + fmaxf(o[0] - 3, 0);
    if (mm < mg) mg = mm;
  }
  // tissue behind the last molar
  { const Placed *pl = &P[up][7]; v3 q = sub(V(ax, p.y, p.z), pl->O); float y = up ? 6.5f : -5.5f;
    float d = (len(V(q.x / 5.2f, (q.y - y + (up ? 0 : 0)) / 9.5f, q.z / 8.f)) - 1) * 5.2f; ridge = smin(ridge, d, 5); }
  float g = smin(col, ridge, 3.2f);
  if (up) { // palate with its ridges
    float front = -7.f, t = ss(0, 24, front - p.z);
    float dome = 7.5f + 9.5f * t * sqrtf(fmaxf(1 - sq(ax / 21), 0)) + (p.z < -44 ? -.0f : 0);
    float rm = ss(-8, -12, p.z) * ss(-27, -20, p.z) * ss(0.8f, 3, ax) * ss(13, 8, ax);
    dome -= rm * .75f * powf(.5f + .5f * sinf((p.z - .16f * ax + .5f * sinf(ax * .9f + (p.x > 0 ? 1.2f : 0))) * 1.75f), 1.6f);
    dome -= .5f * gauss(p.x, .7f) * ss(-7, -10, p.z);              // midline raphe
    dome -= 1.2f * gauss(p.x, 1.6f) * gauss(p.z + 9.5f, 2.4f);      // incisive papilla
    float inside = se(p.x, p.z + 47, 22.5f, 42, 2.1f);
    float pal = smax((dome - p.y) * .72f, inside, 3);
    g = smin(g, pal, 4.5f);
  }
  if (HERO) { // the inside of the lip, turned out toward you
    float za = archZ(up, p.x), zb = smax(za, -8.5f - .06f * ax, 7), fold = (up ? 15.0f : 14.5f) - (up ? 9.f : 7.f) * ss(24, 70, ax);
    float zf = zb - 1.2f + 17 * (1 - expf(-fmaxf(yy - fold, 0) / 11)) + .8f * sinf(p.x * .16f + 1) + .5f * sinf(p.x * .37f + yy * .2f);
    zf += 1.6f * gauss(p.x, 1.2f + .12f * fmaxf(yy - fold, 0)) * ss(26, 16, yy); // frenulum
    float fl = smax((p.z - zf) * .75f, (fold - yy) * .8f, 2.f);
    g = smin(g, fl, 6.f);
    g = smin(g, smax(smax(fabsf(p.x) - 1.1f, fabsf(p.z - za - 1.2f) - 1.6f, 1), fabsf(yy - 14.5f) - 4, 2), 3.f);
  } else {
    g = smax(g, yy - (up ? 24.f : 23.5f), 2.f);
    g = smax(g, -(p.z + 51), 3);
  }
  if (skin) {
    int a = 0, b = 1;
    for (int i = 0; i < 14; i++) if (sd[i] < sd[a]) a = i;
    b = a == 0 ? 1 : 0;
    for (int i = 0; i < 14; i++) if (i != a && sd[i] < sd[b]) b = i;
    float wa = 1 / (sq(fmaxf(sd[a], 0) + .25f)), wb = 1 / (sq(fmaxf(sd[b], 0) + .25f)), s = wa + wb;
    float m = ss(13, 3, mg);
    skin[0] = a; skin[1] = b; skin[2] = wa / s * m; skin[3] = wb / s * m;
  }
  if (marg) *marg = mg;
  return g;
}

static float tongue(v3 p) {
  float x = p.x, z = p.z + 39, y = p.y + 9.5f;
  float w = 17.5f - 3.5f * ss(8, 28, z), l = 31;
  float r = sqrtf(sq(x / w) + sq(z / l));
  float top = 7.5f * sqrtf(fmaxf(1 - powf(r, 2.6f), 0)) + 3.2f * ss(10, -26, z);
  top -= 1.1f * gauss(x, 1.3f) * ss(27, 12, z) * ss(-30, -10, z);
  top += .35f * sinf(x * .8f + z * .15f) * sinf(z * .33f) * ss(1, .6f, r);
  float f = (y - top) * .8f;
  float side = (r - 1) * 14;
  f = smax(f, side, 4);
  return smax(f, -y - 9, 3);
}

// -------------------------------------------------------------------- meshing
typedef float (*Field)(v3 p, void *u);
typedef struct { const Tooth *t; int ch; } TU;
static float fTooth(v3 p, void *u) { TU *q = u; float o[3]; tooth(q->t, p, o, q->ch > 0); if (q->ch < 3) return o[q->ch];
  return smax(smax(o[0], -(o[1] - .02f), .12f), -.06f - p.y, .06f); } // channel 3: the enamel shell on its own
static float fGum(v3 p, void *u) { return gum(*(int *)u, p, 0, 0); }
static float fTongue(v3 p, void *u) { (void)u; return tongue(p); }
static v3 grad(Field f, void *u, v3 p, float e) {
  return V(f(V(p.x + e, p.y, p.z), u) - f(V(p.x - e, p.y, p.z), u), f(V(p.x, p.y + e, p.z), u) - f(V(p.x, p.y - e, p.z), u), f(V(p.x, p.y, p.z + e), u) - f(V(p.x, p.y, p.z - e), u));
}
typedef struct { int nv, nt; v3 *v, *n; int *t; } Mesh;

static Mesh nets(Field f, void *u, v3 lo, v3 hi, float h, float eps) {
  int nx = (hi.x - lo.x) / h + 2, ny = (hi.y - lo.y) / h + 2, nz = (hi.z - lo.z) / h + 2;
  size_t N = (size_t)nx * ny * nz;
  float *g = malloc(N * 4); int *id = malloc(N * 4);
#define I(i, j, k) (((size_t)(k) * ny + (j)) * nx + (i))
#pragma omp parallel for schedule(dynamic, 2)
  for (int k = 0; k < nz; k++) for (int j = 0; j < ny; j++) for (int i = 0; i < nx; i++) g[I(i, j, k)] = f(V(lo.x + i * h, lo.y + j * h, lo.z + k * h), u);
  Mesh m = {0}; int cv = 1 << 16, ct = 1 << 17;
  m.v = malloc(cv * sizeof(v3)); m.t = malloc(ct * 12);
  for (int k = 0; k < nz - 1; k++) for (int j = 0; j < ny - 1; j++) for (int i = 0; i < nx - 1; i++) {
    float c[8]; int s = 0;
    for (int q = 0; q < 8; q++) { c[q] = g[I(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; s |= (c[q] < 0) << q; }
    id[I(i, j, k)] = -1;
    if (s == 0 || s == 255) continue;
    v3 sum = {0}; int n = 0;
    for (int a = 0; a < 8; a++) for (int b = 0; b < 3; b++) {
      int e = a | 1 << b; if (e == a) continue;
      if ((c[a] < 0) == (c[e] < 0)) continue;
      float t = c[a] / (c[a] - c[e]);
      v3 A = V(a & 1, a >> 1 & 1, a >> 2), B = V(e & 1, e >> 1 & 1, e >> 2);
      sum = add(sum, add(mul(A, 1 - t), mul(B, t))); n++;
    }
    if (m.nv == cv) { cv *= 2; m.v = realloc(m.v, cv * sizeof(v3)); }
    v3 q = mul(sum, 1.f / n);
    m.v[m.nv] = V(lo.x + (i + q.x) * h, lo.y + (j + q.y) * h, lo.z + (k + q.z) * h);
    id[I(i, j, k)] = m.nv++;
  }
  for (int k = 1; k < nz - 1; k++) for (int j = 1; j < ny - 1; j++) for (int i = 1; i < nx - 1; i++) {
    float c = g[I(i, j, k)];
    for (int ax = 0; ax < 3; ax++) {
      float d = g[I(i + (ax == 0), j + (ax == 1), k + (ax == 2))];
      if ((c < 0) == (d < 0)) continue;
      int a, b, e, q;
      if (ax == 0) { a = id[I(i, j - 1, k - 1)]; b = id[I(i, j, k - 1)]; e = id[I(i, j, k)]; q = id[I(i, j - 1, k)]; }
      else if (ax == 1) { a = id[I(i - 1, j, k - 1)]; b = id[I(i - 1, j, k)]; e = id[I(i, j, k)]; q = id[I(i, j, k - 1)]; }
      else { a = id[I(i - 1, j - 1, k)]; b = id[I(i, j - 1, k)]; e = id[I(i, j, k)]; q = id[I(i - 1, j, k)]; }
      if (a < 0 || b < 0 || e < 0 || q < 0) continue;
      if (m.nt + 2 > ct) { ct *= 2; m.t = realloc(m.t, (size_t)ct * 12); }
      int *w = m.t + m.nt * 3;
      if (c < 0) { int z[6] = {a, b, e, a, e, q}; memcpy(w, z, 24); } else { int z[6] = {a, e, b, a, q, e}; memcpy(w, z, 24); }
      m.nt += 2;
    }
  }
  m.n = malloc(m.nv * sizeof(v3));
#pragma omp parallel for schedule(dynamic, 256)
  for (int i = 0; i < m.nv; i++) {
    v3 p = m.v[i];
    for (int it = 0; it < 4; it++) {
      v3 G = mul(grad(f, u, p, eps * .5f), 1 / eps); float L = dot(G, G);
      if (L < .02f) break;
      float d = f(p, u); v3 st = mul(G, -d / fmaxf(L, .25f)); float sl = len(st);
      if (sl > h * .5f) st = mul(st, h * .5f / sl);
      p = add(p, st);
    }
    v3 mv = sub(p, m.v[i]); if (len(mv) < h * 1.2f) m.v[i] = p;
    m.n[i] = norm(grad(f, u, m.v[i], eps));
  }
  free(g); free(id);
  return m;
}

// ------------------------------------------------------------- ambient shading
static v3 DIRS[40]; static int ND = 40;
static void dirs(void) { for (int i = 0; i < ND; i++) { float z = 1 - (i + .5f) / ND, a = i * 2.399963f, r = sqrtf(1 - z * z); DIRS[i] = V(cosf(a) * r, sinf(a) * r, z); } }
static float jawField(int up, v3 p, int withTongue) {
  float d = gum(up, p, 0, 0); float ax = fabsf(p.x);
  if (d < 0) return d;
  for (int s = 0; s < (ax < 9 ? 2 : 1); s++) for (int i = 0; i < 7; i++) {
    v3 q = toLocal(&P[up][i], V(s ? -ax : ax, p.y, p.z));
    if (fabsf(q.x) > 7 || fabsf(q.z) > 7.5f || q.y > 9 + 2) continue;
    float o[3]; tooth(P[up][i].t, q, o, 0); if (o[0] < d) d = o[0];
    if (s && i == 0) break;
  }
  if (withTongue && !up) d = fminf(d, tongue(p));
  return d;
}
static float ao(int up, v3 p, v3 n, float reach) {
  v3 t = fabsf(n.y) < .9f ? norm(cross(n, V(0, 1, 0))) : V(1, 0, 0), b = cross(n, t);
  float a = 0, W = 0;
  for (int i = 0; i < ND; i++) {
    v3 d = add(add(mul(t, DIRS[i].x), mul(b, DIRS[i].y)), mul(n, DIRS[i].z));
    float w = DIRS[i].z * .8f + .2f, vis = 1;
    for (int s = 1; s <= 7; s++) {
      float r = reach * powf(s / 7.f, 1.8f) + .12f;
      v3 o = add(p, mul(n, .1f));
      if (jawField(up, add(o, mul(d, r)), 0) < 0) { // close in on the hit so the shading has no steps
        float a0 = s > 1 ? reach * powf((s - 1) / 7.f, 1.8f) + .12f : 0, b0 = r;
        for (int q = 0; q < 4; q++) { float c = (a0 + b0) / 2; if (jawField(up, add(o, mul(d, c)), 0) < 0) b0 = c; else a0 = c; }
        vis = fminf(b0 / reach, 1); break; }
    }
    a += vis * w; W += w;
  }
  return a / W;
}
static float thick(Field f, void *u, v3 p, v3 n) {
  for (float r = .15f; r < 8; r += .2f) if (f(sub(p, mul(n, r)), u) > 0) return r / 8;
  return 1;
}

static const char *DIR;
static FILE *IDX;
// per vertex: position 3, normal 3, ao, aux, skin index 2, skin weight 2
static void save(const char *name, Mesh m, float *ex, int target, float err) {
  char fn[512]; snprintf(fn, 512, "%s/%s.bin", DIR, name);
  FILE *f = fopen(fn, "wb"); int h[2] = {m.nv, m.nt}; fwrite(h, 4, 2, f);
  for (int i = 0; i < m.nv; i++) { fwrite(&m.v[i], 4, 3, f); fwrite(&m.n[i], 4, 3, f); fwrite(ex + i * 6, 4, 6, f); }
  fwrite(m.t, 12, m.nt, f); fclose(f);
  fprintf(IDX, "{\"name\":\"%s\",\"target\":%d,\"err\":%g}\n", name, target, err);
  fprintf(stderr, "%-10s %7d verts %7d tris\n", name, m.nv, m.nt);
}

int main(int argc, char **argv) {
  DIR = argc > 1 ? argv[1] : "out"; const char *only = argc > 2 ? argv[2] : "";
  char fn[512]; snprintf(fn, 512, "%s/index.jsonl", DIR); IDX = fopen(fn, "w");
  dirs(); place(1); place(0);
  snprintf(fn, 512, "%s/places.json", DIR); FILE *J = fopen(fn, "w"); fprintf(J, "[");
  for (int k = 0; k < 16; k++) {
    Placed *p = &P[k < 8][k & 7];
    fprintf(J, "%s{\"name\":\"%s\",\"H\":%g,\"R\":%g,\"W\":%g,\"D\":%g,\"m\":[%g,%g,%g,0,%g,%g,%g,0,%g,%g,%g,0,%g,%g,%g,1]}", k ? "," : "", p->t->name, p->t->H, p->t->R, p->t->W, p->t->D,
      p->X.x, p->X.y, p->X.z, p->Y.x, p->Y.y, p->Y.z, p->Z.x, p->Z.y, p->Z.z, p->O.x, p->O.y, p->O.z);
  }
  fprintf(J, "]"); fclose(J);

  for (int k = 0; k < 16; k++) {
    if (*only && !strstr(only, "teeth") && !strstr(only, T[k].name)) continue;
    const Tooth *t = &T[k]; int up = t->upper; Placed *pl = &P[up][k & 7];
    v3 lo = V(-t->W / 2 - 2.5f, -t->R - 1.5f, -t->D / 2 - 2.5f), hi = V(t->W / 2 + 2.5f, t->H + 1.f, t->D / 2 + 2.5f);
    TU u = {t, 0};
    Mesh m = nets(fTooth, &u, lo, hi, .2f, .09f);
    float *ex = calloc(m.nv, 24);
#pragma omp parallel for schedule(dynamic, 64)
    for (int i = 0; i < m.nv; i++) {
      v3 p = m.v[i], n = m.n[i];
      v3 wp = add(pl->O, add(add(mul(pl->X, p.x), mul(pl->Y, p.y)), mul(pl->Z, p.z)));
      v3 wn = add(add(mul(pl->X, n.x), mul(pl->Y, n.y)), mul(pl->Z, n.z));
      ex[i * 6] = (k & 7) == 7 || p.y < -2.5f ? .8f : ao(up, wp, wn, 7);
      ex[i * 6 + 1] = thick(fTooth, &u, p, n);
    }
    save(t->name, m, ex, t->kind == MOL ? 8200 : 6000, .006f);
    char nm[16];
    for (int ch = 1; ch < 3; ch++) {
      u.ch = ch; Mesh q = nets(fTooth, &u, lo, hi, .26f, .1f); float *e2 = calloc(q.nv, 24);
      snprintf(nm, 16, "%s%c", t->name, ch == 1 ? 'c' : 'p'); save(nm, q, e2, ch == 1 ? 1500 : 900, .05f);
    }
  }
  if (!*only || strstr(only, "hero")) { // the lower first molar that gets cut open
    const Tooth *t = &T[13]; v3 lo = V(-8, -15.5f, -7.5f), hi = V(8, 9, 7.5f);
    const char *nm[4] = {"", "Hcore", "Hpulp", "Henamel"}; int tg[4] = {0, 14000, 6000, 26000};
    for (int ch = 1; ch < 4; ch++) {
      TU u = {t, ch}; Mesh m = nets(fTooth, &u, lo, hi, ch == 3 ? .11f : .14f, .05f); float *ex = calloc(m.nv, 24);
#pragma omp parallel for schedule(dynamic, 64)
      for (int i = 0; i < m.nv; i++) { // self shading only
        v3 p = m.v[i], n = m.n[i], tt = fabsf(n.y) < .9f ? norm(cross(n, V(0, 1, 0))) : V(1, 0, 0), b = cross(n, tt); float a = 0;
        for (int d = 0; d < ND; d++) { v3 w = add(add(mul(tt, DIRS[d].x), mul(b, DIRS[d].y)), mul(n, DIRS[d].z)); float vis = 1;
          for (float r = .3f; r < 5; r *= 1.7f) if (fTooth(add(p, mul(w, r)), &u) < 0) { vis = .1f * r; break; } a += vis; }
        ex[i * 6] = a / ND; ex[i * 6 + 1] = thick(fTooth, &u, p, n);
      }
      save(nm[ch], m, ex, tg[ch], .004f);
    }
    int nx = 62, ny = 112, nz = 60; float h = .22f; v3 o = V(-6.82f, -14.4f, -6.6f);
    snprintf(fn, 512, "%s/volume.raw", DIR); FILE *f = fopen(fn, "wb");
    for (int ch = 0; ch < 3; ch++) for (int k = 0; k < nz; k++) for (int j = 0; j < ny; j++) for (int i = 0; i < nx; i++) {
      float d[3]; tooth(t, V(o.x + i * h, o.y + j * h, o.z + k * h), d, 1);
      unsigned short c = cl((d[ch] / 3.2f * .5f + .5f) * 4095 + .5f, 0, 4095); fwrite(&c, 2, 1, f);
    }
    fclose(f);
    snprintf(fn, 512, "%s/volume.json", DIR); f = fopen(fn, "w");
    fprintf(f, "{\"dim\":[%d,%d,%d],\"h\":%g,\"o\":[%g,%g,%g],\"range\":3.2}", nx, ny, nz, h, o.x, o.y, o.z); fclose(f);
  }
  for (HERO = 0; HERO < 2; HERO++) for (int up = 0; up < 2; up++) {
    char nm[16]; snprintf(nm, 16, "%s%c", HERO ? "hero" : "gum", up ? 'U' : 'L');
    if (*only && !strstr(only, nm)) continue;
    v3 lo = V(-41, up ? 1 : -27, -60), hi = V(41, up ? 27 : 0, 6);
    if (HERO) { lo = V(-98, up ? 1 : -62, -60); hi = V(98, up ? 62 : 0, 20); }
    int u = up; Mesh m = nets(fGum, &u, lo, hi, HERO ? .5f : .36f, .12f); float *ex = calloc(m.nv, 24);
#pragma omp parallel for schedule(dynamic, 64)
    for (int i = 0; i < m.nv; i++) {
      float sk[4], mg; gum(up, m.v[i], sk, &mg);
      ex[i * 6] = ao(up, m.v[i], m.n[i], HERO ? 11 : 8); ex[i * 6 + 1] = fminf(mg / 16, 1);
      memcpy(ex + i * 6 + 2, sk, 16);
    }
    save(nm, m, ex, HERO ? 44000 : (up ? 52000 : 42000), .006f);
  }
  HERO = 0;
  if (!*only || strstr(only, "tongue")) {
    Mesh m = nets(fTongue, 0, V(-20, -20, -72), V(20, 4, -4), .4f, .15f); float *ex = calloc(m.nv, 24);
#pragma omp parallel for schedule(dynamic, 64)
    for (int i = 0; i < m.nv; i++) ex[i * 6] = ao(0, m.v[i], m.n[i], 9);
    save("tongue", m, ex, 9000, .01f);
  }
  fclose(IDX);
  return 0;
}
