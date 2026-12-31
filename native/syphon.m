/* ============================================================================
   Lower Thirds Engine: a screen as Syphon, for ProPresenter, OBS and others on this same Mac
   ----------------------------------------------------------------------------
   The picture stays on the graphics chip: the hidden window's own surface is drawn into the surface Syphon shares.
   Nothing is packed up, sent or unpacked, as NDI does, so it is there with the next picture and costs next to nothing.
   Syphon's own part isn't in this app: ProPresenter and OBS each carry one, and that one is used (load(path)).
   Built by tools/build-ndi.js. Node-API only, so one build fits every Electron and Node.
   ========================================================================== */
#import <Foundation/Foundation.h>
#import <Metal/Metal.h>
#import <IOSurface/IOSurface.h>
#import <CoreGraphics/CoreGraphics.h>
#import <objc/runtime.h>
#import <objc/message.h>
#include <node_api.h>
#include <dlfcn.h>

// what is used of Syphon (SyphonServerBase, its class for others to build on)
@interface NSObject (LTSyphon)
- (id)initWithName:(NSString*)n options:(NSDictionary*)o;
- (BOOL)hasClients;
- (void)stop;
- (void)publish;
@end

@interface LTOut : NSObject { @public id server; id<MTLTexture> into; size_t w, h; int busy; bool over; } @end      // (into: Syphon's own surface)
@implementation LTOut @end

static Class Base; static SEL Make; static id<MTLDevice> dev; static id<MTLCommandQueue> queue; static id<MTLRenderPipelineState> ways[2];
// Syphon's pictures lie with their last line first, so it is turned over on the way. straight: the colours as they are, beside the see-through
static NSString* const SRC = @"#include <metal_stdlib>\nusing namespace metal; struct V{float4 p[[position]];}; vertex V v(uint i[[vertex_id]]){ V o; o.p=float4(i==1?3:-1,i==2?3:-1,0,1); return o; }"
  "fragment float4 f(V i[[stage_in]],texture2d<float,access::read> t[[texture(0)]]){ return t.read(uint2(i.p.x,t.get_height()-1-uint(i.p.y))); }"
  "fragment float4 s(V i[[stage_in]],texture2d<float,access::read> t[[texture(0)]]){ float4 c=t.read(uint2(i.p.x,t.get_height()-1-uint(i.p.y))); return c.a>0?float4(min(c.rgb/c.a,1.0),c.a):float4(0); }";

static napi_value fail(napi_env e, const char* m) { napi_throw_error(e, NULL, m); return NULL; }
static NSString* text(napi_env e, napi_value v) { size_t n = 0; if (napi_get_value_string_utf8(e, v, NULL, 0, &n) != napi_ok || n > 4096) return nil; char b[4100]; napi_get_value_string_utf8(e, v, b, sizeof b, &n); return [NSString stringWithUTF8String:b]; }
static napi_value yes(napi_env e, bool b) { napi_value r; napi_get_boolean(e, b, &r); return r; }

// load(the program part of a Syphon.framework) -> whether it can be used
static napi_value load(napi_env e, napi_callback_info i) { @autoreleasepool {
  size_t c = 1; napi_value a[1]; napi_get_cb_info(e, i, &c, a, NULL, NULL); NSString* p = c ? text(e, a[0]) : nil; if (Base) return yes(e, true); if (!p || !dlopen(p.fileSystemRepresentation, RTLD_NOW | RTLD_LOCAL)) return yes(e, false);
  Class k = objc_getClass("SyphonServerBase"); if (!k || ![k instancesRespondToSelector:@selector(initWithName:options:)] || ![k instancesRespondToSelector:@selector(publish)] || ![k instancesRespondToSelector:@selector(hasClients)] || ![k instancesRespondToSelector:@selector(stop)]) return yes(e, false);
  SEL s = NSSelectorFromString(@"newSurfaceForWidth:height:options:"); if (![k instancesRespondToSelector:s]) s = NSSelectorFromString(@"copySurfaceForWidth:height:options:"); if (![k instancesRespondToSelector:s]) return yes(e, false);
  if (!dev) { dev = MTLCreateSystemDefaultDevice(); if (!dev) return yes(e, false); queue = [dev newCommandQueue]; NSError* x = nil; id<MTLLibrary> l = [dev newLibraryWithSource:SRC options:nil error:&x]; if (!l) { NSLog(@"LTE Syphon: %@", x); return yes(e, false); }
    for (int j = 0; j < 2; j++) { MTLRenderPipelineDescriptor* d = [MTLRenderPipelineDescriptor new]; d.vertexFunction = [l newFunctionWithName:@"v"]; d.fragmentFunction = [l newFunctionWithName:j ? @"s" : @"f"]; d.colorAttachments[0].pixelFormat = MTLPixelFormatBGRA8Unorm; ways[j] = [dev newRenderPipelineStateWithDescriptor:d error:&x]; if (!ways[j]) return yes(e, false); } }
  Make = s; Base = k; return yes(e, true); } }

