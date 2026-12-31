/* ============================================================================
   Lower Thirds Engine: sending a screen as NDI video, and taking NDI video in
   ----------------------------------------------------------------------------
   A thin join between Node and the NDI runtime, which people install themselves (it isn't ours to
   ship). It is looked up when it is needed; without it load() says so and nothing else happens.
   Only what is used of it is declared here, as NDI's public headers describe it.
   Node-API only, so one build fits every version of Electron.
   NDI(R) is a registered trademark of Vizrt NDI AB.
   ========================================================================== */
#include <math.h>
#include <node_api.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#ifdef _WIN32
#include <windows.h>
#define SYM(h, n) ((void*)GetProcAddress((HMODULE)(h), n))
#else
#include <dlfcn.h>
#include <pthread.h>
#include <pthread/qos.h>
#include <sys/resource.h>
#include <Accelerate/Accelerate.h>
#define SYM(h, n) dlsym(h, n)
#endif

typedef void* inst;
typedef struct { const char* name; const char* groups; bool clock_video, clock_audio; } send_t;
typedef struct { int xres, yres; uint32_t fourcc; int rate_n, rate_d; float aspect; int format; int64_t timecode; uint8_t* data; int stride; const char* meta; int64_t stamp; } video_t;
typedef struct { int rate, channels, samples; int64_t timecode; int level; int16_t* data; } audio_t;
typedef struct { bool program, preview; } tally_t;
typedef struct { const char* name; const char* url; } source_t;
typedef struct { bool local; const char* groups; const char* ips; } find_t;
typedef struct { source_t from; int color, width; bool fields; const char* name; } recv_t;
typedef struct { int rate, channels, samples; int64_t timecode; float* data; int stride; const char* meta; int64_t stamp; } sound_t;
#define CC(a, b, c, d) ((uint32_t)(a) | ((uint32_t)(b) << 8) | ((uint32_t)(c) << 16) | ((uint32_t)(d) << 24))

static struct {
  void* lib; bool up;
  bool (*initialize)(void); const char* (*version)(void); inst (*create)(const send_t*); void (*destroy)(inst);
  void (*video)(inst, const video_t*); void (*later)(inst, const video_t*); void (*audio)(inst, const audio_t*); int (*seen)(inst, uint32_t); bool (*tally)(inst, tally_t*, uint32_t);
  inst (*find)(const find_t*); void (*unfind)(inst); const source_t* (*list)(inst, uint32_t*); inst finder;
  inst (*join)(const recv_t*); void (*leave)(inst); int (*take)(inst, video_t*, sound_t*, void*, uint32_t); void (*freev)(inst, const video_t*); void (*freea)(inst, const sound_t*); bool (*onair)(inst, const tally_t*);
} N;

typedef struct { inst p; uint8_t* buf[2]; size_t size; int at; } out_t;      // (two: NDI still reads the one before)
typedef struct { inst p; } in_t;

static napi_value fail(napi_env e, const char* s) { napi_throw_error(e, NULL, s); return NULL; }
static napi_value num(napi_env e, double d) { napi_value v; napi_create_double(e, d, &v); return v; }
static char* text(napi_env e, napi_value v) { size_t n = 0; if (napi_get_value_string_utf8(e, v, NULL, 0, &n) != napi_ok) return NULL; char* s = malloc(n + 1); if (s) napi_get_value_string_utf8(e, v, s, n + 1, &n); return s; }
static int whole(napi_env e, napi_value v) { int32_t n = 0; napi_get_value_int32(e, v, &n); return n; }

