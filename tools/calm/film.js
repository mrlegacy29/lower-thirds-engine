// Makes the films of the calm frames out of their finished stills: how each moves is in tools/calm/motion.js.
//
//   node_modules/.bin/electron tools/calm/film.js --in=media-out/calm --out=media-out/calm-films [--only=mat,arc-navy] [--kind=frame,plate,song,picture,name,camera,coin] [--ver=blank,outline] [--part=1/3]
//   node_modules/.bin/electron tools/calm/film.js --in=… --look=<dir> --at=0,0.25,0.5 [--back=<color>]     single pictures out of them, over a color
//
// --in: where tools/calm/render.js put the stills (frame-….png and calm-<n>.json, which says where the name and the medallion are).
// A film that is there already is left alone (--again makes it once more), so this can be stopped and started again.
// VP9 with transparency, 1920 by 1080 for a frame; a plate is as large as it stands on such a screen.
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..', '..');
const argv = process.type === 'renderer' ? JSON.parse(decodeURIComponent(location.hash.slice(1) || '%5B%5D')) : process.argv;
const arg = (k, d) => { const a = argv.find((x) => x === '--' + k || x.startsWith('--' + k + '=')); return a ? (a.includes('=') ? a.slice(a.indexOf('=') + 1) : true) : d; };
const FF = process.env.LT_FFMPEG || path.join(ROOT, 'vendor', 'ffmpeg', process.platform === 'win32' ? 'win' : 'mac', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');

if (process.type === 'renderer') (async () => {
  const { ipcRenderer } = require('electron'), { spawn } = require('child_process'), say = (m) => ipcRenderer.send('say', String(m));
  try {
    const A = require('./art.js'), M = require('./motion.js'), FLAT = { white: ['#ffffff', '#12161d'], black: ['#12161d', '#ffffff'], champagne: ['#e6d3a6', '#12161d'], navy: ['#0f1b2d', '#ffffff'], burgundy: ['#5b1a26', '#ffffff'] };
    const IN = path.resolve(String(arg('in', path.join(ROOT, 'media-out', 'calm')))), look = arg('look', ''), OUT = path.resolve(String(look || arg('out', path.join(ROOT, 'media-out', 'calm-films')))), only = String(arg('only', '')).split(',').filter(Boolean), kinds = String(arg('kind', 'frame,plate,song,picture,name,camera,coin')).split(','), vers = String(arg('ver', '')).split(',').filter(Boolean), at = String(arg('at', '0.25')).split(',').map(Number), [part, parts] = String(arg('part', '1/1')).split('/').map(Number);
    fs.mkdirSync(OUT, { recursive: true }); const info = {}; for (const n of fs.readdirSync(IN).filter((x) => /^calm-\d+\.json$/.test(x)).sort()) Object.assign(info, JSON.parse(fs.readFileSync(path.join(IN, n), 'utf8')));
    const mine = A.all().filter((a) => !only.length || only.includes(a.f.id) || only.includes(a.id)), jobs = [];
    if (kinds.includes('frame')) for (const a of mine) for (const v of A.VERS) if (!vers.length || vers.includes(v)) jobs.push(['frame-' + a.id + (v === 'blank' ? '' : '--' + v), a, 'frame', v]);
    for (const k of ['plate', 'song', 'picture', 'name']) if (kinds.includes(k)) for (const a of mine) jobs.push([k + '-' + a.id, a, k]);
    if (kinds.includes('camera')) for (const s of Object.keys(A.SHAPES)) for (const a of mine) jobs.push(['camera-' + s + '-' + a.id, a, 'camera']);
    if (kinds.includes('coin') && !only.length) for (const c of Object.keys(FLAT)) for (const k of ['mark', 'solid']) jobs.push(['coin-' + k + '-' + c, null, 'coin', M.coin(FLAT[c][0], k === 'solid' ? FLAT[c][1] : '')]);
    const cv = document.createElement('canvas'), gl = cv.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: false }), glsl = (t, src) => { const x = gl.createShader(t); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const prog = (src) => { const q = gl.createProgram(); gl.attachShader(q, glsl(gl.VERTEX_SHADER, '#version 300 es\nin vec2 a; void main(){ gl_Position=vec4(a,0,1); }')); gl.attachShader(q, glsl(gl.FRAGMENT_SHADER, src)); gl.bindAttribLocation(q, 0, 'a'); gl.linkProgram(q); if (!gl.getProgramParameter(q, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(q)); return q; }, P = prog(M.GLSL), Q = prog(M.PACK); gl.useProgram(P);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const U = (n) => gl.getUniformLocation(P, n), INTS = ['NB', 'TX', 'RN', 'EK', 'KIND', 'FX'], still = gl.createTexture(); let one = null, two = null, size = '';
    const target = (unit, w, h) => { const t = gl.createTexture(), f = gl.createFramebuffer(); gl.activeTexture(gl['TEXTURE' + unit]); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h }; };
    const room = (w, h) => { if (size === w + 'x' + h) return; size = w + 'x' + h; for (const o of [one, two]) if (o) { gl.deleteTexture(o.t); gl.deleteFramebuffer(o.f); } one = target(1, w, h); two = target(2, w / 4, h * 2.5); };
    // the still is twice as large: between four dots a straight mix is their average
    const load = async (id) => { const b = await createImageBitmap(new Blob([fs.readFileSync(path.join(IN, id + '.png'))]), { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' }); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, still); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, b); for (const [k, v] of [['MIN_FILTER', 'LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE']]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl[v]); const o = [b.width, b.height]; b.close(); return o; };
    const put = (u) => { for (const [k, v] of Object.entries(u)) { if (k === 'KB') { if (v.length) gl.uniform4fv(U('KB[0]'), v.flat()); } else if (INTS.includes(k)) gl.uniform1i(U(k), v); else if (Array.isArray(v)) gl['uniform' + v.length + 'fv'](U(k), v); else gl.uniform1f(U(k), v); } };
    // look: the picture itself; otherwise as the film keeps it (PACK)
    const draw = (t, px) => { gl.useProgram(P); gl.uniform1f(U('T'), t); gl.bindFramebuffer(gl.FRAMEBUFFER, one.f); gl.viewport(0, 0, one.w, one.h); gl.drawArrays(gl.TRIANGLES, 0, 3); let o = one;
      if (!look) { o = two; gl.useProgram(Q); gl.uniform1i(gl.getUniformLocation(Q, 'D'), 1); gl.uniform2i(gl.getUniformLocation(Q, 'Z'), one.w, one.h); gl.bindFramebuffer(gl.FRAMEBUFFER, two.f); gl.viewport(0, 0, two.w, two.h); gl.drawArrays(gl.TRIANGLES, 0, 3); }
      gl.readPixels(0, 0, o.w, o.h, gl.RGBA, gl.UNSIGNED_BYTE, px); const e = gl.getError(); if (e) throw new Error('gl ' + e); };
    const run = (args, feed) => new Promise(async (ok, no) => { const c = spawn(FF, ['-hide_banner', '-loglevel', 'error', '-y', ...args]); let err = ''; c.stderr.on('data', (d) => { err += d; }); c.on('error', no); c.on('close', (code) => code ? no(new Error('ffmpeg ' + code + ' ' + err)) : ok()); c.stdin.on('error', () => {}); const give = (b) => new Promise((r) => c.stdin.write(b, () => r())); try { await feed(give); } catch (e) { no(e); } c.stdin.end(); });
    const raw = (w, h, f) => ['-f', 'rawvideo', '-pix_fmt', f || 'rgba', '-s', w + 'x' + h, '-r', String(M.FPS), '-i', '-'], N = M.FPS * M.LOOP; let made = 0; const t0 = Date.now(), todo = jobs.filter((j, i) => i % parts === part - 1);
    for (const [id, a, kind, v] of todo) { const file = path.join(OUT, id + '.webm'); if (!look && !arg('again', false) && fs.existsSync(file)) continue;
      const t1 = Date.now(), [sw, shh] = await load(id), w = kind === 'coin' ? 512 : Math.round(sw / 8) * 4, h = kind === 'coin' ? 512 : Math.round(shh / 8) * 4; room(w, h); gl.useProgram(P); put(kind === 'coin' ? { ...v, R: [w, h] } : M.uniforms(a, kind, v, (info[id] || {}).keep, w, h)); gl.uniform1i(U('S'), 0); const px = [0, 1].map(() => new Uint8Array(look ? w * h * 4 : w * h * 2.5)), buf = px.map((x) => Buffer.from(x.buffer));
      if (look) { const back = String(arg('back', '0x56606f')); for (const t of at) { draw(t, px[0]); await run([...raw(w, h), '-f', 'lavfi', '-i', 'color=c=' + back + ':s=' + w + 'x' + h, '-filter_complex', '[1][0]overlay=shortest=1:format=auto', '-frames:v', '1', path.join(OUT, id + '@' + t + '.png')], (give) => give(buf[0])); } made++; continue; }
      const tmp = file + '.part';
      // one picture is on its way while the next is drawn
      await run([...raw(w, h, 'yuva420p'), '-vf', 'setparams=range=tv:colorspace=bt470bg:color_primaries=bt709:color_trc=bt709', '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-crf', String(arg('crf', kind === 'frame' ? '27' : '20')), '-b:v', '0', '-deadline', String(arg('pace', 'realtime')), '-cpu-used', String(arg('cpu', '8')), '-row-mt', '1', '-tile-columns', '2', '-threads', '4', '-auto-alt-ref', '0', '-g', '240', '-an', '-bitexact', '-f', 'webm', tmp], async (give) => { let gone = null; for (let i = 0; i < N; i++) { draw(i / N, px[i % 2]); await gone; gone = give(buf[i % 2]); } await gone; });
      fs.renameSync(tmp, file); made++; if (made % 10 === 1) say(part + ': ' + id + ' ' + ((Date.now() - t1) / 1000).toFixed(1) + ' s, ' + Math.round(fs.statSync(file).size / 1000) + ' KB, ' + made + ' of ' + todo.length); }
    say(part + ': over, ' + made + ' in ' + Math.round((Date.now() - t0) / 1000) + ' s'); ipcRenderer.send('over', 0);
  } catch (e) { say(e && e.stack || e); ipcRenderer.send('over', 1); }
})(); else {
  const { app, BrowserWindow, ipcMain } = require('electron'), os = require('os'); app.dock && app.dock.hide(); ['disable-gpu-watchdog', 'disable-renderer-backgrounding', 'disable-background-timer-throttling'].forEach((s) => app.commandLine.appendSwitch(s));
  const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'lt-film-')); app.setPath('userData', ud); app.on('quit', () => { try { fs.rmSync(ud, { recursive: true, force: true }); } catch (e) {} });
  ipcMain.on('say', (e, m) => console.log(m)); ipcMain.on('over', (e, c) => app.exit(c));
  app.whenReady().then(() => { const w = new BrowserWindow({ show: false, width: 640, height: 360, webPreferences: { nodeIntegration: true, contextIsolation: false, backgroundThrottling: false } }), page = path.join(ud, 'page.html'); fs.writeFileSync(page, '<!doctype html><meta charset="utf-8"><script>require(' + JSON.stringify(__filename) + ')</script>'); w.webContents.on('render-process-gone', (e, d) => { console.log('gone ' + d.reason); app.exit(2); }); w.loadFile(page, { hash: encodeURIComponent(JSON.stringify(process.argv)) }); });
}