static LTOut* of(napi_env e, napi_value v) { void* p = NULL; if (napi_get_value_external(e, v, &p) != napi_ok || !p) { fail(e, "This Syphon output is closed."); return nil; } LTOut* o = (__bridge LTOut*)p; if (o->over) { fail(e, "This Syphon output is closed."); return nil; } return o; }
static void end(LTOut* o) { if (o->over) return; o->over = true; [o->server stop]; o->server = nil; o->into = nil; }
static void gone(napi_env e, void* d, void* h) { @autoreleasepool { LTOut* o = (__bridge_transfer LTOut*)d; end(o); } }

// open(name) -> an output other programs on this Mac can choose
static napi_value open_(napi_env e, napi_callback_info i) { @autoreleasepool {
  size_t c = 1; napi_value a[1], r; napi_get_cb_info(e, i, &c, a, NULL, NULL); if (!Base) return fail(e, "Syphon isn't there."); NSString* n = c ? text(e, a[0]) : nil; if (!n) return fail(e, "open(name)");
  id s = [[Base alloc] initWithName:n options:nil]; if (!s) return fail(e, "Syphon didn't open the output."); LTOut* o = [LTOut new]; o->server = s; void* p = (__bridge_retained void*)o; if (napi_create_external(e, p, gone, NULL, &r) != napi_ok) { gone(e, p, NULL); return fail(e, "no memory"); } return r; } }

static id<MTLTexture> tex(IOSurfaceRef s, MTLTextureUsage u) { MTLTextureDescriptor* d = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatBGRA8Unorm width:IOSurfaceGetWidth(s) height:IOSurfaceGetHeight(s) mipmapped:NO]; d.usage = u; d.storageMode = dev.hasUnifiedMemory ? MTLStorageModeShared : MTLStorageModeManaged; return [dev newTextureWithDescriptor:d iosurface:s plane:0]; }
static void told(napi_env e, napi_value f, void* x, void* d) { if (!e || !f) return; napi_value u; napi_get_undefined(e, &u); napi_call_function(e, u, f, 0, NULL, NULL); }

// send(out, the window's surface (Electron's handle), straight?, done()) -> whether it is on its way. done: the surface may be given back
static napi_value send_(napi_env e, napi_callback_info i) { @autoreleasepool {
  size_t c = 4; napi_value a[4]; napi_get_cb_info(e, i, &c, a, NULL, NULL); if (c < 4) return fail(e, "send(out, surface, straight, done)"); LTOut* o = of(e, a[0]); if (!o) return NULL;
  void* b; size_t n; if (napi_get_buffer_info(e, a[1], &b, &n) != napi_ok || n < sizeof(IOSurfaceRef)) return fail(e, "surface"); IOSurfaceRef s = *(IOSurfaceRef*)b; if (!s || CFGetTypeID(s) != IOSurfaceGetTypeID() || IOSurfaceGetPixelFormat(s) != 'BGRA') return yes(e, false);
  bool straight = false; napi_get_value_bool(e, a[2], &straight); size_t w = IOSurfaceGetWidth(s), h = IOSurfaceGetHeight(s); if (o->busy > 2) return yes(e, false);
  if (!o->into || o->w != w || o->h != h) { IOSurfaceRef t = ((IOSurfaceRef(*)(id, SEL, size_t, size_t, id))objc_msgSend)(o->server, Make, w, h, nil); if (!t) return yes(e, false); o->into = tex(t, MTLTextureUsageRenderTarget); CFRelease(t); o->w = w; o->h = h; if (!o->into) return yes(e, false); }
  id<MTLTexture> from = tex(s, MTLTextureUsageShaderRead); if (!from) return yes(e, false); napi_value nm; napi_create_string_utf8(e, "lte-syphon", NAPI_AUTO_LENGTH, &nm); napi_threadsafe_function f; if (napi_create_threadsafe_function(e, a[3], NULL, nm, 0, 1, NULL, NULL, NULL, told, &f) != napi_ok) return yes(e, false);
  MTLRenderPassDescriptor* p = [MTLRenderPassDescriptor new]; p.colorAttachments[0].texture = o->into; p.colorAttachments[0].loadAction = MTLLoadActionDontCare; p.colorAttachments[0].storeAction = MTLStoreActionStore;
  id<MTLCommandBuffer> q = [queue commandBuffer]; id<MTLRenderCommandEncoder> r = [q renderCommandEncoderWithDescriptor:p]; [r setRenderPipelineState:ways[straight]]; [r setFragmentTexture:from atIndex:0]; [r drawPrimitives:MTLPrimitiveTypeTriangle vertexStart:0 vertexCount:3]; [r endEncoding];
  __atomic_add_fetch(&o->busy, 1, __ATOMIC_SEQ_CST); id srv = o->server; [q addCompletedHandler:^(id<MTLCommandBuffer> x) { (void)from; [srv publish]; __atomic_sub_fetch(&o->busy, 1, __ATOMIC_SEQ_CST); napi_call_threadsafe_function(f, NULL, napi_tsfn_nonblocking); napi_release_threadsafe_function(f, napi_tsfn_release); }]; [q commit]; return yes(e, true); } }

