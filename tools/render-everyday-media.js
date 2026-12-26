// Draws the everyday frames and their plates (tools/everyday-art.js) as files for the Media bin.
//
//   node_modules/.bin/electron tools/render-everyday-media.js --look --out=/tmp/x                 small and quick, to look at
//   node_modules/.bin/electron tools/render-everyday-media.js --look --only=silk,glass-dawn --kind=0,1 --at=0,0.5
//   node_modules/.bin/electron tools/render-everyday-media.js --out=media-out/everyday [--only=…]  the real files
//   … --art=tools/church/art.js --out=media-out/church                                             another set of families, drawn the same way
//
// The real files: for each frame a still, 3840 by 2160, and a film of LOOP seconds that loops,
// 1920 by 1080, both see-through; for each plate a still at twice its size on a 1920 by 1080 screen.
// Needs Electron and ffmpeg (npm ci, tools/fetch-ffmpeg.js): dev tools only.
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const FF = process.env.LT_FFMPEG || path.join(ROOT, 'vendor', 'ffmpeg', process.platform === 'win32' ? 'win' : 'mac', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
const argv = process.type === 'renderer' ? JSON.parse(decodeURIComponent(location.hash.slice(1) || '%5B%5D')) : process.argv;
const arg = (k, d) => { const a = argv.find((x) => x === '--' + k || x.startsWith('--' + k + '=')); return a ? (a.includes('=') ? a.slice(a.indexOf('=') + 1) : true) : d; };
const OUT = path.resolve(arg('out', path.join(ROOT, 'media-out', 'everyday')));
const FPS = 30, LOOP = +arg('loop', 20), KINDS = ['frame', 'plate', 'song', 'picture'];
// a plate, in dots of a 1920 by 1080 screen; round it there is room for its shadow (26 dots, more for the branches)
const SIZE = [[1920, 1080], [1480, 250], [1240, 168], [1040, 620]], sizeOf = (f, kind) => { const m = kind ? f.m || 26 : 0; return [SIZE[kind][0] + 2 * m, SIZE[kind][1] + 2 * m, m]; };

if (process.type === 'renderer') (async () => {
  const { ipcRenderer } = require('electron'), { spawn } = require('child_process'), say = (m) => ipcRenderer.send('say', String(m));
  const { LIB, FAMILIES, branch, hex } = require(path.resolve(ROOT, String(arg('art', 'tools/everyday-art.js')))), tick = () => new Promise((r) => setTimeout(r, 0));
  try {
    const only = String(arg('only', '')).split(',').filter(Boolean), kinds = String(arg('kind', '0,1,2,3')).split(',').map(Number), look = !!arg('look', false), at = String(arg('at', '0.12')).split(',').map(Number); fs.mkdirSync(OUT, { recursive: true });
    const cv = document.createElement('canvas'), gl = cv.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: false });
    const sh = (t, src) => { const x = gl.createShader(t); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) { const log = gl.getShaderInfoLog(x), l = +(/ERROR: 0:(\d+)/.exec(log) || [])[1]; throw new Error(log + '\n' + src.split('\n').slice(l - 1, l).join('\n').slice(0, 400)); } return x; };
    const vs = sh(gl.VERTEX_SHADER, '#version 300 es\nin vec2 a; void main(){ gl_Position=vec4(a,0,1); }'); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const fb = gl.createFramebuffer(); let tex = null, size = '';
    const room = (w, h) => { if (size === w + 'x' + h) return; size = w + 'x' + h; if (tex) gl.deleteTexture(tex); tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); };
    // draws one picture: rows from the bottom up, as the graphics card gives them
    const maker = (f, col, kind) => { const p = f.prog || (f.prog = (() => { const q = gl.createProgram(); gl.attachShader(q, vs); gl.attachShader(q, sh(gl.FRAGMENT_SHADER, LIB + f.glsl)); gl.bindAttribLocation(q, 0, 'a'); gl.linkProgram(q); if (!gl.getProgramParameter(q, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(q)); return q; })()); const U = (n) => gl.getUniformLocation(p, n), [W, H, M] = sizeOf(f, kind);
      return (sc, aa, t, buf, tiles) => { const w = W * sc, h = H * sc; room(w, h); gl.useProgram(p); gl.uniform2f(U('R'), W, H); gl.uniform1f(U('SC'), sc); gl.uniform1i(U('KIND'), kind); gl.uniform1f(U('T'), t); gl.uniform1f(U('V'), col.v || 0); gl.uniform1i(U('AA'), aa); gl.uniform1f(U('M'), M); const c = []; for (let i = 0; i < 8; i++) c.push(...hex(col.c[i] || '#000000')); gl.uniform3fv(U('C[0]') || U('C'), c);
        if (f.leaves) { const b = branch([W, H], kind, col.v || 0); const A = [], B = [], sa = [], sb = []; b.leaves.forEach((l) => { A.push(l[0], l[1], l[2], l[3]); B.push(l[4], l[5], l[6], l[7]); }); b.stems.forEach((q) => { sa.push(q[0], q[1], q[2], q[3]); sb.push(q[4], q[5], q[6], 0); }); gl.uniform4fv(U('LA[0]'), A); gl.uniform4fv(U('LB[0]'), B); gl.uniform1i(U('LN'), b.leaves.length); gl.uniform4fv(U('SA[0]'), sa); gl.uniform4fv(U('SB[0]'), sb); gl.uniform1i(U('SN'), b.stems.length); }
        gl.viewport(0, 0, w, h); const n = tiles || 1; if (n > 1) { gl.enable(gl.SCISSOR_TEST); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { gl.scissor(Math.floor(w * x / n), Math.floor(h * y / n), Math.ceil(w / n) + 1, Math.ceil(h / n) + 1); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish(); } gl.disable(gl.SCISSOR_TEST); } else gl.drawArrays(gl.TRIANGLES, 0, 3);
        const e = gl.getError(); if (e) throw new Error('gl ' + e); const px = buf || new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return { px, w, h }; }; };
    const run = (args, feed) => new Promise(async (ok, no) => { const c = spawn(FF, ['-hide_banner', '-loglevel', 'error', '-y', ...args]); let err = ''; c.stderr.on('data', (d) => { err += d; }); c.on('error', no); c.on('close', (code) => code ? no(new Error('ffmpeg ' + code + ' ' + err)) : ok()); c.stdin.on('error', () => {}); const put = (b) => new Promise((r) => c.stdin.write(b, () => r())); await feed(put); c.stdin.end(); });
    const raw = (w, h) => ['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', w + 'x' + h, '-r', String(FPS), '-i', '-'], png = (im, out) => run([...raw(im.w, im.h), '-vf', 'vflip', '-frames:v', '1', '-compression_level', look ? '3' : '9', '-pred', 'mixed', out], (put) => put(im.px));
    for (const f of FAMILIES) for (const col of f.colors) { const id = f.id + '-' + col.id; if (only.length && !only.includes(f.id) && !only.includes(id)) continue; const t0 = Date.now();
      for (const kind of kinds) { const draw = maker(f, col, kind), name = path.join(OUT, KINDS[kind] + '-' + id);
        if (look) { let i = 0; for (const t of at) await png(draw(+arg('scale', 1), 2, t, null, 4), name + (at.length > 1 ? '-' + i++ : '') + '.png'); continue; }
        await png(draw(2, 3, .12, null, 8), name + '.png');
        if (kind === 0 && !arg('stills', false)) { const [w, h] = SIZE[0], buf = new Uint8Array(w * h * 4), n = FPS * LOOP; await run([...raw(w, h), '-vf', 'vflip,format=yuva420p', '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-crf', arg('crf', '26'), '-b:v', '0', '-cpu-used', arg('cpu', '3'), '-row-mt', '1', '-tile-columns', '2', '-threads', '6', '-auto-alt-ref', '0', '-g', '120', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-an', name + '.webm'], async (put) => { for (let i = 0; i < n; i++) { draw(1, 2, i / n, buf, 1); await put(Buffer.from(buf)); if (i % 8 === 0) await tick(); } }); } }
      say(id + ' ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s'); }
    ipcRenderer.send('over', 0);
  } catch (e) { say(e && e.stack || e); ipcRenderer.send('over', 1); }
})(); else {
  const { app, BrowserWindow, ipcMain } = require('electron'), os = require('os'); app.dock && app.dock.hide(); ['disable-gpu-watchdog', 'disable-renderer-backgrounding', 'disable-background-timer-throttling'].forEach((s) => app.commandLine.appendSwitch(s));
  const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'lt-everyday-')); app.setPath('userData', ud); app.on('quit', () => { try { fs.rmSync(ud, { recursive: true, force: true }); } catch (e) {} });
  ipcMain.on('say', (e, m) => console.log(m)); ipcMain.on('over', (e, c) => app.exit(c));
  app.whenReady().then(() => { const w = new BrowserWindow({ show: false, width: 640, height: 360, webPreferences: { nodeIntegration: true, contextIsolation: false, backgroundThrottling: false } }), page = path.join(ud, 'page.html'); fs.writeFileSync(page, '<!doctype html><meta charset="utf-8"><script>require(' + JSON.stringify(__filename) + ')</script>'); w.webContents.on('render-process-gone', (e, d) => { console.log('gone ' + d.reason); app.exit(2); }); w.loadFile(page, { hash: encodeURIComponent(JSON.stringify(process.argv)) }); });
}
