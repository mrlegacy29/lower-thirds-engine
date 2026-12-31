// Draws the Bake Off pack (tools/bakeoff/art.js) as files for the Media bin.
//
//   node_modules/.bin/electron tools/bakeoff/render.js --look --out=/tmp/x [--at=0,6]    small and quick, to look at (--at: seconds of the film)
//   node_modules/.bin/electron tools/bakeoff/render.js --out=media-out/bakeoff [--part=film|stills]   the real files
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..', '..');
const FF = process.env.LT_FFMPEG || path.join(ROOT, 'vendor', 'ffmpeg', process.platform === 'win32' ? 'win' : 'mac', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
const argv = process.type === 'renderer' ? JSON.parse(decodeURIComponent(location.hash.slice(1) || '%5B%5D')) : process.argv;
const arg = (k, d) => { const a = argv.find((x) => x === '--' + k || x.startsWith('--' + k + '=')); return a ? (a.includes('=') ? a.slice(a.indexOf('=') + 1) : true) : d; };
const OUT = path.resolve(arg('out', path.join(ROOT, 'media-out', 'bakeoff'))), FPS = 30;

if (process.type === 'renderer') (async () => {
  const { ipcRenderer } = require('electron'), { spawn } = require('child_process'), say = (m) => ipcRenderer.send('say', String(m));
  try {
    const A = require('./art.js'), { SHAPES, NAME } = A, look = !!arg('look', false), part = String(arg('part', '')), K = look ? 1 : 2; fs.mkdirSync(OUT, { recursive: true });
    // the numbers on the medals, in the app's own letters
    const fonts = path.join(ROOT, 'looks', 'fonts', 'fonts.bin'), b = fs.readFileSync(fonts), n = 4 + b.readUInt32LE(0), idx = JSON.parse(b.toString('utf8', 4, n)), key = 'montserrat.100-900.woff2'; if (!idx[key]) throw new Error('no ' + key);
    const F = new FontFace('LTE M', b.subarray(n + idx[key][0], n + idx[key][0] + idx[key][1]), { weight: '100 900' }); await F.load(); document.fonts.add(F);
    const run = (args, feed) => new Promise(async (ok, no) => { const c = spawn(FF, ['-hide_banner', '-loglevel', 'error', '-y', ...args]); let err = ''; c.stderr.on('data', (d) => { err += d; }); c.on('error', no); c.on('close', (code) => code ? no(new Error('ffmpeg ' + code + ' ' + err)) : ok()); c.stdin.on('error', () => {}); await feed((v) => new Promise((r) => c.stdin.write(v, () => r()))); c.stdin.end(); });
    const raw = (w, h) => ['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', w + 'x' + h, '-r', String(FPS), '-i', '-'], bytes = (c) => { const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data; return Buffer.from(d.buffer, d.byteOffset, d.byteLength); };
    const png = (c, name) => run([...raw(c.width, c.height), '-frames:v', '1', '-compression_level', look ? '3' : '9', '-pred', 'mixed', path.join(OUT, name + '.png')], (put) => put(bytes(c)));
    const screen = (k) => { const c = document.createElement('canvas'); c.width = 1920 * k; c.height = 1080 * k; c.x = c.getContext('2d', { willReadFrequently: true }); return c; };
    if (part !== 'film') {
      const c = screen(K), at = look ? String(arg('at', String(A.STILL))).split(',').map(Number) : [A.STILL]; for (const [i, t] of at.entries()) { A.frame(c.x, K, t); await png(c, 'frame-bites-navy' + (at.length > 1 ? '-' + i : '')); }
      for (const p of Object.keys(A.plates)) await png(A.plates[p](K), p + '-bites-navy'); for (const m of Object.values(A.METAL)) await png(A.winner(K, m), 'winner-' + m.id);
      const wins = {}; for (const [s, [w, h]] of Object.entries(SHAPES)) { const o = A.camera(K, w, h); wins['camera-' + s + '-bites-navy'] = { w: o.c.width, h: o.c.height, win: o.win }; await png(o.c, 'camera-' + s + '-bites-navy'); } fs.writeFileSync(path.join(OUT, 'pieces-bakeoff.json'), JSON.stringify(wins, null, 1) + '\n');
      await png(A.nameplate(K, NAME), 'name-bites-navy'); say('stills');
    }
    if (part !== 'stills' && !look) { const c = screen(1); await run([...raw(1920, 1080), '-vf', 'format=yuva420p', '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-crf', '24', '-b:v', '0', '-cpu-used', '3', '-row-mt', '1', '-tile-columns', '2', '-threads', '4', '-auto-alt-ref', '0', '-g', '120', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-an', path.join(OUT, 'frame-bites-navy.webm')], async (put) => { for (let i = 0; i < FPS * A.LOOP; i++) { A.frame(c.x, 1, i / FPS); await put(bytes(c)); if (i % 100 === 0) say('film ' + i); } }); say('film'); }
    ipcRenderer.send('over', 0);
  } catch (e) { say(e && e.stack || e); ipcRenderer.send('over', 1); }
})(); else {
  const { app, BrowserWindow, ipcMain } = require('electron'), os = require('os'); app.dock && app.dock.hide(); ['disable-renderer-backgrounding', 'disable-background-timer-throttling'].forEach((s) => app.commandLine.appendSwitch(s));
  const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'lt-bakeoff-')); app.setPath('userData', ud); app.on('quit', () => { try { fs.rmSync(ud, { recursive: true, force: true }); } catch (e) {} });
  ipcMain.on('say', (e, m) => console.log(m)); ipcMain.on('over', (e, c) => app.exit(c));
  app.whenReady().then(() => { const w = new BrowserWindow({ show: false, width: 640, height: 360, webPreferences: { nodeIntegration: true, contextIsolation: false, backgroundThrottling: false } }), page = path.join(ud, 'page.html'); fs.writeFileSync(page, '<!doctype html><meta charset="utf-8"><script>require(' + JSON.stringify(__filename) + ')</script>'); w.webContents.on('render-process-gone', (e, d) => { console.log('gone ' + d.reason); app.exit(2); }); w.loadFile(page, { hash: encodeURIComponent(JSON.stringify(process.argv)) }); });
}
