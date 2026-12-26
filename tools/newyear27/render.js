// Draws the New Year's 2027 pack (tools/newyear27) as files for the Media bin.
//
//   node_modules/.bin/electron tools/newyear27/render.js --look --out=/tmp/x [--only=clock-navy] [--kind=0,1,2,3] [--at=0,4]   small and quick, to look at (--at: seconds)
//   node_modules/.bin/electron tools/newyear27/render.js --out=media-out/newyear27 [--only=…]                                  the real files
//
// A frame is drawn in two steps: its heavy layers once (bake), then the light and movement on them for every picture of
// the film (engine.js). Its plates are drawn like the everyday ones (tools/everyday-art.js, LIB). The effects are films only.
'use strict';
const fs = require('fs'), path = require('path'), HERE = __dirname, ROOT = path.join(HERE, '..', '..');
const FF = process.env.LT_FFMPEG || path.join(ROOT, 'vendor', 'ffmpeg', process.platform === 'win32' ? 'win' : 'mac', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
const argv = process.type === 'renderer' ? JSON.parse(decodeURIComponent(location.hash.slice(1) || '%5B%5D')) : process.argv;
const arg = (k, d) => { const a = argv.find((x) => x === '--' + k || x.startsWith('--' + k + '=')); return a ? (a.includes('=') ? a.slice(a.indexOf('=') + 1) : true) : d; };
const OUT = path.resolve(arg('out', path.join(ROOT, 'media-out', 'newyear27'))), FPS = 30, KINDS = ['frame', 'plate', 'song', 'picture'];
// a plate, in dots of a 1920 by 1080 screen; round it there is room for its shadow
const SIZE = [[1920, 1080], [1480, 250], [1240, 168], [1040, 620]];

if (process.type === 'renderer') (async () => {
  const { ipcRenderer } = require('electron'), { spawn } = require('child_process'), say = (m) => ipcRenderer.send('say', String(m)), tick = () => new Promise((r) => setTimeout(r, 0));
  try {
    const { LIB, hex } = require(path.join(ROOT, 'tools', 'everyday-art.js')); require('./engine.js'); require('./fire.js'); const NYE = window.NYE, { DESIGNS, EFFECTS } = require('./designs.js');
    const only = String(arg('only', '')).split(',').filter(Boolean), kinds = String(arg('kind', '0,1,2,3')).split(',').map(Number), look = !!arg('look', false), at = String(arg('at', '6')).split(',').map(Number); fs.mkdirSync(OUT, { recursive: true });
    const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
    const run = (args, feed) => new Promise(async (ok, no) => { const c = spawn(FF, ['-hide_banner', '-loglevel', 'error', '-y', ...args]); let err = ''; c.stderr.on('data', (d) => { err += d; }); c.on('error', no); c.on('close', (code) => code ? no(new Error('ffmpeg ' + code + ' ' + err)) : ok()); c.stdin.on('error', () => {}); const put = (b) => new Promise((r) => c.stdin.write(b, () => r())); await feed(put); c.stdin.end(); });
    const raw = (w, h, fps) => ['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', w + 'x' + h, '-r', String(fps || FPS), '-i', '-'], png = (px, w, h, out) => run([...raw(w, h), '-vf', 'vflip', '-frames:v', '1', '-compression_level', look ? '3' : '9', '-pred', 'mixed', out], (put) => put(Buffer.from(px.buffer, px.byteOffset, px.byteLength)));

    /* ---- one drawing program, over w by h dots at sc pixels a dot, in tiles ---- */
    const COMMON = `#version 300 es
precision highp float; precision highp int; out vec4 O; uniform vec2 R; uniform float SC; uniform float T; uniform vec3 C[8]; uniform float V;
const float PI=3.14159265;
#define PX (vec2(gl_FragCoord.x,R.y*SC-gl_FragCoord.y)/SC)
#define SUB(i,j,n) (((vec2(i,j)+.5)/float(n)-.5)/SC)
uvec3 pcg(uvec3 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v; }
vec3 h3(ivec2 p,int s){ return vec3(pcg(uvec3(uint(p.x+40000),uint(p.y+40000),uint(s+500))))*(1./4294967296.); }
float h1(ivec2 p,int s){ return h3(p,s).x; }
float vn(vec2 p,int s){ ivec2 i=ivec2(floor(p)); vec2 f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h1(i,s),h1(i+ivec2(1,0),s),f.x),mix(h1(i+ivec2(0,1),s),h1(i+ivec2(1,1),s),f.x),f.y); }
float fbm(vec2 p,int n,int s){ float a=.5,r=0.; mat2 m=mat2(.8,-.6,.6,.8); for(int i=0;i<n;i++){ r+=a*vn(p,s+i); p=m*p*2.03+7.1; a*=.5; } return r/(1.-pow(.5,float(n))); }
vec3 nd(vec2 x,int s){ ivec2 i=ivec2(floor(x)); vec2 f=fract(x), u=f*f*f*(f*(f*6.-15.)+10.), du=30.*f*f*(f*(f-2.)+1.); float a=h1(i,s),b=h1(i+ivec2(1,0),s),c=h1(i+ivec2(0,1),s),d=h1(i+ivec2(1,1),s);
  return vec3(a+(b-a)*u.x+(c-a)*u.y+(a-b-c+d)*u.x*u.y, du*(vec2(b-a,c-a)+(a-b-c+d)*u.yx)); }
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
vec3 gam(vec3 c){ return pow(clamp(c,0.,1.),vec3(1./2.2)); }
float rbox(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return min(max(q.x,q.y),0.)+length(max(q,0.))-r; }
vec3 studio(vec3 r){ float y=r.y, x=r.x; vec3 c=mix(vec3(.035,.032,.034),vec3(.30,.29,.30),smoothstep(-.35,.55,y)); c+=vec3(1.9)*smoothstep(.34,.42,y)*smoothstep(.66,.56,y)*(.55+.45*smoothstep(-.9,.2,x)); c+=vec3(.85)*smoothstep(.80,.90,y); c+=vec3(.55,.40,.26)*smoothstep(-.42,-.62,y)*smoothstep(-.95,-.70,y); c+=vec3(.7)*smoothstep(.62,.70,x)*smoothstep(.92,.80,x); return c; }
const vec3 GOLD=vec3(1.,.70,.30);
vec3 metal(vec3 n,vec3 f0){ vec3 r=reflect(vec3(0,0,-1),n); float fr=pow(1.-clamp(n.z,0.,1.),4.); return studio(r)*mix(f0,vec3(1),fr*.6); }
`;
    async function draw(frag, w, h, sc, o) {
      o = o || {}; const pw = Math.round(w * sc), ph = Math.round(h * sc), cv = canvas(pw, ph), gl = cv.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false, alpha: true, premultipliedAlpha: false });
      const sh = (t, src) => { const x = gl.createShader(t); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) { const log = gl.getShaderInfoLog(x), l = +(/ERROR: 0:(\d+)/.exec(log) || [])[1]; throw new Error(log + '\n' + src.split('\n').slice(Math.max(0, l - 2), l + 1).join('\n').slice(0, 1500)); } return x; };
      const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, '#version 300 es\nin vec2 a; void main(){ gl_Position=vec4(a,0,1); }')); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, frag)); gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      const U = (n) => gl.getUniformLocation(p, n); gl.uniform2f(U('R'), w, h); gl.uniform1f(U('SC'), sc); Object.entries(o.u || {}).forEach(([k, v]) => { const l = U(k); if (l) gl.uniform1f(l, v); }); Object.entries(o.i || {}).forEach(([k, v]) => { const l = U(k); if (l) gl.uniform1i(l, v); }); if (o.c) { const l = U('C[0]') || U('C'); if (l) { const c = []; for (let i = 0; i < 8; i++) c.push(...(typeof o.c[i] === 'string' ? hex(o.c[i]) : o.c[i] || [0, 0, 0])); gl.uniform3fv(l, c); } }
      (o.tex || []).forEach((c, i) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); if (c.data32) { gl.getExtension('OES_texture_float_linear'); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, c.w, c.h, 0, gl.RED, gl.FLOAT, c.data32); } else { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); } for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.uniform1i(U('X' + i), i); });
      gl.viewport(0, 0, pw, ph); gl.enable(gl.SCISSOR_TEST); const n = o.tiles || 6; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { gl.scissor(Math.floor(pw * x / n), Math.floor(ph * y / n), Math.ceil(pw / n) + 1, Math.ceil(ph / n) + 1); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish(); await tick(); }
      const e = gl.getError(); if (e) throw new Error('gl ' + e); const px = new Uint8Array(pw * ph * 4); gl.readPixels(0, 0, pw, ph, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.getExtension('WEBGL_lose_context').loseContext(); return { px, w: pw, h: ph };
    }
    const flip = (im) => { const d = new ImageData(im.w, im.h); for (let y = 0; y < im.h; y++) d.data.set(im.px.subarray((im.h - 1 - y) * im.w * 4, (im.h - y) * im.w * 4), y * im.w * 4); return d; };
    // how far every dot is from the edge of what paint() draws, in dots: + inside, - outside
    function sdf(w, h, k, paint) { const cv = canvas(w * k, h * k), x = cv.getContext('2d', { willReadFrequently: true }); x.scale(k, k); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; paint(x); const W = cv.width, H = cv.height, d = x.getImageData(0, 0, W, H).data, INF = 1e20;
      const edt = (f) => { const n0 = Math.max(W, H), g = new Float64Array(f), v = new Int32Array(n0), z = new Float64Array(n0 + 1), t = new Float64Array(n0), one = (n, get, put) => { let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF; for (let q = 0; q < n; q++) t[q] = get(q); for (let q = 1; q < n; q++) { let s; do { const r = v[k]; s = (t[q] - t[r] + q * q - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF; } k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const r = v[k]; put(q, (q - r) * (q - r) + t[r]); } };
        for (let x = 0; x < W; x++) one(H, (y) => g[y * W + x], (y, a) => { g[y * W + x] = a; }); for (let y = 0; y < H; y++) one(W, (x) => g[y * W + x], (x, a) => { g[y * W + x] = a; }); return g; };
      const a = new Float64Array(W * H), b = new Float64Array(W * H); for (let i = 0; i < W * H; i++) { const q = d[i * 4 + 3] / 255; a[i] = q === 1 ? 0 : q === 0 ? INF : Math.max(0, .5 - q) ** 2; b[i] = q === 1 ? INF : q === 0 ? 0 : Math.max(0, q - .5) ** 2; } const o = edt(a), i2 = edt(b), r = new Float32Array(W * H); for (let i = 0; i < W * H; i++) r[i] = (Math.sqrt(i2[i]) - Math.sqrt(o[i])) / k; return { data32: r, w: W, h: H }; }
    // the heavy layers of a frame, as pictures
    const bake = async (d, col, k) => { const o = {}; for (const [name, f] of Object.entries(d.bake || {})) { const spec = f({ L: o, sdf: (w, h, p) => sdf(w, h, Math.max(2, k), p), canvas, col, k }); if (spec instanceof HTMLCanvasElement || spec.f32) { o[name] = spec; continue; } const im = await draw(COMMON + spec.frag, spec.w || 1920, spec.h || 1080, spec.k || k, Object.assign({ c: col.g }, spec, { i: spec.i, u: Object.assign({ V: col.v || 0 }, spec.u) })); const c = canvas(im.w, im.h); c.getContext('2d').putImageData(flip(im), 0, 0); o[name] = c; } return o; };
    async function moving(d, col, k) { const L = await bake(d, col, k), cv = canvas(16, 16), def = d.frame(NYE, col), m = NYE.mount(cv, Object.assign({}, def, { pics: (def.pics || []).map((n) => () => L[n]) }), { k, keep: true }); if (!m) throw new Error('no WebGL'); await m.ready; const gl = m.gl, w = 1920 * k, h = 1080 * k, px = new Uint8Array(w * h * 4);
      return { def, w, h, at: (t) => { m.draw(t, true); const e = gl.getError(); if (e) throw new Error('gl ' + e); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; }, over: () => gl.getExtension('WEBGL_lose_context').loseContext() }; }
    async function film(m, d, name) { const fps = d.fps || FPS, n = Math.round(fps * d.loop), solid = d.solid, enc = solid ? ['-vf', 'vflip,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', String(d.crf || 17), '-movflags', '+faststart'] : ['-vf', 'vflip,format=yuva420p', '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-crf', String(d.crf || 26), '-b:v', '0', '-cpu-used', '3', '-row-mt', '1', '-tile-columns', '2', '-threads', '6', '-auto-alt-ref', '0', '-g', '120'];
      await run([...raw(m.w, m.h, fps), ...enc, '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-an', name + (solid ? '.mp4' : '.webm')], async (put) => { for (let i = 0; i < n; i++) { await put(Buffer.from(m.at(i / fps))); if (i % 8 === 0) await tick(); } }); }

    const mine = (d, id) => !only.length || only.includes(d.id) || only.includes(id);
    for (const d of DESIGNS) for (const col of d.colors) { const id = d.id + '-' + col.id; if (!mine(d, id)) continue; const t0 = Date.now();
      for (const kind of kinds) { const name = path.join(OUT, KINDS[kind] + '-' + id);
        if (kind === 0) {
          if (look) { const m = await moving(d, col, +arg('scale', 1)); let i = 0; for (const t of at) await png(m.at(t), m.w, m.h, name + (at.length > 1 ? '-' + i++ : '') + '.png'); m.over(); continue; }
          const m2 = await moving(d, col, 2); await png(m2.at(d.still == null ? 6 : d.still), m2.w, m2.h, name + '.png'); m2.over();
          if (!arg('stills', false)) { const m = await moving(d, col, 1); await film(m, { loop: d.loop }, name); m.over(); }
        } else { const [w, h] = SIZE[kind].map((v) => v + 2 * (d.m || 26)), im = await draw(LIB + d.plate, w, h, look ? +arg('scale', 1) : 2, { tiles: 4, c: col.c, i: { KIND: kind, AA: look ? 2 : 3 }, u: { T: .12, V: col.v || 0, M: d.m || 26 } }); await png(im.px, im.w, im.h, name + '.png'); } }
      say(id + ' ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s'); }
    for (const d of EFFECTS || []) { if (!mine(d, d.id)) continue; const t0 = Date.now(), m = await moving(d, d.col || {}, look ? +arg('scale', 1) : 1), name = path.join(OUT, 'effect-' + d.id); if (look) { let i = 0; for (const t of at) await png(m.at(t), m.w, m.h, name + '-' + i++ + '.png'); } else await film(m, d, name); m.over(); say(d.id + ' ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s'); }
    ipcRenderer.send('over', 0);
  } catch (e) { say(e && e.stack || e); ipcRenderer.send('over', 1); }
})(); else {
  const { app, BrowserWindow, ipcMain } = require('electron'), os = require('os'); app.dock && app.dock.hide(); ['disable-gpu-watchdog', 'disable-renderer-backgrounding', 'disable-background-timer-throttling'].forEach((s) => app.commandLine.appendSwitch(s));
  const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'lt-newyear27-')); app.setPath('userData', ud); app.on('quit', () => { try { fs.rmSync(ud, { recursive: true, force: true }); } catch (e) {} });
  ipcMain.on('say', (e, m) => console.log(m)); ipcMain.on('over', (e, c) => app.exit(c));
  app.whenReady().then(() => { const w = new BrowserWindow({ show: false, width: 640, height: 360, webPreferences: { nodeIntegration: true, contextIsolation: false, backgroundThrottling: false } }), page = path.join(ud, 'page.html'); fs.writeFileSync(page, '<!doctype html><meta charset="utf-8"><script>require(' + JSON.stringify(__filename) + ')</script>'); w.webContents.on('render-process-gone', (e, d) => { console.log('gone ' + d.reason); app.exit(2); }); w.loadFile(page, { hash: encodeURIComponent(JSON.stringify(process.argv)) }); });
}
