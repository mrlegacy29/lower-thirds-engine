/* A pretend NDI runtime, for the tests only: it never goes into the app. It writes what it is given, a line for
   each thing, to the file FAKE_NDI_LOG names, and says as many programs are looking as the file FAKE_NDI_SEEN has. */
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#ifdef _WIN32
#define OUT __declspec(dllexport)
#else
#define OUT __attribute__((visibility("default")))
#endif
typedef struct { const char* name; const char* groups; bool clock_video, clock_audio; } send_t;
typedef struct { int xres, yres; uint32_t fourcc; int rate_n, rate_d; float aspect; int format; int64_t timecode; uint8_t* data; int stride; const char* meta; int64_t stamp; } video_t;
typedef struct { int rate, channels, samples; int64_t timecode; int level; int16_t* data; } audio_t;
typedef struct { bool program, preview; } tally_t;
typedef struct { char name[256]; } one_t;
static void say(const char* s) { const char* f = getenv("FAKE_NDI_LOG"); FILE* h = f ? fopen(f, "ab") : NULL; if (h) { fputs(s, h); fputs("\n", h); fclose(h); } }
static void seen(int* n, int* air) { const char* f = getenv("FAKE_NDI_SEEN"); FILE* h = f ? fopen(f, "rb") : NULL; *n = 1; *air = 0; if (h) { if (fscanf(h, "%d %d", n, air) < 1) *n = 1; fclose(h); } }
static uint32_t at(const video_t* v, int x, int y) { const uint8_t* p = v->data + (size_t)y * v->stride + (size_t)x * 4; return ((uint32_t)p[0] << 24) | ((uint32_t)p[1] << 16) | ((uint32_t)p[2] << 8) | p[3]; }
OUT bool NDIlib_initialize(void) { return getenv("FAKE_NDI_OLD") == NULL; }
OUT const char* NDIlib_version(void) { return "FAKE NDI 6.0"; }
OUT void* NDIlib_send_create(const send_t* s) { if (!s || !s->name || strstr(s->name, "TAKEN")) return NULL; one_t* o = calloc(1, sizeof(one_t)); if (!o) return NULL; strncpy(o->name, s->name, 255); char b[400]; snprintf(b, sizeof b, "open %s|%d %d", o->name, s->clock_video, s->clock_audio); say(b); return o; }
OUT void NDIlib_send_destroy(void* p) { one_t* o = p; if (!o) return; char b[400]; snprintf(b, sizeof b, "close %s", o->name); say(b); free(o); }
OUT void NDIlib_send_send_video_v2(void* p, const video_t* v) { one_t* o = p; char b[500]; snprintf(b, sizeof b, "video %s|%dx%d %.4s %d/%d %d %d %d %08x %08x", o->name, v->xres, v->yres, (const char*)&v->fourcc, v->rate_n, v->rate_d, (int)(v->aspect * 100 + .5), v->format, v->timecode == INT64_MAX, at(v, 0, 0), at(v, v->xres / 2, v->yres / 2)); say(b); }
OUT void NDIlib_util_send_send_audio_interleaved_16s(void* p, const audio_t* a) { one_t* o = p; int top = 0; for (int i = 0; i < a->samples * a->channels; i++) { int x = abs(a->data[i]); if (x > top) top = x; } double by = 1; for (int l = a->level; l > 0; l--) by *= 1.1220184543; top = (int)(top * by); /* louder by so many dB, as a real one makes it */ char b[400]; snprintf(b, sizeof b, "audio %s|%d %d %d %d", o->name, a->rate, a->channels, a->samples, top); say(b); }
OUT int NDIlib_send_get_no_connections(void* p, uint32_t ms) { (void)p; (void)ms; int n, a; seen(&n, &a); return n; }
OUT bool NDIlib_send_get_tally(void* p, tally_t* t, uint32_t ms) { (void)p; (void)ms; int n, a; seen(&n, &a); t->program = a > 0; t->preview = false; return true; }
