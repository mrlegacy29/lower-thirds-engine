/* A pretend Syphon for the tests (test/syphon_test.js, test/cast_app_test.js): the few things native/syphon.m asks of SyphonServerBase.
   What is published is written down in the file FAKE_SYPHON_LOG: its size, and the colours of the picture's top left corner and its middle.
   FAKE_SYPHON_SEEN is a file with 1 in it while a program is to be looking. Never shipped. */
#import <Foundation/Foundation.h>
#import <IOSurface/IOSurface.h>
static void put(NSString* s) { const char* f = getenv("FAKE_SYPHON_LOG"); if (!f) return; @synchronized([NSProcessInfo processInfo]) { FILE* h = fopen(f, "a"); if (h) { fprintf(h, "%s\n", s.UTF8String); fclose(h); } } }
@interface SyphonServerBase : NSObject { NSString* _name; IOSurfaceRef _s; BOOL _over; } @end
@implementation SyphonServerBase
- (instancetype)initWithName:(NSString*)n options:(NSDictionary*)o { self = [super init]; if ([n isEqual:@"LTE TAKEN"]) return nil; _name = [n copy]; put([@"open " stringByAppendingString:n]); return self; }
- (BOOL)hasClients { const char* f = getenv("FAKE_SYPHON_SEEN"); FILE* h = f ? fopen(f, "r") : NULL; int c = h ? fgetc(h) : '0'; if (h) fclose(h); return c == '1'; }
- (IOSurfaceRef)newSurfaceForWidth:(size_t)w height:(size_t)h options:(NSDictionary*)o { if (_s) CFRelease(_s); _s = IOSurfaceCreate((__bridge CFDictionaryRef)@{ (id)kIOSurfaceWidth: @(w), (id)kIOSurfaceHeight: @(h), (id)kIOSurfaceBytesPerElement: @4, (id)kIOSurfacePixelFormat: @((uint32_t)'BGRA') }); if (_s) CFRetain(_s); return _s; }
- (void)publish { if (!_s || _over) return; size_t w = IOSurfaceGetWidth(_s), h = IOSurfaceGetHeight(_s), r = IOSurfaceGetBytesPerRow(_s); IOSurfaceLock(_s, kIOSurfaceLockReadOnly, NULL); const uint8_t* p = IOSurfaceGetBaseAddress(_s); const uint8_t* a = p + (h - 1 - 4) * r + 4 * 4; const uint8_t* m = p + (h - 1 - h / 2) * r + (w / 2) * 4;      // (its last line comes first)
  put([NSString stringWithFormat:@"picture %@|%zux%zu %02x%02x%02x%02x %02x%02x%02x%02x", _name, w, h, a[0], a[1], a[2], a[3], m[0], m[1], m[2], m[3]]); IOSurfaceUnlock(_s, kIOSurfaceLockReadOnly, NULL); }
- (void)stop { if (_over) return; _over = YES; put([@"close " stringByAppendingString:_name]); }
- (void)dealloc { if (_s) CFRelease(_s); }
@end
