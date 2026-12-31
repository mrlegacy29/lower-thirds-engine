/* A pretend NDI runtime, for the tests only: it never goes into the app. It writes what it is given, a line for
   each thing, to the file FAKE_NDI_LOG names, and says as many programs are looking as the file FAKE_NDI_SEEN has. */
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#ifdef _WIN32
#include <windows.h>
#define OUT __declspec(dllexport)
#else
#include <time.h>
#define OUT __attribute__((visibility("default")))
#endif
typedef struct { const char* name; const char* groups; bool clock_video, clock_audio; } send_t;
typedef struct { int xres, yres; uint32_t fourcc; int rate_n, rate_d; float aspect; int format; int64_t timecode; uint8_t* data; int stride; const char* meta; int64_t stamp; } video_t;
typedef struct { int rate, channels, samples; int64_t timecode; int level; int16_t* data; } audio_t;
typedef struct { bool program, preview; } tally_t;
typedef struct { char name[256]; video_t last; uint32_t a, b; int held; } one_t;
/* several threads write at once (each source has its own): one at a time, a line whole, or Windows loses some */
#ifdef _WIN32
static SRWLOCK one_say = SRWLOCK_INIT;
#define SAY_ON AcquireSRWLockExclusive(&one_say)
#define SAY_OFF ReleaseSRWLockExclusive(&one_say)
#else
#include <pthread.h>
static pthread_mutex_t one_say = PTHREAD_MUTEX_INITIALIZER;
#define SAY_ON pthread_mutex_lock(&one_say)
#define SAY_OFF pthread_mutex_unlock(&one_say)
#endif
static void say(const char* s) { const char* f = getenv("FAKE_NDI_LOG"); if (!f) return; SAY_ON; FILE* h = fopen(f, "ab"); if (h) { fputs(s, h); fputs("\n", h); fclose(h); } SAY_OFF; }
static void seen(int* n, int* air) { const char* f = getenv("FAKE_NDI_SEEN"); FILE* h = f ? fopen(f, "rb") : NULL; *n = 1; *air = 0; if (h) { if (fscanf(h, "%d %d", n, air) < 1) *n = 1; fclose(h); } }
static uint32_t at(const video_t* v, int x, int y) { const uint8_t* p = v->data + (size_t)y * v->stride + (size_t)x * 4; return ((uint32_t)p[0] << 24) | ((uint32_t)p[1] << 16) | ((uint32_t)p[2] << 8) | p[3]; }
OUT bool NDIlib_initialize(void) { return getenv("FAKE_NDI_OLD") == NULL; }
OUT const char* NDIlib_version(void) { return "FAKE NDI 6.0"; }
OUT void* NDIlib_send_create(const send_t* s) { if (!s || !s->name || strstr(s->name, "TAKEN")) return NULL; one_t* o = calloc(1, sizeof(one_t)); if (!o) return NULL; strncpy(o->name, s->name, 255); char b[400]; snprintf(b, sizeof b, "open %s|%d %d", o->name, s->clock_video, s->clock_audio); say(b); return o; }
OUT void NDIlib_send_destroy(void* p) { one_t* o = p; if (!o) return; char b[400]; snprintf(b, sizeof b, "close %s", o->name); say(b); free(o); }
OUT void NDIlib_send_send_video_v2(void* p, const video_t* v) { one_t* o = p; char b[500]; snprintf(b, sizeof b, "video %s|%dx%d %.4s %d/%d %d %d %d %08x %08x", o->name, v->xres, v->yres, (const char*)&v->fourcc, v->rate_n, v->rate_d, (int)(v->aspect * 100 + .5), v->format, v->timecode == INT64_MAX, at(v, 0, 0), at(v, v->xres / 2, v->yres / 2)); say(b); }
// not waited for: the real one goes on reading the picture until the next is given, or NULL. Whoever touches it before that is told on
OUT void NDIlib_send_send_video_async_v2(void* p, const video_t* v) { one_t* o = p; if (o->held && (at(&o->last, 0, 0) != o->a || at(&o->last, o->last.xres / 2, o->last.yres / 2) != o->b || (v && v->data == o->last.data))) say("TOUCHED while it was still being read"); o->held = v != NULL; if (!v) return; o->last = *v; o->a = at(v, 0, 0); o->b = at(v, v->xres / 2, v->yres / 2); NDIlib_send_send_video_v2(p, v); }
OUT void NDIlib_util_send_send_audio_interleaved_16s(void* p, const audio_t* a) { one_t* o = p; int top = 0; for (int i = 0; i < a->samples * a->channels; i++) { int x = abs(a->data[i]); if (x > top) top = x; } double by = 1; for (int l = a->level; l > 0; l--) by *= 1.1220184543; top = (int)(top * by); /* louder by so many dB, as a real one makes it */ char b[400]; snprintf(b, sizeof b, "audio %s|%d %d %d %d", o->name, a->rate, a->channels, a->samples, top); say(b); }
OUT int NDIlib_send_get_no_connections(void* p, uint32_t ms) { (void)p; (void)ms; int n, a; seen(&n, &a); return n; }
OUT bool NDIlib_send_get_tally(void* p, tally_t* t, uint32_t ms) { (void)p; (void)ms; int n, a; seen(&n, &a); t->program = a > 0; t->preview = false; return true; }

/* Taking in: what "is on the network" is a line each in the file FAKE_NDI_SOURCES names. Each sends 30 pictures a second,
   as large as its name says ("... 1280x720)"), a bar that moves over plain orange, and a tone. ALPHA: half see-through blue. MUTE: no tone.
   GREEN: a green screen, with the orange in the middle of it. Asked too late (a sixth of a second), it leaves out what
   is past, as a network does, and writes down that it did (skip): the sound has a gap then that isn't the app's. */
