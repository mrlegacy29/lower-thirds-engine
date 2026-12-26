/* The New Year's 2027 frames (tools/newyear27): the part they all share. One canvas, WebGL2, everything drawn as a function of the time
   alone, so a film of it loops and every computer shows the same thing.
     lines      light: sparks, trails, glints. Added up with room to spare (half floats), then given a glow
     comp       one small program per frame, that puts its pictures and the light together */
(function () {
  'use strict';
  const W = 1920, H = 1080, TAU = Math.PI * 2;
  const NOISE = `
uvec3 pcg(uvec3 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v; }
vec3 h3(ivec2 p,int s){ return vec3(pcg(uvec3(uint(p.x+40000),uint(p.y+40000),uint(s+500))))*(1./4294967296.); }
float vn(vec2 p,int s){ ivec2 i=ivec2(floor(p)); vec2 f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h3(i,s).x,h3(i+ivec2(1,0),s).x,f.x),mix(h3(i+ivec2(0,1),s).x,h3(i+ivec2(1,1),s).x,f.x),f.y); }
float fbm(vec2 p,int n,int s){ float a=.5,r=0.; mat2 m=mat2(.8,-.6,.6,.8); for(int i=0;i<n;i++){ r+=a*vn(p,s+i); p=m*p*2.03+7.1; a*=.5; } return r/(1.-pow(.5,float(n))); }
`;
  // px: dots from the top left. LOOP seconds go round once. lum(): light laid over what is behind it
  const HEAD = `#version 300 es
precision highp float; precision highp int; in vec2 uv; out vec4 O; uniform float T; uniform vec4 U[12]; uniform float LB;
#define tl(X,q,l) textureLod(X,q,(l)+LB)
uniform sampler2D E,B1,B2,B3,X0,X1,X2,X3,X4,SP;
const float PI=3.14159265, TAU=6.28318531; const vec2 R=vec2(1920.,1080.);
${NOISE}
vec3 lin(vec3 c){ return pow(max(c,0.),vec3(2.2)); } vec3 gam(vec3 c){ return pow(clamp(c,0.,1.),vec3(1./2.2)); }
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
vec3 light(vec2 q){ return texture(E,q).rgb+texture(B1,q).rgb*.55+texture(B2,q).rgb*.50+texture(B3,q).rgb*.42; }
vec4 over(vec4 a,vec4 b){ return a+b*(1.-a.a); }
vec4 glow(vec3 l){ vec3 c=gam(1.-exp(-l*1.25)); return vec4(c,max(c.r,max(c.g,c.b))); }
vec4 img(vec3 c,float a){ return vec4(c*a,a); }
float rbox(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return min(max(q.x,q.y),0.)+length(max(q,0.))-r; }
vec3 studio(vec3 r){ float y=r.y, x=r.x; vec3 c=mix(vec3(.035,.032,.034),vec3(.30,.29,.30),smoothstep(-.35,.55,y)); c+=vec3(1.9)*smoothstep(.34,.42,y)*smoothstep(.66,.56,y)*(.55+.45*smoothstep(-.9,.2,x)); c+=vec3(.85)*smoothstep(.80,.90,y); c+=vec3(.55,.40,.26)*smoothstep(-.42,-.62,y)*smoothstep(-.95,-.70,y); c+=vec3(.7)*smoothstep(.62,.70,x)*smoothstep(.92,.80,x); return c; }
const vec3 GOLD=vec3(1.,.70,.30);
vec3 metal(vec3 n,vec3 f0){ vec3 r=reflect(vec3(0,0,-1),n); float fr=pow(1.-clamp(n.z,0.,1.),4.); return studio(r)*mix(f0,vec3(1),fr*.6); }
vec3 up(vec2 m,vec2 lean){ vec2 v=m*2.-1.+lean; return normalize(vec3(v,sqrt(max(.03,1.-dot(v,v))))); }
`;
  function rnd(seed) { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  function mount(canvas, def, opt) {
    const K = (opt && opt.k) || 1; canvas.width = W * K; canvas.height = H * K;
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: !!(opt && opt.keep), powerPreference: 'high-performance' }); if (!gl) return null;
    const half = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'); gl.getExtension('OES_texture_float_linear');
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const prog = (v, f) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, v)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, f)); gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const c = {}; return { p, u: (n) => n in c ? c[n] : (c[n] = gl.getUniformLocation(p, n)) }; };
    const FULL = '#version 300 es\nin vec2 a; out vec2 uv; void main(){ uv=vec2(a.x*.5+.5,.5-a.y*.5); gl_Position=vec4(a,0,1); }', FBO = '#version 300 es\nin vec2 a; out vec2 uv; void main(){ uv=a*.5+.5; gl_Position=vec4(a,0,1); }';
    // where the light is kept it stands the right way up: y down, like everything else here
    const target = (w, h) => { const t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); if (half) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h }; };
    const quad = gl.createVertexArray(); gl.bindVertexArray(quad); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    // a line of light from one point to another, w dots wide, soft at its edge: x0 y0 x1 y1 | w r g b
    const MAX = def.lines ? 26000 : 0, buf = new Float32Array(MAX * 8); let n = 0, lines = null, lv = null, lb = null;
    if (MAX) { lines = prog(`#version 300 es
in vec2 a; layout(location=1) in vec4 s; layout(location=2) in vec4 c; out vec2 q; out float l; out vec4 k;
void main(){ vec2 d=s.zw-s.xy; float n=length(d); vec2 x=n>.001?d/n:vec2(1,0), y=vec2(-x.y,x.x); float w=c.x*2.6+1.; vec2 u=vec2(a.x*(n*.5+w),a.y*w), p=(s.xy+s.zw)*.5+x*u.x+y*u.y; q=u; l=n*.5; k=c; gl_Position=vec4(p.x/960.-1.,p.y/540.-1.,0,1); }`, `#version 300 es
precision highp float; in vec2 q; in float l; in vec4 k; out vec4 O; void main(){ vec2 d=vec2(max(abs(q.x)-l,0.),q.y); float w=max(k.x,.62), e=exp(-dot(d,d)/(w*w)); O=vec4(k.yzw*e*min(1.,k.x/.62),1.); }`);
      lv = gl.createVertexArray(); gl.bindVertexArray(lv); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); lb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, lb); gl.bufferData(gl.ARRAY_BUFFER, buf.byteLength, gl.DYNAMIC_DRAW); for (const i of [1, 2]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, (i - 1) * 16); gl.vertexAttribDivisor(i, 1); } }
    const line = (x0, y0, x1, y1, w, r, g, b) => { if (n >= MAX) return; const i = n++ * 8; buf[i] = x0; buf[i + 1] = y0; buf[i + 2] = x1; buf[i + 3] = y1; buf[i + 4] = w; buf[i + 5] = r; buf[i + 6] = g; buf[i + 7] = b; };
    // pictures at places: middle x y, half width, half height | turn, cell, softness, brightness | see-through r g b
    const SMAX = def.sprites || 0, sbuf = new Float32Array(SMAX * 12); let sn = 0, spr = null, sv = null, sb = null, ST = null;
    if (SMAX) { const [cx, cy] = def.cells || [1, 1]; spr = prog(`#version 300 es
in vec2 a; layout(location=1) in vec4 s; layout(location=2) in vec4 c; layout(location=3) in vec4 k; out vec2 q; flat out vec4 C; flat out vec4 Kk; void main(){ q=a*.5+.5; C=c; Kk=k; float x=cos(c.x), y=sin(c.x); vec2 u=a*s.zw, p=s.xy+vec2(u.x*x-u.y*y,u.x*y+u.y*x); gl_Position=vec4(p.x/960.-1.,p.y/540.-1.,0,1); }`, `#version 300 es
precision highp float; in vec2 q; flat in vec4 C; flat in vec4 Kk; out vec4 O; uniform sampler2D S; void main(){ vec2 g=vec2(${cx}.,${cy}.), o=vec2(mod(C.y,g.x),floor(C.y/g.x)); vec4 c=vec4(0); if(C.z<.3) c=texture(S,(o+q)/g); else { vec2 d=exp2(C.z)*.62/vec2(textureSize(S,0)); for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++) c+=textureLod(S,(o+clamp(q+vec2(i,j)*d*g,.0,1.))/g,C.z); c/=9.; } O=vec4(c.rgb*Kk.yzw*C.w,c.a)*Kk.x; }`);
      sv = gl.createVertexArray(); gl.bindVertexArray(sv); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); sb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, sb); gl.bufferData(gl.ARRAY_BUFFER, sbuf.byteLength, gl.DYNAMIC_DRAW); for (const i of [1, 2, 3]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, (i - 1) * 16); gl.vertexAttribDivisor(i, 1); } ST = target(W * K, H * K); }
    line.sprite = (x, y, hw, hh, turn, cell, soft, bright, a, r, g, b) => { if (sn >= SMAX) return; sbuf.set([x, y, hw, hh, turn, cell, soft, bright, a, r == null ? 1 : r, g == null ? 1 : g, b == null ? 1 : b], sn++ * 12); };
    const E = target(W * K, H * K), G = [[2, 960, 540], [8, 240, 135], [32, 60, 34]].map(([k, w, h]) => [target(w, h), target(w, h)]);
    const blur = prog(FBO, `#version 300 es
precision highp float; in vec2 uv; out vec4 O; uniform sampler2D S; uniform vec2 D; void main(){ vec3 c=vec3(0); float s=0.; for(int i=-6;i<=6;i++){ float g=exp(-float(i*i)/16.)*(1.-float(i*i)/49.); /* down to nothing at its end: no square round a bright light */ c+=min(texture(S,uv+D*float(i)).rgb,vec3(60.))*g; s+=g; } O=vec4(c/s,1.); }`);
    const comp = prog(FULL, HEAD + def.frag + `
uniform float STRAIGHT; void main(){ vec4 c=scene(uv*R); O=STRAIGHT>.5?vec4(c.a>.002?min(c.rgb/c.a,1.):vec3(0),c.a):c; }`);
    // pictures
    const tex = [], pics = def.pics || []; const upload = (i, src) => { gl.activeTexture(gl.TEXTURE0 + 4 + i); if (!tex[i]) { tex[i] = gl.createTexture(); } gl.bindTexture(gl.TEXTURE_2D, tex[i]); const set = (min) => { for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, min], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); };
      if (src.f32) { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, src.w, src.h, 0, gl.RGBA, gl.FLOAT, src.f32); return set(gl.LINEAR); }      // in full precision (focus.js)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D); set(gl.LINEAR_MIPMAP_LINEAR); };
    const load = (u) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('missing ' + u)); i.src = u; });
    const u = new Float32Array(48);
    const api = { gl, upload, ready: Promise.all(pics.map((p, i) => typeof p === 'string' ? load(((opt && opt.base) || '') + p).then((m) => upload(i, m)) : Promise.resolve(p(opt || {})).then((c) => upload(i, c)))),
      draw(t, straight) {
        n = 0; sn = 0; if (def.step) def.step(t, line, u, opt || {});
        if (MAX) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, E.f); gl.viewport(0, 0, W * K, H * K); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
          if (n) { gl.useProgram(lines.p); gl.bindVertexArray(lv); gl.bindBuffer(gl.ARRAY_BUFFER, lb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf.subarray(0, n * 8)); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); gl.disable(gl.BLEND); }
          gl.useProgram(blur.p); gl.bindVertexArray(quad); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(blur.u('S'), 0); let from = E;
          for (const [a, b] of G) { gl.viewport(0, 0, a.w, a.h); gl.bindFramebuffer(gl.FRAMEBUFFER, a.f); gl.bindTexture(gl.TEXTURE_2D, from.t); gl.uniform2f(blur.u('D'), .66 / a.w, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.bindTexture(gl.TEXTURE_2D, a.t); gl.uniform2f(blur.u('D'), 0, .66 / a.h); gl.drawArrays(gl.TRIANGLES, 0, 3); from = b; }
        }
        if (SMAX) { gl.bindFramebuffer(gl.FRAMEBUFFER, ST.f); gl.viewport(0, 0, W * K, H * K); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); if (sn) { gl.useProgram(spr.p); gl.bindVertexArray(sv); gl.bindBuffer(gl.ARRAY_BUFFER, sb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, sbuf.subarray(0, sn * 12)); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex[def.atlas || 0]); gl.uniform1i(spr.u('S'), 0); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, sn); gl.disable(gl.BLEND); } }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W * K, H * K); gl.useProgram(comp.p); gl.bindVertexArray(quad);
        [E, G[0][1], G[1][1], G[2][1]].forEach((x, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x.t); gl.uniform1i(comp.u(['E', 'B1', 'B2', 'B3'][i]), i); }); tex.forEach((x, i) => { gl.activeTexture(gl.TEXTURE4 + i); gl.bindTexture(gl.TEXTURE_2D, x); gl.uniform1i(comp.u('X' + i), 4 + i); });
        if (SMAX) { gl.activeTexture(gl.TEXTURE12); gl.bindTexture(gl.TEXTURE_2D, ST.t); gl.uniform1i(comp.u('SP'), 12); } gl.uniform1f(comp.u('T'), t); gl.uniform1f(comp.u('LB'), Math.log2(K)); gl.uniform1f(comp.u('STRAIGHT'), straight ? 1 : 0); gl.uniform4fv(comp.u('U[0]'), u); gl.drawArrays(gl.TRIANGLES, 0, 3); } };
    return api;
  }
  const root = typeof window !== 'undefined' ? window : globalThis; root.NYE = { mount, rnd, W, H, TAU, frames: {} };
})();
