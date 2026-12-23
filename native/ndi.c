/* ============================================================================
   Lower Thirds Engine: sending a screen as NDI video
   ----------------------------------------------------------------------------
   A thin join between Node and the NDI runtime, which people install themselves (it isn't ours to
   ship). It is looked up when it is needed; without it load() says so and nothing else happens.
   Only what sending needs is declared here, as NDI's public headers describe it.
   Node-API only, so one build fits every version of Electron.
   NDI(R) is a registered trademark of Vizrt NDI AB.
   ========================================================================== */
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
#define SYM(h, n) dlsym(h, n)
#endif

typedef void* inst;
typedef struct { const char* name; const char* groups; bool clock_video, clock_audio; } send_t;
typedef struct { int xres, yres; uint32_t fourcc; int rate_n, rate_d; float aspect; int format; int64_t timecode; uint8_t* data; int stride; const char* meta; int64_t stamp; } video_t;
typedef struct { int rate, channels, samples; int64_t timecode; int level; int16_t* data; } audio_t;
typedef struct { bool program, preview; } tally_t;
#define CC(a, b, c, d) ((uint32_t)(a) | ((uint32_t)(b) << 8) | ((uint32_t)(c) << 16) | ((uint32_t)(d) << 24))

static struct {
  void* lib; bool up;
  bool (*initialize)(void); const char* (*version)(void); inst (*create)(const send_t*); void (*destroy)(inst);
  void (*video)(inst, const video_t*); void (*audio)(inst, const audio_t*); int (*seen)(inst, uint32_t); bool (*tally)(inst, tally_t*, uint32_t);
} N;

typedef struct { inst p; uint8_t* buf; size_t size; } out_t;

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
      *(void**)&N.video = SYM(N.lib, "NDIlib_send_send_video_v2"); *(void**)&N.audio = SYM(N.lib, "NDIlib_util_send_send_audio_interleaved_16s");
      *(void**)&N.seen = SYM(N.lib, "NDIlib_send_get_no_connections"); *(void**)&N.tally = SYM(N.lib, "NDIlib_send_get_tally");
      N.up = N.initialize && N.create && N.destroy && N.video && N.audio && N.seen && N.initialize();
    }
  }
  const char* v = N.up ? (N.version && N.version() ? N.version() : "NDI") : ""; napi_create_string_utf8(e, v, NAPI_AUTO_LENGTH, &r); return r;
}

static void drop(out_t* o) { if (o->p) { N.destroy(o->p); o->p = NULL; } free(o->buf); o->buf = NULL; o->size = 0; }
static void gone(napi_env e, void* d, void* h) { (void)e; (void)h; drop((out_t*)d); free(d); }
static out_t* of(napi_env e, napi_value v) { void* p = NULL; if (napi_get_value_external(e, v, &p) != napi_ok || !p || !((out_t*)p)->p) { fail(e, "This NDI output is closed."); return NULL; } return (out_t*)p; }

// open(name) -> an output that others on the network can see
static napi_value open_(napi_env e, napi_callback_info i) {
  size_t c = 1; napi_value a[1], r; napi_get_cb_info(e, i, &c, a, NULL, NULL); if (!N.up) return fail(e, "NDI isn't there.");
  char* n = c ? text(e, a[0]) : NULL; if (!n) return fail(e, "open(name)"); send_t s = { n, NULL, false, false }; inst p = N.create(&s); free(n);
  if (!p) return fail(e, "NDI didn't open the output. Is the name used already?"); out_t* o = calloc(1, sizeof(out_t)); if (!o) { N.destroy(p); return fail(e, "no memory"); } o->p = p;
  if (napi_create_external(e, o, gone, NULL, &r) != napi_ok) { drop(o); free(o); return fail(e, "no memory"); } return r;
}

// video(out, pixels BGRA with the see-through multiplied in, w, h, pictures a second, see-through?)
static napi_value video(napi_env e, napi_callback_info i) {
  size_t c = 6; napi_value a[6]; napi_get_cb_info(e, i, &c, a, NULL, NULL); if (c < 6) return fail(e, "video(out, pixels, w, h, fps, clear)"); out_t* o = of(e, a[0]); if (!o) return NULL;
  uint8_t* d; size_t n, off; napi_typedarray_type t; napi_value ab; if (napi_get_typedarray_info(e, a[1], &t, &n, (void**)&d, &ab, &off) != napi_ok) return fail(e, "pixels");
  int w = whole(e, a[2]), h = whole(e, a[3]), fps = whole(e, a[4]); bool clear = false; napi_get_value_bool(e, a[5], &clear); if (w < 2 || h < 2 || w > 8192 || h > 8192 || fps < 1 || n < (size_t)w * h * 4) return fail(e, "The picture's size doesn't match.");
  size_t need = (size_t)w * h * 4; if (o->size != need) { uint8_t* b = realloc(o->buf, need); if (!b) return fail(e, "no memory"); o->buf = b; o->size = need; }
  if (!clear) memcpy(o->buf, d, need);
  else { // NDI wants the colours as they are, beside the see-through
    const uint8_t* s = d; uint8_t* q = o->buf; for (size_t k = 0; k < need; k += 4) { unsigned x = s[k + 3]; if (x == 255 || x == 0) { memcpy(q + k, s + k, 4); continue; } for (int j = 0; j < 3; j++) { unsigned v = (s[k + j] * 255u + x / 2) / x; q[k + j] = (uint8_t)(v > 255 ? 255 : v); } q[k + 3] = (uint8_t)x; } }
  video_t f = { w, h, clear ? CC('B', 'G', 'R', 'A') : CC('B', 'G', 'R', 'X'), fps * 1000, 1000, (float)w / (float)h, 1, INT64_MAX, o->buf, w * 4, NULL, 0 }; N.video(o->p, &f); return NULL;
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

NAPI_MODULE_INIT(/* napi_env env, napi_value exports */) {
  const napi_property_descriptor d[] = { { "load", 0, load, 0, 0, 0, napi_enumerable, 0 }, { "open", 0, open_, 0, 0, 0, napi_enumerable, 0 }, { "video", 0, video, 0, 0, 0, napi_enumerable, 0 }, { "audio", 0, audio, 0, 0, 0, napi_enumerable, 0 }, { "state", 0, state, 0, 0, 0, napi_enumerable, 0 }, { "close", 0, close_, 0, 0, 0, napi_enumerable, 0 } };
  napi_define_properties(env, exports, sizeof(d) / sizeof(d[0]), d); return exports;
}
