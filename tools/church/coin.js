// Draws the medallion (overlays/newyear/medallion.js, the church's own mark) in the metals of the frames, as films
// that turn a little to each side and back, so the figure always faces the camera.
//
//   node_modules/.bin/electron tools/church/coin.js --look --out=/tmp/x     one picture of all of them
//   node_modules/.bin/electron tools/church/coin.js --out=media-out/church   the real files: coin-<metal>.png and .webm
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..', '..');
const FF = process.env.LT_FFMPEG || path.join(ROOT, 'vendor', 'ffmpeg', process.platform === 'win32' ? 'win' : 'mac', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
const argv = process.type === 'renderer' ? JSON.parse(decodeURIComponent(location.hash.slice(1) || '%5B%5D')) : process.argv;
const arg = (k, d) => { const a = argv.find((x) => x === '--' + k || x.startsWith('--' + k + '=')); return a ? (a.includes('=') ? a.slice(a.indexOf('=') + 1) : true) : d; };
// SIZE: dots of a film; EDGE: how much of that the coin itself fills; TURN: how far it turns to each side, once in LOOP seconds
const SIZE = 512, LOOP = 12, FPS = 30, TURN = 0.44, EDGE = 0.94;
// field: the face behind the figure; figure and rim: the metal of the frame
const METALS = {
  silver: { field: [0.030, 0.030, 0.034], figure: [0.97, 0.97, 0.98], rim: [0.90, 0.91, 0.93] },
  gold: { field: [0.040, 0.029, 0.014], figure: [1.0, 0.77, 0.36], rim: [1.0, 0.72, 0.28], metalFigure: 0.55 },
  steel: { field: [0.020, 0.034, 0.058], figure: [0.80, 0.90, 1.0], rim: [0.62, 0.76, 0.92], metalFigure: 0.42 },
  rose: { field: [0.046, 0.024, 0.022], figure: [1.0, 0.72, 0.62], rim: [0.98, 0.64, 0.53], metalFigure: 0.52 },
  'silver-light': { field: [0.93, 0.93, 0.94], figure: [0.035, 0.038, 0.05], rim: [0.90, 0.91, 0.93], light: true },
  'gold-light': { field: [0.95, 0.92, 0.85], figure: [0.30, 0.17, 0.03], rim: [1.0, 0.72, 0.28], light: true },
};
module.exports = { METALS, SIZE, LOOP, EDGE };

if (process.type === 'renderer') (async () => {
  const { ipcRenderer } = require('electron'), { spawn } = require('child_process'), say = (m) => ipcRenderer.send('say', String(m));
  try {
    const OUT = path.resolve(arg('out', path.join(ROOT, 'media-out', 'church'))), look = !!arg('look', false); fs.mkdirSync(OUT, { recursive: true });
    // the program that spins it on the slates, with its colors and its painter within reach
    (0, eval)(fs.readFileSync(path.join(ROOT, 'overlays', 'newyear', 'medallion.js'), 'utf8').replace('window.Medallion = {', 'window.Medallion = { FINISH, glPainter, loadMask, '));
    const M = window.Medallion, img = await M.loadMask(), D = SIZE * 2;
    const make = (id) => { const { light, ...m } = METALS[id], cv = document.createElement('canvas'); cv.width = cv.height = D; const paint = M.glPainter(cv, img, Object.assign({}, M.FINISH[light ? 'white' : 'black'], m)); if (!paint) throw new Error('no WebGL');
      const o = document.createElement('canvas'); o.width = o.height = SIZE; const x = o.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high';
      // the coin's own drawing leaves room round it (0.37 of three): as large as EDGE says
      const k = EDGE / 0.905; return { cv: o, at: (t) => { paint(TURN * Math.sin(2 * Math.PI * t)); x.clearRect(0, 0, SIZE, SIZE); const w = SIZE * k; x.drawImage(cv, (SIZE - w) / 2, (SIZE - w) / 2, w, w); return x.getImageData(0, 0, SIZE, SIZE).data; } }; };
    const run = (args, feed) => new Promise(async (ok, no) => { const c = spawn(FF, ['-hide_banner', '-loglevel', 'error', '-y', ...args]); let err = ''; c.stderr.on('data', (d) => { err += d; }); c.on('error', no); c.on('close', (code) => code ? no(new Error('ffmpeg ' + code + ' ' + err)) : ok()); c.stdin.on('error', () => {}); await feed((b) => new Promise((r) => c.stdin.write(b, () => r()))); c.stdin.end(); });
    if (look) { const s = document.createElement('canvas'), ids = Object.keys(METALS); s.width = ids.length * 330; s.height = 660; const x = s.getContext('2d'); x.fillStyle = '#3a4250'; x.fillRect(0, 0, s.width, s.height); ids.forEach((id, i) => { const m = make(id); [0, .25].forEach((t, j) => { m.at(t); x.drawImage(m.cv, i * 330 + 10, j * 330 + 10, 310, 310); }); }); fs.writeFileSync(path.join(OUT, 'coins.png'), Buffer.from(s.toDataURL('image/png').split(',')[1], 'base64')); }
    else for (const id of Object.keys(METALS)) { const m = make(id), n = LOOP * FPS, raw = ['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', SIZE + 'x' + SIZE, '-r', String(FPS), '-i', '-'], name = path.join(OUT, 'coin-' + id);
      await run([...raw, '-frames:v', '1', '-compression_level', '9', '-pred', 'mixed', name + '.png'], (put) => put(Buffer.from(m.at(0))));
      await run([...raw, '-vf', 'format=yuva420p', '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-crf', '20', '-b:v', '0', '-cpu-used', '2', '-row-mt', '1', '-auto-alt-ref', '0', '-g', '90', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-an', name + '.webm'], async (put) => { for (let i = 0; i < n; i++) await put(Buffer.from(m.at(i / n))); });
      say('coin ' + id); }
    ipcRenderer.send('over', 0);
  } catch (e) { say(e && e.stack || e); ipcRenderer.send('over', 1); }
})(); else if (process.versions.electron) {
  const { app, BrowserWindow, ipcMain } = require('electron'), os = require('os'); app.dock && app.dock.hide();
  const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'lt-coin-')); app.setPath('userData', ud); app.on('quit', () => { try { fs.rmSync(ud, { recursive: true, force: true }); } catch (e) {} });
  ipcMain.on('say', (e, m) => console.log(m)); ipcMain.on('over', (e, c) => app.exit(c));
  app.whenReady().then(() => { const w = new BrowserWindow({ show: false, width: 640, height: 360, webPreferences: { nodeIntegration: true, contextIsolation: false, backgroundThrottling: false } }), page = path.join(ud, 'page.html'); fs.writeFileSync(page, '<!doctype html><meta charset="utf-8"><script>require(' + JSON.stringify(__filename) + ')</script>'); w.loadFile(page, { hash: encodeURIComponent(JSON.stringify(process.argv)) }); });
}