// load(path) -> "NDI SDK ... version" ; "" when that isn't the NDI runtime, or this computer can't run it
static napi_value load(napi_env e, napi_callback_info i) {
  size_t c = 1; napi_value a[1], r; napi_get_cb_info(e, i, &c, a, NULL, NULL);
  if (!N.up) {
    char* p = c ? text(e, a[0]) : NULL; if (!p) return fail(e, "load(path)");
#ifdef _WIN32
    int n = MultiByteToWideChar(CP_UTF8, 0, p, -1, NULL, 0); wchar_t* w = malloc(sizeof(wchar_t) * (n + 1)); if (w) MultiByteToWideChar(CP_UTF8, 0, p, -1, w, n);
    N.lib = w ? (void*)LoadLibraryExW(w, NULL, LOAD_WITH_ALTERED_SEARCH_PATH) : NULL; free(w);
#else
    N.lib = dlopen(p, RTLD_LOCAL | RTLD_LAZY);
#endif
    free(p);
    if (N.lib) {
      *(void**)&N.initialize = SYM(N.lib, "NDIlib_initialize"); *(void**)&N.version = SYM(N.lib, "NDIlib_version");
      *(void**)&N.create = SYM(N.lib, "NDIlib_send_create"); *(void**)&N.destroy = SYM(N.lib, "NDIlib_send_destroy");
      *(void**)&N.video = SYM(N.lib, "NDIlib_send_send_video_v2"); *(void**)&N.later = SYM(N.lib, "NDIlib_send_send_video_async_v2"); *(void**)&N.audio = SYM(N.lib, "NDIlib_util_send_send_audio_interleaved_16s");
      *(void**)&N.seen = SYM(N.lib, "NDIlib_send_get_no_connections"); *(void**)&N.tally = SYM(N.lib, "NDIlib_send_get_tally");
      *(void**)&N.find = SYM(N.lib, "NDIlib_find_create_v2"); *(void**)&N.unfind = SYM(N.lib, "NDIlib_find_destroy"); *(void**)&N.list = SYM(N.lib, "NDIlib_find_get_current_sources");
      *(void**)&N.join = SYM(N.lib, "NDIlib_recv_create_v3"); *(void**)&N.leave = SYM(N.lib, "NDIlib_recv_destroy"); *(void**)&N.take = SYM(N.lib, "NDIlib_recv_capture_v2");
      *(void**)&N.freev = SYM(N.lib, "NDIlib_recv_free_video_v2"); *(void**)&N.freea = SYM(N.lib, "NDIlib_recv_free_audio_v2"); *(void**)&N.onair = SYM(N.lib, "NDIlib_recv_set_tally");
      N.up = N.initialize && N.create && N.destroy && N.video && N.audio && N.seen && N.initialize();
    }
  }
  const char* v = N.up ? (N.version && N.version() ? N.version() : "NDI") : ""; napi_create_string_utf8(e, v, NAPI_AUTO_LENGTH, &r); return r;
}

static void empty(out_t* o) { free(o->buf[0]); free(o->buf[1]); o->buf[0] = o->buf[1] = NULL; o->size = 0; }
static void drop(out_t* o) { if (o->p) { if (N.later) N.later(o->p, NULL); N.destroy(o->p); o->p = NULL; } empty(o); }      // (later(NULL): waits until NDI has let go of the last picture)
static void gone(napi_env e, void* d, void* h) { (void)e; (void)h; drop((out_t*)d); free(d); }
static out_t* of(napi_env e, napi_value v) { void* p = NULL; if (napi_get_value_external(e, v, &p) != napi_ok || !p || !((out_t*)p)->p) { fail(e, "This NDI output is closed."); return NULL; } return (out_t*)p; }

// open(name) -> an output that others on the network can see
static napi_value open_(napi_env e, napi_callback_info i) {
  size_t c = 1; napi_value a[1], r; napi_get_cb_info(e, i, &c, a, NULL, NULL); if (!N.up) return fail(e, "NDI isn't there.");
  char* n = c ? text(e, a[0]) : NULL; if (!n) return fail(e, "open(name)"); send_t s = { n, NULL, false, false }; inst p = N.create(&s); free(n);
  if (!p) return fail(e, "NDI didn't open the output. Is the name used already?"); out_t* o = calloc(1, sizeof(out_t)); if (!o) { N.destroy(p); return fail(e, "no memory"); } o->p = p;
  if (napi_create_external(e, o, gone, NULL, &r) != napi_ok) { drop(o); free(o); return fail(e, "no memory"); } return r;
}

/* NDI wants the colours as they are, beside the see-through; a window's have it multiplied in. This is done for every picture, sixty times a
   second, and used to be half of what one cost: on a Mac its own library does it, elsewhere what is wholly see-through or solid (nearly all of
   a screen with words) goes sixteen bytes at a time, and the rest by a table instead of a division. The outcome is the same, to the last bit. */