typedef struct { const char* name; const char* url; } source_t;
typedef struct { bool local; const char* groups; const char* ips; } find_t;
typedef struct { source_t from; int color, width; bool fields; const char* name; } recv_t;
typedef struct { int rate, channels, samples; int64_t timecode; float* data; int stride; const char* meta; int64_t stamp; } sound_t;
typedef struct { char name[256]; int w, h; double t0; long v, a; } rin_t;
static double now(void) {
#ifdef _WIN32
  LARGE_INTEGER f, c; QueryPerformanceFrequency(&f); QueryPerformanceCounter(&c); return (double)c.QuadPart / (double)f.QuadPart;
#else
  struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec + t.tv_nsec / 1e9;
#endif
}
static int on_net(char l[][256], int most) { const char* f = getenv("FAKE_NDI_SOURCES"); FILE* h = f ? fopen(f, "rb") : NULL; int n = 0; if (!h) return 0; while (n < most && fgets(l[n], 256, h)) { l[n][strcspn(l[n], "\r\n")] = 0; if (l[n][0]) n++; } fclose(h); return n; }
OUT void* NDIlib_find_create_v2(const find_t* f) { (void)f; say("find"); return calloc(1, sizeof(source_t) * 16 + 16 * 256); }
OUT void NDIlib_find_destroy(void* p) { say("find over"); free(p); }
OUT const source_t* NDIlib_find_get_current_sources(void* p, uint32_t* n) { source_t* s = p; char(*l)[256] = (char(*)[256])(s + 16); *n = (uint32_t)on_net(l, 16); for (uint32_t i = 0; i < *n; i++) { s[i].name = l[i]; s[i].url = NULL; } return s; }
OUT void* NDIlib_recv_create_v3(const recv_t* r) { rin_t* o = calloc(1, sizeof(rin_t)); if (!o) return NULL; strncpy(o->name, r->from.name, 255); o->w = 1280; o->h = 720; for (const char* q = o->name; *q; q++) { int w, h; if (sscanf(q, "%dx%d", &w, &h) == 2 && w > 99) { o->w = w; o->h = h; break; } }
  o->t0 = now(); char b[700]; snprintf(b, sizeof b, "join %s|%d %d %d %s", o->name, r->color, r->width, r->fields, r->name ? r->name : ""); say(b); return o; }
OUT void NDIlib_recv_destroy(void* p) { rin_t* o = p; char b[400]; snprintf(b, sizeof b, "leave %s", o->name); say(b); free(o); }
OUT bool NDIlib_recv_set_tally(void* p, const tally_t* t) { rin_t* o = p; char b[400]; snprintf(b, sizeof b, "air %s|%d", o->name, t->program); say(b); return true; }
OUT int NDIlib_recv_capture_v2(void* p, video_t* v, sound_t* a, void* m, uint32_t ms) { (void)m; (void)ms; rin_t* o = p; double t = now() - o->t0; long k = (long)(t * 30); if (o->v > k && o->a > k) return 0;
  char l[16][256]; int n = on_net(l, 16), is = 0; for (int i = 0; i < n; i++) if (!strcmp(l[i], o->name)) is = 1; if (!is) { o->v = o->a = k + 1; return 0; }
  if (o->a <= k && !strstr(o->name, "MUTE")) { long at = o->a * 1600; if (k - o->a > 5 && o->a) { char b[400]; snprintf(b, sizeof b, "skip %s|%ld", o->name, k - o->a); say(b); } o->a = k - o->a > 5 ? k : o->a + 1; a->rate = 48000; a->channels = 2; a->samples = 1600; a->stride = 1600 * 4; a->data = malloc(1600 * 8); for (int i = 0; i < 1600; i++) { a->data[i] = (float)(.5 * sin((at + i) * 2 * 3.14159265 * 440 / 48000)); a->data[i + 1600] = a->data[i] / 2; } return 2; }
  o->a = o->a > k ? o->a : k + 1; if (o->v > k) return 0; o->v = k + 1; int green = strstr(o->name, "GREEN") != NULL, clear = strstr(o->name, "ALPHA") != NULL, by = clear ? 4 : 2; v->xres = o->w; v->yres = o->h; v->rate_n = 30000; v->rate_d = 1000; v->fourcc = clear ? ('B' | 'G' << 8 | 'R' << 16 | (uint32_t)'A' << 24) : ('U' | 'Y' << 8 | 'V' << 16 | (uint32_t)'Y' << 24); v->stride = o->w * by + 64; v->data = malloc((size_t)v->stride * o->h);
  int bar = (int)(k * 8 % (o->w - 40)) & ~1; for (int y = 0; y < o->h; y++) { uint8_t* q = v->data + (size_t)y * v->stride; if (clear) for (int x = 0; x < o->w; x++) { q[x * 4] = 200; q[x * 4 + 1] = q[x * 4 + 2] = 0; q[x * 4 + 3] = 128; } else for (int x = 0; x < o->w; x += 2) { int b = y < 40 && x >= bar && x < bar + 40, g = green && (x < o->w / 4 || x >= o->w * 3 / 4 || y < o->h / 4); q[x * 2] = b ? 128 : g ? 96 : 55; q[x * 2 + 1] = q[x * 2 + 3] = b ? 235 : g ? 129 : 134; q[x * 2 + 2] = b ? 128 : g ? 55 : 188; } } return 1; }
OUT void NDIlib_recv_free_video_v2(void* p, const video_t* v) { (void)p; free(v->data); }
OUT void NDIlib_recv_free_audio_v2(void* p, const sound_t* a) { (void)p; free(a->data); }
