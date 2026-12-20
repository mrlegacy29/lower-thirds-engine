// sdi.js with nothing real behind it: a fake Electron BrowserWindow (offscreen page) and a
// fake DeckLink bridge, put in the require cache before sdi.js loads. The page and the card
// each take a set time to open, so a test can press Stop in the middle of either.
// Like the real BrowserWindow, a page whose window is destroyed mid-load never settles.
const path = require('path');
const Module = require('module');
function inject(file, exportsObj) {
  const m = new Module(file); m.filename = file; m.loaded = true; m.exports = exportsObj;
  require.cache[file] = m;
}
module.exports = function loadFakeSdi(sdiPath, opts) {
  const t = { pageMs: 50, cardMs: 50, opened: 0, closed: 0, frames: 0, windows: 0, destroyed: 0 };
  Object.assign(t, opts || {});
  class BrowserWindow {
    constructor() { t.windows++; this._dead = false; this._closed = [];
      this.webContents = { setAudioMuted() {}, setFrameRate() {}, on() {} }; }
    once(ev, cb) { if (ev === 'closed') this._closed.push(cb); }
    isDestroyed() { return this._dead; }
    destroy() { if (this._dead) return; this._dead = true; t.destroyed++; this._closed.splice(0).forEach(f => f()); }
    loadURL() { return new Promise((resolve) => setTimeout(() => { if (!this._dead) resolve(); }, t.pageMs)); }
  }
  const sdiFile = require.resolve(sdiPath);
  const root = path.dirname(sdiFile);
  inject(require.resolve('electron', { paths: [root] }), { BrowserWindow });
  const mac = {
    bmdModeHD1080i5994: 1, bmdModeHD1080p2997: 2, bmdModeHD1080i50: 3, bmdModeHD1080p25: 4, bmdModeHD1080p30: 5,
    bmdModeHD1080p2398: 6, bmdModeHD1080p24: 7, bmdModeHD1080p50: 8, bmdModeHD1080p5994: 9, bmdModeHD1080p6000: 10,
    bmdModeHD720p50: 11, bmdModeHD720p5994: 12, bmdModeHD720p60: 13, bmdFormat8BitBGRA: 99,
    getDeviceInfo: () => ([{ modelName: 'DeckLink Fake', displayName: 'DeckLink Fake', supportsExternalKeying: true }]),
    playback: () => new Promise((resolve) => setTimeout(() => { t.opened++; resolve({
      displayFrame: () => { t.frames++; return new Promise(r => setTimeout(r, 10)); },
      stop: () => { t.closed++; }, referenceStatus: () => null, setLevel() {} }); }, t.cardMs)),
  };
  let mp; try { mp = require.resolve(path.join(root, 'vendor', 'macadam')); } catch (e) { mp = path.join(root, 'vendor', 'macadam', 'index.js'); }
  inject(mp, mac);
  delete require.cache[sdiFile];
  return { sdi: require(sdiFile), t };
};