static void plain(const uint8_t* s, uint8_t* q, int w, int h) {
#ifdef __APPLE__
  vImage_Buffer a = { (void*)s, h, w, (size_t)w * 4 }, b = { q, h, w, (size_t)w * 4 }; if (vImageUnpremultiplyData_BGRA8888(&a, &b, kvImageNoFlags) == kvImageNoError) return;
#endif
  static uint32_t T[256]; static bool up; if (!up) { for (uint32_t x = 1; x < 256; x++) T[x] = ((255u << 23) + x - 1) / x; up = true; } const size_t n = (size_t)w * h * 4; const uint64_t A = 0xff000000ff000000ull;
  for (size_t k = 0, m; k < n; k = m) { m = k + 16 > n ? n : k + 16; if (m - k == 16) { uint64_t x[2]; memcpy(x, s + k, 16); if (!(x[0] | x[1]) || (x[0] & x[1] & A) == A) { memcpy(q + k, x, 16); continue; } }
    for (size_t p = k; p < m; p += 4) { const uint32_t x = s[p + 3]; for (int j = 0; j < 3; j++) { const uint32_t c = s[p + j]; q[p + j] = x ? (uint8_t)(((c < x ? c : x) * T[x] + (1u << 22)) >> 23) : 0; } q[p + 3] = (uint8_t)x; } }
}

/* video(out, pixels BGRA with the see-through multiplied in, w, h, pictures a second, see-through?)
   NDI packs the picture up on a thread of its own (later): waiting for that took most of the time there is for one. It reads ours until the
   next is given, so there are two places, by turns. */
static napi_value video(napi_env e, napi_callback_info i) {
  size_t c = 6; napi_value a[6]; napi_get_cb_info(e, i, &c, a, NULL, NULL); if (c < 6) return fail(e, "video(out, pixels, w, h, fps, clear)"); out_t* o = of(e, a[0]); if (!o) return NULL;
  uint8_t* d; size_t n, off; napi_typedarray_type t; napi_value ab; if (napi_get_typedarray_info(e, a[1], &t, &n, (void**)&d, &ab, &off) != napi_ok) return fail(e, "pixels");
  int w = whole(e, a[2]), h = whole(e, a[3]), fps = whole(e, a[4]); bool clear = false; napi_get_value_bool(e, a[5], &clear); if (w < 2 || h < 2 || w > 8192 || h > 8192 || fps < 1 || n < (size_t)w * h * 4) return fail(e, "The picture's size doesn't match.");
  size_t need = (size_t)w * h * 4; if (o->size != need) { if (N.later && o->size) N.later(o->p, NULL); empty(o); o->buf[0] = malloc(need); o->buf[1] = malloc(need); if (!o->buf[0] || !o->buf[1]) { empty(o); return fail(e, "no memory"); } o->size = need; }
  uint8_t* q = o->buf[o->at ^= 1]; if (clear) plain(d, q, w, h); else memcpy(q, d, need);
  video_t f = { w, h, clear ? CC('B', 'G', 'R', 'A') : CC('B', 'G', 'R', 'X'), fps * 1000, 1000, (float)w / (float)h, 1, INT64_MAX, q, w * 4, NULL, 0 }; (N.later ? N.later : N.video)(o->p, &f); return NULL;
}

// audio(out, 16-bit samples, two channels side by side, how many a second)
// 0: full scale stays full scale (1.0), as OBS and vMix send it. NDI's header asks for that when sending; 20 would arrive ten times too loud
static napi_value audio(napi_env e, napi_callback_info i) {
  size_t c = 3; napi_value a[3]; napi_get_cb_info(e, i, &c, a, NULL, NULL); if (c < 3) return fail(e, "audio(out, samples, rate)"); out_t* o = of(e, a[0]); if (!o) return NULL;
  int16_t* d; size_t n, off; napi_typedarray_type t; napi_value ab; if (napi_get_typedarray_info(e, a[1], &t, &n, (void**)&d, &ab, &off) != napi_ok || t != napi_int16_array) return fail(e, "samples"); if (n < 2) return NULL;
  audio_t f = { whole(e, a[2]), 2, (int)(n / 2), INT64_MAX, 0, d }; N.audio(o->p, &f); return NULL;
}

