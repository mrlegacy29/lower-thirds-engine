// Draws the pictures and films of the sample library (overlays/samples/), so that all of it is
// our own work: nothing in there was photographed, bought or found.
//
//   node_modules/.bin/electron tools/build-sample-media.js                      everything
//   node_modules/.bin/electron tools/build-sample-media.js --only=dawn,dust     some of it
//   ... --out=/tmp/x --draft            smaller and quicker, to look at while a scene is changed
//
// The pictures are little worlds drawn on the graphics card (a landscape is walked through, ray by
// ray, until it hits a hill), the films are drawn frame by frame as a function of time alone, so
// the last frame runs into the first. The sounds are made by tools/build-sample-sounds.js, and
// tools/build-samples.js puts it all in a library. Needs Electron and ffmpeg (npm ci,
// tools/fetch-ffmpeg.js): dev tools only.
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn, execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const FF = process.env.LT_FFMPEG || path.join(ROOT, 'vendor', 'ffmpeg', process.platform === 'win32' ? 'win' : 'mac', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
const FPS = 30;
const argv = process.type === 'renderer' ? JSON.parse(decodeURIComponent(location.hash.slice(1) || '%5B%5D')) : process.argv;
const arg = (k, d) => { const a = argv.find((x) => x === '--' + k || x.startsWith('--' + k + '=')); return a ? (a.includes('=') ? a.slice(a.indexOf('=') + 1) : true) : d; };
const OUT = path.resolve(arg('out', path.join(ROOT, 'overlays', 'samples')));

// what every scene can use. Hashes of whole numbers, so each computer draws the same picture
const COMMON = `#version 300 es
precision highp float; precision highp int; out vec4 O; uniform vec2 R; uniform vec2 TILE; uniform float T; uniform int K;
const float PI=3.14159265;
uvec3 pcg(uvec3 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v; }
vec3 h3(ivec2 p,int s){ return vec3(pcg(uvec3(uint(p.x+40000),uint(p.y+40000),uint(s+500))))*(1./4294967296.); }
float h1(ivec2 p,int s){ return h3(p,s).x; }
float vn(vec2 p,int s){ ivec2 i=ivec2(floor(p)); vec2 f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h1(i,s),h1(i+ivec2(1,0),s),f.x),mix(h1(i+ivec2(0,1),s),h1(i+ivec2(1,1),s),f.x),f.y); }
float fbm(vec2 p,int n,int s){ float a=.5,r=0.; mat2 m=mat2(.8,-.6,.6,.8); for(int i=0;i<n;i++){ r+=a*vn(p,s+i); p=m*p*2.03+7.1; a*=.5; } return r/(1.-pow(.5,float(n))); }
vec3 nd(vec2 x,int s){ ivec2 i=ivec2(floor(x)); vec2 f=fract(x), u=f*f*f*(f*(f*6.-15.)+10.), du=30.*f*f*(f*(f-2.)+1.); float a=h1(i,s),b=h1(i+ivec2(1,0),s),c=h1(i+ivec2(0,1),s),d=h1(i+ivec2(1,1),s);
  return vec3(a+(b-a)*u.x+(c-a)*u.y+(a-b-c+d)*u.x*u.y, du*(vec2(b-a,c-a)+(a-b-c+d)*u.yx)); }
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
vec3 gam(vec3 c){ return pow(clamp(c,0.,1.),vec3(1./2.2)); }
vec4 done(vec3 c,vec2 px,float grain){ vec3 r=h3(ivec2(px),K+900), q=h3(ivec2(px),K+901); return vec4(c+(r-q)*grain/255.,1.); }   // (a little grain: a soft blend without it shows steps)
`;

let SCENES = {};

/* ---- the page: draws, and hands the pixels to ffmpeg ---- */
if (process.type === 'renderer') (async () => {
  const { ipcRenderer } = require('electron');
  const say = (m) => ipcRenderer.send('say', m);
  film.feed = feed; film.X264 = X264;
  try {
    SCENES = require(path.join(ROOT, 'tools', 'sample-scenes.js'))(COMMON);
    const only = arg('only', '') ? String(arg('only')).split(',') : Object.keys(SCENES), draft = !!arg('draft', false);
    fs.mkdirSync(OUT, { recursive: true });
    for (const id of only) { const s = SCENES[id]; if (!s) throw new Error('no scene called ' + id); const t = Date.now(); const f = await (s.draw ? s.draw({ draft, OUT, FF, FPS, fs, path, spawn, film, still, glFor, tick }) : s.secs ? film(id, s, draft) : still(id, s, draft)); say(id + ': ' + (fs.statSync(f).size / 1024).toFixed(0) + ' KB, ' + ((Date.now() - t) / 1000).toFixed(1) + ' s  ' + f); }
    ipcRenderer.send('over', 0);
  } catch (e) { say(String(e && e.stack || e)); ipcRenderer.send('over', 1); }

  function tick() { return new Promise((r) => setTimeout(r, 0)); }
  function glFor(s, w, h) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const gl = cv.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false, alpha: !!s.alpha, premultipliedAlpha: false }); if (!gl) throw new Error('no WebGL here');
    const sh = (t, src) => { const x = gl.createShader(t); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, '#version 300 es\nin vec2 a; void main(){ gl_Position=vec4(a,0,1); }')); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, s.f)); gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const U = (n) => gl.getUniformLocation(p, n); gl.uniform2f(U('R'), w, h); gl.uniform2f(U('TILE'), 0, 0); Object.entries(s.u || {}).forEach(([k, v]) => { const l = U(k); if (l) (k === 'OCT' ? gl.uniform1i(l, v) : Array.isArray(v) ? gl['uniform' + v.length + 'f'](l, ...v) : gl.uniform1f(l, v)); });
    gl.viewport(0, 0, w, h); if (gl.getError()) throw new Error('gl error');
    return { cv, gl, at: (T, k) => { gl.uniform1f(U('T'), T); gl.uniform1i(U('K'), k || 0); gl.drawArrays(gl.TRIANGLES, 0, 3); }, buf: Buffer.alloc(w * h * 4), read() { gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, this.buf); return this.buf; } };
  }
  // a heavy picture is drawn a piece at a time: the graphics card has other things to do as well
  async function still(id, s, draft) {
    const w = draft ? 960 : 1920, h = draft ? 540 : 1080, g = glFor(s, w, h), n = s.tiles || 1, gl = g.gl; gl.enable(gl.SCISSOR_TEST);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { gl.scissor(Math.floor(w * x / n), Math.floor(h * y / n), Math.ceil(w / n) + 1, Math.ceil(h / n) + 1); g.at(s.at || 0, 0); gl.finish(); if (n > 1) await tick(); }
    const f = path.join(OUT, id + (s.alpha ? '.png' : '.jpg')); await feed(['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', w + 'x' + h, '-i', '-', '-vf', 'vflip', ...(s.alpha ? ['-compression_level', '9'] : ['-pix_fmt', 'yuvj444p', '-q:v', String(s.q || 3)]), '-frames:v', '1', f], [g.read()]); gl.getExtension('WEBGL_lose_context').loseContext(); return f;
  }
  async function film(id, s, draft) {
    const w = draft ? 960 : 1920, h = draft ? 540 : 1080, g = glFor(s, w, h), n = Math.round(s.secs * FPS), f = path.join(OUT, id + '.mp4');
    await feed(['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', w + 'x' + h, '-r', String(FPS), '-i', '-', '-vf', 'vflip', ...X264(s.crf), f], (async function* () { for (let i = 0; i < n; i++) { g.at(i / n, i); yield Buffer.from(g.read()); if (i % 60 === 59) say(id + ' ' + (i + 1) + '/' + n); } })()); g.gl.getExtension('WEBGL_lose_context').loseContext(); return f;
  }
  function X264(crf) { return ['-c:v', 'libx264', '-preset', 'slow', '-crf', String(crf || 23), '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-aq-mode', '3', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-g', '60', '-movflags', '+faststart', '-threads', '3']; }
  async function feed(args, frames) {
    const p = spawn(FF, ['-y', '-hide_banner', '-loglevel', 'error', ...args]); let err = ''; p.stderr.on('data', (d) => { err += d; }); const end = new Promise((ok, no) => { p.on('error', no); p.on('close', (c) => c ? no(new Error('ffmpeg: ' + err)) : ok()); }); p.stdin.on('error', () => {});
    for await (const b of frames) if (!p.stdin.write(b)) await new Promise((r) => p.stdin.once('drain', r)); p.stdin.end(); await end;
  }
})();

/* ---- the program round it: one hidden window ---- */
else if (process.versions.electron && require.main === module || process.type === 'browser') {
  const { app, BrowserWindow, ipcMain } = require('electron');
  if (app.dock) app.dock.hide(); app.commandLine.appendSwitch('disable-renderer-backgrounding'); app.commandLine.appendSwitch('disable-gpu-watchdog'); app.setPath('userData', path.join(require('os').tmpdir(), 'lt-sample-media'));
  ipcMain.on('say', (e, m) => console.log(m)); ipcMain.on('over', (e, c) => app.exit(c));
  app.whenReady().then(() => { const w = new BrowserWindow({ show: false, width: 640, height: 360, webPreferences: { nodeIntegration: true, contextIsolation: false, backgroundThrottling: false } });
    const f = path.join(require('os').tmpdir(), 'lt-sample-media.html'); fs.writeFileSync(f, '<!doctype html><meta charset="utf-8"><body><script>require(' + JSON.stringify(__filename) + ')</script>'); w.loadFile(f, { hash: encodeURIComponent(JSON.stringify(process.argv)) }); });
}