// seen(out) -> whether a program takes it now
static napi_value seen(napi_env e, napi_callback_info i) { @autoreleasepool { size_t c = 1; napi_value a[1]; napi_get_cb_info(e, i, &c, a, NULL, NULL); LTOut* o = c ? of(e, a[0]) : nil; return o ? yes(e, [o->server hasClients]) : NULL; } }
static napi_value close_(napi_env e, napi_callback_info i) { @autoreleasepool { size_t c = 1; napi_value a[1]; void* p = NULL; napi_get_cb_info(e, i, &c, a, NULL, NULL); if (c && napi_get_value_external(e, a[0], &p) == napi_ok && p) end((__bridge LTOut*)p); return NULL; } }

/* covers(the start of a program's name) -> [x, y, width, height, layer] of each of its windows that is on a screen now: displays.js sees by that
   which display ProPresenter shows on. Only whose window it is and where it lies: a Mac tells that without any permission, and nothing in it is read */
static napi_value covers(napi_env e, napi_callback_info i) { @autoreleasepool {
  size_t c = 1; napi_value a[1], r; napi_get_cb_info(e, i, &c, a, NULL, NULL); NSString* n = c ? text(e, a[0]) : nil; napi_create_array(e, &r); if (!n.length) return r;
  NSArray* l = CFBridgingRelease(CGWindowListCopyWindowInfo(kCGWindowListOptionOnScreenOnly | kCGWindowListExcludeDesktopElements, kCGNullWindowID)); uint32_t k = 0;
  for (NSDictionary* w in l) { NSString* o = w[(id)kCGWindowOwnerName]; CGRect b; if (![o isKindOfClass:NSString.class] || ![o hasPrefix:n] || !CGRectMakeWithDictionaryRepresentation((__bridge CFDictionaryRef)w[(id)kCGWindowBounds], &b)) continue;
    const double v[5] = { b.origin.x, b.origin.y, b.size.width, b.size.height, [w[(id)kCGWindowLayer] doubleValue] }; napi_value q; napi_create_array_with_length(e, 5, &q); for (uint32_t j = 0; j < 5; j++) { napi_value d; napi_create_double(e, v[j], &d); napi_set_element(e, q, j, d); } napi_set_element(e, r, k++, q); if (k >= 200) break; }
  return r; } }

static napi_value init(napi_env e, napi_value x) {
  const napi_property_descriptor d[] = { { "load", 0, load, 0, 0, 0, napi_enumerable, 0 }, { "covers", 0, covers, 0, 0, 0, napi_enumerable, 0 }, { "open", 0, open_, 0, 0, 0, napi_enumerable, 0 }, { "send", 0, send_, 0, 0, 0, napi_enumerable, 0 }, { "seen", 0, seen, 0, 0, 0, napi_enumerable, 0 }, { "close", 0, close_, 0, 0, 0, napi_enumerable, 0 } };
  napi_define_properties(e, x, sizeof d / sizeof *d, d); return x;
}
NAPI_MODULE(syphon, init)