// state(out) -> [how many look at it, 1 when one of them has it on air]
static napi_value state(napi_env e, napi_callback_info i) {
  size_t c = 1; napi_value a[1], r; napi_get_cb_info(e, i, &c, a, NULL, NULL); out_t* o = c ? of(e, a[0]) : NULL; if (!o) return NULL; tally_t t = { false, false }; if (N.tally) N.tally(o->p, &t, 0);
  napi_create_array_with_length(e, 2, &r); napi_set_element(e, r, 0, num(e, N.seen(o->p, 0))); napi_set_element(e, r, 1, num(e, t.program ? 1 : 0)); return r;
}
static napi_value close_(napi_env e, napi_callback_info i) { size_t c = 1; napi_value a[1]; void* p = NULL; napi_get_cb_info(e, i, &c, a, NULL, NULL); if (c && napi_get_value_external(e, a[0], &p) == napi_ok && p) drop((out_t*)p); return NULL; }

/* ---- taking one in ---- */
// sources(on) -> the names of what is sent on this network. It goes on listening until sources(false)
static napi_value sources(napi_env e, napi_callback_info i) {
  size_t c = 1; napi_value a[1], r; bool on = false; napi_get_cb_info(e, i, &c, a, NULL, NULL); if (c) napi_get_value_bool(e, a[0], &on); napi_create_array(e, &r); if (!N.up || !N.find || !N.list || !N.unfind) return r;
  if (!on) { if (N.finder) { N.unfind(N.finder); N.finder = NULL; } return r; }
  if (!N.finder) { find_t f = { true, NULL, NULL }; N.finder = N.find(&f); } if (!N.finder) return r;
  uint32_t n = 0, k = 0; const source_t* l = N.list(N.finder, &n); for (uint32_t j = 0; l && j < n && j < 500; j++) { napi_value v; if (l[j].name && napi_create_string_utf8(e, l[j].name, NAPI_AUTO_LENGTH, &v) == napi_ok) napi_set_element(e, r, k++, v); } return r;
}
static void left(napi_env e, void* d, void* h) { (void)e; (void)h; in_t* o = d; if (o->p) N.leave(o->p); free(o); }
static in_t* from(napi_env e, napi_value v) { void* p = NULL; if (napi_get_value_external(e, v, &p) != napi_ok || !p || !((in_t*)p)->p) { fail(e, "This NDI input is closed."); return NULL; } return (in_t*)p; }

// join(the name of what is sent, what we call ourselves) -> an input. It needn't be there yet: it comes when it is
static napi_value join(napi_env e, napi_callback_info i) {
  size_t c = 2; napi_value a[2], r; napi_get_cb_info(e, i, &c, a, NULL, NULL); if (!N.up || !N.join || !N.take || !N.freev || !N.freea || !N.leave) return fail(e, "NDI isn't there.");
  char* n = c ? text(e, a[0]) : NULL; char* me = c > 1 ? text(e, a[1]) : NULL; if (!n) { free(me); return fail(e, "join(name)"); }
  recv_t s = { { n, NULL }, 1 /* UYVY, or BGRA when it can be seen through */, 100 /* the whole picture */, false, me }; inst p = N.join(&s); free(n); free(me); if (!p) return fail(e, "NDI didn't open the input.");
  in_t* o = calloc(1, sizeof(in_t)); if (!o) { N.leave(p); return fail(e, "no memory"); } o->p = p; if (napi_create_external(e, o, left, NULL, &r) != napi_ok) { N.leave(p); free(o); return fail(e, "no memory"); } return r;
}

/* A picture as a JPEG wants it: brightness, then the two colours at half size, 0 to 255, by the old TV's measure (BT.601).
   HD video comes by the newer one (BT.709), 16 to 235. One wider than 2600 is halved, as no screen here shows more of it. */
static uint8_t cut(int v) { return v < 0 ? 0 : v > 255 ? 255 : (uint8_t)v; }
static const uint8_t* line(const video_t* v, int y, uint8_t* t) {      // one line as U Y V Y, whatever it came as
  bool uy = v->fourcc == CC('U', 'Y', 'V', 'Y'), clear = v->fourcc == CC('B', 'G', 'R', 'A'); const uint8_t* q = v->data + (ptrdiff_t)y * (v->stride ? v->stride : v->xres * (uy ? 2 : 4)); if (uy) return q;
  for (int x = 0; x + 1 < v->xres; x += 2) { int c[2][3]; for (int k = 0; k < 2; k++) { const uint8_t* p = q + (x + k) * 4; unsigned z = clear ? p[3] : 255; for (int j = 0; j < 3; j++) c[k][j] = z == 255 ? p[j] : (int)((p[j] * z + 127) / 255); }      // what can be seen through stands on black
    int b = c[0][0] + c[1][0], g = c[0][1] + c[1][1], r = c[0][2] + c[1][2]; for (int k = 0; k < 2; k++) t[x * 2 + 1 + k * 2] = (uint8_t)((c[k][2] * 77 + c[k][1] * 150 + c[k][0] * 29 + 128) >> 8);
    t[x * 2] = cut(128 + ((b * 128 - r * 43 - g * 85) >> 9)); t[x * 2 + 2] = cut(128 + ((r * 128 - g * 107 - b * 21) >> 9)); } return t;
}
static void planes(const video_t* v, uint8_t* d, int w, int h, bool half, uint8_t* t) {
  bool uy = v->fourcc == CC('U', 'Y', 'V', 'Y'), hd = v->yres >= 720; size_t n = (size_t)v->xres * 2 + 8; uint8_t* U = d + (size_t)w * h; uint8_t* V = U + (size_t)(w / 2) * (h / 2);
  const int cy = uy ? 19077 : 16384, oy = uy ? 16 : 0, yu = uy && hd ? 1895 : 0, yv = uy && hd ? 3657 : 0, uu = !uy ? 16384 : hd ? 18462 : 18651, uv = uy && hd ? -2064 : 0, vv = !uy ? 16384 : hd ? 18342 : 18651, vu = uy && hd ? -1351 : 0;
  const uint8_t* l[2]; for (int y = 0; y < h; y += 2) {
    for (int k = 0; k < 2; k++) { if (!half) { l[k] = line(v, y + k, t + n * k); continue; }
      const uint8_t* a = line(v, (y + k) * 2, t + n * 2); const uint8_t* b = line(v, (y + k) * 2 + 1, t + n * 3); uint8_t* o = t + n * k; l[k] = o;
      for (int x = 0; x < w / 2; x++) { const uint8_t* p = a + x * 8; const uint8_t* q = b + x * 8; o[x * 4] = (uint8_t)((p[0] + p[4] + q[0] + q[4] + 2) >> 2); o[x * 4 + 2] = (uint8_t)((p[2] + p[6] + q[2] + q[6] + 2) >> 2); o[x * 4 + 1] = (uint8_t)((p[1] + p[3] + q[1] + q[3] + 2) >> 2); o[x * 4 + 3] = (uint8_t)((p[5] + p[7] + q[5] + q[7] + 2) >> 2); } }
    for (int k = 0; k < 2; k++) { const uint8_t* restrict q = l[k]; uint8_t* restrict o = d + (size_t)(y + k) * w; for (int x = 0; x < w / 2; x++) { int c = (q[x * 4] - 128) * yu + (q[x * 4 + 2] - 128) * yv + 8192; o[x * 2] = cut(((q[x * 4 + 1] - oy) * cy + c) >> 14); o[x * 2 + 1] = cut(((q[x * 4 + 3] - oy) * cy + c) >> 14); } }
    const uint8_t* restrict p = l[0]; const uint8_t* restrict q = l[1]; uint8_t* restrict a = U + (size_t)(y / 2) * (w / 2); uint8_t* restrict b = V + (size_t)(y / 2) * (w / 2);
    for (int x = 0; x < w / 2; x++) { int u = p[x * 4] + q[x * 4] - 256, z = p[x * 4 + 2] + q[x * 4 + 2] - 256; a[x] = cut(128 + ((u * uu + z * uv + 16384) >> 15)); b[x] = cut(128 + ((z * vv + u * vu + 16384) >> 15)); } }
}

// take(in, ms to wait, room for a picture) -> null; [1, w, h, pictures a second]; [2, 16-bit samples of two channels, how many a second]; [3, how much room it needs]
static napi_value take(napi_env e, napi_callback_info i) {
  size_t c = 3; napi_value a[3], r; napi_get_cb_info(e, i, &c, a, NULL, NULL); napi_get_null(e, &r); if (c < 3) return fail(e, "take(in, ms, room)"); in_t* o = from(e, a[0]); if (!o) return NULL;
  uint8_t* d; size_t n, off; napi_typedarray_type t; napi_value ab; if (napi_get_typedarray_info(e, a[2], &t, &n, (void**)&d, &ab, &off) != napi_ok) return fail(e, "room");
  video_t v; sound_t s; memset(&v, 0, sizeof v); memset(&s, 0, sizeof s); int k = N.take(o->p, &v, &s, NULL, (uint32_t)whole(e, a[1]));
  if (k == 1) {
    bool ok = v.fourcc == CC('U', 'Y', 'V', 'Y') || v.fourcc == CC('B', 'G', 'R', 'A') || v.fourcc == CC('B', 'G', 'R', 'X'), half = v.xres > 2600; int w = (half ? v.xres / 2 : v.xres) & ~1, h = (half ? v.yres / 2 : v.yres) & ~1; size_t need = (size_t)w * h * 3 / 2;
    if (ok && v.data && w > 1 && h > 1 && v.xres <= 8192 && v.yres <= 8192) {
      uint8_t* tmp = n < need ? NULL : malloc(((size_t)v.xres * 2 + 8) * 4);
      if (n < need) { napi_create_array_with_length(e, 2, &r); napi_set_element(e, r, 0, num(e, 3)); napi_set_element(e, r, 1, num(e, (double)need)); }
      else if (tmp) { planes(&v, d, w, h, half, tmp); napi_create_array_with_length(e, 4, &r); napi_set_element(e, r, 0, num(e, 1)); napi_set_element(e, r, 1, num(e, w)); napi_set_element(e, r, 2, num(e, h)); napi_set_element(e, r, 3, num(e, v.rate_d > 0 ? (double)v.rate_n / v.rate_d : 30)); }
      free(tmp); }
    N.freev(o->p, &v);
  } else if (k == 2) {
    if (s.data && s.samples > 0 && s.samples <= 1 << 20 && s.channels > 0 && s.rate > 0) { int16_t* w; napi_value b, f; if (napi_create_arraybuffer(e, (size_t)s.samples * 4, (void**)&w, &b) == napi_ok) {
        const float* p = s.data; const float* q = s.channels > 1 ? (const float*)((const uint8_t*)s.data + s.stride) : p;      // 1.0 is full scale, as OBS and vMix take it; what is louder is rounded off, not cut
        for (int j = 0; j < s.samples; j++) for (int m = 0; m < 2; m++) { float x = (m ? q : p)[j], z = fabsf(x); if (z > .9f) x = copysignf(.9f + .1f * tanhf((z - .9f) * 10), x); w[j * 2 + m] = (int16_t)(x * 32767); }
        napi_create_typedarray(e, napi_int16_array, (size_t)s.samples * 2, b, 0, &f); napi_create_array_with_length(e, 3, &r); napi_set_element(e, r, 0, num(e, 2)); napi_set_element(e, r, 1, f); napi_set_element(e, r, 2, num(e, s.rate)); } }
    N.freea(o->p, &s);
  } return r;
}
// onair(in, yes): a camera's red light
static napi_value onair(napi_env e, napi_callback_info i) { size_t c = 2; napi_value a[2]; napi_get_cb_info(e, i, &c, a, NULL, NULL); in_t* o = c > 1 ? from(e, a[0]) : NULL; if (!o) return NULL; tally_t t = { false, false }; napi_get_value_bool(e, a[1], &t.program); if (N.onair) N.onair(o->p, &t); return NULL; }
static napi_value leave(napi_env e, napi_callback_info i) { size_t c = 1; napi_value a[1]; void* p = NULL; napi_get_cb_info(e, i, &c, a, NULL, NULL); if (c && napi_get_value_external(e, a[0], &p) == napi_ok && p) { in_t* o = p; if (o->p) { N.leave(o->p); o->p = NULL; } } return NULL; }

/* first(): the thread that asks goes before the ones that only draw. first(pid): a program this app started (ffmpeg) goes level with
   the windows, not behind them. -> true when the computer agreed.
   For the recorder (cast.js): it has little to do, but it has to have its turn on time. On a busy Mac it stood in line behind
   every window, and a picture that takes 2 ms to hand over took 30, and ffmpeg was put aside for 80 ms in the middle of one. Nothing to do with NDI: it lives here as this is the app's own part. */
static napi_value first(napi_env e, napi_callback_info i) {
  bool ok; napi_value v, a[1]; size_t c = 1; int32_t pid = 0; napi_get_cb_info(e, i, &c, a, NULL, NULL);
  if (c && napi_get_value_int32(e, a[0], &pid) == napi_ok && pid > 1) {
#ifdef _WIN32
    HANDLE p = OpenProcess(PROCESS_SET_INFORMATION, FALSE, (DWORD)pid); ok = p && SetPriorityClass(p, ABOVE_NORMAL_PRIORITY_CLASS) != 0; if (p) CloseHandle(p);
#else
    ok = setpriority(6 /* PRIO_DARWIN_ROLE */, (id_t)pid, 1 /* ..._UI_FOCAL: as a program in front */) == 0;
#endif
    napi_get_boolean(e, ok, &v); return v;
  }
  if (c && pid) { napi_get_boolean(e, false, &v); return v; }
#ifdef _WIN32
  ok = SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_HIGHEST) != 0;
#else
  ok = pthread_set_qos_class_self_np(QOS_CLASS_USER_INTERACTIVE, 0) == 0;
#endif
  napi_get_boolean(e, ok, &v); return v;
}

/* nv12(from, to, w, h): a picture from the screen (BGRA) in the colours a video has (BT.709, video range; the brightness first, then
   the colour of every two by two), which is also less than half as much to hand over. -> true when it was done. The recorder does it
   once for the file and the stream together; ffmpeg did it for each, and that was most of what it had to do. Only a Mac has it. */
#ifdef __APPLE__
static napi_value nv12(napi_env e, napi_callback_info i) {
  size_t c = 4, na = 0, nb = 0; napi_value a[4], v; uint8_t *from = NULL, *to = NULL; int32_t w = 0, h = 0; bool ok = false; static vImage_ARGBToYpCbCr how; static dispatch_once_t once; static bool can;
  dispatch_once(&once, ^{ const vImage_YpCbCrPixelRange r = { 16, 128, 235, 240, 235, 16, 240, 16 }; can = vImageConvert_ARGBToYpCbCr_GenerateConversion(kvImage_ARGBToYpCbCrMatrix_ITU_R_709_2, &r, &how, kvImageARGB8888, kvImage420Yp8_CbCr8, kvImageNoFlags) == kvImageNoError; });
  napi_get_cb_info(e, i, &c, a, NULL, NULL);
  if (can && c == 4 && napi_get_buffer_info(e, a[0], (void**)&from, &na) == napi_ok && napi_get_buffer_info(e, a[1], (void**)&to, &nb) == napi_ok && napi_get_value_int32(e, a[2], &w) == napi_ok && napi_get_value_int32(e, a[3], &h) == napi_ok
      && w > 0 && h > 0 && w <= 16384 && h <= 16384 && !(w & 1) && !(h & 1) && na >= (size_t)w * h * 4 && nb >= (size_t)w * h * 3 / 2) {
    const vImage_Buffer s = { from, h, w, (size_t)w * 4 }, y = { to, h, w, w }, uv = { to + (size_t)w * h, h / 2, w / 2, w }; const uint8_t order[4] = { 3, 2, 1, 0 };
    ok = vImageConvert_ARGB8888To420Yp8_CbCr8(&s, &y, &uv, &how, order, kvImageDoNotTile) == kvImageNoError;
  }
  napi_get_boolean(e, ok, &v); return v;
}
#endif

NAPI_MODULE_INIT(/* napi_env env, napi_value exports */) {
  const napi_property_descriptor d[] = { { "load", 0, load, 0, 0, 0, napi_enumerable, 0 }, { "open", 0, open_, 0, 0, 0, napi_enumerable, 0 }, { "video", 0, video, 0, 0, 0, napi_enumerable, 0 }, { "audio", 0, audio, 0, 0, 0, napi_enumerable, 0 }, { "state", 0, state, 0, 0, 0, napi_enumerable, 0 }, { "close", 0, close_, 0, 0, 0, napi_enumerable, 0 },
    { "sources", 0, sources, 0, 0, 0, napi_enumerable, 0 }, { "join", 0, join, 0, 0, 0, napi_enumerable, 0 }, { "take", 0, take, 0, 0, 0, napi_enumerable, 0 }, { "onair", 0, onair, 0, 0, 0, napi_enumerable, 0 }, { "leave", 0, leave, 0, 0, 0, napi_enumerable, 0 }, { "first", 0, first, 0, 0, 0, napi_enumerable, 0 },
#ifdef __APPLE__
    { "nv12", 0, nv12, 0, 0, 0, napi_enumerable, 0 },
#endif
  };
  napi_define_properties(env, exports, sizeof(d) / sizeof(d[0]), d); return exports;
}
